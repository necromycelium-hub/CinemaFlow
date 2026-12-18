"use client";

import { useMemo, useState } from "react";
import { ArrowRight, CalendarDays, Check, ChevronDown, Clapperboard, Clock3, MapPin, Search, ShieldCheck, Star, Ticket, X } from "lucide-react";

type Movie = {
  id: number; title: string; genre: string; rating: string; runtime: string;
  classification: string; poster: string; score: string; badge?: string; synopsis: string;
};

const movies: Movie[] = [
  { id:1,title:"Dune: Part Two",genre:"Ciencia ficción",rating:"PG-13",runtime:"2h 46m",classification:"PG-13",score:"8.8",badge:"Imperdible",poster:"https://image.tmdb.org/t/p/w780/1pdfLvkbY9ohJlCjQH2CZjjYVvJ.jpg",synopsis:"Paul Atreides se une a los Fremen en un viaje de venganza y destino que cambiará el universo." },
  { id:2,title:"Spider-Man: Across the Spider-Verse",genre:"Animación",rating:"PG",runtime:"2h 20m",classification:"PG",score:"8.7",badge:"Favorita",poster:"https://image.tmdb.org/t/p/w780/8Vt6mWEReuy4Of61Lnj5Xj704m8.jpg",synopsis:"Miles Morales atraviesa el multiverso y conoce a un equipo de Spider-People encargado de proteger su existencia." },
  { id:3,title:"The Batman",genre:"Acción",rating:"PG-13",runtime:"2h 56m",classification:"PG-13",score:"7.8",poster:"https://image.tmdb.org/t/p/w780/74xTEgt7R36Fpooo50r9T25onhq.jpg",synopsis:"En su segundo año combatiendo el crimen, Batman descubre la corrupción que conecta a Gotham." },
  { id:4,title:"Poor Things",genre:"Drama",rating:"R",runtime:"2h 21m",classification:"R",score:"7.8",poster:"https://image.tmdb.org/t/p/w780/kCGlIMHnOm8JPXq3rXM6c5wMxcT.jpg",synopsis:"Una mujer extraordinaria emprende una aventura de autodescubrimiento y libertad." },
  { id:5,title:"Oppenheimer",genre:"Drama",rating:"R",runtime:"3h 00m",classification:"R",score:"8.3",poster:"https://image.tmdb.org/t/p/w780/ptpr0kGAckfQkJeJIt8st5dglvd.jpg",synopsis:"La historia del físico J. Robert Oppenheimer y el desarrollo de la primera bomba atómica." },
  { id:6,title:"Everything Everywhere All at Once",genre:"Ciencia ficción",rating:"R",runtime:"2h 19m",classification:"R",score:"7.8",poster:"https://image.tmdb.org/t/p/w780/w3LxiVYdWWRvEVdn5RYq6jIqkb1.jpg",synopsis:"Una inmigrante agotada descubre que debe conectar con versiones alternativas de sí misma para salvar el multiverso." },
  { id:7,title:"The Grand Budapest Hotel",genre:"Comedia",rating:"R",runtime:"1h 39m",classification:"R",score:"8.1",poster:"https://image.tmdb.org/t/p/w780/eWdyYQreja6JGCzqHw7B4F2Qx1s.jpg",synopsis:"Las aventuras de un legendario conserje y su joven protegido en un hotel europeo." },
  { id:8,title:"Interstellar",genre:"Ciencia ficción",rating:"PG-13",runtime:"2h 49m",classification:"PG-13",score:"8.7",poster:"https://image.tmdb.org/t/p/w780/gEU2QniE6E77NI6lCU6Mxfd9bqI.jpg",synopsis:"Un grupo de exploradores viaja más allá de esta galaxia para asegurar el futuro de la humanidad." }
];

const filters = ["Todas","Acción","Ciencia ficción","Drama","Animación","Comedia"];
const cinemas = ["Caribbean Cinemas - Downtown Center","Caribbean Cinemas - Galería 360","Caribbean Cinemas - Acrópolis","Caribbean Cinemas - Sambil","Caribbean Cinemas - Megacentro"];
const times = ["12:30 PM","2:45 PM","5:10 PM","7:30 PM","9:45 PM"];

