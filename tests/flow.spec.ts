import { test, expect, type Page } from "@playwright/test";
import { readFileSync } from "node:fs";

const script = readFileSync("public/cinemaflow.user.js","utf8");
const base = "https://rd.caribbeancinemas.com/sambil/checkout";
const url = base + "/showing/test/301/";
const destination = base + "/seats/301/";
const route = "/mapa?bookingUrl=" + encodeURIComponent(url);
const seats = ["F1","F2","F3"].map((label,i) => ({
  id: "F"+(i+3), label, kind: "regular-seat", status: i === 2 ? "reserved":"available",
}));
const snapshot = {
  rows: [{ label:"F", distanceRow:1, seats }], availableSeats:2,totalSeats:3,
  status:"live",chartId:"7",chartName:"Sala 5",movie:"Ejemplo",cinema:"Sambil",
  date:"2099-03-14",startsAt:4077237000000,time:"1:30 pm",updatedAt:"2026-12-24T16:00:00Z",
  showingId:"301",seatMapUrl:destination,bookingUrl:url,
};
const selection = seats.slice(0,2).map(({id,label})=>({id,label}));

async function fixtures(page:Page) {
  await page.route("**/api/movies?*",r => r.fulfill({json:{
    cinemas:[{id:"sambil",name:"Sambil",city:"Santo Domingo"}],missing:[],
    movies:[{id:"ejemplo",title:"Ejemplo",showtimes:[{
      date:snapshot.date,start:snapshot.time,startsAt:snapshot.startsAt,cinemaId:"sambil",bookingUrl:url,
    }]}],
  }}));
  await page.route("**/api/seats?*",r => {
    const second = r.request().url().includes("302");
    return r.fulfill({json:second ? { ...snapshot,showingId:"302",bookingUrl:url.replace("301","302") } : snapshot});
  });
  await page.route("https://rd.caribbeancinemas.com/**",r=>r.fulfill({contentType:"text/html",body:"Official checkout fixture"}));
}

test("mobile flow, occupied seats, reload, seat conflicts and isolation", async ({page})=>{
  await fixtures(page);
  await page.route("**/api/seats/handoff",async r=>{
    expect(r.request().postDataJSON()).toEqual({bookingUrl:url,chartId:"7",seats:selection});
    const fresh = {...snapshot,rows:[{label:"F",distanceRow:1,seats:seats.map((s,i)=>i===1?{...s,status:"reserved"}:s)}]};
    await r.fulfill({status:409,json:{error:"La sala cambió",snapshot:fresh,seats:selection.slice(0,1)}});
  });
  await page.goto("/");
  await page.getByRole("button",{name:"Guardar en Mi lista · Ejemplo"}).first().click();
  await page.getByRole("button",{name:"Ver horarios",exact:true}).click();
  await page.getByRole("button",{name:/1:30 PM/}).click();
  await page.getByRole("link",{name:/Ver mapa de CinemaFlow/}).click();
  const row = page.locator(".tiles");
  await expect(row.getByRole("button",{name:/Asiento F3/})).toBeDisabled();
  await row.getByText("F1").tap();
  await row.getByText("F2").tap();
  await page.reload();
  await expect(page.locator(".picks button")).toHaveCount(2);
  await page.locator("#cf-checkout").tap();
  await expect(page.getByRole("main").getByRole("alert")).toContainText("La sala cambió");
  await expect(page.locator(".picks button")).toHaveCount(1);
  await expect(row.getByText("F2")).toBeDisabled();
  await page.goto(route.replace("301","302"));
  await expect(page.getByRole("link",{name:"Elegir asientos y comprar"})).toBeVisible();
  await expect(page.locator(".picks button")).toHaveCount(0);
  for (const width of [320,390,430,768,1024,1440]) {
    await page.setViewportSize({width,height:780});
    expect(await page.evaluate(()=>document.documentElement.scrollWidth)).toBeLessThanOrEqual(width);
  }
});

