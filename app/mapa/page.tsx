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
    const script = "javascript:(()=>{if(location.hostname!=='rd.caribbeancinemas.com'){alert('Abre primero el checkout oficial de Caribbean Cinemas.');return;}if(window.__cinemaFlowBridge&&window.__cinemaFlowBridge.panel){window.__cinemaFlowBridge.panel.style.display='block';window.__cinemaFlowBridge.panel.scrollIntoView({block:'nearest'});window.__cinemaFlowBridge.sync();return;}const match=location.hash.match(/cinemaflow=([^&]+)/);let requested=[];try{requested=match?JSON.parse(decodeURIComponent(match[1])):[];}catch(e){}if(!Array.isArray(requested)||!requested.length||requested.some(x=>typeof x!=='string')){alert('No encontramos una selección válida de CinemaFlow en este checkout.');return;}const clean=s=>String(s||'').trim().toUpperCase().replace(/\\s+/g,'');const expected=requested.map(clean);const showingMatch=location.pathname.match(/\/checkout\/seats\/(\d+)/);const expectedShowingId=showingMatch?showingMatch[1]:null;const state={requested:requested,attempted:[],selected:[],missing:[],orderId:null,orderState:'Esperando respuesta de Caribbean',verified:false,selectionBusy:false,expectedShowingId:expectedShowingId,lastMessage:'Conectando con el checkout oficial…'};const style=document.createElement('style');style.id='cinemaflow-bridge-style';style.textContent='#cf-bridge{position:fixed;z-index:2147483647;right:14px;bottom:14px;width:min(360px,calc(100vw - 28px));max-height:min(70vh,620px);overflow:auto;background:#111827;color:#f9fafb;border:1px solid #475569;border-radius:14px;box-shadow:0 18px 55px #0009;font:13px/1.45 system-ui,-apple-system,Segoe UI,sans-serif;padding:14px}#cf-bridge *{box-sizing:border-box}#cf-bridge .cf-head{display:flex;align-items:center;justify-content:space-between;gap:12px;margin-bottom:8px}#cf-bridge .cf-brand{font-weight:800;font-size:14px;letter-spacing:.02em}#cf-bridge .cf-sub{color:#9ca3af;font-size:11px}#cf-bridge .cf-status{padding:9px 10px;margin:10px 0;border-radius:9px;background:#1f2937;border:1px solid #374151}#cf-bridge .cf-status.ok{border-color:#15803d;color:#bbf7d0}#cf-bridge .cf-status.warn{border-color:#a16207;color:#fde68a}#cf-bridge .cf-status.bad{border-color:#b91c1c;color:#fecaca}#cf-bridge .cf-list{display:grid;gap:6px;margin:10px 0}#cf-bridge .cf-seat{display:flex;justify-content:space-between;gap:10px;padding:7px 9px;border-radius:7px;background:#1f2937}#cf-bridge .cf-seat small{color:#9ca3af}#cf-bridge .cf-actions{display:flex;gap:8px;flex-wrap:wrap;margin-top:10px}#cf-bridge button{border:1px solid #4b5563;border-radius:8px;padding:8px 10px;background:#374151;color:white;font:600 12px system-ui;cursor:pointer}#cf-bridge button.primary{background:#f97316;border-color:#f97316;color:#111827}#cf-bridge button:disabled{opacity:.45;cursor:not-allowed}#cf-bridge .cf-foot{font-size:10px;color:#9ca3af;margin-top:10px}#cf-bridge .cf-close{padding:4px 8px}#cf-bridge.min{width:auto;max-height:none}#cf-bridge.min .cf-body{display:none}';document.head.appendChild(style);const panel=document.createElement('section');panel.id='cf-bridge';panel.setAttribute('aria-label','CinemaFlow seat bridge');const head=document.createElement('div');head.className='cf-head';const brand=document.createElement('div');brand.innerHTML='<div class=\"cf-brand\">CINEMAFLOW <span style=\"color:#fb923c\">BRIDGE</span></div><div class=\"cf-sub\">Sincronización con Caribbean Cinemas</div>';const collapse=document.createElement('button');collapse.className='cf-close';collapse.textContent='—';collapse.title='Minimizar';head.append(brand,collapse);const body=document.createElement('div');body.className='cf-body';const status=document.createElement('div');status.className='cf-status';const list=document.createElement('div');list.className='cf-list';const actions=document.createElement('div');actions.className='cf-actions';const retry=document.createElement('button');retry.className='primary';retry.textContent='Reintentar selección';const sync=document.createElement('button');sync.textContent='Actualizar estado';const foot=document.createElement('div');foot.className='cf-foot';foot.textContent='El puente no confirma una reserva ni procesa pagos. Completa el checkout en Caribbean.';actions.append(retry,sync);body.append(status,list,actions,foot);panel.append(head,body);document.body.appendChild(panel);const setStatus=(message,kind)=>{state.lastMessage=message;status.textContent=message;status.className='cf-status '+(kind||'');};const seatNode=name=>Array.from(document.querySelectorAll('[data-test-id=\"seat-chart\"] .seat-text')).find(n=>clean(n.textContent)===clean(name));const isSelected=node=>{let el=node;for(let i=0;el&&i<4;i++,el=el.parentElement){const cls=String(el.className||'');if(/selected|active|chosen/i.test(cls)||el.getAttribute('aria-pressed')==='true'||el.getAttribute('data-selected')==='true')return true;}return false;};const render=()=>{list.replaceChildren();requested.forEach((name,i)=>{const row=document.createElement('div');row.className='cf-seat';const label=document.createElement('strong');label.textContent=name;const detail=document.createElement('small');const node=seatNode(name);const selected=!!(node&&isSelected(node));detail.textContent=selected?'Seleccionado en el mapa':state.missing.includes(name)?'No encontrado':'Pendiente de selección';row.append(label,detail);list.appendChild(row);});retry.disabled=state.verified||state.selectionBusy;};const syncMap=()=>{const nodes=Array.from(document.querySelectorAll('[data-test-id=\"seat-chart\"] .seat-text'));if(!nodes.length){setStatus('Esperando a que cargue el mapa oficial de asientos…','warn');render();return;}state.selected=requested.filter(name=>{const node=seatNode(name);return !!(node&&isSelected(node));});state.missing=requested.filter(name=>!seatNode(name));const done=state.selected.length===requested.length;if(done)setStatus('Todos los asientos solicitados aparecen seleccionados en el mapa. Esperando confirmación del borrador oficial.','ok');else if(state.missing.length)setStatus('Hay asientos que no aparecen en el mapa. Revisa disponibilidad o vuelve a intentar.','warn');else setStatus('Sincronizando selección: '+state.selected.length+' de '+requested.length+' seleccionados.','warn');render();};const runSelection=()=>{if(state.selectionBusy||state.verified)return;state.selectionBusy=true;render();const nodes=Array.from(document.querySelectorAll('[data-test-id=\"seat-chart\"] .seat-text'));if(!nodes.length){state.selectionBusy=false;setStatus('El mapa todavía no está disponible. Espera y pulsa Reintentar selección.','warn');render();return;}let clicked=0;state.missing=[];requested.forEach(name=>{const node=seatNode(name);if(!node){state.missing.push(name);return;}if(!isSelected(node)){node.click();clicked++;}});setStatus(clicked?'Se enviaron '+clicked+' clic(s) al mapa. Comprobando el estado real de los asientos…':'No fue necesario hacer clic: comprobando selección existente…','warn');window.setTimeout(syncMap,350);window.setTimeout(syncMap,1000);window.setTimeout(()=>{state.selectionBusy=false;syncMap();render();},1300);};const findOrder=value=>{if(!value||typeof value!=='object')return null;if(value.order&&typeof value.order==='object'&&Array.isArray(value.order.orderItems))return value.order;if(Array.isArray(value.orderItems))return value;for(const key of Object.keys(value)){const found=findOrder(value[key]);if(found)return found;}return null;};const ticketRows=order=>(Array.isArray(order.orderItems)?order.orderItems:[]).filter(item=>item&&item.ticket&&typeof item.ticket==='object').map(item=>({seat:clean(item.ticket.seatName),showingId:String(item.ticket.showingId||''),ticketId:item.ticket.id||item.ticketId||null,ticketState:String(item.ticket.state||item.state||'').toLowerCase(),ticketTypeId:item.ticket.ticketTypeId||null}));const report=payload=>{const order=findOrder(payload&&payload.data?payload.data:payload);if(!order){const errors=payload&&payload.errors;if(errors&&errors.length)setStatus('Caribbean devolvió un error: '+errors.map(x=>x.message||'Error GraphQL').join('; '),'bad');return;}state.orderId=order.id||null;state.orderState=String(order.state||'unknown').toLowerCase();const tickets=ticketRows(order);const matching=tickets.filter(x=>expected.includes(x.seat)&&(!expectedShowingId||x.showingId===expectedShowingId));const matched=expected.filter(x=>matching.some(t=>t.seat===x));const wrongShowing=tickets.filter(x=>expected.includes(x.seat)&&expectedShowingId&&x.showingId!==expectedShowingId);const ticketStatesOk=matching.length===expected.length&&matching.every(x=>x.ticketState==='draft');state.verified=state.orderState==='draft'&&!!expectedShowingId&&matched.length===expected.length&&ticketStatesOk;const summary='Orden '+(state.orderId||'sin ID')+' · estado '+state.orderState+' · '+matched.length+'/'+expected.length+' tickets del showing '+(expectedShowingId||'no identificado')+'.';if(state.verified)setStatus('DRAFT VERIFICADO. '+summary+' Cada asiento coincide con un ticket draft de esta función. Continúa en el checkout oficial.','ok');else if(state.orderState==='draft')setStatus('Draft recibido, pero aún no es verificable. '+summary+(wrongShowing.length?' Hay tickets con el mismo asiento en otro showing.':'')+' Tickets detectados: '+tickets.map(x=>x.seat+' / '+(x.showingId||'?')+' / '+(x.ticketState||'sin estado')).join(', ')+'.','warn');else setStatus('Respuesta recibida, pero no es un draft verificable. '+summary,'warn');render();};const watchBody=body=>{if(typeof body==='string')return body.includes('addOrUpdateOrder');return false;};if(!window.__cinemaFlowDraftWatch){window.__cinemaFlowDraftWatch=true;const originalFetch=window.fetch;window.fetch=function(...args){const request=args[0],init=args[1]||{};let body=init.body;let bodyPromise=null;if(typeof body!=='string'&&request instanceof Request){try{bodyPromise=request.clone().text();}catch(e){}}const responsePromise=originalFetch.apply(this,args);if(typeof body==='string'&&watchBody(body)){responsePromise.then(response=>response.clone().json().then(report).catch(()=>{})).catch(()=>{});}else if(bodyPromise){bodyPromise.then(text=>{if(watchBody(text))responsePromise.then(response=>response.clone().json().then(report).catch(()=>{})).catch(()=>{});}).catch(()=>{});}return responsePromise;};const open=XMLHttpRequest.prototype.open,send=XMLHttpRequest.prototype.send;XMLHttpRequest.prototype.open=function(method,url,...rest){this.__cfWatchUrl=String(url);return open.call(this,method,url,...rest);};XMLHttpRequest.prototype.send=function(body){const watches=watchBody(body);if(watches)this.addEventListener('load',()=>{try{report(this.responseType==='json'?this.response:JSON.parse(this.responseText));}catch(e){setStatus('Se detectó la respuesta de Caribbean, pero no pudimos interpretarla.','bad');}});return send.call(this,body);};}const observer=new MutationObserver(records=>{if(records.some(record=>!panel.contains(record.target)))syncMap();});observer.observe(document.documentElement,{childList:true,subtree:true,attributes:true,attributeFilter:['class','aria-pressed','data-selected']});retry.addEventListener('click',runSelection);sync.addEventListener('click',syncMap);collapse.addEventListener('click',()=>{panel.classList.toggle('min');collapse.textContent=panel.classList.contains('min')?'+':'—';});window.__cinemaFlowBridge={panel:panel,sync:syncMap,observer:observer,state:state};runSelection();setStatus('Puente activo. Se está sincronizando la selección y observando la respuesta oficial.','warn');})();";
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
