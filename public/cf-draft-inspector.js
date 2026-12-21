(() => {
  const KEY = "__CF_DRAFT_INSPECTOR_V1__";
  if (window.__CF_DRAFT_INSPECTOR__?.installed) {
    window.__CF_DRAFT_INSPECTOR__.open();
    return;
  }
  const safe = (value, depth = 0) => {
    if (depth > 7) return "[depth-limit]";
    if (Array.isArray(value)) return value.slice(0, 40).map(v => safe(v, depth + 1));
    if (!value || typeof value !== "object") return value;
    const out = {};
    for (const [k, v] of Object.entries(value).slice(0, 100)) {
      if (/authorization|cookie|password|secret|token|email|phone|address|stripe|cardnumber|cvv|fingerprint|clientsecret/i.test(k)) out[k] = "[REDACTED]";
      else out[k] = safe(v, depth + 1);
    }
    return out;
  };
  const readStore = () => {
    try { return JSON.parse(sessionStorage.getItem(KEY) || "null"); } catch { return null; }
  };
  const state = readStore() || { version: 1, startedAt: new Date().toISOString(), events: [] };
  state.events ||= [];
  state.active = false;
  const persist = () => {
    state.updatedAt = new Date().toISOString();
    try { sessionStorage.setItem(KEY, JSON.stringify(state)); } catch (e) { console.warn("[CF Inspector] storage full", e); }
  };
  const getInput = vars => vars?.orderInput ?? vars?.input?.orderInput ?? null;
  const pick = (obj, keys) => Object.fromEntries(keys.filter(k => obj?.[k] !== undefined).map(k => [k, obj[k]]));
  const compactOrderInput = input => {
    if (!input || typeof input !== "object") return { found: false };
    const result = pick(input, ["id","siteId","userId","sessionIdentifier","localId","deliveryType","state","phoneOrder","invoicedOrder","taxExempt","acknowledgedTermsOfService"]);
    result.keys = Object.keys(input);
    result.orderItems = (input.orderItems || []).slice(0, 20).map(item => ({
      ...pick(item, ["id","type","subtype","state","description","showingId","seatName","theaterSeatName","ticketTypeId","bookingFeeTypeId","price","amount","netAmount","taxAmount"]),
      ticket: item.ticket ? pick(item.ticket, ["id","state","seatName","ticketTypeId"]) : undefined
    }));
    result.payments = (input.payments || []).slice(0, 10).map(p => pick(p, ["id","type","subtype","state","amount","paidAt","paymentTypeId","createdAt"]));
    return safe(result);
  };
  const summarizeOrder = order => {
    if (!order) return null;
    return {
      id: order.id, siteId: order.siteId, state: order.state, hasIssue: order.hasIssue,
      createdAt: order.createdAt, updatedAt: order.updatedAt, paidAt: order.paidAt,
      orderItems: (order.orderItems || order.items || []).slice(0, 20).map(item => ({
        id: item.id, type: item.type, subtype: item.subtype, state: item.state,
        description: item.description, price: item.price, amount: item.amount,
        ticket: item.ticket ? pick(item.ticket, ["id","state","seatName","ticketTypeId","ticketNumber"]) : undefined,
        showing: item.ticket?.showing ? pick(item.ticket.showing, ["id","time","showingId"]) : undefined
      })),
      payments: (order.payments || []).slice(0, 10).map(p => pick(p, ["id","type","subtype","state","amount","paidAt","createdAt","paymentTypeId"]))
    };
  };
  const findOrder = data => data?.addOrUpdateOrder?.order || data?.data?.addOrUpdateOrder?.order || null;
  const gqlEntries = body => {
    try {
      const parsed = typeof body === "string" ? JSON.parse(body) : body;
      return (Array.isArray(parsed) ? parsed : [parsed]).filter(x => x && /addOrUpdateOrder/.test(x.query || ""));
    } catch { return []; }
  };
  let seq = state.events.reduce((n, e) => Math.max(n, e.sequence || 0), 0);
  const record = (request, response, status, url) => {
    const order = findOrder(response?.data || response);
    const input = getInput(request?.variables || {});
    state.events.push({
      sequence: ++seq, capturedAt: new Date().toISOString(), url, status,
      operationName: request?.operationName || null,
      input: compactOrderInput(input),
      responseOrder: summarizeOrder(order),
      graphqlErrors: (response?.errors || []).map(e => e.message || "GraphQL error")
    });
    if (state.events.length > 30) state.events.splice(0, state.events.length - 30);
    persist();
    renderStatus();
  };
  const originalFetch = window.fetch;
  const xhrOpen = XMLHttpRequest.prototype.open;
  const xhrSend = XMLHttpRequest.prototype.send;
  const trackedXhr = new WeakMap();
  window.fetch = async function(input, init) {
    let url = typeof input === "string" ? input : input?.url || "";
    let body = init?.body;
    if (body == null && input instanceof Request) {
      try { body = await input.clone().text(); } catch {}
    }
    const entries = state.active && /\/graphql(?:\?|$)/.test(url) ? gqlEntries(body) : [];
    const response = await originalFetch.apply(this, arguments);
    if (entries.length) {
      try {
        const payload = await response.clone().json();
        const results = Array.isArray(payload) ? payload : [payload];
        entries.forEach((entry, i) => record(entry, results[i] || results[0], response.status, url));
      } catch (e) { console.warn("[CF Inspector] response parse failed", e); }
    }
    return response;
  };
  XMLHttpRequest.prototype.open = function(method, url) {
    trackedXhr.set(this, { method, url: String(url) });
    return xhrOpen.apply(this, arguments);
  };
  XMLHttpRequest.prototype.send = function(body) {
    const meta = trackedXhr.get(this);
    const entries = state.active && meta && /\/graphql(?:\?|$)/.test(meta.url) ? gqlEntries(body) : [];
    if (entries.length) this.addEventListener("load", () => {
      try {
        const payload = JSON.parse(this.responseText);
        const results = Array.isArray(payload) ? payload : [payload];
        entries.forEach((entry, i) => record(entry, results[i] || results[0], this.status, meta.url));
      } catch {}
    }, { once: true });
    return xhrSend.apply(this, arguments);
  };
  const panel = document.createElement("section");
  panel.id = "__cf_draft_inspector_panel";
  panel.style.cssText = "position:fixed;z-index:2147483647;right:8px;bottom:8px;width:min(340px,94vw);max-height:72vh;overflow:auto;background:#111827;color:#f9fafb;border:1px solid #64748b;border-radius:12px;padding:12px;font:13px/1.4 system-ui;box-shadow:0 8px 32px #0008";
  panel.innerHTML = '<div style="display:flex;justify-content:space-between;align-items:center;gap:8px"><b>CinemaFlow Draft Inspector</b><button data-a="hide">—</button></div><p data-status style="margin:8px 0;color:#cbd5e1"></p><div style="display:flex;flex-wrap:wrap;gap:6px"><button data-a="start">START</button><button data-a="stop">STOP</button><button data-a="export">EXPORT</button><button data-a="clear">CLEAR</button></div><div data-chunks style="margin-top:8px"></div><small style="display:block;color:#94a3b8;margin-top:8px">Guarda localmente en esta pestaña. Tras volver de AZUL, vuelve a ejecutar el inspector para recuperar la captura.</small>';
  const style = "button{background:#334155;color:white;border:1px solid #64748b;border-radius:7px;padding:7px 9px;font-weight:600}textarea{width:100%;height:90px;background:#020617;color:#e2e8f0;border:1px solid #475569;border-radius:6px;margin-top:6px;font:11px monospace}";
  const css = document.createElement("style"); css.textContent = "#__cf_draft_inspector_panel "+style; document.documentElement.append(css);
  document.documentElement.append(panel);
  const status = panel.querySelector("[data-status]");
  const chunksBox = panel.querySelector("[data-chunks]");
  const renderStatus = () => { status.textContent = (state.active ? "CAPTURANDO" : "En pausa") + " · " + state.events.length + " mutaciones guardadas · " + (state.updatedAt ? "persistido" : "sin captura"); };
  const copy = async text => {
    try { await navigator.clipboard.writeText(text); return true; }
    catch { const area = document.createElement("textarea"); area.value = text; panel.append(area); area.select(); const ok = document.execCommand("copy"); area.remove(); return ok; }
  };
  const report = () => ({ title:"CinemaFlow Draft Origin Report", version:1, startedAt:state.startedAt, updatedAt:state.updatedAt, capturedMutations:state.events.length, mutations:state.events });
  const exportChunks = () => {
    state.active = false; persist();
    const raw = JSON.stringify(report(), null, 2), size = 2200, chunks = [];
    for (let i=0;i<raw.length;i+=size) chunks.push(raw.slice(i,i+size));
    chunksBox.innerHTML = "<b>"+chunks.length+" fragmento(s) · "+raw.length+" caracteres</b>";
    chunks.forEach((chunk,i) => {
      const wrap = document.createElement("div");
      const btn = document.createElement("button"); btn.textContent = "Copiar fragmento "+(i+1)+"/"+chunks.length;
      const area = document.createElement("textarea"); area.value = chunk; area.readOnly = true;
      btn.onclick = async () => { const ok = await copy(chunk); btn.textContent = ok ? "Copiado "+(i+1)+"/"+chunks.length : "Selecciona el texto"; area.focus(); area.select(); };
      wrap.append(btn,area); chunksBox.append(wrap);
    });
    renderStatus();
  };
  const uninstall = () => {
    state.active = false; persist();
    if (window.fetch !== originalFetch && window.fetch.toString().includes("originalFetch")) window.fetch = originalFetch;
    XMLHttpRequest.prototype.open = xhrOpen; XMLHttpRequest.prototype.send = xhrSend;
    panel.remove(); css.remove(); delete window.__CF_DRAFT_INSPECTOR__;
  };
  panel.addEventListener("click", event => {
    const action = event.target?.dataset?.a;
    if (action === "start") { state.active = true; persist(); renderStatus(); }
    if (action === "stop") { state.active = false; persist(); renderStatus(); }
    if (action === "export") exportChunks();
    if (action === "clear") { if (confirm("¿Borrar la captura guardada de esta pestaña?")) { state.events=[]; state.startedAt=new Date().toISOString(); chunksBox.innerHTML=""; persist(); renderStatus(); } }
    if (action === "hide") panel.style.display="none";
  });
  window.addEventListener("pagehide", persist);
  window.__CF_DRAFT_INSPECTOR__ = { installed:true, open:()=>{panel.style.display="block";renderStatus();}, state, uninstall, export:exportChunks };
  persist(); renderStatus();
  console.info("[CF Inspector] listo. La captura anterior fue recuperada:", state.events.length, "mutaciones.");
})();