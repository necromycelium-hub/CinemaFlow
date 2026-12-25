"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { CalendarDays, ChevronDown, ChevronLeft, ChevronRight, Film, Heart, MapPin, RefreshCw, Search, Ticket, X } from "lucide-react";
import { todayInDominicanRepublic, type CaribbeanMovie } from "@/lib/caribbean";
import { Artwork, Brand, formatDay, timeLabel } from "./ui";
import { Showtimes } from "./showtimes";

export type Cinema = { id: string; name: string; city: string };
type Catalog = { movies: CaribbeanMovie[]; cinemas: Cinema[]; missing: string[] };
const LIST = "cinemaflow:favorites";
const FILTERS = "cinemaflow:filters";
const normalize = (text: string) => text.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase();

function Meta({ movie }: { movie: CaribbeanMovie }) {
  return <span className="meta">
    {movie.rating && <b>{movie.rating}</b>}
    {movie.genre && <span>{movie.genre}</span>}
    {movie.duration && <span>{movie.duration}</span>}
  </span>;
}

export default function Home() {
  const [catalog, setCatalog] = useState<Catalog>();
  const [now, setNow] = useState(0);
  const [refresh, setRefresh] = useState(0);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [cinema, setCinema] = useState("");
  const [date, setDate] = useState("");
  const [query, setQuery] = useState("");
  const [selected, setSelected] = useState("");
  const [favorites, setFavorites] = useState<string[]>([]);
  const [savedOnly, setSavedOnly] = useState(false);
  const [slide, setSlide] = useState(0);
  const [searching, setSearching] = useState(false);
  const gesture = useRef<number | null>(null);
  const search = useRef<HTMLInputElement>(null);

  useEffect(() => {
    setNow(Date.now());
    try {
      const saved = JSON.parse(localStorage.getItem(LIST) || "[]");
      if (Array.isArray(saved)) setFavorites(saved.filter(s => typeof s === "string"));
      const filters = JSON.parse(sessionStorage.getItem(FILTERS) || "{}");
      if (filters.date >= todayInDominicanRepublic()) setDate(filters.date);
      if (typeof filters.cinema === "string") setCinema(filters.cinema);
      if (typeof filters.query === "string") setQuery(filters.query);
      setSavedOnly(!!filters.savedOnly);
      if (new URLSearchParams(location.search).has("horarios")) setSelected(filters.selected || "");
    } catch { /* Browsing also works without storage. */ }
    const update = () => setNow(Date.now());
    const timer = setInterval(update, 30000);
    window.addEventListener("pageshow", update);
    document.addEventListener("visibilitychange", update);
    return () => {
      clearInterval(timer);
      window.removeEventListener("pageshow", update);
      document.removeEventListener("visibilitychange", update);
    };
  }, []);

  useEffect(() => {
    const controller = new AbortController();
    setLoading(true);
    setError("");
    fetch("/api/movies?include=showtimes" + (refresh ? "&refresh=1" : ""), { signal: controller.signal })
      .then(async response => {
        if (!response.ok) throw new Error();
        const result: Catalog = await response.json();
        if (!controller.signal.aborted) {
          setCatalog(result);
          setCinema(id => result.cinemas.some(c => c.id === id) ? id : "");
          setNow(Date.now());
        }
      })
      .catch(() => { if (!controller.signal.aborted) setError("No pudimos actualizar la cartelera de Caribbean."); })
      .finally(() => { if (!controller.signal.aborted) setLoading(false); });
    return () => controller.abort();
  }, [refresh]);

  const upcoming = useMemo(() => (catalog?.movies ?? []).map(movie => ({
    ...movie, showtimes: movie.showtimes.filter(s => s.startsAt > now && (!cinema || s.cinemaId === cinema)),
  })).filter(m => m.showtimes.length), [catalog, cinema, now]);
  const dates = Array.from(new Set(upcoming.flatMap(m => m.showtimes.map(s => s.date)))).sort();
  const day = date || dates[0] || todayInDominicanRepublic();
  const activeCinema = catalog?.cinemas.find(c => c.id === cinema);
  const movies = upcoming.map(movie => ({ ...movie, showtimes: movie.showtimes.filter(s => s.date === day) }))
    .filter(m => m.showtimes.length && (!savedOnly || favorites.includes(m.id)) && normalize(m.title).includes(normalize(query.trim())))
    .sort((a,b) => b.showtimes.length - a.showtimes.length || a.title.localeCompare(b.title,"es"));
  const featured = movies.slice(0,5);
  const index = slide % (featured.length || 1);
  const current = featured[index];
  const activeMovie = movies.find(m => m.id === selected);
  const today = todayInDominicanRepublic();
  const tomorrow = new Date(Date.parse(today + "T12:00:00Z") + 86400000).toISOString().slice(0,10);
  const changeSlide = (by: number) => setSlide((index + by + featured.length) % featured.length);
  const showHero = !!current && !savedOnly && !query.trim() && !searching;
  const reset = () => { setSlide(0); setQuery(""); setSearching(false); setSavedOnly(false); setDate(""); setCinema(""); };

  useEffect(() => {
    if (!catalog) return;
    try { sessionStorage.setItem(FILTERS, JSON.stringify({ cinema, date: day, query, selected, savedOnly })); } catch {}
  }, [catalog, cinema, day, query, selected, savedOnly]);

  function favoriteButton(movie: CaribbeanMovie) {
    const on = favorites.includes(movie.id);
    return <button className={`icon favorite ${on ? "on" : ""}`} aria-pressed={on}
      aria-label={`${on ? "Quitar de" : "Guardar en"} Mi lista · ${movie.title}`}
      onClick={() => {
        const next = on ? favorites.filter(id => id !== movie.id) : [...favorites, movie.id];
        setFavorites(next);
        try { localStorage.setItem(LIST, JSON.stringify(next)); } catch {}
      }}><Heart size={19} fill={on ? "currentColor" : "none"}/></button>;
  }

  return <main className="home">
    <header className="wrap topbar">
      <Brand/>
      <nav aria-label="Secciones">
        <button className={!savedOnly ? "active" : ""} onClick={() => setSavedOnly(false)}>Cartelera</button>
        <button className={savedOnly ? "active" : ""} aria-pressed={savedOnly}
          onClick={() => { setSavedOnly(!savedOnly); setQuery(""); setSearching(false); }}>
          <Heart size={17} fill={savedOnly ? "currentColor" : "none"}/> Mi lista{favorites.length > 0 && <b>{favorites.length}</b>}
        </button>
      </nav>
      <label className="cinema-select">
        <MapPin size={17}/><span>{activeCinema?.name || "Todos los cines"}</span><ChevronDown size={16}/>
        <select aria-label="Cine" value={cinema} onChange={event => { setCinema(event.target.value); setDate(""); setSlide(0); }}>
          <option value="">Todos los cines</option>
          {catalog?.cinemas.map(c => <option key={c.id} value={c.id}>{c.name} · {c.city}</option>)}
        </select>
      </label>
    </header>

    {!catalog && loading && <section className="wrap loading" role="status"><div/><span><RefreshCw size={18} className="spin"/> Buscando funciones en República Dominicana…</span></section>}
    {showHero && <section className="wrap marquee" aria-label="Películas destacadas"
      onTouchStart={e => { gesture.current = e.touches[0].clientX; }}
      onTouchEnd={e => {
        if (gesture.current === null) return;
        const dx = e.changedTouches[0].clientX - gesture.current;
        if (Math.abs(dx) > 50) changeSlide(dx < 0 ? 1 : -1);
        gesture.current = null;
      }}>
      <Artwork src={current.poster_path} large/>
      <div className="feature">
        <span className="eyebrow"><i/> En cartelera</span>
        <h1>{current.title}</h1>
        <Meta movie={current}/>
        <div className="hero-actions">
          <button className="primary" onClick={() => setSelected(current.id)}><Ticket size={19}/> Ver horarios</button>
          {favoriteButton(current)}
        </div>
      </div>
      {featured.length > 1 && <div className="slider">
        <button className="icon" aria-label="Película anterior" onClick={() => changeSlide(-1)}><ChevronLeft/></button>
        <div className="marks">{featured.map((film, i) => <button key={film.id} className={i === index ? "active" : ""} aria-label={film.title} onClick={() => setSlide(i)}><i/></button>)}</div>
        <button className="icon" aria-label="Película siguiente" onClick={() => changeSlide(1)}><ChevronRight/></button>
      </div>}
    </section>}

    {(catalog || error) && <section className="wrap listings" aria-label="Cartelera">
      <div className="section-title">
        <h2>{savedOnly ? "Mi lista" : "Cartelera"} <small>{movies.length}</small></h2>
        <div className={`search ${searching || query ? "visible" : ""}`}>
          <button aria-label="Buscar película" className="icon" onClick={() => { setSearching(true); requestAnimationFrame(() => search.current?.focus()); }}><Search size={19}/></button>
          <input ref={search} aria-label="Buscar por título" type="text" value={query} placeholder="Buscar película"
            onChange={e => setQuery(e.target.value)} onKeyDown={e => { if (e.key === "Escape") { setQuery(""); setSearching(false); }}}/>
          {(query || searching) && <button className="icon" aria-label="Cerrar búsqueda" onClick={() => { setQuery(""); setSearching(false); }}><X size={18}/></button>}
        </div>
        <button aria-label="Actualizar cartelera" className="icon refresh" disabled={loading} onClick={() => setRefresh(n => n + 1)}><RefreshCw size={17} className={loading ? "spin" : ""}/></button>
      </div>
      {catalog && <div className="dates" aria-label="Fecha de la función">
        {Array.from(new Set([...dates,day])).sort().map(d =>
          <button key={d} aria-pressed={day === d} onClick={() => { setDate(d); setSlide(0); }}>
            {d === today || d === tomorrow ? <><strong>{d === today ? "Hoy" : "Mañana"}</strong> · {formatDay(d,true)}</> : formatDay(d)}
          </button>)}
        <label className="calendar"><CalendarDays size={18}/>Otra fecha
          <input aria-label="Otra fecha" type="date" min={today} value={day} onChange={e => { setDate(e.target.value); setSlide(0); }}/>
        </label>
      </div>}
      {error && <div role="alert" className="notice">{error} <button onClick={() => setRefresh(n => n + 1)}>Reintentar</button></div>}
      {!!catalog?.missing.length && <p className="notice">Faltan horarios de {catalog.cinemas.filter(c => catalog.missing.includes(c.id)).map(c => c.name).join(", ")}.</p>}
      <div className="films">
        {movies.map(movie => {
          const count = new Set(movie.showtimes.map(s => s.cinemaId)).size;
          return <article className="film" key={movie.id}>
            <button className="film-link" onClick={() => setSelected(movie.id)} aria-label={`Ver horarios de ${movie.title}`}>
              <span className="still">
                <Artwork src={movie.poster_path}/>
                {movie.rating && <span className="rating">{movie.rating}</span>}
              </span>
              <strong>{movie.title}</strong>
              <span className="film-info">{[movie.genre, movie.duration].filter(Boolean).join(" · ") || "En cartelera"}</span>
              <span className="next-show">{cinema ? timeLabel(movie.showtimes[0].start) : count + (count === 1 ? " cine" : " cines")} <ChevronRight size={15}/></span>
            </button>
            {favoriteButton(movie)}
          </article>;
        })}
      </div>
      {catalog && !movies.length && <div className="empty">
        {savedOnly ? <Heart/> : <Film/>}
        <h3>{savedOnly && !favorites.length ? "Guarda películas con el corazón" : query ? "No hay coincidencias" : "No hay funciones para estos filtros"}</h3>
        <button className="secondary" onClick={reset}>Ver toda la cartelera</button>
      </div>}
    </section>}
    <footer className="wrap footer">CinemaFlow · República Dominicana<span>Horarios y venta de entradas en <a href="https://rd.caribbeancinemas.com/">Caribbean Cinemas</a></span></footer>

    {activeMovie && catalog && <Showtimes movie={activeMovie} date={day} cinemas={catalog.cinemas} close={() => {
      setSelected("");
      if (location.search) window.history.replaceState(null, "", "/");
    }}/>}
  </main>;
}
