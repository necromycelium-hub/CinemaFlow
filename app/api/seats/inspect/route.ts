import { NextRequest, NextResponse } from "next/server";
import { officialBookingUrl } from "@/lib/caribbean";

export const dynamic = "force-dynamic";

function safePath(raw: string, base: URL) {
  try {
    const url = new URL(raw, base);
    if (url.origin !== base.origin) return null;
    return url.pathname;
  } catch {
    return null;
  }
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
    const response = await fetch(sourceUrl, {
      headers: {
        Accept: "text/html,application/xhtml+xml",
        "User-Agent": "CinemaFlow-Integration-Prototype/0.1 (+https://cinemaflow-senlie.vercel.app)",
      },
      cache: "no-store",
      redirect: "follow",
      signal: AbortSignal.timeout(12000),
    });

    const html = (await response.text()).slice(0, 2_000_000);
    const finalUrl = new URL(response.url || sourceUrl.toString());
    if (finalUrl.hostname !== "rd.caribbeancinemas.com") {
      return NextResponse.json({ error: "The source redirected outside the Dominican Republic site." }, { status: 502 });
    }

    const base = finalUrl;
    const scriptPaths = [...html.matchAll(/<script\\b[^>]*src=[\"']([^\"']+)[\"'][^>]*>/gi)]
      .map(match => safePath(match[1], base))
      .filter((value): value is string => Boolean(value));
    const formActions = [...html.matchAll(/<form\\b[^>]*action=[\"']([^\"']*)[\"'][^>]*>/gi)]
      .map(match => safePath(match[1] || base.pathname, base))
      .filter((value): value is string => Boolean(value));
    const relevantLinks = [...html.matchAll(/<a\\b[^>]*href=[\"']([^\"']+)[\"'][^>]*>/gi)]
      .map(match => safePath(match[1], base))
      .filter((value): value is string => Boolean(value) && /seat|showing|checkout|ticket/i.test(value as string));
    const inlineSignals = [...new Set(
      [...html.matchAll(/(?:__NEXT_DATA__|__NUXT__|application\\/ld\\+json|seatMap|seatmap|showingId|showing_id|graphql|api\\/)[^<]{0,100}/gi)]
        .map(match => match[0].slice(0, 100))
    )].slice(0, 30);
    const title = html.match(/<title[^>]*>([\\s\\S]*?)<\\/title>/i)?.[1]?.replace(/<[^>]+>/g, "").trim() ?? null;

    return NextResponse.json({
      provider: "caribbean-rd-discovery",
      status: response.ok ? "source_reached" : "source_http_error",
      httpStatus: response.status,
      contentType: response.headers.get("content-type"),
      finalPath: finalUrl.pathname,
      title,
      bytesInspected: html.length,
      scriptPaths: [...new Set(scriptPaths)].slice(0, 40),
      formActions: [...new Set(formActions)].slice(0, 20),
      relevantLinks: [...new Set(relevantLinks)].slice(0, 40),
      inlineSignals,
      inspectedAt: new Date().toISOString(),
      note: "Discovery metadata only. No seat state is inferred or returned by this endpoint.",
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
