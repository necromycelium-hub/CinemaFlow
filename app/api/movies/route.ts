import { NextRequest, NextResponse } from "next/server";
import { CINEMAS, fetchCinemaShowtimes, todayInDominicanRepublic } from "@/lib/caribbean";

export async function GET(request: NextRequest) {
  const date = request.nextUrl.searchParams.get("date") || todayInDominicanRepublic();
  const forceRefresh = request.nextUrl.searchParams.get("refresh") === "1";
  if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) {
    return NextResponse.json({ error: "date must use YYYY-MM-DD." }, { status: 400 });
  }
  const results = await Promise.allSettled(CINEMAS.map(cinema => fetchCinemaShowtimes(cinema, date, forceRefresh)));
  const successful = results.filter((result): result is PromiseFulfilledResult<Awaited<ReturnType<typeof fetchCinemaShowtimes>>> => result.status === "fulfilled");
  if (!successful.length) {
    const firstError = results.find(result => result.status === "rejected");
    return NextResponse.json({
      error: firstError?.status === "rejected" && firstError.reason instanceof Error
        ? firstError.reason.message : "Caribbean Cinemas public listings are temporarily unavailable.",
      source: "Caribbean Cinemas public website",
    }, { status: 502 });
  }
  const movies = new Map<string, { id: string; title: string; poster_path: string | null; showtimeCount: number; cinemaCount: number }>();
  successful.forEach(result => result.value.forEach(movie => {
    const key = movie.title.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase();
    const current = movies.get(key) ?? { id: key.replace(/[^a-z0-9]+/g, "-"), title: movie.title, poster_path: movie.poster_path ?? null, showtimeCount: 0, cinemaCount: 0 };
    if (!current.poster_path && movie.poster_path) current.poster_path = movie.poster_path;
    current.showtimeCount += movie.showtimes.length;
    current.cinemaCount += 1;
    movies.set(key, current);
  }));
  return NextResponse.json({
    source: "Caribbean Cinemas public website",
    date, movies: [...movies.values()].sort((a, b) => a.title.localeCompare(b.title)),
    cinemasRead: successful.length, cinemasTotal: CINEMAS.length,
    fetchedAt: new Date().toISOString(),
  }, { headers: { "Cache-Control": forceRefresh ? "no-store" : "public, s-maxage=900, stale-while-revalidate=300" } });
}
