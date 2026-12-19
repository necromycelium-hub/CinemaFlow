import { NextRequest, NextResponse } from "next/server";
import { officialBookingUrl } from "@/lib/caribbean";

export const dynamic = "force-dynamic";

function parseShowingRoute(raw: string) {
  const safeUrl = officialBookingUrl(raw);
  if (!safeUrl) return null;
  const url = new URL(safeUrl);
  const match = url.pathname.match(/^\/([^/]+)\/checkout\/showing\/([^/]+)\/(\d+)\/?$/);
  if (!match) return null;
  return { cinemaSlug: match[1], movieSlug: match[2], showingId: match[3], bookingUrl: safeUrl };
}

export async function GET(request: NextRequest) {
  const bookingUrl = request.nextUrl.searchParams.get("bookingUrl");
  if (!bookingUrl) {
    return NextResponse.json({ error: "A Caribbean showing URL is required." }, { status: 400 });
  }

  const showing = parseShowingRoute(bookingUrl);
  if (!showing) {
    return NextResponse.json({ error: "The official showing URL does not contain a recognized Dominican showing ID." }, { status: 400 });
  }

  // The official Dominican seat route is known. The live transport that
  // supplies seat states is still under investigation. Fail closed: never
  // substitute another country's API, a sample layout, or inferred seats.
  const seatMapUrl = `https://rd.caribbeancinemas.com/${showing.cinemaSlug}/checkout/seats/${showing.showingId}/`;
  return NextResponse.json({
    provider: "caribbean-rd-seat-map",
    status: "provider_pending",
    reason: "The official Dominican seat-map route is identified. The live seat-state transport is still being reverse-engineered; no availability is inferred.",
    cinemaSlug: showing.cinemaSlug,
    movieSlug: showing.movieSlug,
    showingId: showing.showingId,
    updatedAt: null,
    seats: null,
    bookingUrl: showing.bookingUrl,
    seatMapUrl,
  }, {
    status: 503,
    headers: { "Cache-Control": "no-store" },
  });
}
