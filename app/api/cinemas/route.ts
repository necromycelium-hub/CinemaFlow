import { NextResponse } from "next/server";
import { amodb, CHAIN_ID, CinemaDataError, type CinemaRecord } from "@/lib/amodb";

export async function GET() {
  try {
    const data = await amodb<{ results: CinemaRecord[]; total_results: number }>(
      `/search/cinema?country=DO&chain_id=${CHAIN_ID}&page=1`, 86400
    );
    return NextResponse.json({
      source: "amodb",
      chain: "Caribbean Cinemas",
      country: "DO",
      total: data.total_results,
      cinemas: data.results,
      fetchedAt: new Date().toISOString(),
    }, { headers: { "Cache-Control": "public, s-maxage=86400, stale-while-revalidate=3600" } });
  } catch (error) {
    const status = error instanceof CinemaDataError ? error.status : 502;
    return NextResponse.json({ error: error instanceof Error ? error.message : "Cinema directory unavailable", source: "amodb" }, { status });
  }
}
