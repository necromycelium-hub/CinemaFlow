import { NextRequest, NextResponse } from "next/server";
import { demoScreenings } from "@/lib/demo-data";

export function GET(request: NextRequest) {
  const cinemaId = request.nextUrl.searchParams.get("cinemaId");
  const movieId = request.nextUrl.searchParams.get("movieId");
  const date = request.nextUrl.searchParams.get("date");

  if (!cinemaId || !date || !/^\\d{4}-\\d{2}-\\d{2}$/.test(date)) {
    return NextResponse.json({ error: "cinemaId and date (YYYY-MM-DD) are required." }, { status: 400 });
  }

  const screenings = demoScreenings.filter((screening) =>
    screening.cinemaId === cinemaId &&
    (!movieId || screening.movieId === movieId) &&
    screening.startsAt.slice(0, 10) === date
  );

  return NextResponse.json({
    mode: "demo",
    disclaimer: "Illustrative showtimes only. They are not live schedules and cannot be booked.",
    screenings
  }, { headers: { "Cache-Control": "no-store" } });
}
