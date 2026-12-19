import { NextResponse } from "next/server";

export const dynamic = "force-dynamic";

export function GET() {
  return NextResponse.json({
    status: "ok",
    application: "CinemaFlow",
    environment: process.env.VERCEL_ENV ?? "development",
    catalogProvider: "caribbean-cinemas-public-site",
    externalApiKeyRequired: false,
    bookingProvider: "official-caribbean-handoff",
    bookingsEnabled: false,
    timestamp: new Date().toISOString(),
  }, { headers: { "Cache-Control": "no-store" } });
}
