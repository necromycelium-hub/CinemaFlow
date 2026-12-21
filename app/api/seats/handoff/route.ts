import { NextRequest, NextResponse } from "next/server";
import { CINEMAS, officialBookingUrl } from "@/lib/caribbean";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";
export const maxDuration = 60;

const GRAPHQL_URL = "https://rd.caribbeancinemas.com/graphql";

const CONFIG_QUERY = `
  mutation ($clientConfigInput: ClientConfigInput!) {
    addOrUpdateClientConfig(input: { clientConfigInput: $clientConfigInput }) {
      clientConfig {
        priceCards { id priceCardItems { ticketTypeId itemPackageId } }
        ticketTypes { id name archivedAt channels }
      }
    }
  }
`;

const SHOWING_QUERY = `
  query ($id: ID!) {
    showing(id: $id) { id priceCardId customPriceCardId overridePriceCard screenId }
  }
`;

const SEAT_CHART_QUERY = `
  query ($showingId: ID!, $orderId: ID) {
    seatChartForShowing(showingId: $showingId, orderId: $orderId) {
      id name seatCount seatChart seatChartOptions __typename
    }
  }
`;

function parseShowing(raw: string) {
  const safe = officialBookingUrl(raw);
  if (!safe) return null;
  const url = new URL(safe);
  if (url.hostname !== "rd.caribbeancinemas.com") return null;
  const match = url.pathname.match(/^\\/([^/]+)\\/checkout\\/(?:showing\\/[^/]+\\/|seats\\/)(\\d+)\\/?$/);
  if (!match) return null;
  const cinema = CINEMAS.find(item => item.id === match[1]);
  if (!cinema) return null;
  return { cinema, showingId: match[2], bookingUrl: safe };
}

function cookieJarHeader(jar: Map<string, string>) {
  return [...jar].map(([key, value]) => `${key}=${value}`).join("; ");
}

function mergeCookieJar(jar: Map<string, string>, headers: Headers) {
  const extended = headers as Headers & { getSetCookie?: () => string[] };
  const values = extended.getSetCookie?.() ?? [headers.get("set-cookie") ?? ""];
  for (const value of values) {
    const pair = value.split(";")[0];
    const index = pair.indexOf("=");
    if (index > 0) jar.set(pair.slice(0, index).trim(), pair.slice(index + 1).trim());
  }
}

