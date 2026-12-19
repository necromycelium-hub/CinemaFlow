import { NextRequest, NextResponse } from "next/server";
import { officialBookingUrl } from "@/lib/caribbean";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

const HOST = "rd.caribbeancinemas.com";
const UA = "Mozilla/5.0 (compatible; CinemaFlow-CheckoutInspector/1.0)";

function safePage(raw: string) {
  const safe = officialBookingUrl(raw);
  if (!safe) return null;
  const url = new URL(safe);
  if (url.protocol !== "https:" || url.hostname !== HOST) return null;
  return url;
}

function mergeCookies(current: Map<string, string>, headers: Headers) {
  const extended = headers as Headers & { getSetCookie?: () => string[] };
  const values = extended.getSetCookie?.() ?? [headers.get("set-cookie") ?? ""];
  for (const value of values) {
    const pair = value.split(";")[0];
    const index = pair.indexOf("=");
    if (index > 0) current.set(pair.slice(0, index).trim(), pair.slice(index + 1).trim());
  }
}

function cookieHeader(cookies: Map<string, string>) {
  return [...cookies].map(([key, value]) => key + "=" + value).join("; ");
}

async function inspectPage(url: URL, referer: string | undefined, cookies: Map<string, string>) {
  const response = await fetch(url, {
    method: "GET",
    redirect: "follow",
    cache: "no-store",
    headers: {
      Accept: "text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8",
      "Accept-Language": "es-DO,es;q=0.9,en;q=0.8",
      "User-Agent": UA,
      ...(referer ? { Referer: referer } : {}),
      ...(cookies.size ? { Cookie: cookieHeader(cookies) } : {}),
    },
    signal: AbortSignal.timeout(15000),
  });
  mergeCookies(cookies, response.headers);
  const html = (await response.text()).slice(0, 2_500_000);
  const finalUrl = new URL(response.url || url.toString());
  const title = html.match(/<title[^>]*>([\\s\\S]*?)<\\/title>/i)?.[1]?.replace(/<[^>]+>/g, "").trim() ?? "";
  const scripts = [...html.matchAll(/<script\\b([^>]*)>([\\s\\S]*?)<\\/script>/gi)].map(match => ({
    src: match[1].match(/\\bsrc=["']([^"']+)["']/i)?.[1] ?? null,
    inline: match[2],
    type: match[1].match(/\\btype=["']([^"']+)["']/i)?.[1] ?? "classic",
  }));
  const links = [...html.matchAll(/<link\\b([^>]*rel=["']modulepreload["'][^>]*)>/gi)]
    .map(match => match[1].match(/\\bhref=["']([^"']+)["']/i)?.[1])
    .filter((value): value is string => Boolean(value));
  const forms = [...html.matchAll(/<form\\b([^>]*)>/gi)].map(match => ({
    action: match[1].match(/\\baction=["']([^"']*)["']/i)?.[1] ?? "",
    method: match[1].match(/\\bmethod=["']([^"']*)["']/i)?.[1] ?? "get",
  }));
  const inlineSignals = scripts.filter(script => !script.src && script.inline.trim()).flatMap((script, index) => {
    const source = script.inline.replace(/\\s+/g, " ");
    const pattern = /(?:fetch\\s*\\(|XMLHttpRequest|axios|graphql|operationName|ticketId|orderId|seatName|seatSelection|addGuestTicket|showingTicketOrderItems|setSeatSelection|order\\.save|payment|checkout|reservation)/gi;
    return [...source.matchAll(pattern)].slice(0, 30).map(match => source.slice(Math.max(0, (match.index ?? 0) - 150), Math.min(source.length, (match.index ?? 0) + 360)));
  }).slice(0, 60);
  const dataSignals = [...html.matchAll(/(?:__NEXT_DATA__|__APOLLO_STATE__|__INITIAL_STATE__|application\\/json|csrf|ticketId|orderId|showingId)/gi)]
    .slice(0, 40).map(match => html.slice(Math.max(0, (match.index ?? 0) - 100), Math.min(html.length, (match.index ?? 0) + 260)).replace(/\\s+/g, " "));
  return {
    requestedUrl: url.toString(),
    finalUrl: finalUrl.toString(),
    httpStatus: response.status,
    contentType: response.headers.get("content-type"),
    title,
    bytesInspected: html.length,
    redirected: url.pathname !== finalUrl.pathname,
    redirectedToHomepage: finalUrl.pathname === "/",
    scriptCount: scripts.length,
    scriptSources: scripts.map(script => script.src).filter(Boolean).slice(0, 50),
    modulePreloads: links.slice(0, 50),
    forms,
    inlineSignals,
    dataSignals,
    _assets: [...scripts.map(script => script.src), ...links].filter((value): value is string => Boolean(value)),
  };
}

export async function GET(request: NextRequest) {
  const raw = request.nextUrl.searchParams.get("url") || request.nextUrl.searchParams.get("bookingUrl") || "";
  const input = safePage(raw);
  if (!input) return NextResponse.json({ error: "Solo se inspeccionan URLs oficiales de Caribbean Cinemas RD." }, { status: 400 });

  const ticketId = request.nextUrl.searchParams.get("ticketId") || input.searchParams.get("ticketId") || "";
  if (ticketId && !/^\\d{1,20}$/.test(ticketId)) {
    return NextResponse.json({ error: "ticketId inválido." }, { status: 400 });
  }
  const cookies = new Map<string, string>();
  try {
    const cinemaSlug = input.pathname.split("/").filter(Boolean)[0] || "";
    const showingMatch = input.pathname.match(/^\\/([^/]+)\\/checkout\\/(?:showing|seats)\\/(?:[^/]+\\/)?(\\d+)\\/?$/);
    const showingId = showingMatch?.[1] === cinemaSlug ? showingMatch[2] : null;
    const isSeatPage = /\\/checkout\\/seats\\//.test(input.pathname);
    const seatUrl = isSeatPage ? input : showingId
      ? new URL(`/${cinemaSlug}/checkout/seats/${showingId}/`, input.origin)
      : null;
    const listingUrl = new URL(`/${cinemaSlug}/showtimes/`, input.origin);
    const listing = await inspectPage(listingUrl, undefined, cookies);
    const pages: Record<string, unknown>[] = [{ step: "listing-bootstrap", ...listing }];
    let referer = listing.finalUrl;

    if (seatUrl) {
      const seats = await inspectPage(seatUrl, referer, cookies);
      pages.push({ step: "seat-selection", ...seats });
      referer = seats.finalUrl;
    } else if (input.pathname.includes("/checkout/")) {
      const checkout = await inspectPage(input, referer, cookies);
      pages.push({ step: "provided-checkout-page", ...checkout });
      referer = checkout.finalUrl;
    }

    if (ticketId) {
      for (const [step, path] of [["items", "/checkout/items/"], ["payment", "/checkout/payment/"]] as const) {
        const url = new URL(path, input.origin);
        url.searchParams.set("ticketId", ticketId);
        const page = await inspectPage(url, referer, cookies);
        pages.push({ step, ...page });
        referer = page.finalUrl;
      }
    }

    const assetUrls = new Set<string>();
    for (const page of pages as Array<{ _assets?: string[] }>) {
      for (const asset of page._assets ?? []) {
        try {
          const url = new URL(asset, input.origin);
          if (url.protocol === "https:" && (url.hostname === HOST || url.hostname.endsWith(".caribbeancinemas.com"))) assetUrls.add(url.toString());
        } catch { /* ignore malformed asset references */ }
      }
    }
    const assets = await Promise.all([...assetUrls].slice(0, 45).map(async assetUrl => {
      try {
        const response = await fetch(assetUrl, {
          headers: { Accept: "application/javascript,text/javascript,*/*", "User-Agent": UA, ...(cookies.size ? { Cookie: cookieHeader(cookies) } : {}) },
          cache: "no-store",
          signal: AbortSignal.timeout(10000),
        });
        if (!response.ok) return { path: new URL(assetUrl).pathname, status: response.status, bytes: 0, findings: [] };
        const source = (await response.text()).slice(0, 8_000_000);
        const terms = /addGuestTicket|showingTicketOrderItems|setSeatSelection|clearSeatSelection|order\\.save|addOrUpdateOrder|ticketId|orderId|seatName|seatSelection|paymentConnector|checkout\\/items|checkout\\/payment|operationName|graphql/gi;
        const findings = [...source.matchAll(terms)].slice(0, 80).map(match => {
          const index = match.index ?? 0;
          return source.slice(Math.max(0, index - 300), Math.min(source.length, index + 700)).replace(/\\s+/g, " ").slice(0, 1000);
        });
        const operationNames = [...new Set([...source.matchAll(/operationName\\s*[:=]\\s*["']([^"']+)["']/g)].map(match => match[1]))].slice(0, 100);
        return { path: new URL(assetUrl).pathname, status: response.status, bytes: source.length, operationNames, findings };
      } catch {
        return { path: new URL(assetUrl).pathname, status: 0, bytes: 0, findings: [] };
      }
    }));
    for (const page of pages) delete (page as { _assets?: string[] })._assets;

    return NextResponse.json({
      provider: "caribbean-rd-checkout-inspector",
      status: "inspection_complete",
      origin: input.origin,
      cinemaSlug,
      showingId,
      ticketId: ticketId || null,
      sessionCookiesObserved: cookies.size,
      pages,
      assets,
      inspectedAt: new Date().toISOString(),
      limitation: "This is a server-side page and asset inspection using its own HTTP session. It does not capture browser-only XHR/fetch events or prove that a guest order is shared with the user's Caribbean browser session. No order or seat hold is created.",
    }, { headers: { "Cache-Control": "no-store" } });
  } catch (error) {
    return NextResponse.json({
      provider: "caribbean-rd-checkout-inspector",
      status: "inspection_failed",
      error: error instanceof Error ? error.message : "No se pudo inspeccionar el checkout.",
      sessionCookiesObserved: cookies.size,
    }, { status: 502, headers: { "Cache-Control": "no-store" } });
  }
}
