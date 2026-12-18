/**
 * Explicitly fictional fixtures for local UI development.
 * Replace only with an authorized cinema data provider before production use.
 */
import type { Cinema, Screening, SeatMap } from "./cinema-provider";

export const demoCinemas: Cinema[] = [
  { id: "downtown-center", name: "Caribbean Cinemas - Downtown Center", city: "Santo Domingo" },
  { id: "galeria-360", name: "Caribbean Cinemas - Galería 360", city: "Santo Domingo" },
  { id: "acropolis", name: "Caribbean Cinemas - Acrópolis", city: "Santo Domingo" },
  { id: "sambil", name: "Caribbean Cinemas - Sambil", city: "Santo Domingo" },
  { id: "megacentro", name: "Caribbean Cinemas - Megacentro", city: "Santo Domingo Este" }
];

export const demoScreenings: Screening[] = [
  { id: "demo-dune-001", movieId: "dune-part-two", cinemaId: "downtown-center", startsAt: "2026-12-18T17:10:00-04:00", language: "Subtitulada", format: "2D", priceMinor: 35000, currency: "DOP" },
  { id: "demo-dune-002", movieId: "dune-part-two", cinemaId: "downtown-center", startsAt: "2026-12-18T19:30:00-04:00", language: "Subtitulada", format: "2D", priceMinor: 35000, currency: "DOP" },
  { id: "demo-spider-001", movieId: "spider-verse", cinemaId: "galeria-360", startsAt: "2026-12-18T14:45:00-04:00", language: "Español", format: "2D", priceMinor: 35000, currency: "DOP" }
];

export function makeDemoSeatMap(screeningId: string): SeatMap {
  const unavailable = new Set(["A4", "A5", "B7", "C2", "C8", "D5", "E3", "E4", "F7"]);
  return {
    screeningId,
    seats: ["A", "B", "C", "D", "E", "F"].flatMap((row) =>
      Array.from({ length: 8 }, (_, index) => {
        const number = index + 1;
        const id = `${row}${number}`;
        return { id, row, number, status: unavailable.has(id) ? "unavailable" as const : "available" as const };
      })
    )
  };
}
