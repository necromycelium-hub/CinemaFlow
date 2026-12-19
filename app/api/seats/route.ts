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

  // RD's public site exposes stable showing identifiers, but its seat-map
  // transport has not yet been verified. Keep this endpoint fail-closed:
  // never substitute a PR API response, a sample layout, or inferred seats.
  return NextResponse.json({
    provider: "caribbean-rd-seat-map",
    status: "provider_pending",
    reason: "We identified the official showing. We are still verifying the Dominican Republic seat-availability transport; no seat status is guessed or substituted.",
    cinemaSlug: showing.cinemaSlug,
    movieSlug: showing.movieSlug,
    showingId: showing.showingId,
    updatedAt: null,
    seats: null,
    bookingUrl: showing.bookingUrl,
  }, {
    status: 503,
    headers: { "Cache-Control": "no-store" },
  });
}
