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
};

export type CaribbeanMovie = {
  id: string;
  title: string;
  poster_path?: string | null;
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
    if (url.protocol !== "https:" || !(host === "rd.caribbeancinemas.com" || host === "caribbeancinemas.com" || host.endsWith(".caribbeancinemas.com") || host === "caribbeanpay.com" || host.endsWith(".caribbeanpay.com"))) return null;
    return url.toString();
  } catch {
    return null;
  }
}


export function isShowtimeEligible(date: string, start: string, now = Date.now()) {
  const match = start.match(/(\d{1,2}):(\d{2})\s*(am|pm)/i);
  if (!match || !/^\d{4}-\d{2}-\d{2}$/.test(date)) return false;
  let hours = Number(match[1]) % 12;
  if (match[3].toLowerCase() === "pm") hours += 12;
  const minutes = Number(match[2]);
  if (hours > 23 || minutes > 59) return false;
  // Dominican Republic uses UTC-04:00 year-round.
  const startsAt = new Date(date + "T" + String(hours).padStart(2, "0") + ":" + String(minutes).padStart(2, "0") + ":00-04:00").getTime();
  return Number.isFinite(startsAt) && startsAt > now;
}

export async function fetchCinemaShowtimes(cinema: CaribbeanCinema, requestedDate: string, forceRefresh = false): Promise<CaribbeanMovie[]> {
  const url = new URL(cinema.showtimesUrl, BASE_URL);
  const response = await fetch(url, {
    headers: { Accept: "text/html", "User-Agent": "CinemaFlow/1.0 (+https://cinemaflow-senlie.vercel.app)" },
    ...(forceRefresh ? { cache: "no-store" as const } : { next: { revalidate: CACHE_SECONDS } }),
    signal: AbortSignal.timeout(12000),
  });
  if (!response.ok) throw new CaribbeanSourceError(`Caribbean Cinemas returned HTTP ${response.status} for ${cinema.name}.`, response.status === 404 ? 404 : 502);

  const html = await response.text();
  const headings = [...html.matchAll(/<h([1-6])\b[^>]*>([\s\S]*?)<\/h\1\s*>/gi)];
  if (!headings.length) throw new CaribbeanSourceError(`The public showtimes page for ${cinema.name} changed its format.`);

  const imageCandidates = [...html.matchAll(/<img\b([^>]*)>/gi)].map(match => {
    const attrs = match[1];
    const readAttr = (name: string) => {
      const found = attrs.match(new RegExp("\\b" + name + "\s*=\s*[\"']([^\"']+)[\"']", "i"));
      return found?.[1] ? decodeHtml(found[1]) : "";
    };
    const label = readAttr("alt") || readAttr("title");
    const source = readAttr("data-src") || readAttr("data-lazy-src") || readAttr("src");
    if (!label || !source || source.startsWith("data:")) return null;
    try {
      const imageUrl = new URL(source, url);
      return imageUrl.protocol === "https:" ? { label: label.toLowerCase(), imageUrl: imageUrl.toString() } : null;
    } catch {
      return null;
    }
  }).filter((item): item is { label: string; imageUrl: string } => item !== null);

  const posterForTitle = (title: string) => {
    const normalized = title.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase();
    const match = imageCandidates.find(item => {
      const alt = item.label.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase();
      return alt === normalized || (alt.length > 5 && normalized.includes(alt)) || (normalized.length > 5 && alt.includes(normalized));
    });
    return match?.imageUrl ?? null;
  };

  let currentDate: string | null = null;
  let currentMovie = "";
  let foundDateBlock = false;
  let sourceShowtimeLinks = 0;
  const results = new Map<string, CaribbeanShowtime[]>();

  for (let index = 0; index < headings.length; index++) {
    const heading = headings[index];
    const label = textOnly(heading[2]);
    const nextStart = headings[index + 1]?.index ?? html.length;
    const segment = html.slice((heading.index ?? 0) + heading[0].length, nextStart);
    const parsedDate = dateToIso(label);

    if (parsedDate) {
      foundDateBlock = true;
      currentDate = parsedDate;
      currentMovie = "";
      continue;
    }

    if (/^(showtimes?|coming soon|showtime quick selector|footer|now playing)$/i.test(label)) {
      currentMovie = "";
      continue;
    }

    // Movie titles are headings inside each cinema's schedule. The cinema heading
    // and page title are ignored because they do not have showtime links.
    const links = [...segment.matchAll(/<a\b[^>]*href\s*=\s*["']([^"']*\/checkout\/showing\/[^"']*)["'][^>]*>([\s\S]*?)<\/a>/gi)];
    sourceShowtimeLinks += links.length;
    if (links.length) {
      if (label && !/^(showtimes?|coming soon)$/i.test(label)) currentMovie = label;
      if (!currentDate || currentDate !== requestedDate || !currentMovie) continue;
      const key = currentMovie;
      const entries = results.get(key) ?? [];
      for (const link of links) {
        const start = textOnly(link[2]);
        const bookingUrl = officialBookingUrl(link[1]);
        if (!bookingUrl || !/\b\d{1,2}:\d{2}\s*(?:am|pm)\b/i.test(start) || !isShowtimeEligible(currentDate, start)) continue;
        entries.push({ date: currentDate, start, bookingUrl, movieTitle: currentMovie });
      }
      results.set(key, entries);
    } else if (label && !currentDate && !/^(showtimes?|coming soon|showtime quick selector)$/i.test(label)) {
      // Leave the title unset until a date block is reached.
      currentMovie = "";
    }
  }

  if (!foundDateBlock || sourceShowtimeLinks === 0) {
    throw new CaribbeanSourceError("Could not find the expected date and checkout links on " + cinema.name + " public showtimes page.");
  }

  return [...results.entries()].map(([title, showtimes]) => ({
    id: `${cinema.id}:${title.toLowerCase().replace(/[^a-z0-9]+/g, "-")}`,
    title,
    poster_path: posterForTitle(title),
    showtimes,
  }));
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
