async function carrySeats(data) {
  "use strict";
  const { url, labels, until } = data;
  const path = /^\/[a-z0-9-]+\/checkout\/seats\/[1-9]\d{0,15}\/$/;
  if (location.origin !== "https://rd.caribbeancinemas.com" || window !== window.top ||
      location.href !== url || !path.test(location.pathname) || location.search || location.hash ||
      !Array.isArray(labels) || labels.length < 1 || labels.length > 10 ||
      labels.some(l => typeof l!=="string" || !/^[A-Z0-9][A-Z0-9 -]{0,15}$/.test(l)) ||
      new Set(labels).size !== labels.length || !Number.isFinite(until) ||
      until <= Date.now() || until > Date.now() + 125000 || window.cfHandoffStarted) return;
  window.cfHandoffStarted = true;
  const query = (selector, root=document) => [...root.querySelectorAll(selector)];
  const visible = n => !!n?.getClientRects().length && getComputedStyle(n).visibility !== "hidden";
  const enabled = n => visible(n) && !n.disabled && n.getAttribute("aria-disabled") !== "true";
  const only = nodes => nodes.length === 1 ? nodes[0] : null;
  const delay = ms => new Promise(resolve => setTimeout(resolve,ms));
  const map = () => only(query('[data-test-id="seat-chart"].selecting-mode').filter(visible));
  const dialogs = () => query('.q-dialog,[role="dialog"]').filter(visible);
  const fareDialog = () => only(dialogs().filter(n=>n.matches('[data-test-id="select-tickets-dialog"]')));
  const marker = n => n.closest('[data-test-id="seat-chart-seat-reserved"] .wheelchair.unavailable');
  const labelOf = n => n.querySelector(".seat-text")?.textContent.trim();
  const chair = label => map() && only(query(".seat .seat-text",map()).filter(n =>
    !marker(n) && n.textContent.trim()===label))?.closest(".seat");
  const free = n => enabled(n) && n.matches('[data-test-id="seat-chart-seat-available"]') &&
    !n.querySelector(".selected,.unavailable,.reserved,.broken,.inactive,.aisle");
  const selected = () => map() ? query(".seat-content.selected",map()).filter(n=>!marker(n)).map(labelOf) : [];
  const exact = expected => {
    const active = selected();
    return !!map() && active.length===expected.length && expected.every(label =>
      active.includes(label) && chair(label)?.querySelector(".seat-content.selected"));
  };
  const cart = () => only(query('[data-test-id="checkout-controls-toggle-drawer-button"]').filter(visible));
  const emptyCart = () => {
    const button=cart();
    return !!button && /\b0\s+(?:artículos?|items?|boletos?|entradas?)\b/i.test(button.innerText);
  };
  const list = labels.join(", ");
  let running = true;
  const valid = () => running && location.href===url && Date.now()<until;
  const panel = document.createElement("aside");
  panel.setAttribute("aria-label","Asientos de CinemaFlow");
  panel.style.cssText="position:fixed;z-index:7001;top:4px;left:50%;transform:translateX(-50%);width:min(96%,480px);box-sizing:border-box;padding:8px 12px;border-radius:12px;border:1px solid #464851;background:#12141a;color:#fff;font:14px/1.32 system-ui;box-shadow:0 4px 24px #0004";
  const line = document.createElement("div");
  line.style.cssText="display:flex;align-items:center;gap:8px";
  const message = document.createElement("span");
  message.setAttribute("role","status");
  message.style.flex="1";
  const cancel=document.createElement("button");
  cancel.textContent="Detener";
  cancel.style.cssText="border:0;background:none;color:#ff9a79;font:600 14px system-ui;min-height:42px;padding:4px";
  line.append(message,cancel);
  panel.append(line);
  const offers = document.createElement("div");
  panel.append(offers);
  const close = () => { running=false; panel.remove(); };
  cancel.onclick=close;
  window.addEventListener("pagehide",close,{once:true});
  const stop = text => {
    if (!running || location.href!==url) return close();
    running=false;
    offers.replaceChildren();
    message.textContent=text;
    cancel.textContent="Cerrar";
    setTimeout(close,11000);
  };
  const manual = () => stop("Revisa " + list + " en el carrito. Completa la selección pendiente en Caribbean.");
  const watch = setInterval(() => {
    if (!panel.isConnected) { clearInterval(watch); return; }
    if (location.href!==url) { close(); return; }
    if (running && Date.now()>=until) { manual(); return; }
    const topBusy = dialogs().some(d => query("button",d).some(b=>visible(b) &&
      b.getBoundingClientRect().top<panel.offsetHeight+8));
    panel.style.top=topBusy?"auto":"4px";
    panel.style.bottom=topBusy?"4px":"auto";
  },250);

  // A press can be a zoom gesture. A second press is allowed only after a measured zoom.
  function press(n) {
    const box=n.getBoundingClientRect();
    for(const type of ["mousedown","mouseup","click"]) n.dispatchEvent(new MouseEvent(type,{
      view:window,bubbles:true,cancelable:true,button:0,clientX:box.left+box.width/2,clientY:box.top+box.height/2,
    }));
    return box.width;
  }
  function fares(dialog,label) {
    if (!dialog || dialogs().length!==1) return [];
    const detail = query('[data-test-id="select-users"] .text-capitalize',dialog)
      .map(n=>n.textContent.trim().split("/")[0].trim());
    if (detail.length!==1 || detail[0]!==label) return [];
    return query('[data-test-id="select-tickets"] [role="listitem"]',dialog).map(item=>{
      const name = only(query(".ticket-type-name",item))?.textContent.trim();
      const price = only(query('[data-test-id="ticket-price"]',item))?.textContent.trim();
      const button = only(query('button[data-test-id="select-tickets-add-button"]',item).filter(enabled));
      if (!name || name.length>48 || !/^RD\$\s*[\d,]+\.\d\d$/.test(price||"") || !button) return null;
      return {name,price,button};
    }).filter(Boolean);
  }

  // The buyer chooses the first fare on the cinema's own screen. Reuse requires
  // a separate opt-in and the exact same fare name AND displayed amount.
  let repeat = null, guestPressed=false;
  const sameFare = document.createElement("input");
  sameFare.type="checkbox";
  sameFare.style.cssText="width:22px;height:22px;accent-color:#ff784d;flex:none";
  function remember(event) {
    if (!event.isTrusted || !valid() || !sameFare.checked || document.hidden || !exact([labels[0]])) return;
    const picked = only(fares(fareDialog(),labels[0]).filter(f=>f.button.contains(event.target)));
    if (picked) repeat={name:picked.name,price:picked.price};
  }
  try {
    while(valid()) {
      if (document.hidden) { await delay(200); continue; }
      const guest=only(query('button[data-test-id="continue-as-guest-button"]').filter(enabled));
      if (guest && !guestPressed && !dialogs().length) {
        if (!emptyCart() || !/^(continue as guest|continuar como invitado|continuar de invitado)$/i.test(guest.innerText.trim())) {
          return;
        }
        guestPressed=true;
        guest.click();
      }
      if (map() && map().querySelector(".seat-text") && !dialogs().length && !guest) break;
      await delay(200);
    }
    if (!valid()) return close();
    await delay(550);
    if (!valid() || document.hidden || !map()) return close();
    document.body.append(panel);
    if (dialogs().length || !exact([]) || !labels.every(s=>free(chair(s)))) return manual();
    for (let i=0;i<labels.length;i++) {
      const label=labels[i], prior=labels.slice(0,i), next=labels.slice(0,i+1);
      if (!valid() || document.hidden || dialogs().length || !exact(prior) || !free(chair(label))) return manual();
      message.textContent="CinemaFlow · Marcando " + label + " ("+(i+1)+"/"+labels.length+")";
      const width=press(chair(label));
      await delay(950);
      if (valid() && !document.hidden && !dialogs().length && exact(prior) && free(chair(label)) &&
          chair(label).getBoundingClientRect().width>width*1.1) {
        press(chair(label));
        await delay(950);
      }
      if (!valid() || !exact(next) || !fareDialog()) return manual();
      const dialog=fareDialog();
      message.textContent=label+" · Elige tu boleto en Caribbean.";
      if (i===0 && labels.length>1 && fares(dialog,label).length) {
        const line=document.createElement("label");
        line.style.cssText="display:flex;align-items:center;gap:8px;min-height:44px;color:#ffd5c3";
        line.append(sameFare,document.createTextNode("Usar la misma tarifa para los "+labels.length+" asientos"));
        offers.append(line);
        document.addEventListener("click",remember,true);
      } else if (i>0 && repeat) {
        const same=only(fares(dialog,label).filter(f=>f.name===repeat.name && f.price===repeat.price));
        if (!same || document.hidden || !valid() || !exact(next)) {
          return stop("La tarifa cambió o no está disponible para "+label+". Revisa tu carrito antes de seguir.");
        }
        message.textContent=label+" · "+same.name+" · "+same.price;
        same.button.click();
      }
      while (valid() && visible(dialog)) await delay(180);
      document.removeEventListener("click",remember,true);
      offers.replaceChildren();
      await delay(480);
      if (!valid() || document.hidden || dialogs().length || !exact(next)) return manual();
    }
    if (valid() && exact(labels)) stop("Butacas marcadas · "+list+". Confirma tu carrito y continúa en Caribbean.");
    else manual();
  } catch { manual(); }
  finally {
    document.removeEventListener("click",remember,true);
    if (!panel.isConnected) clearInterval(watch);
  }
}
