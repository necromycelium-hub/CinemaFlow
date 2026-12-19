import { NextRequest, NextResponse } from "next/server";
import { officialBookingUrl } from "@/lib/caribbean";

export const dynamic = "force-dynamic";

export async function GET(request: NextRequest) {
  const bookingUrl = request.nextUrl.searchParams.get("bookingUrl");
  if (!bookingUrl || !officialBookingUrl(bookingUrl)) {
    return NextResponse.json({ error: "A valid official Caribbean showing URL is required." }, { status: 400 });
  }

  // Deliberately fail closed until Caribbean confirms an RD seat-map feed and
  // the permission to display its seat-level availability inside CinemaFlow.
  // Never substitute a sample layout or infer availability from a booking link.
  return NextResponse.json({
    provider: "caribbean-rd-seat-map",
    status: "unavailable",
    reason: "The Dominican Republic seat-map provider has not yet been verified for this showing.",
    updatedAt: null,
    seats: null,
    bookingUrl,
  }, {
    status: 503,
    headers: { "Cache-Control": "no-store" },
  });
}
