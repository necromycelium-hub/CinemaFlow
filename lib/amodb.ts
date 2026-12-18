const BASE = "https://api.amodb.dev/3";
const CHAIN_ID = "1184177377";

export class CinemaDataError extends Error {
  constructor(message: string, public status = 502) {
    super(message);
    this.name = "CinemaDataError";
  }
}

function apiKey() {
  const key = process.env.AMODB_KEY;
  if (!key) throw new CinemaDataError("Cinema data provider is not configured. Set AMODB_KEY.", 503);
  return key;
}

export async function amodb<T>(path: string, revalidate: number): Promise<T> {
  const response = await fetch(`${BASE}${path}`, {
    headers: { Authorization: `Bearer ${apiKey()}`, Accept: "application/json" },
    next: { revalidate },
  });
  if (!response.ok) {
    const message = response.status === 401 ? "Cinema data provider rejected the API key."
      : response.status === 429 ? "Cinema data provider rate limit reached."
      : `Cinema data provider returned HTTP ${response.status}.`;
    throw new CinemaDataError(message, response.status === 429 ? 503 : 502);
  }
  return response.json() as Promise<T>;
}

export type CinemaRecord = {
  id: number; name: string; city: string | null; address: string | null;
  url: string | null; phone: string | null; timezone: string | null;
  latitude: number | null; longitude: number | null; showtime_count: number;
  chain?: { id: number; name: string | null };
};

export type ScreeningRecord = {
  date: string; start: string; end: string | null; auditorium: string | null;
  formats: string[]; tags: string[]; audio: string | null; subtitles: string | null;
  language: string | null; price: number | null; currency: string | null;
  booking_url: string | null; sold_out: boolean;
};

export type MovieAtCinema = {
  id: number | null; title: string; listed_title: string; poster_path: string | null;
  release_date: string | null; vote_average: number | null;
  showtimes: ScreeningRecord[];
};

export function officialBookingUrl(raw: string | null, cinemaUrl: string | null) {
  const candidate = raw || cinemaUrl;
  if (!candidate) return null;
  try {
    const url = new URL(candidate);
    const host = url.hostname.toLowerCase();
    if (host === "rd.caribbeancinemas.com" || host === "caribbeancinemas.com" ||
        host.endsWith(".caribbeancinemas.com") || host === "caribbeanpay.com" ||
        host.endsWith(".caribbeanpay.com")) return url.toString();
  } catch {}
  return null;
}

export { CHAIN_ID };
