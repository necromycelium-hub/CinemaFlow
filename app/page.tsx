"use client";

import { useEffect, useMemo, useState } from "react";
import { ArrowRight, CalendarDays, Clapperboard, MapPin, Search, Star, Ticket, ExternalLink, RefreshCw } from "lucide-react";

type Cinema = {
  id: number; name: string; city?: string | null; address?: string | null;
  url?: string | null; showtime_count?: number;
};
type Movie = {
  id: number; title: string; original_title?: string; overview?: string;
  poster_path?: string | null; backdrop_path?: string | null; release_date?: string;
  vote_average?: number; genre_ids?: number[]; original_language?: string;
};
type Showtime = {
  date: string; start: string; end?: string | null; auditorium?: string | null;
  formats?: string[]; audio?: string | null; subtitles?: string | null;
  language?: string | null; price?: number | null; currency?: string | null;
  sold_out?: boolean; bookingUrl?: string | null;
};
type CinemaMovie = {
  id: number | null; title: string; listedTitle: string; posterPath?: string | null;
  releaseDate?: string | null; rating?: number | null; showtimes: Showtime[];
};

const OFFICIAL_CINEMA = "https://rd.caribbeancinemas.com/";
const posterUrl = (path?: string | null) => path ? (path.startsWith("http") ? path : `https://image.tmdb.org/t/p/w500${path}`) : "";
const dateToday = () => {
  const now = new Date();
  const local = new Date(now.getTime() - now.getTimezoneOffset() * 60000);
  return local.toISOString().slice(0, 10);
};
const timeLabel = (value: string) => {
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? value : new Intl.DateTimeFormat("es-DO", { hour: "numeric", minute: "2-digit", timeZone: "America/Santo_Domingo" }).format(date);
};
const normalizeTitle = (value: string) => value.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().replace(/[^a-z0-9]+/g, " ").trim();
const moneyLabel = (amount?: number | null, currency?: string | null) => {
  if (amount == null) return "Precio en Caribbean";
  return new Intl.NumberFormat("es-DO", { style: "currency", currency: currency || "DOP", maximumFractionDigits: 0 }).format(amount);
};

