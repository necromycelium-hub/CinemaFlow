"use client";

import { ArrowLeft, ArrowUpRight, RefreshCw, X } from "lucide-react";
import Link from "next/link";
import { useEffect, useState } from "react";
import { takeGuide } from "./guide";

type Status = "checking" | "opening" | "open" | "expired" | "full";

export function Checkout({url, cinema, fromMap}: {url:string; cinema:string; fromMap:boolean}) {
  const [status, setStatus] = useState<Status>("checking");
  const [labels, setLabels] = useState<string[]>([]);
  const [slow, setSlow] = useState(false);
  const back = fromMap ? "/mapa?bookingUrl=" + encodeURIComponent(url) : "/?horarios";
  const loading = status === "checking" || status === "opening";
  const blocked = status === "expired" || status === "full";

  useEffect(() => {
    let alive = true;
    const controller = new AbortController();
    // The official checkout can still work if the read-only chart service is down.
    const timer = setTimeout(() => controller.abort(), 4200);
    async function check() {
      let next: Status = "opening";
      try {
        const response = await fetch("/api/seats?summary=1&bookingUrl=" + encodeURIComponent(url),
          { cache:"no-store", signal:controller.signal });
        if (response.status === 410) next = "expired";
        else if (response.ok && (await response.json()).availableSeats === 0) next = "full";
      } catch { /* Let Caribbean show the current availability. */ }
      finally { clearTimeout(timer); }
      if (!alive) return;
      if (fromMap && next === "opening") setLabels(takeGuide(url));
      setStatus(next);
    }
    void check();
    return () => { alive = false; clearTimeout(timer); controller.abort(); };
  }, [url,fromMap]);

  useEffect(() => {
    if (!loading) return;
    const timer = setTimeout(() => setSlow(true), 10000);
    return () => clearTimeout(timer);
  }, [loading]);

  return <main className="purchase">
    <header className="purchase-bar">
      <a href={back} className="icon" aria-label={fromMap ? "Volver al mapa" : "Volver a los horarios"}><ArrowLeft size={20}/></a>
      <div className="purchase-source">
        <h1>Caribbean Cinemas</h1>
        <span>{new URL(url).hostname}</span>
      </div>
      {!blocked && <a href={url} target="_blank" rel="noopener noreferrer" className="open-site"
        aria-label="Abrir la función en la web de Caribbean en otra pestaña">
        Abrir web <ArrowUpRight size={17}/>
      </a>}
    </header>
    {labels.length > 0 && <div className="guide">
      <span>Para marcar</span>
      <div aria-label="Asientos de referencia">{labels.map(label => <strong key={label}>{label}</strong>)}</div>
      <button aria-label="Ocultar asientos de referencia" onClick={() => setLabels([])}><X size={18}/></button>
    </div>}
    {blocked ? <section className="empty wrap" role="status">
      <h2>{status === "expired" ? "Esta función ya no está disponible" : "La sala está llena"}</h2>
      <p>{cinema} · Prueba con otro horario.</p>
      <Link className="primary" href="/?horarios">Ver más horarios</Link>
    </section> : <>
      {loading && <p className="purchase-loading" role="status">
        <RefreshCw className="spin" size={15}/>
        {slow ? "Si no carga, toca «Abrir web»." : "Abriendo la sala de " + cinema + "…"}
      </p>}
      {status !== "checking" && <iframe title={"Compra en Caribbean Cinemas · " + cinema}
        src={url} referrerPolicy="no-referrer" onLoad={() => setStatus("open")}
        sandbox="allow-scripts allow-same-origin allow-forms allow-popups allow-popups-to-escape-sandbox allow-top-navigation-by-user-activation allow-downloads"/>}
    </>}
  </main>;
}
