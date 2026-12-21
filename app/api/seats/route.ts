import { NextRequest, NextResponse } from "next/server";
import { CINEMAS, officialBookingUrl } from "@/lib/caribbean";

export const dynamic = "force-dynamic";

const GRAPHQL_URL = "https://rd.caribbeancinemas.com/graphql";
const CONFIG_QUERY = `
  mutation ($clientConfigInput: ClientConfigInput!) {
    addOrUpdateClientConfig(input: { clientConfigInput: $clientConfigInput }) {
      clientConfig { ticketTypes { id name archivedAt channels } }
    }
  }
`;
const SEAT_CHART_QUERY = `
  query ($showingId: ID!, $orderId: ID) {
    seatChartForShowing(showingId: $showingId, orderId: $orderId) {
      id
      name
      seatCount
      seatChart
      seatChartOptions
      __typename
    }
  }
`;

function parseShowingRoute(raw: string) {
  const safeUrl = officialBookingUrl(raw);
  if (!safeUrl) return null;
  const url = new URL(safeUrl);
  if (url.hostname !== "rd.caribbeancinemas.com") return null;
  const match = url.pathname.match(/^\/([^/]+)\/checkout\/showing\/([^/]+)\/(\d+)\/?$/);
  if (!match) return null;
  const cinema = CINEMAS.find(item => item.id === match[1]);\n  if (!cinema) return null;\n  return { cinema, cinemaSlug: match[1], movieSlug: match[2], showingId: match[3], bookingUrl: safeUrl };
}

function normalizeSeatStatus(seat: Record<string, unknown>) {
  const seatType = String(seat.seatType ?? "").toLowerCase();
  const availabilityType = String(seat.availabilityType ?? "").toLowerCase();
  if (seatType === "aisle" || availabilityType === "aisle") return "aisle" as const;
  if (seat.available === true) return "available" as const;
  if (["reserved", "broken", "house", "unavailable"].includes(availabilityType)) {
    return availabilityType as "reserved" | "broken" | "house" | "unavailable";
  }
  // Caribbean's live DOM marks regular seats with available=false as reserved/unavailable.
  if (seatType === "regular-seat" && seat.available === false) return "reserved" as const;
  return "unavailable" as const;
}

