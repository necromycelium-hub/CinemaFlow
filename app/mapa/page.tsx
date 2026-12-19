"use client";

import { useEffect, useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import { ArrowLeft, Check, ExternalLink, Minus, Plus, RefreshCw } from "lucide-react";

type Seat = { id:string; label:string; status:"available"|"unavailable"|"reserved"|"broken"|"house"|"aisle"; kind?:string; distanceMeters?:number|null };
type SeatMapData = { rows:{label:string;distanceRow?:number|null;seats:Seat[]}[]; screenLabel?:string; updatedAt:string; source:string; totalSeats?:number; availableSeats?:number; chartName?:string };
type Context = { bookingUrl:string; movie?:string; cinema?:string; time?:string };

const officialUrl = (url:string) => {
  try {
    const u=new URL(url);
    const match=u.pathname.match(/^\/([^/]+)\/checkout\/showing\/[^/]+\/(\d+)\/?$/);
    return match ? `https://rd.caribbeancinemas.com/${match[1]}/checkout/seats/${match[2]}/` : url;
  } catch { return "https://rd.caribbeancinemas.com/"; }
};

export default function SeatMapPage(){
  const router=useRouter();
  const [map,setMap]=useState<SeatMapData|null>(null);
  const [context,setContext]=useState<Context|null>(null);
  const [selected,setSelected]=useState<string[]>([]);
  const [zoom,setZoom]=useState(1);
  const [error,setError]=useState("");
  const [refreshing,setRefreshing]=useState(false);

  useEffect(()=>{
    try {
      const raw=sessionStorage.getItem("cinemaflow:seatmap");
      const ctx=sessionStorage.getItem("cinemaflow:seatcontext");
      if(raw) setMap(JSON.parse(raw));
      if(ctx) setContext(JSON.parse(ctx));
      const picks=sessionStorage.getItem("cinemaflow:selected");
      if(picks) setSelected(JSON.parse(picks));
    } catch { setError("No pudimos recuperar este mapa. Vuelve a seleccionar la función."); }
  },[]);

  const counts=useMemo(()=>{
    const seats=map?.rows.flatMap(r=>r.seats)||[];
    return {
      available:seats.filter(s=>s.status==="available").length,
      reserved:seats.filter(s=>s.status==="reserved").length,
      other:seats.filter(s=>["unavailable","broken","house"].includes(s.status)).length
    };
  },[map]);

  const selectedDetails=useMemo(()=>map?.rows.flatMap(row=>row.seats).filter(seat=>selected.includes(seat.id))??[],[map,selected]);

  const toggle=(seat:Seat)=>{
    if(seat.status!=="available") return;
    setSelected(old=>{
      const next=old.includes(seat.id)?old.filter(id=>id!==seat.id):[...old,seat.id];
      sessionStorage.setItem("cinemaflow:selected",JSON.stringify(next));
      return next;
    });
  };

  const refresh=async()=>{
    if(!context?.bookingUrl) return;
    setRefreshing(true);setError("");
    try{
      const r=await fetch(`/api/seats?bookingUrl=${encodeURIComponent(context.bookingUrl)}`,{cache:"no-store"});
      const d=await r.json();
      if(!r.ok) throw new Error(d.reason||d.error||"No se pudo actualizar el mapa.");
      setMap(d);setSelected([]);
      sessionStorage.setItem("cinemaflow:seatmap",JSON.stringify(d));
      sessionStorage.removeItem("cinemaflow:selected");
    }catch(e){setError(e instanceof Error?e.message:"No se pudo actualizar.");}
    finally{setRefreshing(false);}
  };

  const back=()=>{ if(window.history.length>1) router.back(); else router.push("/"); };

  return <main className="map-page">
    <header className="map-topbar">
      <button className="map-back" onClick={back}><ArrowLeft size={17}/> <span>Volver</span></button>
      <Link className="map-brand" href="/"><span className="map-brand-icon">C</span> Cinema<span>Flow</span></Link>
      <button className="map-refresh" onClick={refresh} disabled={refreshing||!context}><RefreshCw size={15} className={refreshing?"spin":""}/> <span>Actualizar</span></button>
    </header>

    <section className="map-heading">
      <div>
        <div className="map-kicker"><span/> MAPA DE DISPONIBILIDAD</div>
        <h1>Elige tu <em>asiento.</em></h1>
        <p>{[context?.movie,context?.cinema,context?.time].filter(Boolean).join(" · ")||"Distribución de la sala"}</p>
      </div>
      <div className="map-live-label"><span/> Datos de Caribbean Cinemas</div>
    </section>

    {error&&<div className="map-error">{error}</div>}
    {!map&&!error&&<div className="map-loading"><RefreshCw className="spin"/> Recuperando mapa…</div>}

    {map&&<>
      <section className="map-stats">
        <div><strong>{counts.available}</strong><span>Disponibles</span></div>
        <div><strong>{counts.reserved}</strong><span>Reservados</span></div>
        <div><strong>{counts.other}</strong><span>No disponibles</span></div>
        <div className="map-selection-stat"><strong>{selected.length}</strong><span>Tu selección</span></div>
      </section>

      <section className="map-workspace">
        <div className="map-canvas-head"><div><strong>{map.chartName||"Vista de sala"}</strong><span>Selecciona los asientos disponibles para comparar tu ubicación.</span></div>
          <div className="map-zoom"><button aria-label="Reducir zoom" onClick={()=>setZoom(z=>Math.max(.65,z-.1))}><Minus size={15}/></button><span>{Math.round(zoom*100)}%</span><button aria-label="Aumentar zoom" onClick={()=>setZoom(z=>Math.min(1.5,z+.1))}><Plus size={15}/></button><button onClick={()=>setZoom(1)}>Ajustar</button></div>
        </div>
        <div className="map-scroll">
          <div className="map-scaled" style={{transform:`scale(${zoom})`}}>
            <div className="map-screen-wrap"><div className="map-screen-glow"/><div className="map-screen">{map.screenLabel||"PANTALLA"}</div></div>
            <div className="map-rows">{map.rows.map((row,rowIndex)=><div className="map-row" key={`${row.label||"aisle"}-${rowIndex}`}><span className="map-row-label">{row.label}</span>{row.seats.map(seat=><button key={seat.id} aria-label={`Fila ${row.label||"pasillo"}, asiento ${seat.label||"sin número"}, ${seat.status}${seat.distanceMeters?`, distancia aproximada ${seat.distanceMeters} metros`:""}`} title={seat.label?`${seat.label} · ${seat.status}${seat.distanceMeters?` · ~${seat.distanceMeters} m de pantalla`:""}`:seat.status} disabled={seat.status!=="available"} className={`map-seat ${seat.status} ${String(seat.kind||"").toLowerCase().replace(/[^a-z0-9-]/g,"-")} ${selected.includes(seat.id)?"selected":""}`} onClick={()=>toggle(seat)}>{seat.status==="aisle"?"":seat.label}</button>)}</div>)}</div>
          </div>
        </div>
        <div className="map-legend">
          <span><i className="available"/>Disponible</span><span><i className="reserved"/>Reservado</span><span><i className="unavailable"/>No disponible</span><span><i className="selected"/>Seleccionado</span>
        </div>
      </section>

      <section className="map-distance-panel">
        <div className="map-distance-heading"><div><span className="map-distance-eyebrow">PERSPECTIVA DE SALA</span><strong>Distancia estimada a la pantalla</strong><p>Estimación geométrica según la posición de cada fila y asiento.</p></div><div className="map-distance-icon">↗</div></div>
        {selectedDetails.length ? <div className="map-distance-selections">{selectedDetails.map(seat=><div key={seat.id}><strong>{seat.label}</strong><span>{typeof seat.distanceMeters==="number"?`≈ ${seat.distanceMeters.toFixed(1)} m`:"Distancia no calculada"}</span></div>)}</div> : <div className="map-distance-empty">Selecciona un asiento disponible para ver qué tan lejos estaría de la pantalla.</div>}
        <p className="map-distance-note">Estimación orientativa: CinemaFlow asume 2.4 m desde la pantalla hasta la primera fila, 1.05 m entre filas y 56 cm por posición. Caribbean no publica las dimensiones físicas de esta sala; la distancia real puede variar.</p>
      </section>

      <section className="map-bottom">
        <div className="map-picked"><div className="map-check"><Check size={16}/></div><div><strong>{selected.length?selected.length+" asiento(s) seleccionado(s)":"Selecciona tus asientos"}</strong><span>{selected.length? "Tu selección está lista para continuar.":"Los asientos se confirman en la plataforma oficial."}</span></div></div>
        <a className="map-continue" href={context?.bookingUrl?officialUrl(context.bookingUrl):"https://rd.caribbeancinemas.com/"} target="_blank" rel="noreferrer">Continuar en Caribbean <ExternalLink size={15}/></a>
      </section>
      <p className="map-disclaimer">Consulta: {new Date(map.updatedAt).toLocaleString("es-DO")} · {map.source}. La disponibilidad puede cambiar antes de confirmar la compra.</p>
    </>}
  </main>;
}
