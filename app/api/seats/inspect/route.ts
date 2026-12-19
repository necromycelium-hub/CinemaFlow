import { NextRequest, NextResponse } from "next/server";
import { findCinema, officialBookingUrl } from "@/lib/caribbean";

export const dynamic = "force-dynamic";

function sameOriginUrl(raw: string, base: URL) {
  try {
    const url = new URL(raw, base);
    return url.origin === base.origin ? url : null;
  } catch {
    return null;
  }
}

function unique<T>(items: T[]) {
  return [...new Set(items)];
}

function readCookies(headers: Headers) {
  const extended = headers as Headers & { getSetCookie?: () => string[] };
  const values = extended.getSetCookie?.() ?? [headers.get("set-cookie") ?? ""];
  return unique(values.flatMap(value => value.split(/,(?=[^;]+=)/)).map(value => value.split(";")[0].trim()).filter(Boolean)).join("; ");
}

async function fetchPage(url: URL, referer?: string, cookie?: string) {
  const response = await fetch(url, {
    headers: {
      Accept: "text/html,application/xhtml+xml",
      "Accept-Language": "es-DO,es;q=0.9,en;q=0.8",
      "User-Agent": "CinemaFlow-Integration-Prototype/0.2 (+https://cinemaflow-senlie.vercel.app)",
      ...(referer ? { Referer: referer } : {}),
      ...(cookie ? { Cookie: cookie } : {}),
    },
    cache: "no-store",
    redirect: "follow",
    signal: AbortSignal.timeout(12000),
  });
  const html = (await response.text()).slice(0, 2_000_000);
  const finalUrl = new URL(response.url || url.toString());
  return { response, html, finalUrl, cookies: readCookies(response.headers) };
}

function pageSummary(label: string, requested: URL, page: Awaited<ReturnType<typeof fetchPage>>) {
  const title = page.html.match(/<title[^>]*>([\s\S]*?)<\/title>/i)?.[1]?.replace(/<[^>]+>/g, "").trim() ?? null;
  return {
    label,
    requestedPath: requested.pathname,
    httpStatus: page.response.status,
    contentType: page.response.headers.get("content-type"),
    finalPath: page.finalUrl.pathname,
    title,
    bytesInspected: page.html.length,
    redirected: requested.pathname !== page.finalUrl.pathname,
    looksLikeHomepage: page.finalUrl.pathname === "/" || /caribbean cinemas\s*[-|]/i.test(title ?? ""),
  };
}

