const BASE_URL = "https://rd.caribbeancinemas.com/";
const CACHE_SECONDS = 900;

export type CaribbeanCinema = {
  id: string;
  name: string;
  city: string;
  showtimesUrl: string;
  cinemaUrl: string;
  siteId: string;
  circuitId: string;
};

export type CaribbeanShowtime = {
  date: string;
  start: string;
  bookingUrl: string;
  movieTitle: string;
  startsAt: number;
  cinemaId: string;
};

export type CaribbeanMovie = {
  id: string;
  title: string;
  poster_path?: string | null;
  duration?: string;
  genre?: string;
  rating?: string;
  showtimes: CaribbeanShowtime[];
};

export class CaribbeanSourceError extends Error {
  constructor(message: string, public status = 502) {
    super(message);
    this.name = "CaribbeanSourceError";
  }
}

// These are cinema pages verified on Caribbean Cinemas' own Dominican Republic site.
// Slugs are source identifiers, not generated IDs.
export const CINEMAS: CaribbeanCinema[] = [
  { id: "sambil", name: "Sambil", city: "Santo Domingo", showtimesUrl: "sambil/showtimes/", cinemaUrl: "sambil/", siteId: "135", circuitId: "5" },
  { id: "agora-mall", name: "Ágora", city: "Santo Domingo", showtimesUrl: "agora-mall/showtimes/", cinemaUrl: "agora-mall/", siteId: "133", circuitId: "5" },
  { id: "downtown-center", name: "Downtown Center", city: "Santo Domingo", showtimesUrl: "downtown-center/showtimes/", cinemaUrl: "downtown-center/", siteId: "78", circuitId: "5" },
  { id: "plaza-duarte", name: "Plaza Duarte", city: "Santo Domingo", showtimesUrl: "plaza-duarte/showtimes/", cinemaUrl: "plaza-duarte/", siteId: "83", circuitId: "5" },
  { id: "coral-mall", name: "Coral Mall", city: "Santo Domingo Este", showtimesUrl: "coral-mall/showtimes/", cinemaUrl: "coral-mall/", siteId: "87", circuitId: "5" },
  { id: "novo-centro-vip", name: "Novo-Centro VIP", city: "Santo Domingo", showtimesUrl: "novocentro-vip/showtimes/", cinemaUrl: "novocentro-vip/", siteId: "84", circuitId: "5" },
  { id: "palmares-at-san-francisco", name: "Palmares at San Francisco", city: "San Francisco de Macorís", showtimesUrl: "palmares-at-san-francisco/showtimes/", cinemaUrl: "palmares-at-san-francisco/", siteId: "136", circuitId: "5" },
  { id: "multiplaza-la-romana", name: "Multiplaza La Romana", city: "La Romana", showtimesUrl: "multiplaza-la-romana/showtimes/", cinemaUrl: "multiplaza-la-romana/", siteId: "89", circuitId: "5" },
  { id: "multiplaza-higuey", name: "Multiplaza Higüey", city: "Higüey", showtimesUrl: "multiplaza-higuey/showtimes/", cinemaUrl: "multiplaza-higuey/", siteId: "137", circuitId: "5" },
  { id: "bavaro", name: "Bávaro", city: "Punta Cana", showtimesUrl: "bavaro/showtimes/", cinemaUrl: "bavaro/", siteId: "90", circuitId: "5" },
  { id: "plaza-internacional-santiago", name: "Plaza Internacional Santiago", city: "Santiago", showtimesUrl: "plaza-internacional-santiago/cartelera/", cinemaUrl: "plaza-internacional-santiago/", siteId: "86", circuitId: "5" },
  { id: "colinas-mall", name: "Colinas Mall", city: "Santiago", showtimesUrl: "colinas-mall/showtimes/", cinemaUrl: "colinas-mall/", siteId: "92", circuitId: "5" },
  { id: "san-juan-de-la-maguana", name: "San Juan de la Maguana", city: "San Juan de la Maguana", showtimesUrl: "san-juan-de-la-maguana/showtimes/", cinemaUrl: "san-juan-de-la-maguana/", siteId: "93", circuitId: "5" },
];

const MONTHS: Record<string, string> = {
  january: "01", february: "02", march: "03", april: "04", may: "05", june: "06",
  july: "07", august: "08", september: "09", october: "10", november: "11", december: "12",
};

