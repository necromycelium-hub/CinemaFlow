import { parseShowing } from "@/lib/caribbean";
import { getSnapshot, noStore, parseSelection, reconcile, SeatError, seatFailure } from "@/lib/seats";

export const dynamic = "force-dynamic";

export async function POST(request: Request) {
  const body = await request.json().catch(() => null);
  const showing = typeof body?.bookingUrl === "string" && parseShowing(body.bookingUrl);
  if (!showing || !parseSelection(body.seats) || typeof body.chartId !== "string" || !body.chartId) {
    return seatFailure(new SeatError("Elige de 1 a 10 asientos distintos en una misma función.", 400));
  }
  try {
    // Recheck the official schedule and chart. This request never creates an order.
    const snapshot = await getSnapshot(showing, true);
    const seats = snapshot.chartId === body.chartId ? reconcile(snapshot.rows, body.seats) : [];
    if (seats.length !== body.seats.length) {
      return Response.json({
        error: "La sala cambió. Revisa los asientos que siguen libres antes de continuar.",
        snapshot, seats,
      }, { status: 409, headers: noStore });
    }
    return Response.json({
      status: "validated", selectionTransferred: false, showingId: snapshot.showingId,
      checkoutUrl: snapshot.seatMapUrl, selectedSeats: seats.map(s => s.label),
      expiresAt: Math.min(Date.now() + 120000, snapshot.startsAt),
    }, { headers: noStore });
  } catch (error) { return seatFailure(error); }
}