export async function GET(request: NextRequest) {
  const raw = request.nextUrl.searchParams.get("bookingUrl");
  if (!raw) return NextResponse.json({ error: "bookingUrl is required" }, { status: 400 });

  const safe = officialBookingUrl(raw);
  if (!safe) return NextResponse.json({ error: "Only official Caribbean Cinemas URLs are accepted." }, { status: 400 });

  const sourceUrl = new URL(safe);
  if (sourceUrl.hostname !== "rd.caribbeancinemas.com") {
    return NextResponse.json({ error: "The discovery probe is restricted to the Dominican Republic site." }, { status: 400 });
  }

  try {
    const cinemaSlug = sourceUrl.pathname.split("/").filter(Boolean)[0];
    const cinema = findCinema(cinemaSlug);
    const listingPath = cinema?.showtimesUrl ?? `${cinemaSlug}/showtimes/`;
    const listingUrl = new URL(listingPath, sourceUrl.origin);
    const listing = await fetchPage(listingUrl);
    const cookieHeader = listing.cookies;

    const isShowing = sourceUrl.pathname.includes("/checkout/showing/");
    const isSeatPage = sourceUrl.pathname.includes("/checkout/seats/");
    const showing = isShowing
      ? await fetchPage(sourceUrl, listing.finalUrl.toString(), cookieHeader)
      : listing;
    const showingMatch = sourceUrl.pathname.match(/^\/([^/]+)\/checkout\/showing\/([^/]+)\/(\d+)\/?$/);
    const seatCandidateUrl = showingMatch
      ? new URL(`/${showingMatch[1]}/checkout/seats/${showingMatch[3]}/`, sourceUrl.origin)
      : null;
    const seatCandidate = seatCandidateUrl
      ? await fetchPage(seatCandidateUrl, listing.finalUrl.toString(), cookieHeader)
      : null;
    const directSeatPage = isSeatPage
      ? await fetchPage(sourceUrl, listing.finalUrl.toString(), cookieHeader)
      : null;
    const seatProbe = directSeatPage ?? seatCandidate ?? showing;

    if (listing.finalUrl.hostname !== "rd.caribbeancinemas.com" || showing.finalUrl.hostname !== "rd.caribbeancinemas.com" || (seatCandidate && seatCandidate.finalUrl.hostname !== "rd.caribbeancinemas.com") || (directSeatPage && directSeatPage.finalUrl.hostname !== "rd.caribbeancinemas.com")) {
      return NextResponse.json({ error: "The source redirected outside the Dominican Republic site." }, { status: 502 });
    }

    // Inspect both the schedule and the showing response. Some providers load the
    // seat client on the listing page even when a direct showing URL redirects.
    const pages = [
      { label: "listing", url: listing.finalUrl, html: listing.html },
      ...(isShowing ? [{ label: "showing", url: showing.finalUrl, html: showing.html }] : []),
      ...(seatCandidate ? [{ label: "seat-candidate", url: seatCandidate.finalUrl, html: seatCandidate.html }] : []),
      ...(directSeatPage ? [{ label: "seat-page", url: directSeatPage.finalUrl, html: directSeatPage.html }] : []),
    ];
    const scriptEntries = pages.flatMap(page => {
      const tags = [...page.html.matchAll(/<script\b([^>]*)>([\s\S]*?)<\/script>/gi)];
      return tags.map(match => ({
        page: page.label,
        attributes: match[1],
        inline: match[2],
        src: match[1].match(/\bsrc=["']([^"']+)["']/i)?.[1] ?? null,
      }));
    });

    const resolveScriptUrl = (entry: typeof scriptEntries[number]) => {
      if (!entry.src) return null;
      const pageUrl = entry.page === "listing" ? listing.finalUrl : entry.page === "seat-candidate" && seatCandidate ? seatCandidate.finalUrl : entry.page === "seat-page" && directSeatPage ? directSeatPage.finalUrl : showing.finalUrl;
      try {
        const url = new URL(entry.src, pageUrl);
        // Public first-party Caribbean assets may live on a dedicated CDN subdomain.
        return url.protocol === "https:" && (url.hostname === "caribbeancinemas.com" || url.hostname.endsWith(".caribbeancinemas.com")) ? url.toString() : null;
      } catch { return null; }
    };
    const moduleAssets = pages.flatMap(page => [...page.html.matchAll(/<link\b([^>]*rel=["']modulepreload["'][^>]*)>/gi)].map(match => {
      const href = match[1].match(/\bhref=["']([^"']+)["']/i)?.[1];
      if (!href) return null;
      const url = sameOriginUrl(href, page.url);
      return url && url.protocol === "https:" ? url.toString() : null;
    }).filter((value): value is string => Boolean(value)));
    const scriptUrls = unique([...scriptEntries.map(resolveScriptUrl).filter((value): value is string => Boolean(value)), ...moduleAssets, new URL("/js/vendor.e18fd9ea.js", sourceUrl.origin).toString()]).slice(0, 60);
    const scriptSources = unique(scriptEntries.map(entry => entry.src).filter((value): value is string => Boolean(value))).slice(0, 40);
    const scriptHostnames = unique(scriptEntries.flatMap(entry => {
      if (!entry.src) return [];
      const pageUrl = entry.page === "listing" ? listing.finalUrl : entry.page === "seat-candidate" && seatCandidate ? seatCandidate.finalUrl : entry.page === "seat-page" && directSeatPage ? directSeatPage.finalUrl : showing.finalUrl;
      try { return [new URL(entry.src, pageUrl).hostname]; } catch { return []; }
    })).slice(0, 20);

    const formActions = unique(pages.flatMap(page =>
      [...page.html.matchAll(/<form\b[^>]*action=["']([^"']*)["'][^>]*>/gi)]
        .map(match => sameOriginUrl(match[1] || page.url.pathname, page.url)?.pathname)
        .filter((value): value is string => Boolean(value))
    ));
    const relevantLinks = unique(pages.flatMap(page =>
      [...page.html.matchAll(/<a\b[^>]*href=["']([^"']+)["'][^>]*>/gi)]
        .map(match => sameOriginUrl(match[1], page.url)?.pathname)
        .filter((value): value is string => Boolean(value) && /seat|showing|checkout|ticket|map/i.test(value as string))
    )).slice(0, 60);
    const htmlSignals = unique(pages.flatMap(page =>
      [...page.html.matchAll(/(?:seatMap|seatmap|showingId|showing_id|graphql|api\/|availability|reservation|seat|asiento)[^<]{0,120}/gi)]
        .map(match => `${page.label}: ${match[0].slice(0, 110)}`)
    )).slice(0, 60);

    // Inspect inline application scripts for endpoint and network-request hints.
    const inlineScriptFindings = unique(scriptEntries
      .filter(entry => !entry.src && entry.inline.trim())
      .flatMap((entry, index) => {
        const source = entry.inline.replace(/\s+/g, " ");
        const patterns = [
          /(?:fetch|axios[.](?:get|post|put|request)|XMLHttpRequest|admin-ajax|[.]ajax|graphql)[^;]{0,220}/gi,
          /(?:ajax_url|rest_url|api_url|endpoint|baseURL|baseUrl|seatMap|seatmap|seat[_-]?status|showingId|showing_id|availability|reservation)[^,;]{0,180}/gi,
          /(?:wp-admin|admin-ajax[.]php|wp-json|api|ajax)[^\s"']{0,160}/gi,
        ];
        return patterns.flatMap(pattern => [...source.matchAll(pattern)].map(match => entry.page + " [inline " + (index + 1) + "]: " + match[0].slice(0, 220)));
      })).slice(0, 100);
    const inlineScriptInventory = scriptEntries
      .filter(entry => !entry.src && entry.inline.trim())
      .slice(0, 20)
      .map((entry, index) => {
        const source = entry.inline.replace(/\s+/g, " ").trim();
        const terms = /graphql|seat|showing|checkout|availability|reservation|fetch\(|XMLHttpRequest|application\/json|__NEXT_DATA__|apollo|csrf/gi;
        const matches = unique([...source.matchAll(terms)].map(match => {
          const start = Math.max(0, (match.index ?? 0) - 180);
          return source.slice(start, Math.min(source.length, (match.index ?? 0) + 360));
        })).slice(0, 12);
        return { page: entry.page, index: index + 1, bytes: entry.inline.length, type: entry.attributes.match(/\btype=["']([^"']+)["']/i)?.[1] ?? "classic", matches };
      });
    const assetResults = await Promise.all(scriptUrls.map(async assetUrl => {
      try {
        const asset = await fetch(assetUrl, {
          headers: { Accept: "application/javascript,text/javascript,*/*", "User-Agent": "CinemaFlow-Integration-Prototype/0.2" },
          cache: "no-store",
          signal: AbortSignal.timeout(8000),
        });
        if (!asset.ok) return { path: new URL(assetUrl).pathname, status: asset.status, bytes: 0, endpoints: [], signals: [] };
        const fullSource = await asset.text();
        const source = fullSource.slice(0, 8_000_000);
        const operationTerms = /seatChartForShowing|selectSeat|selectedSeats|seatSelection|toggleSeat|addSeat|removeSeat|createOrder|updateOrder|reserveSeat|holdSeat|seatHold|cartLinesAdd|cartCreate|addToCart|lineItems|ticket|reservation|booking|checkout|showingId|orderId/gi;
        const operationFindings = unique([...source.matchAll(operationTerms)].map(match => {
          const start = Math.max(0, (match.index ?? 0) - 260);
          return source.slice(start, Math.min(source.length, (match.index ?? 0) + 520)).replace(/\s+/g, " ").slice(0, 780);
        })).slice(0, 24);
        const graphqlOperations = unique([...source.matchAll(/\b(?:query|mutation|subscription)\s+([A-Za-z_][A-Za-z0-9_]*)/g)]
          .map(match => match[0].slice(0, 180))).slice(0, 240);
        const operationNameValues = unique([...source.matchAll(/operationName\s*[:=]\s*["']([^"']+)["']/g)]
          .map(match => match[1])).slice(0, 160);
        const seatRelatedFindings = unique([...source.matchAll(/(?:seatChartForShowing|selectSeat|selectedSeats|seatSelection|toggleSeat|addSeat|removeSeat|reserveSeat|holdSeat|seatHold|cartLinesAdd|cartCreate|addToCart|lineItems|ticket|reservation|booking|seatId|seat_id|seatIds|showingId|orderId)/gi)].map(match => {
          const start = Math.max(0, (match.index ?? 0) - 420);
          return source.slice(start, Math.min(source.length, (match.index ?? 0) + 900)).replace(/\s+/g, " ").slice(0, 1320);
        })).slice(0, 80);
        const endpoints = unique([...source.matchAll(/["'`]((?:https?:)?\/\/[^"'\`\s]+|\/?[A-Za-z0-9_./?=&-]*(?:api|ajax|seat|showing|ticket|reservation|availability|graphql)[A-Za-z0-9_./?=&-]*)["'`]/gi)]
          .map(match => sameOriginUrl(match[1], showing.finalUrl)?.pathname ?? null)
          .filter((value): value is string => Boolean(value))).slice(0, 60);
        const signals = unique([...source.matchAll(/(?:seatMap|seatmap|seat[_-]?status|showingId|showing_id|availability|reservation|graphql|ajax)[^\n]{0,120}/gi)]
          .map(match => match[0].slice(0, 120))).slice(0, 35);
        return { path: new URL(assetUrl).pathname, status: asset.status, bytes: source.length, truncated: fullSource.length > source.length, endpoints, signals, operationFindings, graphqlOperations, operationNameValues, seatRelatedFindings };
      } catch {
        return { path: new URL(assetUrl).pathname, status: 0, bytes: 0, endpoints: [], signals: [] };
      }
    }));

    return NextResponse.json({
      provider: "caribbean-rd-discovery",
      status: seatProbe.response.ok ? "source_reached" : "source_http_error",
      seatProbe: pageSummary("seat-probe", seatProbe.finalUrl, seatProbe),
      listing: pageSummary("listing", listingUrl, listing),
      showing: isShowing ? pageSummary("showing", sourceUrl, showing) : null,
      showingRedirectedToHomepage: isShowing && showing.finalUrl.pathname === "/",
      seatCandidate: seatCandidateUrl && seatCandidate ? pageSummary("seat-candidate", seatCandidateUrl, seatCandidate) : null,
      directSeatPage: directSeatPage ? pageSummary("seat-page", sourceUrl, directSeatPage) : null,
      sessionCookieEstablished: Boolean(cookieHeader),
      scriptTagCount: scriptEntries.length,
      scriptSourceCount: scriptSources.length,
      scriptSources,
      moduleAssetCount: moduleAssets.length,
      moduleAssets: moduleAssets.map(value => new URL(value).pathname).slice(0, 60),
      scriptHostnames,
      inlineScriptCount: scriptEntries.filter(entry => !entry.src && entry.inline.trim()).length,
      scriptsInspected: assetResults.length,
      formActions,
      relevantLinks,
      htmlSignals,
      inlineScriptFindings,
      inlineScriptInventory,
      scriptFindings: assetResults,
      inspectedAt: new Date().toISOString(),
      note: "Protocol discovery only. First-party Caribbean JavaScript assets are inspected, including approved CDN subdomains; third-party trackers are listed by host but not fetched. No seat availability is inferred.",
    }, { status: seatProbe.response.ok ? 200 : 502, headers: { "Cache-Control": "no-store" } });
  } catch (error) {
    return NextResponse.json({
      provider: "caribbean-rd-discovery",
      status: "source_unreachable",
      error: error instanceof Error ? error.message : "Unknown source error",
      note: "No sample map or availability was substituted.",
    }, { status: 502, headers: { "Cache-Control": "no-store" } });
  }
}
