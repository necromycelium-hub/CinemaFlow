import { NextRequest, NextResponse } from "next/server";
import { officialBookingUrl } from "@/lib/caribbean";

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

async function fetchHtml(url: URL, referer?: string, cookie?: string) {
  return fetch(url, {
    headers: {
      Accept: "text/html,application/xhtml+xml",
      "Accept-Language": "es-DO,es;q=0.9,en;q=0.8",
      "User-Agent": "CinemaFlow-Integration-Prototype/0.1 (+https://cinemaflow-senlie.vercel.app)",
      ...(referer ? { Referer: referer } : {}),
      ...(cookie ? { Cookie: cookie } : {}),
    },
    cache: "no-store",
    redirect: "follow",
    signal: AbortSignal.timeout(12000),
  });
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
    const listingUrl = new URL(`/${cinemaSlug}/showtimes/`, sourceUrl.origin);
    const listingResponse = await fetchHtml(listingUrl);
    const cookies = listingResponse.headers.get("set-cookie") || "";
    const cookieHeader = cookies.split(/,(?=[^;]+=)/).map(value => value.split(";")[0]).filter(Boolean).join("; ");

    const response = sourceUrl.pathname.includes("/checkout/showing/")
      ? await fetchHtml(sourceUrl, listingUrl.toString(), cookieHeader)
      : listingResponse;
    const html = (await response.text()).slice(0, 2_000_000);
    const finalUrl = new URL(response.url || sourceUrl.toString());
    if (finalUrl.hostname !== "rd.caribbeancinemas.com") {
      return NextResponse.json({ error: "The source redirected outside the Dominican Republic site." }, { status: 502 });
    }

    const scriptTags = [...html.matchAll(/<script\b([^>]*)>([\s\S]*?)<\/script>/gi)];
    const scriptUrls = unique(scriptTags
      .map(match => match[1].match(/\bsrc=["']([^"']+)["']/i)?.[1])
      .filter((value): value is string => Boolean(value))
      .map(value => sameOriginUrl(value, finalUrl)?.toString())
      .filter((value): value is string => Boolean(value))).slice(0, 12);
    const formActions = unique([...html.matchAll(/<form\b[^>]*action=["']([^"']*)["'][^>]*>/gi)]
      .map(match => sameOriginUrl(match[1] || finalUrl.pathname, finalUrl)?.pathname)
      .filter((value): value is string => Boolean(value)));
    const relevantLinks = unique([...html.matchAll(/<a\b[^>]*href=["']([^"']+)["'][^>]*>/gi)]
      .map(match => sameOriginUrl(match[1], finalUrl)?.pathname)
      .filter((value): value is string => Boolean(value) && /seat|showing|checkout|ticket/i.test(value as string)));
    const htmlSignals = unique([...html.matchAll(/(?:seatMap|seatmap|showingId|showing_id|graphql|api\/|availability|reservation|seat|asiento)[^<]{0,100}/gi)]
      .map(match => match[0].slice(0, 100))).slice(0, 40);
    const inlineScriptFindings = unique(scriptTags
      .filter(match => !/\bsrc=/i.test(match[1]))
      .map(match => match[2])
      .filter(source => /seat|asiento|showing|ticket|availability|reservation|ajax|graphql|api/i.test(source))
      .map(source => {
        const match = source.match(/.{0,70}(?:seat|asiento|showing|ticket|availability|reservation|ajax|graphql|api).{0,110}/i);
        return match?.[0].replace(/\s+/g, " ").slice(0, 180) ?? "";
      })
      .filter(Boolean)).slice(0, 30);

    const assetResults = await Promise.all(scriptUrls.map(async assetUrl => {
      try {
        const asset = await fetch(assetUrl, {
          headers: { Accept: "application/javascript,text/javascript,*/*", "User-Agent": "CinemaFlow-Integration-Prototype/0.1" },
          cache: "no-store",
          signal: AbortSignal.timeout(8000),
        });
        if (!asset.ok) return { path: new URL(assetUrl).pathname, status: asset.status, bytes: 0, endpoints: [], signals: [] };
        const source = (await asset.text()).slice(0, 1_500_000);
        const endpoints = unique([...source.matchAll(/["'`]((?:https?:)?\/\/[^"'`\s]+|\/?[A-Za-z0-9_./?=&-]*(?:api|ajax|seat|showing|ticket|reservation|availability|graphql)[A-Za-z0-9_./?=&-]*)["'`]/gi)]
          .map(match => {
            const found = sameOriginUrl(match[1], finalUrl);
            return found?.pathname ?? null;
          })
          .filter((value): value is string => Boolean(value))).slice(0, 40);
        const signals = unique([...source.matchAll(/(?:seatMap|seatmap|seat[_-]?status|showingId|showing_id|availability|reservation|graphql|ajax)[^\n]{0,120}/gi)]
          .map(match => match[0].slice(0, 120))).slice(0, 25);
        return { path: new URL(assetUrl).pathname, status: asset.status, bytes: source.length, endpoints, signals };
      } catch {
        return { path: new URL(assetUrl).pathname, status: 0, bytes: 0, endpoints: [], signals: [] };
      }
    }));

    const title = html.match(/<title[^>]*>([\s\S]*?)<\/title>/i)?.[1]?.replace(/<[^>]+>/g, "").trim() ?? null;
    return NextResponse.json({
      provider: "caribbean-rd-discovery",
      status: response.ok ? "source_reached" : "source_http_error",
      httpStatus: response.status,
      contentType: response.headers.get("content-type"),
      finalPath: finalUrl.pathname,
      title,
      bytesInspected: html.length,
      scriptTagCount: scriptTags.length,
      scriptsInspected: assetResults.length,
      listingPageStatus: listingResponse.status,
      listingPagePath: new URL(listingResponse.url || listingUrl.toString()).pathname,
      sessionCookieEstablished: Boolean(cookieHeader),
      formActions,
      relevantLinks,
      htmlSignals,
      inlineScriptFindings,
      scriptFindings: assetResults,
      inspectedAt: new Date().toISOString(),
      note: "Protocol discovery only. Listing-page context is carried into the showing request; no seat availability is inferred.",
    }, { status: response.ok ? 200 : 502, headers: { "Cache-Control": "no-store" } });
  } catch (error) {
    return NextResponse.json({
      provider: "caribbean-rd-discovery",
      status: "source_unreachable",
      error: error instanceof Error ? error.message : "Unknown source error",
      note: "No sample map or availability was substituted.",
    }, { status: 502, headers: { "Cache-Control": "no-store" } });
  }
}
