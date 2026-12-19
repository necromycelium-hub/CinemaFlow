import { NextRequest, NextResponse } from "next/server";
import { fetchCinemaShowtimes, findCinema, CaribbeanSourceError } from "@/lib/caribbean";

export async function GET(request: NextRequest) {
  const cinemaId = request.nextUrl.searchParams.get("cinemaId");
  const date = request.nextUrl.searchParams.get("date");
  const forceRefresh = request.nextUrl.searchParams.get("refresh") === "1";
  if (!cinemaId || !findCinema(cinemaId)) {
    return NextResponse.json({ error: "Select a valid Caribbean Cinemas location." }, { status: 400 });
  }
  if (!date || !/^\d{4}-\d{2}-\d{2}$/.test(date)) {
    return NextResponse.json({ error: "date must use YYYY-MM-DD." }, { status: 400 });
  }
  try {
    const cinema = findCinema(cinemaId)!;
    const movies = await fetchCinemaShowtimes(cinema, date, forceRefresh);
    return NextResponse.json({
      source: "Caribbean Cinemas public website",
      cinemaId, cinema: cinema.name, date, movies,
      fetchedAt: new Date().toISOString(),
      freshness: "Public cinema page cached for up to 15 minutes.",
    }, { headers: { "Cache-Control": forceRefresh ? "no-store" : "public, s-maxage=900, stale-while-revalidate=300" } });
  } catch (error) {
    const status = error instanceof CaribbeanSourceError ? error.status : 502;
    return NextResponse.json({
      error: error instanceof Error ? error.message : "Caribbean Cinemas showtimes unavailable",
      source: "Caribbean Cinemas public website",
    }, { status });
  }
}
