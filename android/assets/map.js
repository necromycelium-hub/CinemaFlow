(() => {
  "use strict";
  if (window.top !== window || location.origin !== "https://cinemaflow-theta.vercel.app" ||
      location.pathname !== "/mapa" || window.cfMapPortInstalled) return;
  window.cfMapPortInstalled = true;
  let done = false;
  function connect(event) {
    if (done || event.data !== "cinemaflow-map-v1" || event.ports.length !== 1) return;
    done = true;
    window.removeEventListener("message", connect);
    const port = event.ports[0];
    const root = document.documentElement;
    let armed = 0, pending = null;
    document.addEventListener("click", event => {
      if (event.isTrusted && event.target.closest("#cf-checkout:not(:disabled)")) armed = Date.now() + 23000;
    },true);
    document.addEventListener("cf:send", () => {
      if (location.pathname !== "/mapa" || Date.now() >= armed || !root.dataset.cfRequest) return;
      armed = 0;
      pending = root.dataset.cfRequest;
      port.postMessage(pending);
    });
    port.onmessage = event => {
      if (pending && pending === root.dataset.cfRequest && event.data === "validated") {
        pending = null;
        document.dispatchEvent(new Event("cf:stored"));
      }
    };
    root.dataset.cfReady = "1";
    root.dataset.cfAndroid = "1";
    document.dispatchEvent(new Event("cf:ready"));
  }
  window.addEventListener("message", connect);
})();
