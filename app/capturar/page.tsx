"use client";

import { useState } from "react";
import Link from "next/link";
import { Copy, ShieldCheck, Terminal, ArrowUpRight } from "lucide-react";

const captureScript = String.raw`(() => {
  const STORE = "__cinemaflowCapture";
  const HOST = "rd.caribbeancinemas.com";
  const allowedKeys = /^(showingId|showing_id|orderId|order_id|chartId|chart_id|seatId|seat_id|seatIds|seat_ids|selectedSeats|selected_seats|seats)$/i;
  const sensitive = /token|auth|cookie|password|email|phone|card|payment|cvv|address|name/i;
  window[STORE] = [];
  const safeVariables = (value) => {
    if (Array.isArray(value)) return value.slice(0, 50).map(safeVariables);
    if (!value || typeof value !== "object") return "[omitted]";
    return Object.fromEntries(Object.entries(value).map(([key, item]) => {
      if (sensitive.test(key) || !allowedKeys.test(key)) return [key, "[redacted]"];
      if (Array.isArray(item)) return [key, item.slice(0, 50).map(v => typeof v === "object" ? safeVariables(v) : v)];
      if (item && typeof item === "object") return [key, safeVariables(item)];
      return [key, typeof item === "string" ? item.slice(0, 120) : item];
    }));
  };
  const save = (url, method, body, status) => {
    try {
      const parsed = typeof body === "string" ? JSON.parse(body) : body;
      const operations = Array.isArray(parsed) ? parsed : [parsed];
      for (const op of operations) {
        if (!op || typeof op !== "object" || (!op.query && !op.operationName)) continue;
        const item = {
          at: new Date().toISOString(),
          url: new URL(url, location.href).pathname,
          method,
          operationName: op.operationName || null,
          query: typeof op.query === "string" ? op.query.slice(0, 7000) : null,
          variables: safeVariables(op.variables || {}),
          status: status ?? null
        };
        window[STORE].push(item);
        console.info("[CinemaFlow] Captured official GraphQL operation", item.operationName || "(unnamed)");
      }
    } catch {}
  };
  const originalFetch = window.fetch;
  window.fetch = async function(...args) {
    const response = await originalFetch.apply(this, args);
    try {
      const request = args[0];
      const url = typeof request === "string" ? request : request.url;
      const parsedUrl = new URL(url, location.href);
      if (parsedUrl.hostname === HOST && parsedUrl.pathname.includes("/graphql")) {
        const init = args[1] || {};
        let body = init.body;
        if (!body && request instanceof Request) body = await request.clone().text();
        save(url, init.method || request.method || "POST", body, response.status);
      }
    } catch {}
    return response;
  };
  const proto = XMLHttpRequest.prototype;
  const originalOpen = proto.open;
  const originalSend = proto.send;
  proto.open = function(method, url, ...rest) {
    this.__cfUrl = url;
    this.__cfMethod = method;
    return originalOpen.call(this, method, url, ...rest);
  };
  proto.send = function(body) {
    const xhr = this;
    try {
      const url = new URL(xhr.__cfUrl, location.href);
      if (url.hostname === HOST && url.pathname.includes("/graphql")) {
        xhr.addEventListener("loadend", () => save(url.href, xhr.__cfMethod || "POST", body, xhr.status), { once: true });
      }
    } catch {}
    return originalSend.call(this, body);
  };
  console.info("[CinemaFlow] Capture armed. Select and deselect one seat, then export the sanitized log.");
  console.info("Export: copy(JSON.stringify(window.__cinemaflowCapture, null, 2))");
})();`;

