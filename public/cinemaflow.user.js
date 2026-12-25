// ==UserScript==
// @name        CinemaFlow · Asientos
// @namespace   https://github.com/necromycelium-hub/CinemaFlow
// @version     1.0.1
// @description Lleva tus asientos al mapa de Caribbean Cinemas RD. Tú eliges las boletas y pagas en Caribbean.
// @match       https://cinemaflow-theta.vercel.app/mapa*
// @match       https://cinemaflow-one.vercel.app/mapa*
// @match       https://cinemaflow-senlie.vercel.app/mapa*
// @match       https://cinemaflow-git-mobile-checkout-senlie.vercel.app/mapa*
// @match       https://cinemaflow-televisaoxd509-3072.vercel.app/mapa*
// @match       https://cinemaflow-git-mobile-checkout-televisaoxd509-3072.vercel.app/mapa*
// @match       https://rd.caribbeancinemas.com/*/checkout/seats/*
// @grant       GM_getTab
// @grant       GM_saveTab
// @noframes
// @run-at      document-end
// ==/UserScript==

/* global GM_getTab, GM_saveTab */
(() => {
  "use strict";
  if (window.top !== window.self || location.protocol !== "https:") return;
  const caribbean = "https://rd.caribbeancinemas.com";
  const seatsPath = /^\/[a-z0-9-]+\/checkout\/seats\/[1-9]\d{0,15}\/$/;
  const delay = ms => new Promise(resolve => setTimeout(resolve, ms));
  const valid = data => data && seatsPath.test(data.path) &&
    Array.isArray(data.labels) && data.labels.length > 0 && data.labels.length <= 10 &&
    data.labels.every(s => typeof s === "string" && /^[A-Z0-9 -]{1,16}$/i.test(s)) &&
    new Set(data.labels).size === data.labels.length &&
    Number.isFinite(data.until) && data.until > Date.now() && data.until <= Date.now() + 125000;

  if (location.origin !== caribbean) {
    if (location.pathname !== "/mapa") return;
    // Only a real click on CinemaFlow's explicit checkout action arms a transfer.
    let armedUntil = 0;
    document.addEventListener("click", event => {
      if (event.isTrusted && event.target.closest("#cf-checkout:not(:disabled)")) {
        armedUntil = Date.now() + 25000;
      }
    }, true);
    document.addEventListener("cf:send", () => {
      if (Date.now() >= armedUntil) return;
      armedUntil = 0;
      const root = document.documentElement;
      const data = JSON.parse(root.dataset.cfRequest || "null");
      if (!valid(data)) return;
      const tabData = { path: data.path, labels: data.labels, until: data.until };
      GM_saveTab({ pending: tabData }, () => {
        if (root.dataset.cfRequest && valid(tabData)) document.dispatchEvent(new Event("cf:stored"));
      });
    });
    document.documentElement.dataset.cfReady = "1";
    document.dispatchEvent(new Event("cf:ready"));
    return;
  }

  if (!seatsPath.test(location.pathname)) return;
  GM_getTab(tab => {
    const pending = tab?.pending;
    if (!pending) return;
    // Consume once, including on a mismatch. Reloading the checkout must not toggle a seat.
    GM_saveTab({}, () => {
      if (valid(pending) && location.pathname === pending.path && !location.search) void apply(pending);
    });
  });

  async function apply({ path, labels, until }) {
    let stopped = false;
    const stop = () => { stopped = true; banner.remove(); };
    const active = () => !stopped && location.pathname === path && !location.search && Date.now() < until;
    const banner = document.createElement("aside");
    banner.style.cssText = "position:fixed;top:6px;left:50%;transform:translateX(-50%);z-index:6001;display:flex;align-items:center;gap:12px;max-width:460px;width:92%;box-sizing:border-box;background:#191a20;color:#fff;padding:8px 12px;border-radius:12px;border:1px solid #555;font:14px/1.35 system-ui;box-shadow:0 5px 20px #0004";
    const message = document.createElement("span");
    message.setAttribute("role","status");
    message.style.flex = "1";
    const dismiss = document.createElement("button");
    dismiss.textContent = "Cancelar";
    dismiss.style.cssText = "font:600 14px system-ui;border:0;color:#ff9775;background:none;min-height:40px";
    dismiss.onclick = stop;
    banner.append(message,dismiss);
    const list = labels.join(", ");
    message.textContent = "CinemaFlow · " + list + ". Entra con tu cuenta o como invitado.";
    document.body.append(banner);
    const watch = setInterval(() => {
      if (location.pathname !== path || stopped) { clearInterval(watch); stop(); return; }
      // Keep the provider's ticket controls clear even on compact dialogs.
      const atTop = Array.from(document.querySelectorAll('[role="dialog"] button, .q-dialog button'))
        .some(button => button.getClientRects().length && button.getBoundingClientRect().top < banner.offsetHeight + 12);
      banner.style.top = atTop ? "auto" : "6px";
      banner.style.bottom = atTop ? "6px" : "auto";
    }, 250);
    window.addEventListener("pagehide", stop, { once: true });
    function finish(text) {
      if (stopped || location.pathname !== path) return stop();
      dismiss.textContent = "Cerrar";
      message.textContent = text;
      setTimeout(stop, 9000);
    }
    const map = () => document.querySelector('[data-test-id="seat-chart"].selecting-mode');
    const visible = node => !!node && !!node.getClientRects().length;
    const blocked = () => document.hidden || Array.from(document.querySelectorAll('.q-dialog, [role="dialog"]')).some(visible);
    const find = label => {
      // Sambil's map mirrors a regular chair's label on an unavailable wheelchair
      // space after selection. Ignore only that marker, never two numbered chairs.
      const matches = Array.from(map()?.querySelectorAll(".seat .seat-text") || [])
        .filter(n => n.textContent.trim() === label &&
          !n.closest('[data-test-id="seat-chart-seat-reserved"] .seat-content.wheelchair.unavailable'));
      return matches.length === 1 ? matches[0].closest(".seat") : null;
    };
    const selected = seat => !!seat?.querySelector(".seat-content.selected");
    const free = seat => visible(seat) && seat.matches('[data-test-id="seat-chart-seat-available"]') &&
      !seat.querySelector(".unavailable,.reserved,.broken,.aisle,.inactive");
    const conflict = () => Array.from(map()?.querySelectorAll(".seat-content.selected") || [])
      .some(node => !labels.includes(node.querySelector(".seat-text")?.textContent.trim()));
    const manual = () => finish("Verifica " + list + " en Caribbean. Completa la selección manualmente.");
    // The mobile map sometimes zooms on first press. Only repeat on measured zoom.
    function press(seat) {
      const box = seat.getBoundingClientRect();
      for (const type of ["mousedown","mouseup","click"]) {
        seat.dispatchEvent(new MouseEvent(type, {
          bubbles: true, cancelable: true, button: 0, view: window,
          clientX: box.left + box.width / 2, clientY: box.top + box.height / 2,
        }));
      }
      return box.width;
    }
    try {
      while (active() && (!visible(map()) || !map().querySelector(".seat-text") || blocked())) await delay(200);
      await delay(650);
      if (!active() || blocked() || conflict() || labels.some(s => !selected(find(s)) && !free(find(s)))) return manual();
      for (const [i, label] of labels.entries()) {
        while (active() && blocked()) await delay(200);
        if (!active() || conflict() || labels.slice(0, i).some(s => !selected(find(s)))) return manual();
        const seat = find(label);
        if (selected(seat)) continue;
        if (!free(seat)) return manual();
        message.textContent = "CinemaFlow · " + label + " (" + (i + 1) + "/" + labels.length + "). Elige tu boleta en Caribbean.";
        const width = press(seat);
        await delay(950);
        const after = find(label);
        if (active() && !blocked() && !conflict() && free(after) && !selected(after) && after.getBoundingClientRect().width > width * 1.1) {
          press(after);
          await delay(950);
        }
        if (!active() || !selected(find(label))) return manual();
        // The customer, never the script, chooses a fare or cancels the ticket dialog.
        while (active() && blocked()) await delay(250);
        await delay(350);
      }
      if (!active() || conflict() || !labels.every(s => selected(find(s)))) return manual();
      finish("Asientos marcados en el mapa · " + list + ". Revisa tu carrito en Caribbean.");
    } catch { manual(); }
  }
})();
