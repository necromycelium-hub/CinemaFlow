import { parseSelection, type PickedSeat, type Snapshot } from "@/lib/seats";

export const inAndroidApp = () => navigator.userAgent.includes(" CinemaFlowAndroid/1");

// Only the package can receive the selection. Neither the fallback link nor the
// Caribbean URL carries seat data. The user must confirm again inside the app.
export function androidLink(map: Snapshot, seats: PickedSeat[], origin: string) {
  const request = {path:new URL(map.seatMapUrl).pathname, chartId:map.chartId, seats};
  const fallback = origin + "/mapa?bookingUrl=" + encodeURIComponent(map.bookingUrl) + "&app=missing";
  return "intent://checkout/#Intent;scheme=cinemaflow;package=app.cinemaflow.rd;" +
    "S.selection=" + encodeURIComponent(JSON.stringify(request)) +
    ";S.browser_fallback_url=" + encodeURIComponent(fallback) + ";end";
}

export function takeImportedSelection(map:Snapshot): PickedSeat[] | null {
  const hash=location.hash;
  if (!inAndroidApp() || !hash.startsWith("#seats=")) return null;
  try {
    history.replaceState(history.state,"",location.pathname+location.search);
    const item=JSON.parse(decodeURIComponent(hash.slice(7)));
    if (item.path===new URL(map.seatMapUrl).pathname && item.chartId===map.chartId &&
        Number.isFinite(item.until) && item.until>Date.now() && item.until<=Date.now()+125000 &&
        parseSelection(item.seats)) return item.seats.map(({id,label}:PickedSeat)=>({id,label}));
  } catch { /* An invalid import must never restore an older selection instead. */ }
  return [];
}