export default function CapturePage() {
  const [copied, setCopied] = useState(false);
  async function copyScript() {
    await navigator.clipboard.writeText(captureScript);
    setCopied(true);
    window.setTimeout(() => setCopied(false), 2200);
  }
  return (
    <main className="min-h-screen bg-[#08090d] text-white px-4 py-8 sm:px-8">
      <div className="mx-auto max-w-3xl">
        <Link href="/" className="text-sm text-white/55 hover:text-white">← CinemaFlow</Link>
        <div className="mt-8 flex items-center gap-3">
          <div className="rounded-2xl bg-white/10 p-3"><Terminal className="h-6 w-6" /></div>
          <div><p className="text-xs uppercase tracking-[0.25em] text-orange-300">Integración oficial</p><h1 className="text-3xl font-semibold">Captura segura del flujo de asientos</h1></div>
        </div>
        <p className="mt-5 max-w-2xl leading-7 text-white/65">Caribbean carga la selección dentro de su navegador. Este capturador observa únicamente las operaciones GraphQL del dominio oficial para identificar cómo se selecciona un asiento. No realiza reservas ni pagos.</p>
        <section className="mt-7 rounded-2xl border border-emerald-400/20 bg-emerald-400/[0.06] p-4">
          <div className="flex items-center gap-2 font-medium text-emerald-200"><ShieldCheck className="h-5 w-5" /> Privacidad por diseño</div>
          <ul className="mt-3 list-disc space-y-2 pl-5 text-sm leading-6 text-white/65">
            <li>No lee ni guarda cookies, encabezados, contraseñas ni datos de pago.</li>
            <li>Solo registra operaciones enviadas a rd.caribbeancinemas.com/graphql.</li>
            <li>En variables, solo conserva IDs relacionados con función, orden y asientos; el resto queda oculto.</li>
            <li>Los datos se quedan en la memoria de esa pestaña. No se envían a CinemaFlow ni a otro servidor.</li>
          </ul>
        </section>
        <section className="mt-7 space-y-5">
          <div><h2 className="text-lg font-semibold">1. Abre el mapa oficial en una computadora</h2><p className="mt-1 text-sm text-white/60">En Chrome, Edge o Brave, abre la página de asientos de Caribbean Cinemas. Abre DevTools → Console.</p></div>
          <div><h2 className="text-lg font-semibold">2. Instala el capturador</h2><p className="mt-1 text-sm text-white/60">Copia este código y pégalo en la consola de la página oficial. Si el navegador muestra una advertencia de pegado, sigue únicamente el procedimiento de seguridad del propio navegador.</p>
            <div className="mt-3 overflow-hidden rounded-xl border border-white/10 bg-[#11131a]">
              <div className="flex items-center justify-between border-b border-white/10 px-4 py-3"><span className="text-xs text-white/45">JavaScript · solo en tu navegador</span><button onClick={copyScript} className="inline-flex items-center gap-2 rounded-lg bg-white/10 px-3 py-2 text-sm hover:bg-white/15"><Copy className="h-4 w-4" />{copied ? "Copiado" : "Copiar código"}</button></div>
              <pre className="max-h-64 overflow-auto whitespace-pre-wrap break-all p-4 text-xs leading-5 text-emerald-100/80">{captureScript}</pre>
            </div>
          </div>
          <div><h2 className="text-lg font-semibold">3. Genera una operación de prueba</h2><p className="mt-1 text-sm leading-6 text-white/60">Haz clic en un asiento disponible y luego vuelve a deseleccionarlo. No pulses el botón final de pago ni confirmes una compra.</p></div>
          <div><h2 className="text-lg font-semibold">4. Exporta el registro</h2><p className="mt-1 text-sm text-white/60">En la misma consola ejecuta:</p><pre className="mt-2 overflow-x-auto rounded-xl border border-white/10 bg-[#11131a] p-4 text-sm text-orange-200">copy(JSON.stringify(window.__cinemaflowCapture, null, 2))</pre><p className="mt-2 text-sm text-white/60">Pega aquí el resultado. Con eso podremos identificar la operación y validar si Caribbean permite continuar el flujo oficial con los asientos seleccionados.</p></div>
        </section>
        <p className="mt-8 border-t border-white/10 pt-5 text-xs leading-5 text-white/35">El capturador no simula disponibilidad. La integración solo se considerará completa después de validar el comportamiento real del proveedor.</p>
        <a href="https://rd.caribbeancinemas.com/" target="_blank" rel="noreferrer" className="mt-5 inline-flex items-center gap-2 text-sm text-orange-300 hover:text-orange-200">Caribbean Cinemas RD <ArrowUpRight className="h-4 w-4" /></a>
      </div>
    </main>
  );
}
