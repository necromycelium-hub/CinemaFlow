import { NextRequest, NextResponse } from "next/server";
import { CINEMAS, CaribbeanMovie, fetchSchedule, titleKey, todayInDominicanRepublic } from "@/lib/caribbean";

export async function GET(request: NextRequest) {
  const params = request.nextUrl.searchParams;
  const date = params.get("date") || todayInDominicanRepublic();
  const full = params.get("include") === "showtimes";
  const refresh = params.get("refresh") === "1";
  if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) {
    return NextResponse.json({ error: "Usa una fecha en formato AAAA-MM-DD." }, { status: 400 });
  }
  const results = await Promise.allSettled(CINEMAS.map(cinema => fetchSchedule(cinema, refresh)));
  const movies = new Map<string, CaribbeanMovie>();
  const missing: string[] = [];
  results.forEach((result, index) => {
    if (result.status === "rejected") { missing.push(CINEMAS[index].id); return; }
    for (const movie of result.value) {
      const shows = movie.showtimes.filter(show => full || show.date === date);
      if (!shows.length) continue;
      const id = titleKey(movie.title);
      const current: CaribbeanMovie = movies.get(id) ?? { ...movie, id, showtimes: [] };
      current.poster_path ||= movie.poster_path;
      current.showtimes.push(...shows);
      movies.set(id, current);
    }
  });
  if (missing.length === CINEMAS.length) {
    return NextResponse.json({ error: "Caribbean no respondió. Vuelve a intentar en unos segundos." }, { status: 502 });
  }
  return NextResponse.json({
    source: "Caribbean Cinemas", date,
    cinemas: full ? CINEMAS.map(({ id, name, city }) => ({ id, name, city })) : undefined,
    movies: [...movies.values()].sort((a,b) => a.title.localeCompare(b.title,"es")).map(({showtimes, ...movie}) => ({
      ...movie, cinemaCount: new Set(showtimes.map(s => s.cinemaId)).size, showtimeCount: showtimes.length,
      showtimes: full ? showtimes.sort((a,b) => a.startsAt - b.startsAt) : undefined,
    })),
    missing, cinemasRead: CINEMAS.length - missing.length, cinemasTotal: CINEMAS.length,
    fetchedAt: new Date().toISOString(),
  }, { headers: { "Cache-Control": refresh ? "no-store" : "public, s-maxage=120, stale-while-revalidate=60" } });
}