test("preview rechecks seats and shows a local reminder above the official map",async({page})=>{
  await fixtures(page);
  let count = 0;
  await page.route("**/api/seats/handoff",async route=>{
    count++;
    await route.fulfill({json:{status:"validated",showingId:"301",selectedSeats:["F1"],checkoutUrl:destination,expiresAt:Date.now()+100000}});
  });
  await page.goto(route);
  await page.locator(".tiles").getByText("F1").click();
  await page.locator("#cf-checkout").click();
  await expect(page).toHaveURL("/compra?desde=mapa&bookingUrl="+encodeURIComponent(destination));
  await expect(page.locator(".guide strong")).toHaveText("F1");
  await expect(page.locator("iframe")).toHaveAttribute("src",destination);
  await expect(page.frameLocator("iframe").locator("body")).toHaveText("Official checkout fixture");
  await page.getByRole("button",{name:"Ocultar asientos de referencia"}).click();
  await expect(page.locator(".guide")).toHaveCount(0);
  await page.reload();
  await expect(page.locator("iframe")).toHaveAttribute("src",destination);
  await expect(page.locator(".guide")).toHaveCount(0);
  expect(page.context().pages().length).toBe(1);
  expect(count).toBe(1);
});

test("Chrome needs no add-on and the only seat click happens inside the official checkout",async({page})=>{
  await fixtures(page);
  const calls:string[] = [];
  page.on("request",r=>{
    if (r.url().includes("handoff") || r.url().startsWith("https://rd.caribbeancinemas.com")) calls.push(r.url());
  });
  await page.route(destination,r=>r.fulfill({contentType:"text/html",body:chart}));
  await page.goto("/");
  await page.getByRole("button",{name:"Ver horarios",exact:true}).tap();
  await page.getByRole("button",{name:/1:30 PM/}).tap();
  await page.getByRole("link",{name:"Elegir asientos y comprar"}).tap();
  await expect(page).toHaveURL("/compra?bookingUrl="+encodeURIComponent(destination));
  await expect(page.getByRole("heading",{name:"Caribbean Cinemas"})).toBeVisible();
  await expect(page.locator(".guide,.tiles,.activate")).toHaveCount(0);
  await expect(page.locator("iframe")).toHaveAttribute("src",destination);
  await expect(page.locator("iframe")).toHaveAttribute("referrerpolicy","no-referrer");
  const frame=page.frameLocator("iframe");
  await expect(frame.locator(".selected")).toHaveCount(0);
  await frame.getByText("F1").tap();
  await expect(frame.getByRole("dialog")).toBeVisible();
  await expect(frame.locator(".selected")).toHaveText("F1");
  for(const [width,height] of [[320,560],[390,844],[844,390],[1440,900]]) {
    await page.setViewportSize({width,height});
    const box=await page.locator("iframe").boundingBox();
    expect(box!.width).toBe(width);
    expect(box!.height).toBeGreaterThan(height-85);
    expect(await page.evaluate(()=>document.documentElement.scrollWidth)).toBeLessThanOrEqual(width);
    await expect(frame.locator(".selected")).toHaveText("F1");
  }
  await expect(page.locator(".open-site")).toHaveAttribute("href",destination);
  expect(calls).toEqual([destination]);
  await page.getByRole("link",{name:"Volver a los horarios"}).click();
  await expect(page.getByRole("dialog",{name:"Horarios y cines"})).toBeVisible();
});

test("a slow cinema response never shifts the checkout as it loads",async({page})=>{
  await fixtures(page);
  await page.setViewportSize({width:360,height:780});
  let resume!: () => void;
  const delayed = new Promise<void>(done => { resume=done; });
  await page.route(destination,async r=>{
    await delayed;
    await r.fulfill({contentType:"text/html",body:"Official checkout fixture"});
  });
  const frame = page.locator("iframe");
  const bar = page.locator(".purchase-bar");
  await page.goto("/compra?bookingUrl="+encodeURIComponent(destination),{waitUntil:"domcontentloaded"});
  const position = await (async () => {
    try {
      await expect(bar).toHaveAttribute("data-opening","true");
      await expect(page.locator(".purchase-loading")).toHaveCount(0);
      const box = await frame.boundingBox();
      expect(box!.y).toBeLessThanOrEqual(60);
      return box;
    } finally { resume(); }
  })();
  await expect(bar).toHaveAttribute("data-opening","false");
  expect(await frame.boundingBox()).toEqual(position);
});

