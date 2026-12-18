import { NextResponse } from "next/server";

export const dynamic = "force-dynamic";

export function GET() {
  return NextResponse.json({
    status: "ok",
    application: "CinemaFlow",
    environment: process.env.VERCEL_ENV ?? "development",
    bookingProvider: "demo-only",
    bookingsEnabled: false,
    timestamp: new Date().toISOString()
  }, { headers: { "Cache-Control": "no-store" } });
}
