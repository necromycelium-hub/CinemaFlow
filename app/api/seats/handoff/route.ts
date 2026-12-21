import { NextRequest, NextResponse } from "next/server";
import { randomInt } from "node:crypto";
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

const ORDER_MUTATION = `
  mutation ($orderInput: OrderInput!) {
    addOrUpdateOrder(input: { orderInput: $orderInput }) {
      order {
        id
        siteId
        state
        orderItems {
          id
          type
          ticket { id seatName ticketTypeId }
        }
      }
    }
  }
`;

function parseShowing(raw: string) {
  const safe = officialBookingUrl(raw);
  if (!safe) return null;
  const url = new URL(safe);
  if (url.hostname !== "rd.caribbeancinemas.com") return null;
  const match = url.pathname.match(/^\/([^/]+)\/checkout\/(?:showing\/[^/]+\/|seats\/)(\d+)\/?$/);
  if (!match) return null;
  const cinema = CINEMAS.find(item => item.id === match[1]);
  if (!cinema) return null;
  return { cinema, showingId: match[2], bookingUrl: safe };
}

function cookieHeader(response: Response) {
  const headers = response.headers as Headers & { getSetCookie?: () => string[] };
  const values = headers.getSetCookie?.() ?? [response.headers.get("set-cookie") ?? ""];
  return values.map(value => value.split(";")[0].trim()).filter(Boolean).join("; ");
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

function mergeCookieJar(jar: Map<string, string>, headers: Headers) {
  const extended = headers as Headers & { getSetCookie?: () => string[] };
  const values = extended.getSetCookie?.() ?? [headers.get("set-cookie") ?? ""];
  for (const value of values) {
    const pair = value.split(";")[0];
    const index = pair.indexOf("=");
    if (index > 0) jar.set(pair.slice(0, index).trim(), pair.slice(index + 1).trim());
  }
}

function cookieJarHeader(jar: Map<string, string>) {
  return [...jar].map(([key,value]) => `${key}=${value}`).join("; ");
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

function makeOrderInput(showingId: string, selections: { seatName: string; ticketTypeId: string }[]) {
  const sessionIdentifier = randomInt(10000000, 99999999);
  const orderItems = selections.map(({ seatName, ticketTypeId }, index) => {
    const itemLocalId = -(randomInt(100000, 900000) + index);
    const ticketLocalId = itemLocalId - 1;
    return {
      type: "ticket",
      refillSourceOrderItemId: null,
      description: null,
      details: "[]",
      ticket: {
        showingId: Number(showingId),
        tickets: [],
        userId: null,
        seatName,
        localId: ticketLocalId,
        sessionIdentifier,
        ticketTypeId: Number(ticketTypeId),
      },
      membershipInterval: null,
      pointsUsed: 0,
      pointsEarned: 0,
      pointsSpent: 0,
      discountUserId: null,
      manualDiscount: false,
      discountGroupKey: null,
      forceApplyDiscountId: null,
      skipVoucher: false,
      voucherId: null,
      voucherTypeSwapped: false,
      voucherUserId: null,
      taxable: false,
      splitPaymentDetails: JSON.stringify({ splitRatio: 0, payAmount: 0, paidAmount: 0 }),
      deliveryType: null,
      hasDueTime: null,
      dueTime: null,
      nameForOrder: null,
      pagerNumber: null,
      deliveryDetails: null,
      deliveryLocation: null,
      deliveryPositions: "[]",
      tableName: null,
      theaterSeatName: null,
      itemSourceLocationId: null,
      placedAt: null,
      paidAt: null,
      voidedAt: null,
      isCashOut: false,
      itemPackageId: null,
      itemPackageItemId: null,
      itemPackageItemDiscountAmountCents: 0,
      itemPackageDetails: JSON.stringify({ excludedItemPackageIds: [], packageGroupIdentifier: null }),
      localId: itemLocalId,
      sessionIdentifier,
      bookingFeeTypeId: null,
      discountId: null,
      promotionHighlightId: null,
      voucherTypeId: null,
    };
  });

  return {
    comments: null,
    userId: null,
    activityBookings: [],
    tabInformationConfirmed: false,
    signatureImage: null,
    stripePaymentAmountCents: 0,
    paymentConnectorAmountCents: 0,
    paymentConnectorTransactionOptions: "{}",
    startedViaQrCode: false,
    deliveryType: null,
    deliverReadyToServeItems: false,
    deliverFastPrepItems: false,
    hasDueTime: false,
    dueTime: null,
    deliveryEmailAddress: null,
    deliveryPhone: null,
    deliveryPhoneCountryCode: null,
    deliveryFirstName: null,
    deliveryLastName: null,
    identifyWithDeliveryInfo: false,
    nameForOrder: null,
    pagerNumber: null,
    deliveryDetails: null,
    deliveryLocation: null,
    deliveryPositions: "[]",
    deliveryOwnerPosition: null,
    tableName: null,
    numberOfGuests: null,
    sendSmsReceipt: false,
    action: null,
    printReceipt: false,
    emailReceipt: false,
    mergeTabOrderId: null,
    taxExempt: false,
    acknowledgedTermsOfService: false,
    phoneOrder: false,
    invoicedOrder: false,
    fiscalTransactionDetails: "{}",
    recaptchaToken: null,
    groupTicket: false,
    localId: -randomInt(100000, 900000),
    sessionIdentifier,
    orderItems,
  };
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
      graphQL(SHOWING_QUERY, { id: showing.showingId }, { ...headers, Cookie: cookieHeader(response) }),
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
  if (!showing) return NextResponse.json({ error: "La función no pertenece a una sucursal dominicana compatible." }, { status: 400 });
  const rawSelections = body.seatSelections as unknown[];
  const validSelections = rawSelections.flatMap(value => {
    if (!value || typeof value !== "object") return [];
    const item = value as { seatId?: unknown; ticketTypeId?: unknown };
    if (typeof item.seatId !== "string" || !item.seatId.trim()) return [];
    if (typeof item.ticketTypeId !== "string" || !/^\d+$/.test(item.ticketTypeId.trim())) return [];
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
    // This validation action initializes a fresh, official Caribbean guest session.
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
    const sessionHeaders = { ...commonHeaders };

    stage = "showing-and-seat-validation";
    const [showingData, chartData] = await Promise.all([
      graphQL(SHOWING_QUERY, { id: showing.showingId }, sessionHeaders, cookieJar),
      graphQL(SEAT_CHART_QUERY, { showingId: showing.showingId, orderId: null }, sessionHeaders, cookieJar),
    ]);
    const officialShowing = showingData?.showing;
    const chart = chartData?.seatChartForShowing;
    if (!officialShowing || !chart?.seatChart) throw new Error("Caribbean no devolvió los datos actuales de la función y sus asientos.");

    const sourceRows = typeof chart.seatChart === "string" ? JSON.parse(chart.seatChart) : chart.seatChart;
    if (!Array.isArray(sourceRows)) throw new Error("El mapa oficial tiene un formato que CinemaFlow no reconoce.");
    const seats = sourceRows.flat().filter((seat: unknown): seat is Record<string, unknown> => !!seat && typeof seat === "object");
    const chosen = seatIds.map(id => seats.find(seat => String(seat.id ?? "") === id));
    const unavailable = chosen.some(seat => !seat || statusOf(seat) !== "available" || !String(seat.name ?? "").trim());
    if (unavailable) {
      return NextResponse.json({ error: "Uno o más asientos dejaron de estar disponibles. Actualizamos el mapa; revisa tu selección." }, { status: 409 });
    }
    const seatNames = chosen.map(seat => String(seat!.name).trim());
    if (new Set(seatNames.map(name => name.toLocaleUpperCase("en-US"))).size !== seatNames.length) {
      throw new Error("Caribbean devolvió nombres de asiento duplicados; no crearemos una orden ambigua.");
    }
    const chosenSeats = new Map(seatIds.map((id,index)=>[id,seatNames[index]]));

    const config = bootstrap.data.addOrUpdateClientConfig.clientConfig;
    const priceCardId = officialShowing.customPriceCardId || officialShowing.priceCardId;
    const priceCard = (config.priceCards || []).find((card: { id: string }) => String(card.id) === String(priceCardId));
    if (!priceCard) throw new Error("No encontramos la tarifa oficial de esta función.");
    const ticketTypes = config.ticketTypes || [];
    const eligibleTypeIds = (priceCard.priceCardItems || [])
      .filter((item: { itemPackageId?: string | null; ticketTypeId?: string | number | null }) => !item.itemPackageId && item.ticketTypeId)
      .map((item: { ticketTypeId: string | number }) => String(item.ticketTypeId));
    const eligibleTypes = ticketTypes.filter((type: { id: string | number; name: string; archivedAt?: string | null }) =>
      eligibleTypeIds.includes(String(type.id)) && !type.archivedAt
    );
    const ticketType = eligibleTypes.find((type: { name: string }) => /^adulto$/i.test(type.name))
      || eligibleTypes.find((type: { name: string }) => /adult|general/i.test(type.name))
      || eligibleTypes[0];
    if (!ticketType) throw new Error("Esta función no tiene tipos de entrada disponibles.");
    const ticketSelections = validSelections.map(item => {
      const selectedType = eligibleTypes.find((type: { id: string | number }) => String(type.id) === item.ticketTypeId);
      if (!selectedType) throw new Error("Uno de los tipos de entrada ya no está disponible para esta función.");
      return { seatName: chosenSeats.get(item.seatId)!, ticketTypeId: String(selectedType.id) };
    });

    // SAFETY PAUSE: the server-created guest session is not yet proven to be
    // the same session used by the customer's browser checkout. Creating an
    // order here reserves seats without guaranteeing the browser can continue.
    // Keep validation live, but do not create more orphaned reservations.
    console.warn("[CinemaFlow handoff] order creation paused pending browser-session continuity", {
      showingId: showing.showingId, seatCount: ticketSelections.length,
    });
    return NextResponse.json({
      status: "session_bridge_required",
      error: "La selección está validada, pero pausamos la reserva automática hasta conectar la sesión de Caribbean con tu navegador. No se creó otra orden.",
      showingId: showing.showingId,
      validatedSeats: ticketSelections.map(item => item.seatName),
    }, { status: 409, headers: { "Cache-Control": "no-store" } });

    stage = "create-order";
    console.info("[CinemaFlow handoff] validated seats and ticket types", { showingId: showing.showingId, seatCount: ticketSelections.length });
    // The mutation is intentionally executed only from this explicit user POST.
    // No payment method, payment amount, or payment transaction is submitted.
    const orderInput = makeOrderInput(showing.showingId, ticketSelections);
    const orderData = await graphQL(ORDER_MUTATION, { orderInput }, sessionHeaders, cookieJar);
    console.info("[CinemaFlow handoff] order mutation returned", { showingId: showing.showingId });
    const order = orderData?.addOrUpdateOrder?.order;
    const orderItems = Array.isArray(order?.orderItems) ? order.orderItems : [];
    // Caribbean may append a non-ticket order item (for example a booking fee).
    // Validate the ticket items independently instead of requiring the whole
    // order to contain tickets only.
    const ticketOrderItems = orderItems.filter((item: { type?: string }) => String(item.type || "").toLowerCase() === "ticket");
    const createdTickets: { id: string; seatName: string; ticketTypeId: string }[] = ticketOrderItems
      .filter((item: { ticket?: { id?: string | number } }) => item.ticket?.id)
      .map((item: { ticket: { id: string | number; seatName?: string; ticketTypeId?: string | number } }) => ({
        id: String(item.ticket.id),
        seatName: String(item.ticket.seatName || "").trim(),
        ticketTypeId: String(item.ticket.ticketTypeId ?? ""),
      }));
    const expectedTickets = ticketSelections.map(ticket => `${ticket.seatName}::${ticket.ticketTypeId}`).sort();
    const returnedTickets = createdTickets.map(ticket => `${ticket.seatName}::${ticket.ticketTypeId}`).sort();
    const uniqueTicketIds = new Set(createdTickets.map(ticket => ticket.id));
    const validation = {
      hasOrderId: Boolean(order?.id),
      siteMatches: String(order?.siteId ?? "") === String(showing.cinema.siteId),
      expectedItemCount: ticketSelections.length,
      actualItemCount: orderItems.length,
      ticketOrderItemCount: ticketOrderItems.length,
      ticketCount: createdTickets.length,
      uniqueTicketIds: uniqueTicketIds.size,
      expectedTickets,
      returnedTickets,
    };
    if (
      !order?.id ||
      String(order.siteId) !== String(showing.cinema.siteId) ||
      ticketOrderItems.length !== ticketSelections.length ||
      createdTickets.length !== ticketSelections.length ||
      uniqueTicketIds.size !== createdTickets.length ||
      expectedTickets.some((ticket,index) => ticket !== returnedTickets[index])
    ) {
      console.error("[CinemaFlow handoff] order validation mismatch", { showingId: showing.showingId, orderId: order?.id ? String(order.id) : null, ...validation });
      throw new Error("La orden de Caribbean no coincide con la selección. Diagnóstico: " + JSON.stringify(validation) + ". No abrimos el checkout para evitar una compra incompleta.");
    }

    // Return to Caribbean's official seat/ticket step first. The browser must
    // render the selected boletas before the optional concessions step.
    // The /checkout/items/ URL is exposed separately and is never opened automatically.
    const checkoutUrl = new URL(`/${showing.cinema.id}/checkout/seats/${showing.showingId}/`, "https://rd.caribbeancinemas.com");
    checkoutUrl.searchParams.set("ticketId", createdTickets[0].id);
    const snacksUrl = new URL(`/${showing.cinema.id}/checkout/items/`, "https://rd.caribbeancinemas.com");
    snacksUrl.searchParams.set("ticketId", createdTickets[0].id);
    return NextResponse.json({
      status: "created",
      orderId: String(order.id),
      ticketId: createdTickets[0].id,
      tickets: createdTickets,
      checkoutUrl: checkoutUrl.toString(),
      ticketReviewUrl: checkoutUrl.toString(),
      snacksUrl: snacksUrl.toString(),
      paymentUrl: null,
      message: "Caribbean confirmó los tickets. Abriendo primero el paso oficial de asientos/boletas; los snacks quedan como paso posterior y opcional.",
    }, { headers: { "Cache-Control": "no-store" } });
  } catch (error) {
    console.error("[CinemaFlow handoff] failed", { stage, showingId: showing.showingId, message: error instanceof Error ? error.message : String(error) });
    return NextResponse.json({
      error: `${stage}: ${error instanceof Error ? error.message : "No se pudo transferir la selección a Caribbean."}`,
    }, { status: 502, headers: { "Cache-Control": "no-store" } });
  }
}
