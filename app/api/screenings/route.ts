import { NextRequest, NextResponse } from "next/server";
import { amodb, CinemaDataError, officialBookingUrl, type MovieAtCinema } from "@/lib/amodb";

export async function GET(request: NextRequest) {
  const cinemaId = request.nextUrl.searchParams.get("cinemaId");
  const date = request.nextUrl.searchParams.get("date");
  if (!cinemaId || !/^\\d+$/.test(cinemaId)) {
    return NextResponse.json({ error: "A valid cinemaId is required." }, { status: 400 });
  }
  if (date && !/^\\d{4}-\\d{2}-\\d{2}$/.test(date)) {
    return NextResponse.json({ error: "date must use YYYY-MM-DD." }, { status: 400 });
  }
  try {
    const params = new URLSearchParams({ language: "es" });
    if (date) params.set("date", date);
    const data = await amodb<{ id: number; cinema: unknown; results: MovieAtCinema[] }>(
      `/cinema/${cinemaId}/showtimes?${params.toString()}`, 1800
    );
    const movies = data.results.map(movie => ({
      id: movie.id,
      title: movie.title,
      listedTitle: movie.listed_title,
      posterPath: movie.poster_path,
      releaseDate: movie.release_date,
      rating: movie.vote_average,
      showtimes: movie.showtimes.map(show => ({
        ...show,
        bookingUrl: officialBookingUrl(show.booking_url, null),
        localStart: show.start,
      })),
    }));
    return NextResponse.json({
      source: "amodb",
      cinemaId: data.id,
      cinema: data.cinema,
      movies,
      fetchedAt: new Date().toISOString(),
      freshness: "Provider data cached for up to 30 minutes.",
    }, { headers: { "Cache-Control": "public, s-maxage=1800, stale-while-revalidate=300" } });
  } catch (error) {
    const status = error instanceof CinemaDataError ? error.status : 502;
    return NextResponse.json({ error: error instanceof Error ? error.message : "Showtimes unavailable", source: "amodb" }, { status });
  }
}
