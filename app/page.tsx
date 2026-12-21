"use client";

import { useEffect, useMemo, useState } from "react";
import { isShowtimeEligible } from "@/lib/caribbean";
import { useRouter } from "next/navigation";
import { ArrowRight, Armchair, CalendarDays, Clapperboard, MapPin, Search, Star, Ticket, ExternalLink, RefreshCw, Heart } from "lucide-react";

type Cinema = {
  id: string; name: string; city?: string | null; address?: string | null; url?: string | null;
};
type Movie = {
  id: string; title: string; poster_path?: string | null; release_date?: string;
  vote_average?: number; original_language?: string;
  showtimeCount?: number; cinemaCount?: number;
};
type Showtime = {
  date: string; start: string; bookingUrl: string; movieTitle: string;
};
type CinemaMovie = {
  id: string; title: string; showtimes: Showtime[];
};
type Seat = { id: string; label: string; status: "available" | "unavailable" | "reserved" | "broken" | "house" | "aisle"; kind?: string; };
type SeatMapData = { rows: { label: string; seats: Seat[] }[]; screenLabel?: string; updatedAt: string; source: string; totalSeats?: number; availableSeats?: number; chartName?: string };
type SeatInspection = {
  status?: string;
  directSeatPage?: { httpStatus?: number; contentType?: string; finalPath?: string; bytesInspected?: number } | null;
  seatProbe?: { httpStatus?: number; contentType?: string; finalPath?: string; bytesInspected?: number } | null;
  scriptsInspected?: number;
  scriptTagCount?: number;
  scriptSourceCount?: number;
  scriptHostnames?: string[];
  inlineScriptCount?: number;
  htmlSignals?: string[];
  inlineScriptFindings?: string[];
  scriptFindings?: { path: string; status: number; endpoints: string[]; signals: string[] }[];
};

const OFFICIAL_CINEMA = "https://rd.caribbeancinemas.com/";
const posterUrl = (path?: string | null) => path || "";
const dateToday = () => {
  const parts = new Intl.DateTimeFormat("en-US", {
    timeZone: "America/Santo_Domingo", year: "numeric", month: "2-digit", day: "2-digit",
  }).formatToParts(new Date());
  const values = Object.fromEntries(parts.map(part => [part.type, part.value]));
  return `${values.year}-${values.month}-${values.day}`;
};
const timeLabel = (value: string) => value;
const normalizeTitle = (value: string) => value.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().replace(/[^a-z0-9]+/g, " ").trim();
const moneyLabel = () => "Precio y disponibilidad en Caribbean";
const officialSeatMapUrl = (showingUrl: string) => {
  try {
    const url = new URL(showingUrl);
    if (url.hostname !== "rd.caribbeancinemas.com") return OFFICIAL_CINEMA;
    const match = url.pathname.match(/^\/([^/]+)\/checkout\/showing\/[^/]+\/(\d+)\/?$/);
    if (!match) return showingUrl;
    return `https://rd.caribbeancinemas.com/${match[1]}/checkout/seats/${match[2]}/`;
  } catch {
    return OFFICIAL_CINEMA;
  }
};