test("invalid links, expired shows and sold-out rooms never launch the checkout",async({page})=>{
  await fixtures(page);
  const requests:string[]=[];
  page.on("request",r=>{if (r.url().startsWith("https:")) requests.push(r.url());});
  for (const bad of ["https://example.org/sambil/checkout/seats/301/",destination+"?next=other",destination.replace("sambil","foreign")]){
    await page.goto("/compra?bookingUrl="+encodeURIComponent(bad));
    await expect(page.getByRole("heading",{name:"El enlace de esta función no es válido."})).toBeVisible();
    await expect(page.locator("iframe")).toHaveCount(0);
  }
  for (const code of [410,200]) {
    await page.route("**/api/seats?*",r=>r.fulfill({status:code,json:{availableSeats:0}}));
    await page.goto("/compra?bookingUrl="+encodeURIComponent(destination));
    await expect(page.getByRole("heading",{name:code===410?"Esta función ya no está disponible":"La sala está llena"})).toBeVisible();
    await expect(page.getByRole("link",{name:"Ver más horarios"})).toBeVisible();
    await expect(page.locator("iframe")).toHaveCount(0);
  }
  expect(requests).toEqual([]);
});

test("the cinema is reachable on a failed chart check, with a direct link if the frame is blocked",async({page})=>{
  await fixtures(page);
  await page.route("**/api/seats?*",r=>r.fulfill({status:502,json:{error:"Sin mapa"}}));
  await page.route(destination,r=>r.fulfill({status:200,headers:{"X-Frame-Options":"DENY"},body:"Not embeddable"}));
  await page.goto("/compra?bookingUrl="+encodeURIComponent(destination));
  await expect(page.locator("iframe")).toHaveAttribute("src",destination);
  const link=page.getByRole("link",{name:/Abrir la función/});
  await expect(link).toBeVisible();
  await expect(link).toHaveAttribute("href",destination);
  await expect(link).toHaveAttribute("rel","noopener noreferrer");
});

const chart = `<section data-test-id="seat-chart" class="selecting-mode">
  <button class="seat" data-test-id="seat-chart-seat-available"><div class="seat-content"><span class="seat-text">F1</span></div></button>
  <button class="seat" data-test-id="seat-chart-seat-available"><div class="seat-content"><span class="seat-text">F2</span></div></button>
  </section><script>
  document.querySelectorAll(".seat").forEach(b => b.onmouseup = () => {
    b.querySelector(".seat-content").classList.toggle("selected");
    const dialog = document.createElement("div");
    dialog.setAttribute("role","dialog");
    dialog.innerHTML = "<button>Elegir tarifa</button>";
    dialog.onclick = () => dialog.remove();
    document.body.appendChild(dialog);
  });
  </script>`;

test("companion waits for the guest's own ticket choice between seats",async({page})=>{
  await fixtures(page);
  let tabData: unknown = {};
  await page.exposeFunction("storeTab",(data:unknown)=>{tabData=data;});
  await page.exposeFunction("getTab",()=>tabData);
  await page.route(destination,r=>r.fulfill({contentType:"text/html",body:chart}));
  await page.route("**/api/seats/handoff",r=>r.fulfill({json:{
    status:"validated",showingId:"301",selectedSeats:["F1","F2"],checkoutUrl:destination,expiresAt:Date.now()+100000,
  }}));
  const mock = `window.GM_saveTab=(data,cb)=>storeTab(data).then(cb);window.GM_getTab=cb=>getTab().then(cb);`;
  await page.goto(route);
  // Production metadata only permits HTTPS. Localhost here is a test-only source origin.
  await page.addScriptTag({content: mock + script.replace('location.protocol !== "https:"','location.hostname !== "127.0.0.1"')});
  await page.locator(".tiles").getByText("F1").click();
  await page.locator(".tiles").getByText("F2").click();
  await page.getByRole("button",{name:"Llevar asientos a Caribbean"}).click();
  await expect(page).toHaveURL(destination);
  await page.addScriptTag({content: mock + script});
  await expect(page.locator(".selected")).toHaveText("F1");
  await expect(page.getByRole("dialog")).toBeVisible();
  await page.getByText("Elegir tarifa").click();
  await expect(page.locator(".selected")).toHaveCount(2);
  await page.getByText("Elegir tarifa").click();
  await expect(page.getByRole("status")).toContainText("Asientos marcados");
  expect(tabData).toEqual({});
});

