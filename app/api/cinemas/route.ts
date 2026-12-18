import { NextResponse } from "next/server";
import { demoCinemas } from "@/lib/demo-data";

export async function GET() {
  return NextResponse.json({
    mode: "demo",
    disclaimer: "Sample cinema directory; not a verified live feed from the operator.",
    cinemas: demoCinemas
  }, { headers: { "Cache-Control": "public, s-maxage=300, stale-while-revalidate=600" } });
}
