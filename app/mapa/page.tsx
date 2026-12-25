"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import Link from "next/link";
import { ArrowLeft, ArrowUpRight, Check, Copy, ExternalLink, Puzzle, RefreshCw, Smartphone, X } from "lucide-react";
import { parseShowing } from "@/lib/caribbean";
import { MAX_SEATS, parseSelection, reconcile, type PickedSeat, type Seat, type Snapshot } from "@/lib/seats";
import { Artwork, Brand, formatDay, Sheet, timeLabel } from "../ui";
import { saveGuide } from "../compra/guide";
import { androidLink, inAndroidApp, takeImportedSelection } from "./android";
import { Auditorium } from "./auditorium";
import "./mapa.css";

function restore(data: Snapshot) {
  try {
    const saved = JSON.parse(sessionStorage.getItem("cinemaflow:picks:" + data.showingId) || "null");
    if (saved?.chartId === data.chartId && parseSelection(saved.seats)) return saved.seats;
  } catch {}
  return [];
}

function carry(path: string, labels: string[], until: number) {
  return new Promise<boolean>(resolve => {
    const root = document.documentElement;
    const finish = (ok: boolean) => {
      window.clearTimeout(timer);
      document.removeEventListener("cf:stored", acknowledge);
      delete root.dataset.cfRequest;
      resolve(ok);
    };
    const acknowledge = () => finish(true);
    const timer = window.setTimeout(() => finish(false), 2400);
    document.addEventListener("cf:stored", acknowledge, { once: true });
    root.dataset.cfRequest = JSON.stringify({ path, labels, until });
    document.dispatchEvent(new Event("cf:send"));
  });
}

