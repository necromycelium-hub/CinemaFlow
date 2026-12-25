import { useEffect, useRef, useState } from "react";
import { Armchair, ChevronDown, MapPin, RefreshCw, Ticket } from "lucide-react";
import { parseShowing, type CaribbeanMovie, type CaribbeanShowtime } from "@/lib/caribbean";
import { Artwork, formatDay, Sheet, timeLabel } from "./ui";
import type { Cinema } from "./page";

type Availability = { availableSeats: number; chartName: string };

function Venue({ cinema, shows, initial }: { cinema: Cinema; shows: CaribbeanShowtime[]; initial: boolean }) {
  const [open, setOpen] = useState(initial);
  const [availability, setAvailability] = useState<Record<string, Availability | null>>({});
  const [picked, setPicked] = useState("");
  const [android, setAndroid] = useState(false);
  useEffect(() => { setAndroid(navigator.userAgent.includes(" CinemaFlowAndroid/1")); },[]);
  const actions = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (picked && open) actions.current?.scrollIntoView({ block:"nearest" });
  }, [picked, open]);
  const group = shows.filter(s => s.cinemaId === cinema.id);
  const urls = group.map(s => encodeURIComponent(s.bookingUrl)).join(",");
  useEffect(() => {
    if (!open || !urls) return;
    const controller = new AbortController();
    const queue = urls.split(",");
    const load = async () => {
      while (queue.length && !controller.signal.aborted) {
        const value = queue.shift()!;
        const url = decodeURIComponent(value);
        const result = await fetch(`/api/seats?summary=1&bookingUrl=${value}`, {
          cache: "no-store", signal: controller.signal,
        }).then(r => r.ok ? r.json() : null).catch(() => null);
        if (!controller.signal.aborted) setAvailability(prev => ({ ...prev, [url]: result }));
      }
    };
    void load();
    void load();
    return () => controller.abort();
  }, [open, urls]);
  const active = group.find(s => s.bookingUrl === picked);
  const target = active && parseShowing(active.bookingUrl);
  return <div className="venue">
    <button className="venue-toggle" onClick={() => setOpen(!open)} aria-expanded={open}>
      <MapPin size={19}/><span><strong>{cinema.name}</strong><small>{cinema.city}</small></span>
      <small>{group.length} {group.length === 1 ? "función" : "funciones"}</small><ChevronDown size={18}/>
    </button>
    {open && <>
      <div className="times">
        {group.map(s => {
          const data = availability[s.bookingUrl];
          return <button key={s.bookingUrl} aria-pressed={picked === s.bookingUrl}
            disabled={data?.availableSeats === 0} onClick={() => setPicked(s.bookingUrl)}>
            {timeLabel(s.start)}
            <small>{data === undefined ? <><RefreshCw size={11} className="spin"/> Consultando</> : !data ? "Por confirmar" :
              data.availableSeats === 0 ? "Agotada" : `${data.availableSeats} libres`}</small>
          </button>;
        })}
      </div>
      {active && target && availability[picked]?.availableSeats !== 0 && <div ref={actions} className="time-actions">
        {android ? <>
          <a className="primary" href={`/mapa?bookingUrl=${encodeURIComponent(picked)}`}>
            <Armchair size={19}/> Elegir en CinemaFlow
          </a>
          <p>La app marca tus butacas en Caribbean. Tú eliges la tarifa y pagas.</p>
          <a className="text-link" href={target.seatMapUrl}>Comprar directamente en Caribbean</a>
        </> : <>
        <a className="primary" href={`/compra?bookingUrl=${encodeURIComponent(target.seatMapUrl)}`}>
          <Ticket size={19}/> Elegir asientos y comprar
        </a>
        <p>Elige una sola vez en el mapa de Caribbean, aquí en CinemaFlow.</p>
        <a className="text-link" href={`/mapa?bookingUrl=${encodeURIComponent(picked)}`}>
          <Armchair size={18}/> Ver mapa de CinemaFlow {availability[picked]?.chartName && " · " + availability[picked]?.chartName}
        </a>
        </>}
      </div>}
    </>}
  </div>;
}

export function Showtimes({ movie, cinemas, date, close }: {
  movie: CaribbeanMovie; cinemas: Cinema[]; date: string; close: () => void;
}) {
  const venues = cinemas.filter(c => movie.showtimes.some(s => s.cinemaId === c.id));
  return <Sheet close={close} label="Horarios y cines">
    <div className="sheet-heading">
      <Artwork src={movie.poster_path}/>
      <div><span className="eyebrow">{formatDay(date)}</span><h2>{movie.title}</h2></div>
    </div>
    <div className="sheet-scroll">
      {venues.map((cinema,i) => <Venue key={cinema.id} cinema={cinema} shows={movie.showtimes} initial={i === 0}/>)}
      <p className="hint">Hora local de República Dominicana. Caribbean confirma los precios y la disponibilidad al comprar.</p>
    </div>
  </Sheet>;
}