export default function Home() {
  const router = useRouter();
  const [cinemas, setCinemas] = useState<Cinema[]>([]);
  const [movies, setMovies] = useState<Movie[]>([]);
  const [catalogInfo, setCatalogInfo] = useState<{ cinemasRead?: number; cinemasTotal?: number; fetchedAt?: string } | null>(null);
  const [catalogRefresh, setCatalogRefresh] = useState(0);
  const [screeningRefresh, setScreeningRefresh] = useState(0);
  const [screenings, setScreenings] = useState<CinemaMovie[]>([]);
  const [cinemaId, setCinemaId] = useState("");
  const [date, setDate] = useState(dateToday);
  const [query, setQuery] = useState("");
  const [selectedMovie, setSelectedMovie] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [showtimeLoading, setShowtimeLoading] = useState(false);
  const [error, setError] = useState("");
  const [showtimeError, setShowtimeError] = useState("");
  const [seatMap, setSeatMap] = useState<SeatMapData | null>(null);
  const [seatMapUrl, setSeatMapUrl] = useState("");
  const [seatMapLoading, setSeatMapLoading] = useState(false);
  const [seatMapError, setSeatMapError] = useState("");
  const [seatInspection, setSeatInspection] = useState<SeatInspection | null>(null);
  const [chosenSeats, setChosenSeats] = useState<string[]>([]);
  const [favorites, setFavorites] = useState<string[]>([]);
  const [showFavorites, setShowFavorites] = useState(false);
  const [availabilityByShowtime, setAvailabilityByShowtime] = useState<Record<string, { available: number; total: number; updatedAt: string } | null>>({});
  const [availabilityLoading, setAvailabilityLoading] = useState<string[]>([]);

  useEffect(() => {
    try { setFavorites(JSON.parse(localStorage.getItem("cinemaflow:favorites") || "[]")); } catch { setFavorites([]); }
  }, []);

  const toggleFavorite = (movieId: string) => {
    setFavorites(current => {
      const next = current.includes(movieId) ? current.filter(id => id !== movieId) : [...current, movieId];
      localStorage.setItem("cinemaflow:favorites", JSON.stringify(next));
      return next;
    });
  };

  const loadShowtimeAvailability = async (showtimes: Showtime[]) => {
    const pending = showtimes.filter(show => !(show.bookingUrl in availabilityByShowtime));
    if (!pending.length) return;
    setAvailabilityLoading(current => [...current, ...pending.map(show => show.bookingUrl)]);
    await Promise.all(pending.map(async show => {
      try {
        const response = await fetch(`/api/seats?bookingUrl=${encodeURIComponent(show.bookingUrl)}`, { cache: "no-store" });
        const data = await response.json();
        if (!response.ok || data.status !== "live" || typeof data.availableSeats !== "number" || typeof data.totalSeats !== "number") throw new Error("unverified");
        setAvailabilityByShowtime(current => ({ ...current, [show.bookingUrl]: { available: data.availableSeats, total: data.totalSeats, updatedAt: data.updatedAt } }));
      } catch {
        setAvailabilityByShowtime(current => ({ ...current, [show.bookingUrl]: null }));
      } finally {
        setAvailabilityLoading(current => current.filter(url => url !== show.bookingUrl));
      }
    }));
  };

  const loadSeatMap = async (bookingUrl: string, details?: { date?: string; movie?: string; cinema?: string; time?: string }) => {
    setSeatMapUrl(bookingUrl);
    setSeatMap(null);
    setChosenSeats([]);
    setSeatMapError("");
    setSeatInspection(null);
    setSeatMapLoading(true);
    try {
      const response = await fetch(`/api/seats?bookingUrl=${encodeURIComponent(bookingUrl)}`, { cache: "no-store" });
      const data = await response.json();
      if (!response.ok) {
        // The official seat page opens separately while CinemaFlow inspects its
        // public page/scripts for the live availability transport.
        try {
          const inspectUrl = officialSeatMapUrl(bookingUrl);
          const inspectionResponse = await fetch(`/api/seats/inspect?bookingUrl=${encodeURIComponent(inspectUrl)}`, { cache: "no-store" });
          if (inspectionResponse.ok) setSeatInspection(await inspectionResponse.json());
        } catch { /* Keep the primary provider message if discovery is unavailable. */ }
        throw new Error(data.reason || data.error || "El mapa real no está disponible.");
      }
      setSeatMap(data);
      sessionStorage.setItem("cinemaflow:seatmap", JSON.stringify(data));
      sessionStorage.setItem("cinemaflow:seatcontext", JSON.stringify({ bookingUrl, ...details }));
      window.location.assign("/mapa");
    } catch (e) {
      setSeatMapError(e instanceof Error ? e.message : "No se pudo consultar el mapa de asientos.");
    } finally {
      setSeatMapLoading(false);
    }
  };

  const toggleSeat = (seat: Seat) => {
    if (seat.status !== "available") return;
    setChosenSeats(current => current.includes(seat.id) ? current.filter(id => id !== seat.id) : [...current, seat.id]);
  };

  useEffect(() => {
    let active = true;
    fetch("/api/cinemas")
      .then(async r => { const d = await r.json(); if (!r.ok) throw new Error(d.error || "No se pudo cargar el directorio."); return d; })
      .then(data => {
        if (!active) return;
        const nextCinemas = data.cinemas || [];
        setCinemas(nextCinemas);
        if (nextCinemas.length) setCinemaId(nextCinemas[0].id);
        setError("");
      })
      .catch(e => { if (active) setError(e instanceof Error ? e.message : "No se pudo conectar con Caribbean Cinemas."); })
      .finally(() => { if (active) setLoading(false); });
    return () => { active = false; };
  }, []);

  useEffect(() => {
    let active = true;
    fetch(`/api/movies?date=${encodeURIComponent(date)}${catalogRefresh ? "&refresh=1" : ""}`, { cache: "no-store" })
      .then(async r => { const d = await r.json(); if (!r.ok) throw new Error(d.error || "No se pudo cargar la cartelera."); return d; })
      .then(data => {
        if (!active) return;
        setMovies(data.movies || []);
        setCatalogInfo({ cinemasRead: data.cinemasRead, cinemasTotal: data.cinemasTotal, fetchedAt: data.fetchedAt });
        setError("");
      })
      .catch(e => { if (active) setError(e instanceof Error ? e.message : "No se pudo conectar con la cartelera."); });
    return () => { active = false; };
  }, [date, catalogRefresh]);

  useEffect(() => {
    if (!cinemaId) return;
    let active = true;
    setShowtimeLoading(true);
    setShowtimeError("");
    const params = new URLSearchParams({ cinemaId, date, ...(screeningRefresh ? { refresh: "1" } : {}) });
    fetch(`/api/screenings?${params.toString()}`)
      .then(async r => { const d = await r.json(); if (!r.ok) throw new Error(d.error || "No se pudieron cargar las funciones."); return d; })
      .then(data => { if (active) setScreenings(data.movies || []); })
      .catch(e => { if (active) { setScreenings([]); setShowtimeError(e instanceof Error ? e.message : "Funciones no disponibles."); } })
      .finally(() => { if (active) setShowtimeLoading(false); });
    return () => { active = false; };
  }, [cinemaId, date, screeningRefresh]);

  const selectedCinema = cinemas.find(c => String(c.id) === cinemaId);
  const seatCounts = useMemo(() => {
    const seats = seatMap?.rows.flatMap(row => row.seats) || [];
    return {
      available: seats.filter(seat => seat.status === "available").length,
      reserved: seats.filter(seat => seat.status === "reserved").length,
      unavailable: seats.filter(seat => ["unavailable", "broken", "house"].includes(seat.status)).length,
      aisle: seats.filter(seat => seat.status === "aisle").length,
    };
  }, [seatMap]);
  const filteredMovies = useMemo(() => {
    // Keep the provider's cinema-specific titles visible even when its general
    // now-playing catalog uses a different title, localization, or release window.
    const combined = [...movies];
    const knownTitles = new Set(movies.map(movie => normalizeTitle(movie.title)));
    screenings.forEach((screening, index) => {
      const key = normalizeTitle(screening.title);
      if (!knownTitles.has(key)) {
        combined.push({
          id: screening.id || `cinema-movie-${index}`,
          title: screening.title,
        });
        knownTitles.add(key);
      }
    });
    const needle = normalizeTitle(query);
    return combined.filter(movie => normalizeTitle(movie.title).includes(needle) && (!showFavorites || favorites.includes(movie.id)));
  }, [movies, screenings, query, showFavorites, favorites]);
  const openOfficial = (url?: string | null) => { window.location.assign(url || OFFICIAL_CINEMA); };

  return (
    <main className="shell">
      <div className="live-banner"><span className="live-dot"/> DATOS PÚBLICOS DE CARIBBEAN CINEMAS · COMPRA OFICIAL</div>
      <header className="topbar">
        <a className="brand" href="#"><span className="brand-mark"><Clapperboard size={18}/></span><span>Cinema<em>Flow</em></span></a>
        <nav className="nav"><a className="active" href="#cartelera">Cartelera</a><a href="#cines">Cines</a><a href="#como-funciona">Cómo funciona</a><a href="#cartelera" onClick={()=>setShowFavorites(true)}>Mi lista</a></nav>
        <div className="top-actions"><button className="icon-btn" aria-label="Buscar películas" onClick={()=>document.getElementById("movie-search")?.focus()}><Search size={17}/></button><a className="login-btn" href={OFFICIAL_CINEMA} target="_blank" rel="noreferrer">Caribbean oficial <ExternalLink size={12}/></a></div>
      </header>

      <section className="hero">
        <div className="hero-content">
          <div className="eyebrow"><span className="live-dot"/> Tu próxima historia empieza aquí</div>
          <h1>Encuentra tu próxima <span>película.</span></h1>
          <p>Explora lo que está en cartelera, compara funciones por cine y continúa tu compra en la plataforma oficial de Caribbean Cinemas.</p>
          <div className="hero-ctas"><a className="primary-btn" href="#cartelera"><Ticket size={16}/> Explorar cartelera <ArrowRight size={15}/></a><a className="secondary-btn" href="#cines"><MapPin size={15}/> Encontrar un cine</a></div>
          <div className="hero-note">DESCUBRIMIENTO MÁS SIMPLE · COMPRA OFICIAL EN CARIBBEAN CINEMAS</div>
        </div>
      </section>

      <div className="content">
        <section className="quick-search" aria-label="Buscar películas y funciones">
          <div className="search-field"><Search size={17}/><div><label htmlFor="movie-search">Película</label><input id="movie-search" placeholder="¿Qué quieres ver?" value={query} onChange={e=>setQuery(e.target.value)}/></div></div>
          <div className="search-field"><MapPin size={17}/><div><label htmlFor="cinema-select">Cine</label><select id="cinema-select" value={cinemaId} onChange={e=>{setCinemaId(e.target.value);setSelectedMovie(null);}}><option value="">Selecciona un cine</option>{cinemas.map(c=><option key={c.id} value={c.id}>{c.name}</option>)}</select></div></div>
          <div className="search-field"><CalendarDays size={17}/><div><label htmlFor="date-select">Fecha</label><input id="date-select" type="date" min={dateToday()} value={date} onChange={e=>{setDate(e.target.value);setSelectedMovie(null);}}/></div></div>
          <button className="search-submit" onClick={()=>document.getElementById("cartelera")?.scrollIntoView({behavior:"smooth"})}><Search size={15}/> Buscar</button>
        </section>

        <section className="section" id="cartelera">
          <div className="section-head"><div><div className="kicker">Cartelera dominicana</div><h2>Ahora en pantalla</h2><div className="subtle">{selectedCinema?.name || "Selecciona un cine"} · {date}</div></div><button className="text-link" onClick={() => { setCatalogRefresh(value => value + 1); setScreeningRefresh(value => value + 1); }} disabled={loading}><RefreshCw size={13}/> Actualizar cartelera</button></div>
          {error && <div className="api-state error"><strong>No pudimos conectar con la fuente de cartelera.</strong><span>{error}</span><small>La aplicación no sustituye los datos reales por películas u horarios inventados.</small></div>}
          {loading && <div className="api-state"><RefreshCw className="spin" size={18}/> Cargando cartelera y cines…</div>}
          {!loading && !error && catalogInfo && <div className="subtle catalog-source-note">Fuente: Caribbean Cinemas · {catalogInfo.cinemasRead ?? "—"}/{catalogInfo.cinemasTotal ?? "—"} cines consultados{catalogInfo.fetchedAt ? ` · Consulta ${new Date(catalogInfo.fetchedAt).toLocaleTimeString("es-DO", { hour: "2-digit", minute: "2-digit" })}` : ""} · caché pública de hasta 15 min</div>}
          {!loading && !error && <div className="movie-toolbar"><span>{filteredMovies.length} películas encontradas</span><span>{showtimeLoading ? "Consultando funciones…" : screenings.length ? `${screenings.reduce((n,m)=>n+m.showtimes.length,0)} funciones para este cine` : "Sin funciones publicadas para esta fecha"}</span><button className={`watch-filter ${showFavorites?"active":""}`} onClick={()=>setShowFavorites(value=>!value)}><Heart size={12} fill={showFavorites?"currentColor":"none"}/> {showFavorites?"Ver toda la cartelera":"Mi lista"} · {favorites.length}</button></div>}
          {showtimeError && <div className="api-state error"><span>{showtimeError}</span></div>}
          {!loading && !error && <div className="movie-grid">
            {filteredMovies.map(movie => {
              const cinemaMovie = screenings.find(m => normalizeTitle(m.title) === normalizeTitle(movie.title));
              const isOpen = selectedMovie === movie.id;
              const poster = posterUrl(movie.poster_path);
              return <article className={`movie-card live-movie ${isOpen?"expanded":""}`} key={movie.id}>
                <button className="movie-pick" onClick={()=>{setSelectedMovie(isOpen?null:movie.id);if(!isOpen&&cinemaMovie?.showtimes?.length)void loadShowtimeAvailability(cinemaMovie.showtimes);}} aria-expanded={isOpen}>
                  <div className={`poster ${poster ? "has-poster" : "poster-placeholder"}`}>
                    {poster ? <img className="poster-image" src={poster} alt={`Póster de ${movie.title}`} loading="lazy" referrerPolicy="no-referrer" onError={event => { event.currentTarget.style.display = "none"; event.currentTarget.parentElement?.classList.add("poster-placeholder"); }} /> : <div className="poster-fallback"><Clapperboard size={34}/><span>CINEMAFLOW</span></div>}
                    <div className="poster-top">{movie.vote_average ? <span className="rating"><Star size={10} fill="currentColor"/>{movie.vote_average.toFixed(1)}</span> : null}</div>
                    <div className="poster-bottom"><small>{movie.cinemaCount ? `${movie.cinemaCount} cines · ${movie.showtimeCount || 0} funciones` : "En cartelera"}</small><strong>{movie.title}</strong></div>
                  </div>
                  <div className="movie-meta"><span>{movie.original_language?.toUpperCase() || "CARIBBEAN"}</span><span>{isOpen?"Ocultar funciones":"Ver funciones"} <ArrowRight size={11}/></span></div>
                </button>
                <button className={`watch-toggle ${favorites.includes(movie.id)?"saved":""}`} onClick={()=>toggleFavorite(movie.id)} aria-label={favorites.includes(movie.id)?"Quitar de Mi lista":"Guardar en Mi lista"}><Heart size={13} fill={favorites.includes(movie.id)?"currentColor":"none"}/> {favorites.includes(movie.id)?"Guardada":"Guardar en Mi lista"}</button>
                {isOpen && <div className="showtime-panel">
                  {showtimeLoading ? <span className="subtle">Cargando funciones…</span> :
                    cinemaMovie?.showtimes?.filter(show=>isShowtimeEligible(show.date,show.start)).length ? cinemaMovie.showtimes.filter(show=>isShowtimeEligible(show.date,show.start)).map((show,i)=><div className="showtime-row" key={`${show.start}-${i}`}>
                      <div><strong>{timeLabel(show.start)}</strong><small>Horario publicado por Caribbean Cinemas</small><small>{moneyLabel()}</small>{availabilityLoading.includes(show.bookingUrl)?<span className="seat-status"><RefreshCw size={12} className="spin"/> Consultando asientos…</span>:availabilityByShowtime[show.bookingUrl]===null?<span className="seat-status unverified"><Armchair size={12}/> Disponibilidad no confirmada</span>:availabilityByShowtime[show.bookingUrl]?<span className={`seat-status ${availabilityByShowtime[show.bookingUrl]!.available===0?"sold-out":availabilityByShowtime[show.bookingUrl]!.available<=5?"low":""}`}><Armchair size={12}/>{availabilityByShowtime[show.bookingUrl]!.available===0?"Agotado":availabilityByShowtime[show.bookingUrl]!.available<=5?`Quedan ${availabilityByShowtime[show.bookingUrl]!.available} asientos`:`${availabilityByShowtime[show.bookingUrl]!.available} asientos disponibles`}</span>:<span className="seat-status"><Armchair size={12}/> Consultar disponibilidad</span>}</div>
                      <button className="buy-btn" onClick={()=>{if(!isShowtimeEligible(show.date,show.start)){setSeatMapError("Esta función ya comenzó o su hora pasó. No es elegible para continuar.");return;}void loadSeatMap(show.bookingUrl,{movie:movie.title,cinema:selectedCinema?.name,date:show.date,time:timeLabel(show.start)});}}>Ver mapa <Armchair size={12}/></button>
                    </div>) : <div className="no-showtimes">No encontramos funciones publicadas para esta película, cine y fecha. <a href={OFFICIAL_CINEMA} target="_blank" rel="noreferrer">Ver en Caribbean <ExternalLink size={11}/></a></div>}
                  {seatMapUrl && cinemaMovie?.showtimes.some(item => item.bookingUrl === seatMapUrl) && <div className="seat-explorer">
                    <div className="seat-explorer-head"><div><span className="seat-eyebrow">DISPONIBILIDAD EN VIVO</span><strong>Mapa de asientos</strong><small>Elige tus asientos antes de continuar en Caribbean.</small></div><button className="seat-refresh" onClick={()=>loadSeatMap(seatMapUrl)} disabled={seatMapLoading}><RefreshCw size={13}/> Actualizar</button></div>
                    {seatMapLoading && <div className="seat-feedback"><RefreshCw className="spin" size={15}/> Consultando disponibilidad real…</div>}
                    {seatMapError && <div className="seat-feedback seat-warning"><strong>Mapa de disponibilidad en integración</strong><span>{seatMapError}</span><small>El mapa oficial se abre en otra pestaña. CinemaFlow está inspeccionando la página pública para conectar los estados reales; no mostramos asientos de ejemplo.</small><button className="seat-official" onClick={()=>openOfficial(officialSeatMapUrl(seatMapUrl))}>Abrir mapa oficial <ExternalLink size={12}/></button>{seatInspection && <div className="seat-diagnostics"><strong>Diagnóstico de la fuente</strong><span>Seat page: HTTP {seatInspection.seatProbe?.httpStatus ?? seatInspection.directSeatPage?.httpStatus ?? "—"} · {seatInspection.seatProbe?.contentType ?? seatInspection.directSeatPage?.contentType ?? "sin tipo de contenido"}</span><span>Scripts: {seatInspection.scriptTagCount ?? 0} tags · {seatInspection.scriptSourceCount ?? 0} archivos · {seatInspection.scriptsInspected ?? 0} inspeccionados · {seatInspection.inlineScriptCount ?? 0} inline</span>{!!seatInspection.scriptHostnames?.length && <span>Hosts JS: {seatInspection.scriptHostnames.slice(0,5).join(" · ")}</span>}{!!seatInspection.htmlSignals?.length && <span>Señales HTML: {seatInspection.htmlSignals.slice(0,3).join(" · ")}</span>}{!!seatInspection.inlineScriptFindings?.length && <span>Señales inline: {seatInspection.inlineScriptFindings.slice(0,2).join(" · ")}</span>}{!!seatInspection.scriptFindings?.length && <span>Recursos analizados: {seatInspection.scriptFindings.map(item=>item.path).slice(0,3).join(", ")}</span>}</div>}</div>}
                    {seatMap && <><div className="seat-summary"><div><strong>{seatCounts.available}</strong><span>Disponibles</span></div><div><strong>{seatCounts.reserved}</strong><span>Reservados</span></div><div><strong>{seatCounts.unavailable}</strong><span>No disponibles</span></div></div><div className="seat-screen">{seatMap.screenLabel || "PANTALLA"}</div><div className="seat-map-live">
                      {seatMap.rows.map(row=><div className="seat-row-live" key={row.label}><span>{row.label}</span>{row.seats.map(seat=><button key={seat.id} title={`${seat.label}: ${seat.status}${seat.kind ? ` · ${seat.kind}` : ""}`} disabled={seat.status!=="available"} className={`seat-live ${seat.status} ${String(seat.kind || "").toLowerCase().replace(/[^a-z0-9-]/g, "-")} ${chosenSeats.includes(seat.id)?"chosen":""}`} onClick={()=>toggleSeat(seat)}>{seat.status==="aisle"?"":seat.label}</button>)}</div>)}
                    </div><div className="seat-legend-live"><span><i className="available"/>Disponible</span><span><i className="reserved"/>Reservado</span><span><i className="unavailable"/>No disponible</span><span><i className="chosen"/>Tu selección</span></div><div className="seat-selection-foot"><span>{chosenSeats.length} asiento(s) seleccionado(s)</span><button className="seat-official" onClick={()=>openOfficial(seatMapUrl)}>Continuar compra oficial <ExternalLink size={12}/></button></div><small className="seat-timestamp">Consulta: {new Date(seatMap.updatedAt).toLocaleString("es-DO")} · {seatMap.source}. La disponibilidad puede cambiar antes de confirmar.</small></>}
                  </div>}
                </div>}
              </article>;
            })}
            {!filteredMovies.length && <div className="empty-state">{showFavorites ? "Tu lista está vacía. Guarda películas con el corazón para tenerlas a mano." : "No hay películas que coincidan con tu búsqueda."}</div>}
          </div>}
        </section>

        <section className="section" id="cines"><div className="section-head"><div><div className="kicker">Directorio oficial indexado</div><h2>Encuentra tu cine</h2><div className="subtle">Ubicaciones enlazadas directamente con Caribbean Cinemas.</div></div></div>
          {cinemas.length ? <div className="cinema-grid">{cinemas.map(c=><button key={c.id} className={`cinema-card ${cinemaId===String(c.id)?"active":""}`} onClick={()=>{setCinemaId(String(c.id));setSelectedMovie(null);document.getElementById("cartelera")?.scrollIntoView({behavior:"smooth"});}}><MapPin size={17}/><span><strong>{c.name}</strong><small>{[c.city,c.address].filter(Boolean).join(" · ") || "República Dominicana"}</small></span><ArrowRight size={14}/></button>)}</div> : !loading && <div className="empty-state">No pudimos leer el directorio de Caribbean Cinemas.</div>}
        </section>

        <section className="promo" id="como-funciona"><div><div className="kicker">Dos pasos, cero confusión</div><h3>Descubre aquí.<br/>Compra en Caribbean.</h3><p>CinemaFlow organiza la información. Caribbean Cinemas gestiona la disponibilidad final, el pago y la confirmación.</p><a href={OFFICIAL_CINEMA} target="_blank" rel="noreferrer" className="primary-btn">Ir a Caribbean Cinemas <ExternalLink size={14}/></a></div><div className="promo-art">🎟</div></section>
      </div>
      <footer className="bottom"><span><strong>CinemaFlow</strong> · Descubrimiento independiente de cartelera.</span><span>La compra, disponibilidad final y confirmación ocurren en las plataformas oficiales de Caribbean Cinemas.</span></footer>
    </main>
  );
}
