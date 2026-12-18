import { NextResponse } from "next/server";
import { amodb, CinemaDataError } from "@/lib/amodb";

type NowPlayingMovie = {
  id: number; title: string; original_title?: string; overview?: string;
  poster_path?: string | null; backdrop_path?: string | null; release_date?: string;
  vote_average?: number; genre_ids?: number[]; original_language?: string;
};

export async function GET() {
  try {
    const data = await amodb<{ page: number; results: NowPlayingMovie[]; total_pages: number }>(
      "/movie/now_playing?region=DO&page=1&language=es-DO", 1800
    );
    return NextResponse.json({
      source: "amodb", country: "DO", page: data.page,
      totalPages: data.total_pages, movies: data.results,
      fetchedAt: new Date().toISOString(),
    }, { headers: { "Cache-Control": "public, s-maxage=1800, stale-while-revalidate=300" } });
  } catch (error) {
    const status = error instanceof CinemaDataError ? error.status : 502;
    return NextResponse.json({ error: error instanceof Error ? error.message : "Movie catalog unavailable", source: "amodb" }, { status });
  }
}
