"use client";

import { useEffect, useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import { isShowtimeEligible } from "@/lib/caribbean";
import Link from "next/link";
import { ArrowLeft, Check, ExternalLink, Minus, Plus, RefreshCw } from "lucide-react";

type Seat = { id:string; label:string; status:"available"|"unavailable"|"reserved"|"broken"|"house"|"aisle"; kind?:string; distanceMeters?:number|null };
type SeatMapData = { rows:{label:string;distanceRow?:number|null;seats:Seat[]}[]; screenLabel?:string; updatedAt:string; source:string; totalSeats?:number; availableSeats?:number; chartName?:string };
type Context = { bookingUrl:string; date?:string; movie?:string; cinema?:string; time?:string };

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
  const [bridgeCopied,setBridgeCopied]=useState(false);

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

  const showtimeEligible=!!(context?.date&&context?.time&&isShowtimeEligible(context.date,context.time));
  const selectedDetails=useMemo(()=>map?.rows.flatMap(row=>row.seats.map(seat=>({ ...seat, rowLabel:row.label, distanceRow:row.distanceRow }))).filter(seat=>selected.includes(seat.id))??[],[map,selected]);
  const physicalRowCount=useMemo(()=>map?.rows.filter(row=>row.distanceRow!==null&&row.distanceRow!==undefined).length??0,[map]);
  const visibleRows=useMemo(()=>{
    if(!map||section==="all") return map?.rows??[];
    const lower=section==="front"?1:section==="middle"?Math.floor(physicalRowCount/3)+1:Math.floor((physicalRowCount*2)/3)+1;
    const upper=section==="front"?Math.max(1,Math.ceil(physicalRowCount/3)):section==="middle"?Math.max(1,Math.floor((physicalRowCount*2)/3)):physicalRowCount;
    return map.rows.filter(row=>row.distanceRow!==null&&row.distanceRow!==undefined&&row.distanceRow>=lower&&row.distanceRow<=upper);
  },[map,section,physicalRowCount]);

  const toggle=(seat:Seat)=>{
    if(!showtimeEligible){setError("Esta función ya comenzó o su hora pasó. No es elegible para continuar.");return;}
    if(seat.status!=="available") return;
    const next=selected.includes(seat.id)?selected.filter(id=>id!==seat.id):selected.length<10?[...selected,seat.id]:null;
    if(!next){setError("Puedes seleccionar hasta 10 asientos.");return;}
    setError("");setSelected(next);
    sessionStorage.setItem("cinemaflow:selected",JSON.stringify(next));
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
      setMap(d);setSelected(retained);
      sessionStorage.setItem("cinemaflow:seatmap",JSON.stringify(d));
      sessionStorage.setItem("cinemaflow:selected",JSON.stringify(retained));
      setRefreshNotice(removed?`${removed} asiento(s) de tu selección ya no aparecen disponibles y se quitaron.`:"Mapa actualizado. Conservamos tus asientos seleccionados que siguen disponibles.");
    }catch(e){setError(e instanceof Error?e.message:"No se pudo actualizar.");setRefreshNotice("");}
    finally{setRefreshing(false);}
  };

  const copySeatBridge=async()=>{
    const script = "javascript:(()=>{if(location.hostname!=='rd.caribbeancinemas.com')return alert('Abre primero el checkout oficial.');const m=location.hash.match(/cinemaflow=([^&]+)/);if(!m)return alert('No encontramos la selección.');let names;try{names=JSON.parse(decodeURIComponent(m[1]));}catch(e){return alert('Selección ilegible.');}if(!Array.isArray(names)||!names.length||names.some(n=>typeof n!=='string'))return alert('La selección está vacía o es inválida.');const norm=s=>String(s||'').trim().toUpperCase();const expected=names.map(norm);const report=payload=>{const result=payload&&payload.data&&payload.data.addOrUpdateOrder;const order=result&&result.order;if(!order){if(payload&&payload.errors)alert('Caribbean rechazó la actualización: '+payload.errors.map(x=>x.message||'Error GraphQL').join('; '));return;}const items=Array.isArray(order.orderItems)?order.orderItems:[];const seats=items.map(item=>item.seatName||item.seatLabel||item.label||(item.seat&&(item.seat.name||item.seat.label||item.seat.number))).filter(Boolean).map(norm);const matched=expected.filter(n=>seats.includes(n));const allMatched=expected.every(n=>seats.includes(n));const state=String(order.state||'unknown').toLowerCase();let message='Respuesta oficial recibida. Orden: '+(order.id||'sin ID')+' · Estado: '+state+'. ';if(state==='draft'&&allMatched)message+='DRAFT VERIFICADO con todos los asientos solicitados: '+names.join(', ')+'.';else if(state==='draft')message+='Se creó/actualizó un draft, pero NO pude verificar todos los asientos solicitados. Verificados: '+(matched.join(', ')||'ninguno')+'. Esperados: '+names.join(', ')+'.';else message+='No es un draft verificable; revisa el checkout oficial.';message+=' Esto no significa que esté pagado ni confirmado.';alert(message);};if(!window.__cinemaFlowDraftWatch){window.__cinemaFlowDraftWatch=true;const originalFetch=window.fetch.bind(window);window.fetch=async(...args)=>{const request=args[0],init=args[1]||{};let body=init.body;try{if(typeof body!=='string'&&request instanceof Request)body=await request.clone().text();}catch(e){}const watches=typeof body==='string'&&body.includes('addOrUpdateOrder');const response=await originalFetch(...args);if(watches)response.clone().json().then(report).catch(()=>{});return response;};const xhrOpen=XMLHttpRequest.prototype.open,xhrSend=XMLHttpRequest.prototype.send;XMLHttpRequest.prototype.open=function(method,url,...rest){this.__cfUrl=String(url);return xhrOpen.call(this,method,url,...rest);};XMLHttpRequest.prototype.send=function(body){const watches=typeof body==='string'&&body.includes('addOrUpdateOrder');if(watches)this.addEventListener('load',()=>{try{let payload=this.responseType==='json'?this.response:JSON.parse(this.responseText);report(payload);}catch(e){alert('Se detectó la mutación de Caribbean, pero no pudimos leer su respuesta. Revisa el checkout oficial.');}});return xhrSend.call(this,body);};}let tries=0;const run=()=>{const nodes=[...document.querySelectorAll('[data-test-id=\"seat-chart\"] .seat-text')];if(!nodes.length&&tries++<30)return setTimeout(run,500);if(!nodes.length)return alert('No encontramos el mapa de asientos.');const clicked=[],already=[],missing=[];for(const name of names){const node=nodes.find(n=>n.textContent.trim()===name);if(!node){missing.push(name);continue;}const seat=node.closest('.seat-content');if(seat&&/selected|active|chosen/i.test(seat.className)){already.push(name);continue;}node.click();clicked.push(name);}alert('Intentos de selección: '+(clicked.join(', ')||'ninguno')+'. Ya seleccionados: '+(already.join(', ')||'ninguno')+'. No encontrados: '+(missing.join(', ')||'ninguno')+'. Observador activo para fetch y XMLHttpRequest. Continúa con los controles oficiales; el draft solo se verificará cuando Caribbean responda. El pago no se automatiza.');};run();})();";
    try{await navigator.clipboard.writeText(script);setBridgeCopied(true);setTimeout(()=>setBridgeCopied(false),2500);}catch{setError("No pudimos copiar el marcador. Permite copiar al portapapeles e inténtalo de nuevo.");}
  };

  const continueToCaribbean=()=>{
    if(!context?.bookingUrl||!selected.length||handoffLoading)return;
    if(!context.date||!context.time||!isShowtimeEligible(context.date,context.time)){setError("Esta función ya comenzó o su hora pasó. No es elegible para continuar.");return;}
    try{
      const url=new URL(context.bookingUrl);
      if(url.protocol!=="https:"||url.hostname!=="rd.caribbeancinemas.com")throw new Error("La función no tiene un enlace oficial válido.");
      const match=url.pathname.match(/^\/([^/]+)\/checkout\/(?:showing\/[^/]+\/|seats\/)(\d+)\/?$/);
      if(!match)throw new Error("No pudimos identificar la ruta oficial de esta función.");
      setError("");setRefreshNotice("");setHandoffLoading(true);
      url.pathname=`/${match[1]}/checkout/seats/${match[2]}/`;
      url.hash=`cinemaflow=${encodeURIComponent(JSON.stringify(selectedDetails.map(seat=>seat.label).filter(Boolean))) }`;
      window.location.assign(url.toString());
    }catch(e){setError(e instanceof Error?e.message:"No se pudo abrir el checkout oficial.");setHandoffLoading(false);}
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

    {!showtimeEligible&&context?.date&&context?.time&&<div className="map-error" role="alert">Esta función ya comenzó o su hora pasó. No es elegible para seleccionar asientos ni continuar.</div>}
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

      <section className="map-bottom">
        <div className="map-picked"><div className="map-check"><Check size={16}/></div><div><strong>{selected.length?selected.length+" asiento(s) seleccionado(s)":"Selecciona tus asientos"}</strong><span>{selected.length?selectedDetails.map(seat=>seat.label).filter(Boolean).join(" · ")||"Asientos seleccionados":"Los asientos se confirman en la plataforma oficial."}</span></div></div>
        <button className="map-continue" onClick={continueToCaribbean} disabled={!selected.length||handoffLoading||!showtimeEligible}>{handoffLoading?<><RefreshCw size={15} className="spin"/> Abriendo…</>:<>Abrir checkout oficial <ExternalLink size={15}/></>}</button>
        <button className="map-continue" onClick={copySeatBridge} disabled={!selected.length||!showtimeEligible}>{bridgeCopied?"Puente copiado ✓":"Copiar puente de asientos"}</button>
      </section>
      <p className="map-disclaimer">Tu selección no reserva asientos. Copia el puente una vez, guárdalo como marcador del navegador y ejecútalo en la página de asientos de Caribbean. Verifica visualmente cada asiento; la disponibilidad y la reserva solo se confirman en Caribbean. Consulta: {new Date(map.updatedAt).toLocaleString("es-DO")} · {map.source}.</p>
    </>}
  </main>;
}
