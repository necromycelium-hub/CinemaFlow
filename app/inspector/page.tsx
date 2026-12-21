"use client";

import { useEffect, useState } from "react";

export default function InspectorPage() {
  const [copied, setCopied] = useState(false);
  const [showHelp, setShowHelp] = useState(false);
  const [loader, setLoader] = useState("");
  useEffect(() => {
    const origin = window.location.origin;
    setLoader(`(()=>{const url="${origin}/cf-draft-inspector.js?v="+Date.now();const id="__cf_draft_inspector_loader";document.getElementById(id)?.remove();const s=document.createElement("script");s.id=id;s.src=url;s.onload=()=>setTimeout(()=>{if(window.__CF_DRAFT_INSPECTOR__?.installed){console.info("[CF] Inspector initialized; panel should be visible.")}else{console.error("[CF] Script downloaded, but inspector did not initialize. Check the first red error above.")}},0);s.onerror=()=>console.error("[CF] Could not load inspector script. Likely CSP/network block:",url);console.info("[CF] Loading inspector:",url);document.head.appendChild(s)})()`);
  }, []);
  async function copyLoader() {
    try { await navigator.clipboard.writeText(loader); setCopied(true); }
    catch { setCopied(false); setShowHelp(true); }
  }
  return (
    <main style={{minHeight:"100vh",background:"#080d17",color:"#f8fafc",padding:"28px 18px",fontFamily:"system-ui",maxWidth:760,margin:"0 auto"}}>
      <p style={{color:"#94a3b8",letterSpacing:".14em",fontSize:12,fontWeight:700}}>CINEMAFLOW / DIAGNOSTICS</p>
      <h1 style={{fontSize:32,lineHeight:1.1,margin:"12px 0"}}>Draft Origin Inspector</h1>
      <p style={{color:"#cbd5e1",lineHeight:1.6}}>Captura pasivamente las mutaciones de draft de Caribbean y conserva el reporte en esta pestaña aunque salgas temporalmente hacia AZUL.</p>
      <section style={{border:"1px solid #334155",borderRadius:14,padding:18,marginTop:22,background:"#111827"}}>
        <h2 style={{fontSize:18,marginTop:0}}>Instalar en Eruda</h2>
        <ol style={{color:"#cbd5e1",lineHeight:1.8,paddingLeft:22}}>
          <li>Abre el checkout oficial de Caribbean en la misma pestaña.</li>
          <li>Abre Eruda Console y pega el cargador de abajo.</li>
          <li>Busca el mensaje <b>[CF] Inspector initialized</b>. Si falla, Eruda mostrará el motivo.</li>
          <li>Cuando aparezca el panel, presiona START antes de continuar el checkout.</li>
          <li>Al regresar de AZUL, pega el mismo cargador otra vez y usa EXPORT.</li>
        </ol>
        <button onClick={copyLoader} disabled={!loader} style={{width:"100%",padding:13,borderRadius:9,border:0,background:"#f97316",color:"#111827",fontWeight:800,fontSize:15}}>{copied ? "Cargador copiado ✓" : "Copiar cargador para Eruda"}</button>
        {(showHelp || true) && <pre style={{whiteSpace:"pre-wrap",overflowWrap:"anywhere",background:"#020617",padding:12,borderRadius:8,color:"#e2e8f0",fontSize:12,marginTop:12}}>{loader}</pre>}
        <p style={{fontSize:12,color:"#94a3b8"}}>Si aparece un error de bloqueo, <a href="/cf-draft-inspector.js" target="_blank" style={{color:"#fdba74",textDecoration:"underline"}}>abre el script completo</a>, copia su contenido y pégalo directamente en Eruda Console.</p>
      </section>
      <section style={{marginTop:18,border:"1px solid #334155",borderRadius:14,padding:18}}>
        <h2 style={{fontSize:17,marginTop:0}}>Persistencia y privacidad</h2>
        <p style={{color:"#cbd5e1",lineHeight:1.65,fontSize:14}}>Los eventos se guardan en sessionStorage del sitio de Caribbean, en la pestaña actual. El inspector no crea órdenes, no modifica el checkout, no procesa pagos y no envía los datos a CinemaFlow. Los campos sensibles se redactan.</p>
      </section>
      <p style={{color:"#64748b",fontSize:12,marginTop:24}}>CinemaFlow · Herramienta de diagnóstico no oficial. La compra y el pago permanecen en Caribbean Cinemas y AZUL.</p>
    </main>
  );
}
