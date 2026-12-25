import { fetchSchedule, parseShowing } from "./caribbean";

export type Seat = {
  id: string;
  label: string;
  status: "available" | "reserved" | "unavailable" | "aisle" | "wheelchair";
  kind: string;
};
export type PickedSeat = Pick<Seat,"id"|"label">;
type Showing = NonNullable<ReturnType<typeof parseShowing>>;
type RawSeat = {
  id?: unknown; name?: unknown; seatType?: unknown; availabilityType?: unknown;
  reserved?: unknown; held?: unknown; available?: unknown;
};
type Chart = { seatChart: unknown; name?: string; id?: string };
export type Snapshot = Awaited<ReturnType<typeof getSnapshot>>;
export const MAX_SEATS = 10;

export class SeatError extends Error {
  constructor(message: string, public status = 502) { super(message); }
}

function normalizeSeat(value: unknown): Seat {
  const raw: RawSeat = value && typeof value === "object" ? value : {};
  const kind = String(raw.seatType || "unknown").toLowerCase();
  const state = String(raw.availabilityType || "").toLowerCase();
  const id = typeof raw.id === "string" || typeof raw.id === "number" ? String(raw.id).trim() : "";
  const label = String(raw.name || "").trim();
  if (kind === "aisle" || state === "aisle" || !value) return { id, label: "", status: "aisle", kind };
  // Some rooms reuse the adjacent chair's number for an unsold wheelchair space.
  // Preserve the column without treating that placeholder as a second ticket.
  if (kind === "wheelchair" && state === "unavailable" && raw.available === false && !raw.reserved && !raw.held) {
    return { id, label: "", status: "wheelchair", kind };
  }
  const occupied = raw.reserved || raw.held || state === "reserved";
  const selectable = id && label && kind !== "unknown" && raw.available === true && state === "available";
  const status = occupied ? "reserved" : selectable ? "available" : "unavailable";
  return { id, label, status, kind };
}

function isChair(seat: Seat) {
  return seat.status !== "aisle" && seat.status !== "wheelchair";
}

export function parseChart(chart: Chart) {
  const source: unknown = typeof chart?.seatChart === "string" ? JSON.parse(chart.seatChart) : chart?.seatChart;
  if (!Array.isArray(source) || !source.length || !source.every(Array.isArray)) {
    throw new SeatError("Caribbean no publicó un mapa para esta función.", 404);
  }
  const labels = new Set<string>();
  const ids = new Set<string>();
  let physicalRow = 0;
  const rows = source.map((row: unknown[]) => {
    const seats = row.map(normalizeSeat);
    const physical = seats.filter(isChair);
    for (const seat of physical) {
      const label = seat.label.toUpperCase();
      if ((label && labels.has(label)) || (seat.id && ids.has(seat.id))) {
        throw new SeatError("El mapa tiene asientos repetidos. Revisa la sala en Caribbean.");
      }
      if (label) labels.add(label);
      if (seat.id) ids.add(seat.id);
    }
    return {
      label: physical.find(s => s.label)?.label.match(/^[A-Z]+/i)?.[0] || "",
      distanceRow: physical.length ? ++physicalRow : null, seats,
    };
  });
  const physical = rows.flatMap(row => row.seats).filter(isChair);
  if (!physical.length || !labels.size) throw new SeatError("La sala no tiene un mapa numerado.", 404);
  return {
    rows, chartId: String(chart.id ?? ""), chartName: String(chart.name ?? ""),
    totalSeats: physical.length, availableSeats: physical.filter(s => s.status === "available").length,
  };
}

export function parseSelection(value: unknown): value is PickedSeat[] {
  if (!Array.isArray(value) || !value.length || value.length > MAX_SEATS) return false;
  const valid = (v: unknown) => typeof v === "string" && v.length > 0 && v.length <= 64 && v.trim() === v;
  return value.every(s => s && valid(s.id) && valid(s.label)) &&
    new Set(value.map(s => s.id)).size === value.length &&
    new Set(value.map(s => s.label.toUpperCase())).size === value.length;
}

export function reconcile(rows: { seats: Seat[] }[], picks: PickedSeat[]) {
  const available = new Map(rows.flatMap(row => row.seats).filter(s => s.status === "available").map(s => [s.id, s.label]));
  return picks.filter(s => available.get(s.id) === s.label);
}

async function readChart({ cinema, showingId, seatMapUrl }: Showing) {
  const response = await fetch("https://rd.caribbeancinemas.com/graphql", {
    method: "POST", cache: "no-store", redirect: "error", signal: AbortSignal.timeout(12000),
    headers: {
      Accept: "application/json", "Content-Type": "application/json",
      "User-Agent": "CinemaFlow/1.0 (+https://cinemaflow-senlie.vercel.app)",
      "site-id": cinema.siteId, "circuit-id": cinema.circuitId,
      "client-type": "consumer", "showing-id": showingId, Referer: seatMapUrl,
    },
    body: JSON.stringify({
      query: `query ($showingId: ID!) {
        seatChartForShowing(showingId: $showingId, orderId: null) { id name seatChart }
      }`,
      variables: { showingId },
    }),
  });
  if (!response.ok) throw new SeatError("Caribbean no respondió a la consulta de asientos.");
  const payload = await response.json();
  if (payload?.errors?.length) throw new SeatError("No se pudo consultar la disponibilidad en Caribbean.");
  return parseChart(payload?.data?.seatChartForShowing);
}

export async function getSnapshot(showing: Showing, fresh = false) {
  const { cinema, showingId, seatMapUrl } = showing;
  const [schedule, chart] = await Promise.all([fetchSchedule(cinema, fresh), readChart(showing)]);
  const movie = schedule.find(m => m.showtimes.some(s => parseShowing(s.bookingUrl)?.showingId === showingId));
  const show = movie?.showtimes.find(s => parseShowing(s.bookingUrl)?.showingId === showingId);
  if (!movie || !show || show.startsAt <= Date.now()) {
    throw new SeatError("Esta función ya empezó o salió de la cartelera. Elige otro horario.", 410);
  }
  return {
    ...chart, status: "live" as const, showingId, seatMapUrl, bookingUrl: show.bookingUrl,
    movie: movie.title, poster: movie.poster_path, cinema: cinema.name, cinemaId: cinema.id,
    date: show.date, time: show.start, startsAt: show.startsAt,
    updatedAt: new Date().toISOString(), source: "Caribbean Cinemas", provider: "caribbean-rd-graphql",
  };
}

export const noStore = { "Cache-Control": "private, no-store" };

export function seatFailure(error: unknown) {
  const known = error instanceof SeatError;
  return Response.json({
    error: known ? error.message : "No pudimos actualizar la sala. Revisa tu conexión y vuelve a intentar.",
  }, { status: known ? error.status : 502, headers: noStore });
}
