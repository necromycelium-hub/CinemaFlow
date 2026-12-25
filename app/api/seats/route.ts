import { parseShowing } from "@/lib/caribbean";
import { getSnapshot, noStore, seatFailure, SeatError } from "@/lib/seats";

export const dynamic = "force-dynamic";

export async function GET(request: Request) {
  const params = new URL(request.url).searchParams;
  const showing = parseShowing(params.get("bookingUrl") ?? "");
  if (!showing) return seatFailure(new SeatError("Selecciona una función de Caribbean Cinemas RD.", 400));
  try {
    const snapshot = await getSnapshot(showing);
    const { status, availableSeats, totalSeats, chartName } = snapshot;
    return Response.json(params.has("summary") ? { status, availableSeats, totalSeats, chartName } : snapshot, { headers: noStore });
  } catch (error) { return seatFailure(error); }
}
