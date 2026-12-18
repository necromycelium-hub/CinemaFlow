/**
 * Provider boundary for cinema inventory integrations.
 *
 * The demo UI must never be treated as authoritative availability. A production
 * adapter belongs behind this interface and must use an operator-authorized API
 * or official checkout handoff. Never infer a confirmed booking from a local
 * seat selection.
 */

export type Cinema = {
  id: string;
  name: string;
  city: string;
};

export type Screening = {
  id: string;
  movieId: string;
  cinemaId: string;
  startsAt: string;
  language: string;
  format: string;
  priceMinor: number;
  currency: "DOP";
};

export type Seat = {
  id: string;
  row: string;
  number: number;
  status: "available" | "unavailable";
};

export type SeatMap = {
  screeningId: string;
  seats: Seat[];
};

export type BookingHandoff = {
  url: string;
  provider: string;
};

/**
 * Implement this contract only after receiving documented authorization and
 * credentials from the cinema operator. The booking handoff must return an
 * official checkout URL; it must not report a booking as confirmed.
 */
export interface CinemaProvider {
  listCinemas(): Promise<Cinema[]>;
  listScreenings(input: {
    cinemaId: string;
    date: string;
    movieId?: string;
  }): Promise<Screening[]>;
  getSeatMap(screeningId: string): Promise<SeatMap>;
  createBookingHandoff(input: {
    screeningId: string;
    seatIds: string[];
  }): Promise<BookingHandoff>;
}
