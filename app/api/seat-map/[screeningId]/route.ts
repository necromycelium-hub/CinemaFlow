import { NextResponse } from "next/server";
import { demoScreenings, makeDemoSeatMap } from "@/lib/demo-data";

type Context = { params: Promise<{ screeningId: string }> };

export async function GET(_request: Request, context: Context) {
  const { screeningId } = await context.params;
  const screening = demoScreenings.find((item) => item.id === screeningId);
  if (!screening) {
    return NextResponse.json({ error: "Screening not found in demo fixtures." }, { status: 404 });
  }

  return NextResponse.json({
    mode: "demo",
    disclaimer: "Seat states are simulated and do not represent operator inventory.",
    seatMap: makeDemoSeatMap(screeningId)
  }, { headers: { "Cache-Control": "no-store" } });
}