function decodeHtml(value: string) {
  return value
    .replace(/&nbsp;|&#160;/gi, " ")
    .replace(/&amp;/gi, "&")
    .replace(/&quot;/gi, '"')
    .replace(/&#0*39;|&apos;/gi, "'")
    .replace(/&ndash;/gi, "–")
    .replace(/&mdash;/gi, "—")
    .replace(/&#(\d+);/g, (_, n: string) => String.fromCodePoint(Number(n)))
    .replace(/&#x([\da-f]+);/gi, (_, n: string) => String.fromCodePoint(parseInt(n, 16)));
}

function textOnly(html: string) {
  return decodeHtml(html.replace(/<script[\s\S]*?<\/script>/gi, " ").replace(/<style[\s\S]*?<\/style>/gi, " ").replace(/<[^>]+>/g, " "))
    .replace(/\s+/g, " ").trim();
}

function dateToIso(value: string): string | null {
  const match = value.match(/(?:Monday|Tuesday|Wednesday|Thursday|Friday|Saturday|Sunday),?\s+([A-Za-z]+)\s+(\d{1,2}),?\s+(\d{4})/i);
  if (!match) return null;
  const month = MONTHS[match[1].toLowerCase()];
  if (!month) return null;
  return `${match[3]}-${month}-${match[2].padStart(2, "0")}`;
}

export function officialBookingUrl(raw: string): string | null {
  try {
    const url = new URL(raw, BASE_URL);
    const host = url.hostname.toLowerCase();
    if (url.username || url.password || url.port || url.protocol !== "https:" || !(host === "rd.caribbeancinemas.com" || host === "caribbeancinemas.com" || host.endsWith(".caribbeancinemas.com") || host === "caribbeanpay.com" || host.endsWith(".caribbeanpay.com"))) return null;
    return url.toString();
  } catch {
    return null;
  }
}


export function parseShowing(raw: string) {
  const safe = officialBookingUrl(raw);
  if (!safe) return null;
  const url = new URL(safe);
  if (url.origin !== new URL(BASE_URL).origin || url.search || url.hash) return null;
  const match = url.pathname.match(/^\/([a-z0-9-]+)\/checkout\/(?:showing\/[^/]+\/|seats\/)([1-9]\d{0,15})\/?$/);
  if (!match) return null;
  // Novo-Centro's registry ID differs from its public URL.
  const cinema = CINEMAS.find(c => c.cinemaUrl === match[1] + "/");
  if (!cinema) return null;
  return {
    cinema, showingId: match[2],
    seatMapUrl: `${BASE_URL}${cinema.cinemaUrl}checkout/seats/${match[2]}/`,
  };
}

export const titleKey = (text: string) => text.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().replace(/[^a-z0-9]+/g, "-");

export function startTime(date: string, start: string) {
  const time = start.match(/^([1-9]|0[1-9]|1[0-2]):([0-5]\d)\s*([ap])m$/i);
  if (!time) return NaN;
  const hour = Number(time[1]) % 12 + (time[3].toLowerCase() === "p" ? 12 : 0);
  return Date.parse(`${date}T${String(hour).padStart(2, "0")}:${time[2]}:00-04:00`);
}

const genres: Record<string,string> = {
  "Action":"Acción", "Adventure":"Aventura", "Animation":"Animación", "Comedy":"Comedia",
  "Fantasy":"Fantasía", "Science Fiction":"Ciencia ficción", "Horror":"Terror",
  "Thriller":"Suspenso", "Family":"Familiar", "Documentary":"Documental", "Mystery":"Misterio",
};

function movieMetadata(html: string) {
  const metadata = new Map<string, Pick<CaribbeanMovie,"poster_path"|"rating"|"duration"|"genre">>();
  for (const script of html.matchAll(/<script\b[^>]*type=["']application\/ld\+json["'][^>]*>([\s\S]*?)<\/script>/gi)) {
    try {
      const json = JSON.parse(script[1]);
      for (const movie of json?.["@graph"] ?? [json]) {
        if (movie?.["@type"] !== "Movie" || typeof movie.name !== "string") continue;
        const duration = /^PT(?:(\d+)H)?(?:(\d+)M)?$/.exec(movie.duration);
        const genre = typeof movie.genre === "string" ? movie.genre : "";
        const image = movie.image ?? movie.thumbnailUrl;
        metadata.set(titleKey(movie.name), {
          poster_path: typeof image === "string" && /^https:\/\/indy-systems\.imgix\.net\/[\w-]+\?/i.test(image) ? image : null,
          rating: typeof movie.contentRating === "string" ? movie.contentRating : undefined,
          duration: duration ? [duration[1] && duration[1] + " h", duration[2] && duration[2] + " min"].filter(Boolean).join(" ") : undefined,
          genre: genres[genre] || genre,
        });
      }
    } catch { /* A malformed metadata block must not hide valid showtimes. */ }
  }
  return metadata;
}

export function parseSchedule(cinema: CaribbeanCinema, html: string, now = Date.now()) {
  const headings = [...html.matchAll(/<h([1-6])\b[^>]*>([\s\S]*?)<\/h\1\s*>/gi)];
  const metadata = movieMetadata(html);
  const results = new Map<string, CaribbeanMovie>();
  const seen = new Set<string>();
  let date = "";
  for (let i = 0; i < headings.length; i++) {
    const heading = headings[i];
    const title = textOnly(heading[2]);
    const iso = dateToIso(title);
    if (iso) { date = iso; continue; }
    if (!date || !title) continue;
    const block = html.slice(heading.index! + heading[0].length, headings[i+1]?.index);
    const links = block.matchAll(/<a\b[^>]*\bhref\s*=\s*["']([^"']*\/checkout\/showing\/[^"']*)["'][^>]*>([\s\S]*?)<\/a>/gi);
    for (const link of links) {
      const bookingUrl = officialBookingUrl(link[1]);
      const showing = bookingUrl && parseShowing(bookingUrl);
      if (!showing || showing.cinema.id !== cinema.id || seen.has(showing.showingId)) continue;
      const start = textOnly(link[2]);
      const startsAt = startTime(date, start);
      if (!Number.isFinite(startsAt)) continue;
      seen.add(showing.showingId);
      if (startsAt <= now) continue;
      const id = titleKey(title);
      const movie: CaribbeanMovie = results.get(id) ?? {
        id: cinema.id + ":" + id, title, ...metadata.get(id), showtimes: [],
      };
      movie.showtimes.push({ date, start, startsAt, bookingUrl: bookingUrl!, movieTitle: title, cinemaId: cinema.id });
      results.set(id, movie);
    }
  }
  if (!seen.size && !(!date && /<h1>Showtimes<\/h1>/i.test(html) && /<h2>COMING SOON<\/h2>/i.test(html) && !html.includes("/checkout/showing/"))) {
    throw new CaribbeanSourceError("La cartelera de " + cinema.name + " no tiene el formato esperado.");
  }
  return [...results.values()];
}

export async function fetchSchedule(cinema: CaribbeanCinema, forceRefresh = false) {
  const response = await fetch(new URL(cinema.showtimesUrl, BASE_URL), {
    headers: { Accept: "text/html", "User-Agent": "CinemaFlow/1.0 (+https://cinemaflow-senlie.vercel.app)" },
    ...(forceRefresh ? { cache: "no-store" as const } : { next: { revalidate: CACHE_SECONDS } }),
    signal: AbortSignal.timeout(12000),
  });
  if (!response.ok) throw new CaribbeanSourceError("No se pudo consultar la cartelera de " + cinema.name + ".");
  return parseSchedule(cinema, await response.text());
}

export async function fetchCinemaShowtimes(cinema: CaribbeanCinema, requestedDate: string, forceRefresh = false) {
  const movies = await fetchSchedule(cinema, forceRefresh);
  return movies.map(movie => ({ ...movie, showtimes: movie.showtimes.filter(show => show.date === requestedDate) }))
    .filter(movie => movie.showtimes.length);
}

export function findCinema(id: string) {
  return CINEMAS.find(cinema => cinema.id === id) ?? null;
}

export function todayInDominicanRepublic() {
  const parts = new Intl.DateTimeFormat("en-US", {
    timeZone: "America/Santo_Domingo", year: "numeric", month: "2-digit", day: "2-digit",
  }).formatToParts(new Date());
  const values = Object.fromEntries(parts.map(part => [part.type, part.value]));
  return `${values.year}-${values.month}-${values.day}`;
}