test("companion proceeds when the cinema mirrors a selected label on an unavailable space",async({page})=>{
  const html = chart.replace("</section>", `<div class="seat" data-test-id="seat-chart-seat-reserved">
      <div class="seat-content unavailable wheelchair"></div></div></section>`)
    .replace("const dialog =", `if (b.textContent === "F1") {
      const marker = document.querySelector(".wheelchair");
      marker.classList.add("selected");
      marker.innerHTML = '<span class="seat-text">F1</span>';
    }
    const dialog =`);
  await page.route(destination,r=>r.fulfill({contentType:"text/html",body:html}));
  await page.goto(destination);
  const pending = {path:new URL(destination).pathname, labels:["F1","F2"], until:Date.now()+50000};
  await page.addScriptTag({content:`window.GM_getTab=cb=>cb({pending:${JSON.stringify(pending)}});window.GM_saveTab=(_,cb)=>cb();`+script});
  await expect(page.locator(".wheelchair.selected")).toHaveText("F1");
  await page.getByText("Elegir tarifa").click();
  await expect(page.locator("button .seat-content.selected")).toHaveText(["F1","F2"]);
  await page.getByText("Elegir tarifa").click();
  await expect(page.getByRole("status")).toContainText("Asientos marcados");
});

test("companion rejects unavailable seats, wrong showings and expired transfers",async({page})=>{
  for (const state of ["stale","wrong","reserved","occupied-cart","duplicate"]) {
    const html = state === "reserved" ? chart.replaceAll("seat-chart-seat-available","seat-chart-seat-reserved") :
      state === "duplicate" ? chart.replace("F1","F2") :
      state === "occupied-cart" ? chart.replace("seat-content","seat-content selected") : chart;
    await page.route(destination,r=>r.fulfill({contentType:"text/html",body:html}));
    await page.goto(destination);
    const pending = {path:new URL(destination).pathname, labels:["F2"], until:Date.now()+50000};
    if (state==="stale") pending.until=0;
    if (state==="wrong") pending.path=pending.path.replace("301","302");
    await page.addScriptTag({content:`window.GM_getTab=cb=>cb({pending:${JSON.stringify(pending)}});window.GM_saveTab=(_,cb)=>cb();`+script});
    if (["reserved","occupied-cart","duplicate"].includes(state)) await expect(page.getByRole("status")).toContainText("manualmente");
    await expect(page.getByRole("dialog")).toHaveCount(0);
    await expect(page.locator(".selected")).toHaveCount(state==="occupied-cart"?1:0);
  }
});

test("a wheelchair space remains visible without adding a second seat control",async ({page})=>{
  const space = {id:"F5",label:"",kind:"wheelchair",status:"wheelchair"};
  const rows = [{label:"F",distanceRow:1,seats:[seats[0],space,seats[1]]}];
  await page.route("**/api/seats?*",r=>r.fulfill({json:{...snapshot,rows,totalSeats:2}}));
  await page.goto(route);
  const tiles = page.locator(".tiles");
  await expect(tiles.getByRole("img",{name:/silla de ruedas/})).toBeVisible();
  await expect(tiles.getByRole("button")).toHaveCount(2);
  await tiles.getByText("F1").tap();
  await expect(page.getByRole("button",{name:"Quitar F1"})).toBeVisible();
  await page.setViewportSize({width:1366,height:800});
  await expect(page.locator(".room .wheelchair")).toBeVisible();
  await expect(page.locator(".room button.picked")).toHaveText("F1");
});

test("a phone can see the entire chosen row above the checkout bar",async ({page})=>{
  const rows = [..."ABCDEFGHJKL"].map((label, i) => ({
    label, distanceRow: i + 1,
    seats: Array.from({length:20},(_,j) => ({
      id:label+(j+1),label:label+(j+1),kind:"regular-seat",status:"available",
    })),
  }));
  await page.route("**/api/seats?*",r=>r.fulfill({json:{...snapshot,rows,totalSeats:220,availableSeats:220}}));
  await page.goto(route);
  await page.getByRole("button",{name:"Fila F",exact:true}).tap();
  await page.locator(".tiles").getByText("F10",{exact:true}).tap();
  await expect(page.getByRole("button",{name:"Quitar F10"})).toBeVisible();
  const last = await page.locator(".tiles button").last().boundingBox();
  const dock = await page.locator(".order-controls").boundingBox();
  expect(last!.y + last!.height).toBeLessThanOrEqual(dock!.y);
});