export default function Home() {
  const [filter,setFilter] = useState("Todas");
  const [query,setQuery] = useState("");
  const [cinema,setCinema] = useState(cinemas[0]);
  const [date,setDate] = useState("2026-12-18");
  const [selected,setSelected] = useState<Movie|null>(null);
  const [showtime,setShowtime] = useState(times[2]);
  const [seats,setSeats] = useState<string[]>([]);
  const [searchApplied,setSearchApplied] = useState(false);

  const visible = useMemo(() => movies.filter(m => (filter==="Todas" || m.genre===filter) && m.title.toLowerCase().includes(query.toLowerCase())),[filter,query]);
  const openBooking = (movie:Movie) => { setSelected(movie); setSeats([]); setShowtime(times[2]); };
  const seatRows = ["A","B","C","D","E","F"];
  const toggleSeat = (seat:string) => setSeats(current => current.includes(seat) ? current.filter(s=>s!==seat) : current.length<8 ? [...current,seat] : current);
  const unavailable = ["A4","A5","B7","C2","C8","D5","E3","E4","F7"];
  const money = (seats.length*350).toLocaleString("en-US");

  return (
    <main className="shell">
      <div className="demo-banner">EXPERIENCIA DEMO · Cartelera, horarios y asientos ilustrativos; no se realizan reservas ni cobros reales.</div>
      <header className="topbar">
        <a className="brand" href="#"><span className="brand-mark"><Clapperboard size={18}/></span><span>Cinema<em>Flow</em></span></a>
        <nav className="nav"><a className="active" href="#cartelera">Cartelera</a><a href="#cines">Cines</a><a href="#promos">Promociones</a><a href="#club">CinemasClub</a></nav>
        <div className="top-actions"><button className="icon-btn" aria-label="Buscar" onClick={()=>document.getElementById("movie-search")?.focus()}><Search size={17}/></button><button className="login-btn" onClick={()=>alert("El acceso a cuenta estará disponible en una próxima versión.")}>Mi cuenta</button></div>
      </header>

      <section className="hero">
        <div className="hero-content">
          <div className="eyebrow"><span className="live-dot"/> Tu próxima historia empieza aquí</div>
          <h1>El cine se vive <span>mejor</span> en pantalla grande.</h1>
          <p>Descubre qué está en cartelera, encuentra tu cine y prepara tu próxima salida. Todo en un solo lugar.</p>
          <div className="hero-ctas"><a className="primary-btn" href="#cartelera"><Ticket size={16}/> Explorar cartelera <ArrowRight size={15}/></a><a className="secondary-btn" href="#cines"><MapPin size={15}/> Encontrar un cine</a></div>
          <div className="hero-note">HECHO PARA LOS QUE AMAN IR AL CINE · REPÚBLICA DOMINICANA</div>
        </div>
      </section>

      <div className="content">
        <section className="quick-search" aria-label="Buscar funciones">
          <div className="search-field"><Search size={17}/><div><label htmlFor="movie-search">Película</label><input id="movie-search" placeholder="¿Qué quieres ver?" value={query} onChange={e=>setQuery(e.target.value)}/></div></div>
          <div className="search-field"><MapPin size={17}/><div><label htmlFor="cinema-select">Cine</label><select id="cinema-select" value={cinema} onChange={e=>setCinema(e.target.value)}>{cinemas.map(c=><option key={c}>{c}</option>)}</select></div><ChevronDown size={13}/></div>
          <div className="search-field"><CalendarDays size={17}/><div><label htmlFor="date-select">Fecha</label><input id="date-select" type="date" value={date} min="2026-12-18" onChange={e=>setDate(e.target.value)}/></div></div>
          <button className="search-submit" onClick={()=>{setSearchApplied(true);document.getElementById("cartelera")?.scrollIntoView({behavior:"smooth"});}}><Search size={15}/> Buscar</button>
        </section>
        <section className="section" id="cartelera">
          <div className="section-head"><div><div className="kicker">Ahora en pantalla</div><h2>La cartelera</h2><div className="subtle">{searchApplied ? `Resultados para ${cinema} · ${date}` : "Historias que merecen verse en grande."}</div></div><a className="text-link" href="#cartelera">Ver todas <ArrowRight size={14}/></a></div>
          <div className="filters">{filters.map(f=><button key={f} className={`filter ${filter===f?"selected":""}`} onClick={()=>setFilter(f)}>{f}</button>)}</div>
          <div className="movie-grid">
            {visible.map(movie=><article className="movie-card" key={movie.id} onClick={()=>openBooking(movie)} onKeyDown={e=>e.key==="Enter"&&openBooking(movie)} role="button" tabIndex={0} aria-label={`Ver funciones de ${movie.title}`}>
              <div className="poster" style={{backgroundImage:`url("${movie.poster}")`}}>
                <div className="poster-top">{movie.badge&&<span className="tag">{movie.badge}</span>}<span className="rating"><Star size={10} fill="currentColor"/>{movie.score}</span></div>
                <div className="poster-bottom"><small>{movie.genre} · {movie.runtime}</small><strong>{movie.title}</strong></div>
              </div>
              <div className="movie-meta"><span>{movie.classification}</span><span>Ver horarios <ArrowRight size={11}/></span></div>
            </article>)}
            {visible.length===0&&<div className="empty-state">No encontramos películas con ese nombre. Prueba otra búsqueda.</div>}
          </div>
        </section>

        <section className="promo" id="promos"><div><div className="kicker">Una salida, mil recuerdos</div><h3>El plan perfecto empieza<br/>con una buena película.</h3><p>Explora funciones y arma tu próxima experiencia.</p><a href="#cartelera" className="primary-btn">Ver cartelera <ArrowRight size={14}/></a></div><div className="promo-art">🎟</div></section>
        <section className="section" id="cines"><div className="section-head"><div><div className="kicker">Cerca de ti</div><h2>Encuentra tu cine</h2><div className="subtle">Selecciona una ubicación para explorar sus funciones.</div></div></div><div className="filters">{cinemas.map(c=><button key={c} className={`filter ${cinema===c?"selected":""}`} onClick={()=>{setCinema(c);document.getElementById("cartelera")?.scrollIntoView({behavior:"smooth"});}}><MapPin size={11} style={{display:"inline",marginRight:5}}/>{c.replace("Caribbean Cinemas - ","")}</button>)}</div></section>
        <section className="section" id="club"><div className="section-head"><div><div className="kicker">Más cine, más beneficios</div><h2>CinemasClub</h2><div className="subtle">Tu experiencia de cine puede tener aún más ventajas.</div></div><span className="text-link"><ShieldCheck size={14}/> Próximamente</span></div></section>
      </div>
      <footer className="bottom"><span><strong>CinemaFlow</strong> · Una experiencia independiente de exploración de cine.</span><span>Proyecto no afiliado a Caribbean Cinemas. Marcas y contenidos pertenecen a sus titulares.</span></footer>

      {selected&&<div className="modal-backdrop" onClick={e=>e.target===e.currentTarget&&setSelected(null)}>
        <section className="modal" role="dialog" aria-modal="true" aria-labelledby="booking-title">
          <div className="modal-head"><div><div className="kicker">Selecciona tu función</div><h3 id="booking-title">Prepara tu visita</h3></div><button className="close-btn" aria-label="Cerrar" onClick={()=>setSelected(null)}><X size={17}/></button></div>
          <div className="modal-body">
            <div className="booking-info"><div className="mini-poster" style={{backgroundImage:`url("${selected.poster}")`}}/><div><h4>{selected.title}</h4><p>{selected.genre} · {selected.runtime} · {selected.classification}</p><p style={{marginTop:7}}><MapPin size={11} style={{display:"inline"}}/> {cinema}</p></div></div>
            <div className="search-field" style={{border:0,padding:"8px 0"}}><CalendarDays size={16}/><div><label htmlFor="booking-date">Fecha de función</label><input id="booking-date" type="date" min="2026-12-18" value={date} onChange={e=>setDate(e.target.value)}/></div></div>
            <div className="filters" style={{paddingTop:12}}>{times.map(t=><button key={t} className={`filter ${showtime===t?"selected":""}`} onClick={()=>setShowtime(t)}><Clock3 size={11} style={{display:"inline",marginRight:5}}/>{t}</button>)}</div>
            <div className="screen">PANTALLA</div>
            <div className="seat-map">{seatRows.map((row,i)=><div className="seat-row" key={row}><span className="row-label">{row}</span>{Array.from({length:8},(_,j)=>{const seat=`${row}${j+1}`;const taken=unavailable.includes(seat);return <button key={seat} disabled={taken} aria-label={`Asiento ${seat}${taken?" ocupado":""}`} className={`seat ${seats.includes(seat)?"chosen":""}`} onClick={()=>toggleSeat(seat)}>{seats.includes(seat)?<Check size={12}/>:j+1}</button>;})}</div>)}</div>
            <div className="seat-legend"><span><i className="legend-dot"/> Disponible</span><span><i className="legend-dot taken"/> No disponible</span><span><i className="legend-dot pick"/> Tu selección</span></div>
            <div className="notice">Vista de demostración: los asientos y horarios son ilustrativos. No están conectados al inventario real del cine ni garantizan disponibilidad.</div>
          </div>
          <div className="booking-foot"><div><small>{seats.length} asiento(s) seleccionado(s) · RD$350 c/u</small><strong>RD${money}</strong></div><button className="primary-btn" onClick={()=>alert("Esta es una demostración. La reserva y el pago se habilitarán cuando exista una integración oficial autorizada.")} disabled={seats.length===0} style={{opacity:seats.length===0?.45:1,cursor:seats.length===0?"not-allowed":"pointer"}}>Continuar <ArrowRight size={14}/></button></div>
        </section>
      </div>}
    </main>
  );
}