export default function Home() {
  const [cinemas, setCinemas] = useState<Cinema[]>([]);
  const [movies, setMovies] = useState<Movie[]>([]);
  const [screenings, setScreenings] = useState<CinemaMovie[]>([]);
  const [cinemaId, setCinemaId] = useState("");
  const [date, setDate] = useState(dateToday);
  const [query, setQuery] = useState("");
  const [selectedMovie, setSelectedMovie] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [showtimeLoading, setShowtimeLoading] = useState(false);
  const [error, setError] = useState("");
  const [showtimeError, setShowtimeError] = useState("");
  const [sourceReady, setSourceReady] = useState(false);

  useEffect(() => {
    let active = true;
    fetch("/api/cinemas")
      .then(async r => { const d = await r.json(); if (!r.ok) throw new Error(d.error || "No se pudo cargar el directorio."); return d; })
      .then(data => {
        if (!active) return;
        const nextCinemas = data.cinemas || [];
        setCinemas(nextCinemas);
        if (nextCinemas.length) setCinemaId(nextCinemas[0].id);
        setSourceReady(true);
        setError("");
      })
      .catch(e => { if (active) setError(e instanceof Error ? e.message : "No se pudo conectar con Caribbean Cinemas."); })
      .finally(() => { if (active) setLoading(false); });
    return () => { active = false; };
  }, []);

  useEffect(() => {
    let active = true;
    fetch(`/api/movies?date=${encodeURIComponent(date)}`)
      .then(async r => { const d = await r.json(); if (!r.ok) throw new Error(d.error || "No se pudo cargar la cartelera."); return d; })
      .then(data => { if (active) setMovies(data.movies || []); })
      .catch(e => { if (active) setError(e instanceof Error ? e.message : "No se pudo conectar con la cartelera."); });
    return () => { active = false; };
  }, [date]);

  useEffect(() => {
    if (!cinemaId) return;
    let active = true;
    setShowtimeLoading(true);
    setShowtimeError("");
    const params = new URLSearchParams({ cinemaId, date });
    fetch(`/api/screenings?${params.toString()}`)
      .then(async r => { const d = await r.json(); if (!r.ok) throw new Error(d.error || "No se pudieron cargar las funciones."); return d; })
      .then(data => { if (active) setScreenings(data.movies || []); })
      .catch(e => { if (active) { setScreenings([]); setShowtimeError(e instanceof Error ? e.message : "Funciones no disponibles."); } })
      .finally(() => { if (active) setShowtimeLoading(false); });
    return () => { active = false; };
  }, [cinemaId, date]);

  const selectedCinema = cinemas.find(c => String(c.id) === cinemaId);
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
          poster_path: screening.posterPath,
          release_date: screening.releaseDate ?? undefined,
          vote_average: screening.rating ?? undefined,
        });
        knownTitles.add(key);
      }
    });
    const needle = normalizeTitle(query);
    return combined.filter(movie => normalizeTitle(movie.title).includes(needle));
  }, [movies, screenings, query]);
  const openOfficial = (url?: string | null) => window.open(url || OFFICIAL_CINEMA, "_blank", "noopener,noreferrer");

  return (
    <main className="shell">
      <div className="live-banner"><span className="live-dot"/> DATOS PÚBLICOS DE CARIBBEAN CINEMAS · COMPRA OFICIAL</div>
      <header className="topbar">
        <a className="brand" href="#"><span className="brand-mark"><Clapperboard size={18}/></span><span>Cinema<em>Flow</em></span></a>
        <nav className="nav"><a className="active" href="#cartelera">Cartelera</a><a href="#cines">Cines</a><a href="#como-funciona">Cómo funciona</a></nav>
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
          <div className="section-head"><div><div className="kicker">Cartelera dominicana</div><h2>Ahora en pantalla</h2><div className="subtle">{selectedCinema?.name || "Selecciona un cine"} · {date}</div></div><span className="text-link"><RefreshCw size={13}/> Actualización automática</span></div>
          {error && <div className="api-state error"><strong>No pudimos conectar con la fuente de cartelera.</strong><span>{error}</span><small>La aplicación no sustituye los datos reales por películas u horarios inventados.</small></div>}
          {loading && <div className="api-state"><RefreshCw className="spin" size={18}/> Cargando cartelera y cines…</div>}
          {!loading && !error && <div className="movie-toolbar"><span>{filteredMovies.length} películas encontradas</span><span>{showtimeLoading ? "Consultando funciones…" : screenings.length ? `${screenings.reduce((n,m)=>n+m.showtimes.length,0)} funciones para este cine` : "Sin funciones publicadas para esta fecha"}</span></div>}
          {showtimeError && <div className="api-state error"><span>{showtimeError}</span></div>}
          {!loading && !error && <div className="movie-grid">
            {filteredMovies.map(movie => {
              const cinemaMovie = screenings.find(m => normalizeTitle(m.title) === normalizeTitle(movie.title));
              const isOpen = selectedMovie === movie.id;
              const poster = posterUrl(movie.poster_path);
              return <article className={`movie-card live-movie ${isOpen?"expanded":""}`} key={movie.id}>
                <button className="movie-pick" onClick={()=>setSelectedMovie(isOpen?null:movie.id)} aria-expanded={isOpen}>
                  <div className="poster" style={poster?{backgroundImage:`url("${poster}")`}:undefined}>
                    <div className="poster-top">{movie.vote_average ? <span className="rating"><Star size={10} fill="currentColor"/>{movie.vote_average.toFixed(1)}</span> : null}</div>
                    <div className="poster-bottom"><small>{movie.release_date || (movie.cinemaCount ? `${movie.cinemaCount} cines · ${movie.showtimeCount || 0} funciones` : "En cartelera")}</small><strong>{movie.title}</strong></div>
                  </div>
                  <div className="movie-meta"><span>{movie.original_language?.toUpperCase() || "CARIBBEAN"}</span><span>{isOpen?"Ocultar funciones":"Ver funciones"} <ArrowRight size={11}/></span></div>
                </button>
                {isOpen && <div className="showtime-panel">
                  {showtimeLoading ? <span className="subtle">Cargando funciones…</span> :
                    cinemaMovie?.showtimes?.length ? cinemaMovie.showtimes.map((show,i)=><div className="showtime-row" key={`${show.start}-${i}`}>
                      <div><strong>{timeLabel(show.start)}</strong><small>{[show.auditorium, ...(show.formats||[]), show.audio, show.subtitles].filter(Boolean).join(" · ") || "Detalles en Caribbean"}</small><small>{moneyLabel(show.price,show.currency)}</small></div>
                      <button className="buy-btn" onClick={()=>openOfficial(show.bookingUrl)} disabled={show.sold_out}>{show.sold_out?"Agotada":"Comprar"} <ExternalLink size={12}/></button>
                    </div>) : <div className="no-showtimes">No encontramos funciones publicadas para esta película, cine y fecha. <a href={OFFICIAL_CINEMA} target="_blank" rel="noreferrer">Ver en Caribbean <ExternalLink size={11}/></a></div>}
                </div>}
              </article>;
            })}
            {!filteredMovies.length && <div className="empty-state">No hay películas que coincidan con tu búsqueda.</div>}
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
