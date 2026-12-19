import { NextRequest, NextResponse } from "next/server";
import { CINEMAS, officialBookingUrl } from "@/lib/caribbean";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

const GRAPHQL_URL = "https://rd.caribbeancinemas.com/graphql";
const SEAT_CHART_QUERY = `
  query ($showingId: ID!, $orderId: ID) {
    seatChartForShowing(showingId: $showingId, orderId: $orderId) {
      seatChart
    }
  }
`;

function parseShowing(raw: string) {
  const safe = officialBookingUrl(raw);
  if (!safe) return null;
  const url = new URL(safe);
  if (url.hostname !== "rd.caribbeancinemas.com") return null;
  const match = url.pathname.match(/^\\/([^/]+)\\/checkout\\/showing\\/[^/]+\\/(\\d+)\\/?$/);
  if (!match) return null;
  const cinema = CINEMAS.find(item => item.id === match[1]);
  if (!cinema) return null;
  return { cinema, showingId: match[2] };
}

function statusOf(seat: Record<string, unknown>) {
  const seatType = String(seat.seatType ?? "").toLowerCase();
  const availabilityType = String(seat.availabilityType ?? "").toLowerCase();
  if (seatType === "aisle" || availabilityType === "aisle") return "aisle";
  if (seat.available === true) return "available";
  if (["reserved", "broken", "house", "unavailable"].includes(availabilityType)) return availabilityType;
  if (seatType === "regular-seat" && seat.available === false) return "reserved";
  return "unavailable";
}

export async function POST(request: NextRequest) {
  const body = await request.json().catch(() => null) as { bookingUrl?: unknown; seatIds?: unknown } | null;
  if (!body || typeof body.bookingUrl !== "string" || !Array.isArray(body.seatIds)) {
    return NextResponse.json({ error: "Se necesita una función y una selección de asientos válida." }, { status: 400 });
  }
  const showing = parseShowing(body.bookingUrl);
  if (!showing) return NextResponse.json({ error: "La función no pertenece a una sucursal dominicana compatible." }, { status: 400 });
  const seatIds = body.seatIds;
  if (!seatIds.length || seatIds.length > 10 || seatIds.some(id => typeof id !== "string" || !id.trim()) || new Set(seatIds).size !== seatIds.length) {
    return NextResponse.json({ error: "Selecciona entre 1 y 10 asientos únicos." }, { status: 400 });
  }

  const seatMapUrl = `https://rd.caribbeancinemas.com/${showing.cinema.id}/checkout/seats/${showing.showingId}/`;
  const headers = {
    Accept: "application/json",
    "Content-Type": "application/json",
    Origin: "https://rd.caribbeancinemas.com",
    Referer: seatMapUrl,
    "User-Agent": "Mozilla/5.0 CinemaFlow",
    "site-id": showing.cinema.siteId,
    "circuit-id": showing.cinema.circuitId,
    "client-type": "consumer",
    "is-electron-mode": "false",
    "showing-id": showing.showingId,
  };

  try {
    const response = await fetch(GRAPHQL_URL, {
      method: "POST",
      headers,
      body: JSON.stringify({ query: SEAT_CHART_QUERY, variables: { showingId: showing.showingId, orderId: null } }),
      cache: "no-store",
      signal: AbortSignal.timeout(15000),
    });
    const payload = await response.json().catch(() => null);
    if (!response.ok || !payload) throw new Error(`Caribbean respondió HTTP ${response.status}.`);
    if (payload.errors?.length) throw new Error(payload.errors.map((item: { message?: string }) => item.message || "Error GraphQL").join("; "));
    const rawChart = payload.data?.seatChartForShowing?.seatChart;
    if (!rawChart) throw new Error("Caribbean no devolvió el mapa actual de la función.");
    const rows = typeof rawChart === "string" ? JSON.parse(rawChart) : rawChart;
    if (!Array.isArray(rows)) throw new Error("El mapa oficial tiene un formato no reconocido.");
    const seats = rows.flat().filter((seat: unknown): seat is Record<string, unknown> => !!seat && typeof seat === "object");
    const chosen = seatIds.map(id => seats.find(seat => String(seat.id ?? "") === String(id)));
    if (chosen.some(seat => !seat || statusOf(seat) !== "available")) {
      return NextResponse.json({ error: "Uno o más asientos ya no están disponibles. Actualiza el mapa antes de continuar." }, { status: 409 });
    }

    // No order, ticket, reservation, ticket type, or payment mutation is made here.
    // Caribbean's browser session is isolated from this server request, so we
    // deliberately do not pretend that selected seats have been transferred.
    return NextResponse.json({
      status: "validated",
      selectedSeats: chosen.map(seat => String(seat?.name ?? "")),
      checkoutUrl: seatMapUrl,
      selectionTransferred: false,
      message: "Disponibilidad verificada. Abriendo Caribbean Cinemas para que selecciones y confirmes allí los mismos asientos; todavía no existe una transferencia de selección entre sesiones.",
    }, { headers: { "Cache-Control": "no-store" } });
  } catch (error) {
    return NextResponse.json({
      error: error instanceof Error ? error.message : "No se pudo validar la selección con Caribbean.",
    }, { status: 502, headers: { "Cache-Control": "no-store" } });
  }
}
