"use client";

import { useEffect, useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import { ArrowLeft, Check, ExternalLink, Minus, Plus, RefreshCw } from "lucide-react";

type Seat = { id:string; label:string; status:"available"|"unavailable"|"reserved"|"broken"|"house"|"aisle"; kind?:string; distanceMeters?:number|null };
type SeatMapData = { rows:{label:string;distanceRow?:number|null;seats:Seat[]}[]; screenLabel?:string; updatedAt:string; source:string; totalSeats?:number; availableSeats?:number; chartName?:string };
type Context = { bookingUrl:string; movie?:string; cinema?:string; time?:string };
type TicketOption = { id:string; name:string };

export default function SeatMapPage(){
  const router=useRouter();
  const [map,setMap]=useState<SeatMapData|null>(null);
  const [context,setContext]=useState<Context|null>(null);
  const [selected,setSelected]=useState<string[]>([]);
  const [zoom,setZoom]=useState(1);
  const [section,setSection]=useState<"all"|"front"|"middle"|"back">("all");
  const [error,setError]=useState("");
  const [refreshing,setRefreshing]=useState(false);
  const [refreshNotice,setRefreshNotice]=useState("");
  const [handoffLoading,setHandoffLoading]=useState(false);
  const [ticketChoices,setTicketChoices]=useState<Record<string,string>>({});
  const [ticketOptions,setTicketOptions]=useState<TicketOption[]>([]);
  const [pendingSeat,setPendingSeat]=useState<Seat|null>(null);
  const [optionsLoading,setOptionsLoading]=useState(false);

  useEffect(()=>{
    try {
      const raw=sessionStorage.getItem("cinemaflow:seatmap");
      const ctx=sessionStorage.getItem("cinemaflow:seatcontext");
      if(raw) setMap(JSON.parse(raw));
      if(ctx) setContext(JSON.parse(ctx));
      const picks=sessionStorage.getItem("cinemaflow:selected");
      if(picks) setSelected(JSON.parse(picks));
      const choices=sessionStorage.getItem("cinemaflow:ticket-choices");
      if(choices) setTicketChoices(JSON.parse(choices));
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

  const selectedDetails=useMemo(()=>map?.rows.flatMap(row=>row.seats.map(seat=>({ ...seat, rowLabel:row.label, distanceRow:row.distanceRow }))).filter(seat=>selected.includes(seat.id))??[],[map,selected]);
  const physicalRowCount=useMemo(()=>map?.rows.filter(row=>row.distanceRow!==null&&row.distanceRow!==undefined).length??0,[map]);
  const visibleRows=useMemo(()=>{
    if(!map||section==="all") return map?.rows??[];
    const lower=section==="front"?1:section==="middle"?Math.floor(physicalRowCount/3)+1:Math.floor((physicalRowCount*2)/3)+1;
    const upper=section==="front"?Math.max(1,Math.ceil(physicalRowCount/3)):section==="middle"?Math.max(1,Math.floor((physicalRowCount*2)/3)):physicalRowCount;
    return map.rows.filter(row=>row.distanceRow!==null&&row.distanceRow!==undefined&&row.distanceRow>=lower&&row.distanceRow<=upper);
  },[map,section,physicalRowCount]);

  const toggle=async(seat:Seat)=>{
    if(seat.status!=="available"||optionsLoading) return;
    if(selected.includes(seat.id)){
      const next=selected.filter(id=>id!==seat.id);
      const choices={...ticketChoices};delete choices[seat.id];
      setSelected(next);setTicketChoices(choices);
      sessionStorage.setItem("cinemaflow:selected",JSON.stringify(next));
      sessionStorage.setItem("cinemaflow:ticket-choices",JSON.stringify(choices));
      return;
    }
    if(!context?.bookingUrl)return;
    if(selected.length>=10){setError("Puedes seleccionar hasta 10 asientos por compra.");return;}
    if(ticketOptions.length){setPendingSeat(seat);return;}
    setOptionsLoading(true);setError("");
    try{
      const response=await fetch(`/api/seats/handoff?bookingUrl=${encodeURIComponent(context.bookingUrl)}`,{cache:"no-store"});
      const result=await response.json();
      if(!response.ok||!Array.isArray(result.ticketTypes)||!result.ticketTypes.length)throw new Error(result.error||"Caribbean no devolvió los tipos de entrada.");
      setTicketOptions(result.ticketTypes);setPendingSeat(seat);
    }catch(e){setError(e instanceof Error?e.message:"No se pudieron cargar las tarifas de Caribbean.");}
    finally{setOptionsLoading(false);}
  };
  const addPendingTicket=(ticketTypeId:string)=>{
    if(!pendingSeat)return;
    const next=[...selected,pendingSeat.id];const choices={...ticketChoices,[pendingSeat.id]:ticketTypeId};
    setSelected(next);setTicketChoices(choices);setPendingSeat(null);
    sessionStorage.setItem("cinemaflow:selected",JSON.stringify(next));
    sessionStorage.setItem("cinemaflow:ticket-choices",JSON.stringify(choices));
  };

  const refresh=async()=>{
    if(!context?.bookingUrl) return;
    setRefreshing(true);setError("");setRefreshNotice("");
    try{
      const r=await fetch(`/api/seats?bookingUrl=${encodeURIComponent(context.bookingUrl)}`,{cache:"no-store"});
      const d=await r.json();
      if(!r.ok) throw new Error(d.reason||d.error||"No se pudo actualizar el mapa.");
      const availableIds=new Set<string>((d.rows||[]).flatMap((row:{seats?:Seat[]})=>(row.seats||[]).filter((seat:Seat)=>seat.status==="available").map((seat:Seat)=>seat.id)));
      const retained=selected.filter(id=>availableIds.has(id));
      const removed=selected.length-retained.length;
      const retainedChoices=Object.fromEntries(Object.entries(ticketChoices).filter(([id])=>retained.includes(id)));
      setMap(d);setSelected(retained);setTicketChoices(retainedChoices);
      sessionStorage.setItem("cinemaflow:seatmap",JSON.stringify(d));
      sessionStorage.setItem("cinemaflow:selected",JSON.stringify(retained));
      sessionStorage.setItem("cinemaflow:ticket-choices",JSON.stringify(retainedChoices));
      setRefreshNotice(removed?`${removed} asiento(s) de tu selección ya no aparecen disponibles y se quitaron.`:"Mapa actualizado. Conservamos tus asientos seleccionados que siguen disponibles.");
    }catch(e){setError(e instanceof Error?e.message:"No se pudo actualizar.");setRefreshNotice("");}
    finally{setRefreshing(false);}
  };

  const continueToCaribbean=async()=>{
    if(!context?.bookingUrl||!selected.length||handoffLoading) return;
    if(selected.some(seatId=>!ticketChoices[seatId])){setError("Asigna un tipo de entrada a cada asiento antes de continuar.");return;}
    const officialWindow=window.open("about:blank","_blank");
    if(!officialWindow){setError("Permite las ventanas emergentes para continuar a Caribbean.");return;}
    setHandoffLoading(true);setError("");setRefreshNotice("");
    try{
      const response=await fetch("/api/seats/handoff",{
        method:"POST",
        headers:{"Content-Type":"application/json"},
        body:JSON.stringify({bookingUrl:context.bookingUrl,seatSelections:selected.map(seatId=>({seatId,ticketTypeId:ticketChoices[seatId]}))}),
      });
      const result=await response.json();
      if(!response.ok) throw new Error(result.error||"No se pudo transferir la selección a Caribbean.");
      const checkoutUrl = typeof result.checkoutUrl === "string" ? new URL(result.checkoutUrl) : null;
      const bookingUrl = new URL(context.bookingUrl);
      const showingMatch = bookingUrl.pathname.match(/^\/([^/]+)\/checkout\/(?:showing\/[^/]+\/|seats\/)(\d+)\/?$/);
      const expectedPath = showingMatch ? `/${showingMatch[1]}/checkout/seats/${showingMatch[2]}/` : "";
      const expectedTickets = selectedDetails.map(seat => `${seat.label}::${ticketChoices[seat.id]}`).sort();
      const returnedTickets = Array.isArray(result.tickets) ? result.tickets.map((ticket:{id:string|number;seatName:string;ticketTypeId:string|number}) => `${String(ticket.seatName).trim()}::${String(ticket.ticketTypeId)}`).sort() : [];
      const ticketIds = Array.isArray(result.tickets) ? result.tickets.map((ticket:{id:string|number}) => String(ticket.id)) : [];
      if(result.status!=="created"||!result.orderId||!result.ticketId||!checkoutUrl||checkoutUrl.protocol!=="https:"||checkoutUrl.hostname!=="rd.caribbeancinemas.com"||checkoutUrl.pathname!==expectedPath||!showingMatch||!Array.isArray(result.tickets)||result.tickets.length!==selected.length||new Set(ticketIds).size!==ticketIds.length||String(result.ticketId)!==ticketIds[0]||expectedTickets.some((ticket,index)=>ticket!==returnedTickets[index])) {
        throw new Error("Caribbean no confirmó exactamente tu orden, asientos y tipos de entrada. Conservamos tu selección para que puedas intentarlo otra vez.");
      }
      sessionStorage.removeItem("cinemaflow:selected");
      sessionStorage.removeItem("cinemaflow:ticket-choices");
      officialWindow.location.href=checkoutUrl.toString();
      setRefreshNotice(`Caribbean confirmó la orden ${result.orderId} y ${result.tickets.length} ticket(s): ${result.tickets.map((ticket:{seatName:string})=>ticket.seatName).join(" · ")}. Continúa en el checkout oficial.`);
    }catch(e){officialWindow.close();setError(e instanceof Error?e.message:"No se pudo preparar la salida a Caribbean.");}
    finally{setHandoffLoading(false);}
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
    {refreshNotice&&<div className="map-refresh-notice" role="status">{refreshNotice}</div>}
    {!map&&!error&&<div className="map-loading"><RefreshCw className="spin"/> Recuperando mapa…</div>}

    {map&&<>
      <section className="map-stats">
        <div><strong>{counts.available}</strong><span>Disponibles</span></div>
        <div><strong>{counts.reserved}</strong><span>Reservados</span></div>
        <div><strong>{counts.other}</strong><span>No disponibles</span></div>
        <div className="map-selection-stat"><strong>{selected.length}</strong><span>Tu selección</span></div>
      </section>

      <section className="map-workspace">
        <div className="map-canvas-head"><div><strong>{map.chartName||"Vista de sala"}</strong><span>Explora el auditorio completo o acércate a una zona por filas.</span></div>
          <div className="map-zoom"><button aria-label="Reducir zoom" onClick={()=>setZoom(z=>Math.max(.65,z-.1))}><Minus size={15}/></button><span>{Math.round(zoom*100)}%</span><button aria-label="Aumentar zoom" onClick={()=>setZoom(z=>Math.min(1.5,z+.1))}><Plus size={15}/></button><button onClick={()=>setZoom(1)}>Ajustar</button></div>
        </div>
        <div className="map-section-filter" aria-label="Explorar sección de la sala"><button className={section==="all"?"active":""} onClick={()=>setSection("all")}>Sala completa</button><button className={section==="front"?"active":""} onClick={()=>setSection("front")}>Delantera</button><button className={section==="middle"?"active":""} onClick={()=>setSection("middle")}>Central</button><button className={section==="back"?"active":""} onClick={()=>setSection("back")}>Trasera</button></div>
        <div className="map-scroll">
          <div className="map-scaled" style={{transform:`scale(${zoom})`}}>
            <div className="map-screen-wrap"><div className="map-screen-glow"/><div className="map-screen">{map.screenLabel||"PANTALLA"}</div></div>
            <div className="map-rows">{visibleRows.map((row,rowIndex)=><div className="map-row" key={`${row.label||"aisle"}-${rowIndex}`}><span className="map-row-label">{row.label}</span>{row.seats.map(seat=><button key={seat.id} aria-label={`Fila ${row.label||"pasillo"}, asiento ${seat.label||"sin número"}, ${seat.status}`} title={seat.label?`${seat.label} · ${seat.status}`:seat.status} className={`map-seat ${seat.status} ${String(seat.kind||"").toLowerCase().replace(/[^a-z0-9-]/g,"-")} ${selected.includes(seat.id)?"selected":""}`} onClick={()=>toggle(seat)}>{seat.status==="aisle"?"":seat.label}</button>)}</div>)}</div>
          </div>
        </div>
        <div className="map-legend">
          <span><i className="available"/>Disponible</span><span><i className="reserved"/>Reservado</span><span><i className="unavailable"/>No disponible</span><span><i className="selected"/>Seleccionado</span>
        </div>
      </section>

      <section className="map-distance-panel">
        <div className="map-distance-heading"><div><span className="map-distance-eyebrow">PERSPECTIVA DE SALA</span><strong>Ubicación respecto a la pantalla</strong><p>Posición real según el orden de filas publicado por Caribbean.</p></div><div className="map-distance-icon">↗</div></div>
        {selectedDetails.length ? <div className="map-distance-selections">{selectedDetails.map(seat=><div key={seat.id}><strong>{seat.label}</strong><span>{seat.rowLabel ? `Fila ${seat.rowLabel} · ${seat.distanceRow} de ${physicalRowCount}` : "Fila identificada por Caribbean"}</span></div>)}</div> : <div className="map-distance-empty">Selecciona un asiento para identificar su fila y su posición relativa frente a la pantalla.</div>}
        <p className="map-distance-note">La fuente oficial publica la distribución y el orden de las filas, pero no las dimensiones físicas de la sala ni la distancia en metros entre pantalla y asientos. Por eso no mostramos metros inventados. Si conseguimos un plano acotado o medidas verificables, podremos calibrar la distancia real.</p>
      </section>

      {pendingSeat&&<div className="map-ticket-overlay" role="dialog" aria-modal="true" aria-label="Seleccionar tipo de entrada"><div className="map-ticket-dialog"><button className="map-ticket-close" onClick={()=>setPendingSeat(null)} aria-label="Cerrar">×</button><span className="map-kicker">ASIENTO {pendingSeat.label}</span><h2>Elige tu entrada</h2><p>Selecciona el tipo de boleto para este asiento.</p><div className="map-ticket-options">{ticketOptions.map(option=><button key={option.id} className="map-ticket-option" onClick={()=>addPendingTicket(option.id)}><span>{option.name}</span><strong>Añadir <Check size={15}/></strong></button>)}</div></div></div>}
      <section className="map-bottom">
        <div className="map-picked"><div className="map-check"><Check size={16}/></div><div><strong>{selected.length?selected.length+" asiento(s) seleccionado(s)":"Selecciona tus asientos"}</strong><span>{selected.length?selectedDetails.map(seat=>seat.label).filter(Boolean).join(" · ")||"Asientos seleccionados":"Los asientos se confirman en la plataforma oficial."}</span></div></div>
        <button className="map-continue" onClick={continueToCaribbean} disabled={!selected.length||handoffLoading}>{handoffLoading?<><RefreshCw size={15} className="spin"/> Verificando…</>:<>Continuar con {selected.length||""} asiento(s) <ExternalLink size={15}/></>}</button>
      </section>
      <p className="map-disclaimer">CinemaFlow valida la disponibilidad y crea tickets de invitado en Caribbean con los asientos seleccionados. La confirmación final y el pago ocurren exclusivamente en el checkout oficial. Consulta: {new Date(map.updatedAt).toLocaleString("es-DO")} · {map.source}.</p>
    </>}
  </main>;
}
