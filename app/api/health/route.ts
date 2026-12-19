import { NextResponse } from "next/server";

export const dynamic = "force-dynamic";

export function GET() {
  const catalogConfigured = Boolean(process.env.AMODB_KEY);
  return NextResponse.json({
    status: "ok",
    application: "CinemaFlow",
    environment: process.env.VERCEL_ENV ?? "development",
    catalogProvider: "amodb",
    catalogConfigured,
    bookingProvider: "official-caribbean-handoff",
    bookingsEnabled: false,
    timestamp: new Date().toISOString(),
  }, { headers: { "Cache-Control": "no-store" } });
}