async function graphQL(query: string, variables: Record<string, unknown>, headers: Record<string, string>, cookieJar?: Map<string, string>) {
  const response = await fetch(GRAPHQL_URL, {
    method: "POST",
    headers: {
      Accept: "application/json",
      "Content-Type": "application/json",
      ...headers,
      ...(cookieJar?.size ? { Cookie: cookieJarHeader(cookieJar) } : {}),
    },
    body: JSON.stringify({ query, variables }),
    cache: "no-store",
    signal: AbortSignal.timeout(15000),
  });
  if (cookieJar) mergeCookieJar(cookieJar, response.headers);
  const payload = await response.json().catch(() => null);
  if (!response.ok || !payload) throw new Error(`Caribbean respondió HTTP ${response.status}.`);
  if (payload.errors?.length) throw new Error(payload.errors.map((item: { message?: string }) => item.message || "Error GraphQL").join("; "));
  return payload.data;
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

export async function GET(request: NextRequest) {
  const bookingUrl = request.nextUrl.searchParams.get("bookingUrl") || "";
  const showing = parseShowing(bookingUrl);
  if (!showing) return NextResponse.json({ error: "La función no pertenece a una sucursal dominicana compatible." }, { status: 400 });
  const seatMapUrl = `https://rd.caribbeancinemas.com/${showing.cinema.id}/checkout/seats/${showing.showingId}/`;
  const headers = {
    Origin: "https://rd.caribbeancinemas.com",
    Referer: seatMapUrl,
    "User-Agent": "CinemaFlow/1.0 (+https://cinemaflow-senlie.vercel.app)",
    "site-id": showing.cinema.siteId,
    "circuit-id": showing.cinema.circuitId,
    "client-type": "consumer",
    "is-electron-mode": "false",
    "showing-id": showing.showingId,
  };
  try {
    const response = await fetch(GRAPHQL_URL, {
      method: "POST",
      headers: { Accept: "application/json", "Content-Type": "application/json", ...headers },
      body: JSON.stringify({ query: CONFIG_QUERY, variables: { clientConfigInput: { version: null, action: "validate" } } }),
      cache: "no-store",
      signal: AbortSignal.timeout(15000),
    });
    const payload = await response.json().catch(() => null);
    if (!response.ok || !payload?.data?.addOrUpdateClientConfig?.clientConfig) throw new Error("Caribbean no devolvió las tarifas de esta función.");
    const [showingData] = await Promise.all([
      graphQL(SHOWING_QUERY, { id: showing.showingId }, headers, new Map(Object.entries(Object.fromEntries((response.headers.get("set-cookie") || "").split(",").map((part: string) => { const pair = part.split(";")[0]; const i = pair.indexOf("="); return i > 0 ? [pair.slice(0, i).trim(), pair.slice(i + 1).trim()] : ["", ""]; }).filter(([k]) => k))))),
    ]);
    const officialShowing = showingData?.showing;
    const config = payload.data.addOrUpdateClientConfig.clientConfig;
    const priceCardId = officialShowing?.customPriceCardId || officialShowing?.priceCardId;
    const priceCard = (config.priceCards || []).find((card: { id: string }) => String(card.id) === String(priceCardId));
    if (!priceCard) throw new Error("No encontramos las tarifas vigentes para esta función.");
    const allowed = (priceCard.priceCardItems || []).filter((item: { itemPackageId?: string | null; ticketTypeId?: string | number | null }) => !item.itemPackageId && item.ticketTypeId).map((item: { ticketTypeId: string | number }) => String(item.ticketTypeId));
    const ticketTypes = (config.ticketTypes || []).filter((type: { id: string | number; name: string; archivedAt?: string | null }) => allowed.includes(String(type.id)) && !type.archivedAt).map((type: { id: string | number; name: string }) => ({ id: String(type.id), name: type.name }));
    return NextResponse.json({ ticketTypes }, { headers: { "Cache-Control": "no-store" } });
  } catch (error) {
    return NextResponse.json({ error: error instanceof Error ? error.message : "No se pudieron cargar las tarifas." }, { status: 502, headers: { "Cache-Control": "no-store" } });
  }
}

export async function POST(request: NextRequest) {
  const body = await request.json().catch(() => null) as { bookingUrl?: string; seatSelections?: unknown } | null;
  if (!body || typeof body.bookingUrl !== "string" || !Array.isArray(body.seatSelections)) {
    return NextResponse.json({ error: "Se necesita una función y una selección de asientos válida." }, { status: 400 });
  }
  const showing = parseShowing(body.bookingUrl);
  if (!showing) return NextResponse.json({ error: "La función no pertenece a una sucursal dominicana compatible." }, { status: 400 });\n  const showingId = showing.showingId;
  const rawSelections = body.seatSelections as unknown[];
  const validSelections = rawSelections.flatMap(value => {
    if (!value || typeof value !== "object") return [];
    const item = value as { seatId?: unknown; ticketTypeId?: unknown };
    if (typeof item.seatId !== "string" || !item.seatId.trim()) return [];
    if (typeof item.ticketTypeId !== "string" || !/^\\d+$/.test(item.ticketTypeId.trim())) return [];
    return [{ seatId: item.seatId.trim(), ticketTypeId: item.ticketTypeId.trim() }];
  });
  const seatIds = [...new Set(validSelections.map(item => item.seatId))];
  if (!seatIds.length || seatIds.length > 10 || validSelections.length !== rawSelections.length || validSelections.length !== seatIds.length) {
    return NextResponse.json({ error: "Selecciona entre 1 y 10 asientos únicos y asigna un tipo de entrada a cada uno." }, { status: 400 });
  }

  const seatMapUrl = `https://rd.caribbeancinemas.com/${showing.cinema.id}/checkout/seats/${showing.showingId}/`;
  const commonHeaders = {
    Origin: "https://rd.caribbeancinemas.com",
    Referer: seatMapUrl,
    "User-Agent": "CinemaFlow/1.0 (+https://cinemaflow-senlie.vercel.app)",
    "site-id": showing.cinema.siteId,
    "circuit-id": showing.cinema.circuitId,
    "client-type": "consumer",
    "is-electron-mode": "false",
    "showing-id": showing.showingId,
  };

  let stage = "session-bootstrap";
  try {
    console.info("[CinemaFlow handoff] starting", { showingId: showing.showingId, seatCount: validSelections.length });
    const bootstrapResponse = await fetch(GRAPHQL_URL, {
      method: "POST",
      headers: { Accept: "application/json", "Content-Type": "application/json", ...commonHeaders },
      body: JSON.stringify({ query: CONFIG_QUERY, variables: { clientConfigInput: { version: null, action: "validate" } } }),
      cache: "no-store",
      signal: AbortSignal.timeout(15000),
    });
    const cookieJar = new Map<string, string>();
    mergeCookieJar(cookieJar, bootstrapResponse.headers);
    const bootstrap = await bootstrapResponse.json().catch(() => null);
    if (!bootstrapResponse.ok || !cookieJar.size || !bootstrap?.data?.addOrUpdateClientConfig?.clientConfig) {
      throw new Error("Caribbean no pudo inicializar una sesión oficial de invitado para esta función.");
    }

    stage = "showing-and-seat-validation";
    const [showingData, chartData] = await Promise.all([
      graphQL(SHOWING_QUERY, { id: showing.showingId }, commonHeaders, cookieJar),
      graphQL(SEAT_CHART_QUERY, { showingId: showing.showingId, orderId: null }, commonHeaders, cookieJar),
    ]);
    const officialShowing = showingData?.showing;
    const chart = chartData?.seatChartForShowing;
    if (!officialShowing || !chart?.seatChart) throw new Error("Caribbean no devolvió los datos actuales de la función y sus asientos.");

    const sourceRows = typeof chart.seatChart === "string" ? JSON.parse(chart.seatChart) : chart.seatChart;
    if (!Array.isArray(sourceRows)) throw new Error("El mapa oficial tiene un formato que CinemaFlow no reconoce.");
    const seats = sourceRows.flat().filter((seat: unknown): seat is Record<string, unknown> => !!seat && typeof seat === "object");
    const chosen = seatIds.map(id => seats.find(seat => String(seat.id ?? "") === id));
    if (chosen.some(seat => !seat || statusOf(seat) !== "available" || !String(seat.name ?? "").trim())) {
      return NextResponse.json({ error: "Uno o más asientos dejaron de estar disponibles. Actualizamos el mapa; revisa tu selección." }, { status: 409 });
    }
    const seatNames = chosen.map(seat => String(seat!.name).trim());
    if (new Set(seatNames.map(name => name.toLocaleUpperCase("en-US"))).size !== seatNames.length) {
      throw new Error("Caribbean devolvió nombres de asiento duplicados; no crearemos una orden ambigua.");
    }
    const chosenSeats = new Map(seatIds.map((id, index) => [id, seatNames[index]]));

    const config = bootstrap.data.addOrUpdateClientConfig.clientConfig;
    const priceCardId = officialShowing.customPriceCardId || officialShowing.priceCardId;
    const priceCard = (config.priceCards || []).find((card: { id: string }) => String(card.id) === String(priceCardId));
    if (!priceCard) throw new Error("No encontramos la tarifa oficial de esta función.");
    const eligibleTypeIds = (priceCard.priceCardItems || [])
      .filter((item: { itemPackageId?: string | null; ticketTypeId?: string | number | null }) => !item.itemPackageId && item.ticketTypeId)
      .map((item: { ticketTypeId: string | number }) => String(item.ticketTypeId));
    const eligibleTypes = (config.ticketTypes || []).filter((type: { id: string | number; name: string; archivedAt?: string | null }) =>
      eligibleTypeIds.includes(String(type.id)) && !type.archivedAt
    );
    const ticketSelections = validSelections.map(item => {
      const selectedType = eligibleTypes.find((type: { id: string | number }) => String(type.id) === item.ticketTypeId);
      if (!selectedType) throw new Error("Uno de los tipos de entrada ya no está disponible para esta función.");
      return { seatName: chosenSeats.get(item.seatId)!, ticketTypeId: String(selectedType.id) };
    });

    console.warn("[CinemaFlow handoff] order creation paused pending browser-session continuity", {
      showingId: showing.showingId, seatCount: ticketSelections.length,
    });
    return NextResponse.json({
      status: "session_bridge_required",
      error: "La selección está validada, pero pausamos la reserva automática hasta conectar la sesión de Caribbean con tu navegador. No se creó otra orden.",
      showingId: showing.showingId,
      validatedSeats: ticketSelections.map(item => item.seatName),
    }, { status: 409, headers: { "Cache-Control": "no-store" } });
  } catch (error) {
    console.error("[CinemaFlow handoff] failed", { stage, showingId, message: error instanceof Error ? error.message : String(error) });
    return NextResponse.json({
      error: `${stage}: ${error instanceof Error ? error.message : "No se pudo validar la selección."}`,
    }, { status: 502, headers: { "Cache-Control": "no-store" } });
  }
}