export async function GET(request: NextRequest) {
  const bookingUrl = request.nextUrl.searchParams.get("bookingUrl");
  if (!bookingUrl) {
    return NextResponse.json({ error: "A Caribbean showing URL is required." }, { status: 400 });
  }
  const showing = parseShowingRoute(bookingUrl);
  if (!showing) {
    return NextResponse.json({ error: "The official Dominican showing URL does not contain a recognized showing ID." }, { status: 400 });
  }

  const seatMapUrl = `https://rd.caribbeancinemas.com/${showing.cinemaSlug}/checkout/seats/${showing.showingId}/`;
  try {
    const commonHeaders = {
      Accept: "application/json",
      "Content-Type": "application/json",
      Origin: "https://rd.caribbeancinemas.com",
      Referer: seatMapUrl,
      "User-Agent": "CinemaFlow/1.0 (+https://cinemaflow-senlie.vercel.app)",
      "site-id": showing.cinema.siteId,
      "circuit-id": showing.cinema.circuitId,
      "client-type": "consumer",
      "is-electron-mode": "false",
      "showing-id": showing.showingId,
    };

    // Use the same official guest-session bootstrap as the ticket handoff.
    const bootstrapResponse = await fetch(GRAPHQL_URL, {
      method: "POST",
      headers: commonHeaders,
      body: JSON.stringify({
        query: CONFIG_QUERY,
        variables: { clientConfigInput: { version: null, action: "validate" } },
      }),
      cache: "no-store",
      signal: AbortSignal.timeout(12000),
    });
    const bootstrapPayload = await bootstrapResponse.json().catch(() => null);
    const setCookieHeaders = (bootstrapResponse.headers as Headers & { getSetCookie?: () => string[] }).getSetCookie?.()
      ?? [bootstrapResponse.headers.get("set-cookie") ?? ""];
    const cookie = setCookieHeaders.map(value => value.split(";")[0].trim()).filter(Boolean).join("; ");
    if (!bootstrapResponse.ok || !bootstrapPayload?.data?.addOrUpdateClientConfig?.clientConfig || !cookie) {
      throw new Error("Caribbean no pudo inicializar la sesión oficial para consultar los asientos.");
    }

    const response = await fetch(GRAPHQL_URL, {
      method: "POST",
      headers: { ...commonHeaders, Cookie: cookie },
      body: JSON.stringify({
        variables: { showingId: showing.showingId, orderId: null },
        query: SEAT_CHART_QUERY,
      }),
      cache: "no-store",
      signal: AbortSignal.timeout(12000),
    });
    if (!response.ok) {
      return NextResponse.json({
        provider: "caribbean-rd-graphql",
        status: "source_http_error",
        reason: `Caribbean's seat service returned HTTP ${response.status}.`,
        bookingUrl: showing.bookingUrl,
        seatMapUrl,
      }, { status: 502, headers: { "Cache-Control": "no-store" } });
    }

    const payload = await response.json();
    if (payload.errors?.length) {
      return NextResponse.json({
        provider: "caribbean-rd-graphql",
        status: "source_query_error",
        reason: payload.errors.map((error: { message?: string }) => error.message || "GraphQL query failed").join("; "),
        bookingUrl: showing.bookingUrl,
        seatMapUrl,
      }, { status: 502, headers: { "Cache-Control": "no-store" } });
    }

    const chart = payload.data?.seatChartForShowing;
    if (!chart?.seatChart) {
      return NextResponse.json({
        provider: "caribbean-rd-graphql",
        status: "seat_chart_missing",
        reason: "Caribbean did not return a seat chart for this showing.",
        bookingUrl: showing.bookingUrl,
        seatMapUrl,
      }, { status: 404, headers: { "Cache-Control": "no-store" } });
    }

    const sourceRows = typeof chart.seatChart === "string" ? JSON.parse(chart.seatChart) : chart.seatChart;
    if (!Array.isArray(sourceRows) || !sourceRows.every(Array.isArray)) {
      return NextResponse.json({
        provider: "caribbean-rd-graphql",
        status: "invalid_seat_chart",
        reason: "Caribbean returned an unsupported seat-chart structure.",
        bookingUrl: showing.bookingUrl,
        seatMapUrl,
      }, { status: 502, headers: { "Cache-Control": "no-store" } });
    }

    const seenSeatKeys = new Set<string>();
    let physicalRow = 0;
    const rows = sourceRows.map((sourceRow: Record<string, unknown>[], rowIndex: number) => {
      const seats = sourceRow.map((seat: Record<string, unknown>, seatIndex: number) => {
        const id = String(seat.id ?? `${rowIndex}-${seatIndex}`);
        const label = String(seat.name ?? "").trim();
        const kind = String(seat.seatType ?? "unknown").toLowerCase();
        const dedupeKey = kind === "aisle" ? `aisle:${id}` : `${kind}:${label.toUpperCase() || id}`;
        if (seenSeatKeys.has(dedupeKey)) return null;
        seenSeatKeys.add(dedupeKey);
        return { id, label, status: normalizeSeatStatus(seat), kind };
      }).filter((seat): seat is { id: string; label: string; status: ReturnType<typeof normalizeSeatStatus>; kind: string } => seat !== null);

      const hasPhysicalSeats = seats.some(seat => seat.kind !== "aisle" && seat.label);
      if (hasPhysicalSeats) physicalRow += 1;
      const firstNamedSeat = seats.find(seat => seat.kind !== "aisle" && /^[A-Z]+/i.test(seat.label));
      const rowLabel = firstNamedSeat?.label.match(/^([A-Z]+)/i)?.[1]?.toUpperCase() ?? "";
      return { label: rowLabel, distanceRow: hasPhysicalSeats ? physicalRow : null, seats };
    });
    const allSeats = rows.flatMap((row: { seats: { status: string }[] }) => row.seats);
    const availableSeats = allSeats.filter((seat: { status: string }) => seat.status === "available").length;
    const totalSeats = Number(chart.seatCount ?? allSeats.filter((seat: { status: string }) => seat.status !== "aisle").length);

    return NextResponse.json({
      provider: "caribbean-rd-graphql",
      status: "live",
      showingId: showing.showingId,
      chartId: String(chart.id ?? ""),
      chartName: String(chart.name ?? ""),
      totalSeats,
      availableSeats,
      rows,
      screenLabel: chart.name ? `${chart.name} · PANTALLA` : "PANTALLA",
      updatedAt: new Date().toISOString(),
      source: "Caribbean Cinemas · GraphQL",
      bookingUrl: showing.bookingUrl,
      seatMapUrl,
    }, { headers: { "Cache-Control": "no-store" } });
  } catch (error) {
    return NextResponse.json({
      provider: "caribbean-rd-graphql",
      status: "source_unreachable",
      reason: error instanceof Error ? error.message : "Could not read the official seat chart.",
      bookingUrl: showing.bookingUrl,
      seatMapUrl,
    }, { status: 502, headers: { "Cache-Control": "no-store" } });
  }
}
