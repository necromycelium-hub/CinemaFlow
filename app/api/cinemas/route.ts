import { NextResponse } from "next/server";
import { CINEMAS } from "@/lib/caribbean";

export function GET() {
  return NextResponse.json({
    source: "Caribbean Cinemas public website",
    country: "DO",
    total: CINEMAS.length,
    cinemas: CINEMAS.map(cinema => ({
      id: cinema.id, name: cinema.name, city: cinema.city,
      url: `https://rd.caribbeancinemas.com/${cinema.cinemaUrl}`,
    })),
    fetchedAt: new Date().toISOString(),
  }, { headers: { "Cache-Control": "public, s-maxage=86400, stale-while-revalidate=3600" } });
}