export default function SeatMapPage() {
  const [map, setMap] = useState<Snapshot>();
  const [selected, setSelected] = useState<PickedSeat[]>([]);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [busy, setBusy] = useState<"loading"|"checkout"|"">("loading");
  const [auto, setAuto] = useState(false);
  const [android, setAndroid] = useState(false);
  const [androidWeb, setAndroidWeb] = useState(false);
  const [help, setHelp] = useState(false);
  const [copied, setCopied] = useState(false);
  const [official, setOfficial] = useState("");
  const [expired, setExpired] = useState(false);
  const lock = useRef(false);
  const current = useRef<{ chartId: string; showingId: string; seats: PickedSeat[] } | null>(null);
  const [manual, setManual] = useState(false);
  const labels = selected.map(s => s.label).join(", ");
  const purchaseUrl = "/compra?desde=mapa&bookingUrl=" + encodeURIComponent(official);

  const load = useCallback(async (signal?: AbortSignal) => {
    if (lock.current) return;
    setError(""); setNotice(""); setBusy("loading"); setManual(false);
    try {
      const url = new URLSearchParams(location.search).get("bookingUrl") || "";
      const showing = parseShowing(url);
      if (!showing) throw new Error("Elige una película y un horario para ver la sala.");
      setOfficial(showing.seatMapUrl);
      const response = await fetch(`/api/seats?bookingUrl=${encodeURIComponent(url)}`, { signal, cache: "no-store" });
      const data = await response.json();
      if (signal?.aborted) return;
      setExpired(response.status === 410);
      if (!response.ok || data.status !== "live" || data.showingId !== showing.showingId) {
        throw new Error(data.error || "Mapa no disponible.");
      }
      const stored = current.current;
      const imported = takeImportedSelection(data);
      const previous = imported ?? (stored && stored.showingId === data.showingId && stored.chartId === data.chartId ? stored.seats : restore(data));
      const retained = reconcile(data.rows, previous);
      setMap(data);
      setSelected(retained);
      if (imported && !imported.length) setNotice("La selección venció o cambió la sala. Vuelve a elegir.");
      else if (previous.length !== retained.length) setNotice("Quitamos los asientos que dejaron de estar libres.");
      else if (new URLSearchParams(location.search).get("app")==="missing") {
        setNotice("No se abrió la app. Puedes seguir con la guía web.");
        history.replaceState(history.state,"","/mapa?bookingUrl=" + encodeURIComponent(url));
      }
    } catch (e) {
      if (!signal?.aborted) setError(e instanceof Error && !(e instanceof TypeError) ? e.message : "No se pudo actualizar la sala.");
    } finally { if (!signal?.aborted) setBusy(""); }
  }, []);

  useEffect(() => {
    const controller = new AbortController();
    setAndroidWeb(/Android/i.test(navigator.userAgent) && !inAndroidApp());
    const detect = () => {
      setAuto(document.documentElement.dataset.cfReady === "1");
      setAndroid(document.documentElement.dataset.cfAndroid === "1");
    };
    const resume = (event: PageTransitionEvent) => {
      if (event.persisted) { lock.current = false; void load(controller.signal); }
    };
    document.addEventListener("cf:ready", detect);
    window.addEventListener("pageshow", resume);
    detect();
    void load(controller.signal);
    return () => {
      controller.abort();
      document.removeEventListener("cf:ready", detect);
      window.removeEventListener("pageshow", resume);
    };
  }, [load]);

  useEffect(() => {
    if (!map) return;
    current.current = { showingId: map.showingId, chartId: map.chartId, seats: selected };
    try {
      sessionStorage.setItem("cinemaflow:picks:" + map.showingId, JSON.stringify({ chartId: map.chartId, seats: selected }));
    } catch {}
  }, [map, selected]);

  useEffect(() => {
    if (!map) return;
    const timer = setInterval(() => { if (map.startsAt <= Date.now()) setExpired(true); }, 15000);
    return () => clearInterval(timer);
  }, [map]);

  function remove(id: string) {
    if (busy) return;
    setSelected(selected.filter(s => s.id !== id));
    setError(""); setNotice(""); setManual(false);
  }

  function toggle(seat: Seat) {
    if (busy || expired || seat.status !== "available") return;
    if (selected.some(s => s.id === seat.id)) return remove(seat.id);
    if (selected.length >= MAX_SEATS) return setError("Puedes elegir hasta 10 asientos.");
    setError(""); setNotice(""); setManual(false);
    setSelected([...selected, { id: seat.id, label: seat.label }]);
  }

  async function checkout() {
    if (!map || lock.current || busy || expired || !selected.length) return;
    lock.current = true;
    setBusy("checkout"); setError(""); setNotice(""); setManual(false);
    let leaving = false;
    try {
      const response = await fetch("/api/seats/handoff", {
        method: "POST", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ bookingUrl: map.bookingUrl, chartId: map.chartId, seats: selected }),
        signal: AbortSignal.timeout(20000),
      });
      const result = await response.json();
      if (response.status === 409) {
        setMap(result.snapshot); setSelected(result.seats); setNotice(result.error); return;
      }
      if (response.status === 410) { setExpired(true); return; }
      if (!response.ok || result.status !== "validated" || result.checkoutUrl !== official ||
          result.showingId !== map.showingId || JSON.stringify(result.selectedSeats) !== JSON.stringify(selected.map(s => s.label))) {
        setError(result.error || "No pudimos validar tus asientos. Actualiza la sala."); return;
      }
      if (auto && !(await carry(new URL(official).pathname, result.selectedSeats, result.expiresAt))) {
        setError("No se pudo pasar la selección. Puedes continuar manualmente o volver a intentar.");
        setManual(true); return;
      }
      if (!auto) saveGuide(official, result.selectedSeats, result.expiresAt);
      window.location.assign(auto ? official : purchaseUrl);
      leaving = true;
    } catch { setError("No pudimos conectar con Caribbean. Inténtalo de nuevo."); }
    finally { if (!leaving) { lock.current = false; setBusy(""); } }
  }

  async function copy() {
    try { await navigator.clipboard.writeText(labels); setCopied(true); setTimeout(() => setCopied(false), 2000); }
    catch { setNotice("Selecciona y copia los números de asiento manualmente."); }
  }

  return <main className="map-page">
    <header className="wrap map-top">
      <Link className="icon" href="/?horarios" aria-label="Volver a los horarios"><ArrowLeft size={21}/></Link>
      <Brand/>
      <button className="icon" aria-label="Actualizar mapa" disabled={!!busy || !official || expired} onClick={() => void load()}>
        <RefreshCw size={18} className={busy === "loading" ? "spin" : ""}/>
      </button>
    </header>
    {!map || expired ? <section className="empty wrap" role="status">
      {busy && !expired ? <><RefreshCw className="spin"/><p>Consultando la sala…</p></> : <>
        <h2>{expired ? "Esta función ya no está en cartelera" : error}</h2>
        {official && !expired && <a className="primary" href={official}>Ver en Caribbean <ArrowUpRight size={18}/></a>}
        <Link className="secondary" href="/">Volver a la cartelera</Link>
      </>}
    </section> : <div className="map-content wrap">
      <section className="map-title">
        <Artwork src={map.poster}/>
        <div><h1>{map.movie}</h1>
          <p>{map.cinema} <span>·</span> {formatDay(map.date)} <span>·</span> {timeLabel(map.time)}</p>
        </div>
      </section>
      <Auditorium key={map.chartId} data={map} selected={selected} toggle={toggle} busy={!!busy}/>
      <aside className="order">
        <div className="order-intro">
          <h2>Elige tus asientos</h2>
          <p>La disponibilidad puede cambiar. La compra se confirma en Caribbean.</p>
        </div>
        <div className="order-controls">
          <div className="selection-info">
            {auto ? <strong className="auto"><Check size={16}/> Preselección activa</strong> :
              androidWeb && selected.length && !busy ?
              <a className="activate" href={androidLink(map,selected,location.origin)}><Smartphone size={16}/>Abrir en app Android</a> :
              <button className="activate" onClick={() => setHelp(true)}><Puzzle size={16}/>Preselección opcional</button>}
            <span aria-live="polite">{selected.length} / {MAX_SEATS}</span>
          </div>
          {selected.length > 0 && <div className="pick-strip"><div className="picks">{selected.map(seat =>
            <button key={seat.id} disabled={!!busy} aria-label={`Quitar ${seat.label}`} onClick={() => remove(seat.id)}>{seat.label}<X size={14}/></button>
          )}</div>
            {!auto && <button className="copy" onClick={copy} aria-label="Copiar asientos">{copied ? <Check size={17}/> : <Copy size={17}/>}</button>}
          </div>}
          <small className="instruction">{android ? "La app marca tus butacas. Elige la tarifa en Caribbean." : auto ? "En Caribbean, elige la tarifa de cada asiento." : selected.length
            ? "Usa estos números para marcar en Caribbean."
            : "Puedes comparar filas aquí o elegir una sola vez al comprar."}</small>
          {(error || notice || !map.availableSeats) && <div role="alert" className="notice">{error || notice || "No quedan asientos libres."}</div>}
          {manual && <a className="text-link" href={purchaseUrl}>Continuar sin preselección <ArrowUpRight size={16}/></a>}
          {!auto && !selected.length && !busy && map.availableSeats > 0 ?
            <a href={purchaseUrl} className="primary">Elegir asientos y comprar <ArrowUpRight size={19}/></a> :
            <button id="cf-checkout" className="primary" disabled={!selected.length || !!busy} onClick={checkout}>
            {busy === "checkout" ? <><RefreshCw className="spin" size={18}/> Verificando asientos…</> :
              <>{android ? "Continuar como invitado" : auto ? "Llevar asientos a Caribbean" : "Comprar con guía de asientos"} <ArrowUpRight size={19}/></>}
            </button>}
        </div>
        <small className="updated">Última consulta · {new Date(map.updatedAt).toLocaleTimeString("es-DO",{hour:"2-digit",minute:"2-digit",timeZone:"America/Santo_Domingo"})}</small>
      </aside>
    </div>}
    {help && <Sheet label="Preselección en Caribbean" close={() => setHelp(false)}>
      <div className="sheet-scroll setup">
        <span className="eyebrow">Comprar sin instalar nada</span>
        <h2>Elige una sola vez en Caribbean</h2>
        <p>Abre el mapa oficial aquí mismo y marca tus asientos al comprar. Puedes entrar como invitado.</p>
        <a className="primary" href={purchaseUrl}>Elegir asientos y comprar <ArrowUpRight size={16}/></a>
        <h3>Complemento opcional</h3>
        <p>El complemento lleva los números de asiento a la misma pestaña de Caribbean. Tú decides si entras como invitado, eliges las boletas y completas el pago.</p>
        <ol>
          <li>Instala Tampermonkey en <a href="https://addons.mozilla.org/es/firefox/addon/tampermonkey/" target="_blank" rel="noreferrer">Firefox para Android</a> o en <a href="https://www.tampermonkey.net/" target="_blank" rel="noreferrer">tu navegador de escritorio</a>. Usa ese navegador para abrir CinemaFlow.</li>
          <li><a href="/cinemaflow.user.js" target="_blank" rel="noreferrer">Instala CinemaFlow · Asientos</a> y actualiza esta página.</li>
          <li>Elige tus asientos y pulsa «Llevar asientos a Caribbean». Al entrar, espera a que se marque cada asiento y confirma su tarifa.</li>
        </ol>
        <p className="hint">Tienes dos minutos para trasladar los asientos. El complemento solo interactúa con el mapa. No lee tus credenciales ni tus datos de pago. Si la sala cambia, revisa la selección en Caribbean.</p>
        <a className="secondary" href={official}>Elegir directamente en Caribbean <ExternalLink size={16}/></a>
      </div>
    </Sheet>}
  </main>;
}
