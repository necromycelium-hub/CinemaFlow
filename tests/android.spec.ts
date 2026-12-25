import {test,expect,type Page} from "@playwright/test";
import {readFileSync} from "node:fs";

const script = readFileSync("android/assets/seats.js","utf8");
const port = readFileSync("android/assets/map.js","utf8");
const origin = "https://rd.caribbeancinemas.com";
const path = "/sambil/checkout/seats/301/";
const url = origin+path;
const bookingUrl = origin+"/sambil/checkout/showing/test/301/";
const labels=["F10","F11"];
const picks=labels.map((label,i)=>({id:"F"+(i+12),label}));
const cinema = {id:"sambil",name:"Sambil",city:"Santo Domingo"};
const show = {date:"2099-03-14",start:"1:30 pm",startsAt:4077237000000,cinemaId:"sambil",bookingUrl};
const snapshot = {
  status:"live",showingId:"301",chartId:"7",chartName:"Sala 5",movie:"Ejemplo",
  cinema:"Sambil",bookingUrl,seatMapUrl:url,date:show.date,startsAt:show.startsAt,time:show.start,
  availableSeats:2,totalSeats:2,updatedAt:"2026-12-24T16:00:00Z",
  rows:[{label:"F",distanceRow:1,seats:picks.map(x=>({...x,kind:"regular-seat",status:"available"}))}],
};

function site(options:{price?:string; busy?:boolean; cart?:boolean}={}) {
  return `<meta charset="utf-8"><style>body {padding-top:180px} [role=dialog]{margin-top:70px}</style>
  <button data-test-id="checkout-controls-toggle-drawer-button">Ver carrito ${options.cart?"1 artículo":"0 artículos"}</button>
  <button data-test-id="continue-as-guest-button" onclick="this.remove();document.querySelector('section').hidden=false">Continuar como invitado</button>
  <section data-test-id="seat-chart" class="selecting-mode" hidden>
    ${labels.map((label,i)=>`<button class="seat" data-test-id="seat-chart-seat-${i&&options.busy?"reserved":"available"}">
      <span class="seat-content"><span class="seat-text">${label}</span></span></button>`).join("")}
  </section>
  <output id="added"></output>
  <button id="pay" onclick="this.textContent='ERROR'">Pagar</button>
  <script>
  document.querySelectorAll(".seat").forEach((button,i)=>button.onmouseup=()=>{
    button.querySelector(".seat-content").classList.toggle("selected");
    const label=button.innerText.trim();
    const modal=document.createElement("div");
    modal.setAttribute("role","dialog");
    modal.dataset.testId="select-tickets-dialog";
    modal.innerHTML='<div data-test-id="select-users"><div class="text-capitalize">'+label+'/regular seat</div></div>'+
      '<div data-test-id="select-tickets"><div role="listitem"><span class="ticket-type-name">Adulto</span>'+
      '<span data-test-id="ticket-price">'+(i?"${options.price||"RD$400.00"}":"RD$400.00")+'</span>'+
      '<button data-test-id="select-tickets-add-button">ADD</button></div></div>';
    modal.querySelector("button").onclick=()=>{
      document.getElementById("added").textContent+=label;
      modal.remove();
    };
    document.body.appendChild(modal);
  });
  </script>`;
}

type Transfer = {url:string;labels:string[];until:number};
const fresh = () => ({url,labels,until:Date.now()+100000});
async function apply(page:Page, data:Transfer=fresh()) {
  await page.addScriptTag({content:`(${script})(${JSON.stringify(data)})`});
}
async function open(page:Page, options:Parameters<typeof site>[0]={}, data=fresh()) {
  await page.route(url,r=>r.fulfill({body:site(options),contentType:"text/html"}));
  await page.goto(url);
  await apply(page,data);
}

test("native map, validated transfer, guest and opt-in fare for two seats stop before payment",async({browser})=>{
  const page=await browser.newPage({baseURL:"http://127.0.0.1:3128",viewport:{width:390,height:844},
    userAgent:"Mobile Chrome CinemaFlowAndroid/1",hasTouch:true});
  let payload:{path:string;labels:string[];until:number}|undefined;
  await page.exposeFunction("record",(raw:string)=>{payload=JSON.parse(raw);});
  await page.route("**/api/movies?*",r=>r.fulfill({json:{cinemas:[cinema],missing:[],movies:[{id:"example",title:"Ejemplo",showtimes:[show]}]}}));
  await page.route("**/api/seats?*",r=>r.fulfill({json:snapshot}));
  await page.route("**/api/seats/handoff",r=>{
    expect(r.request().postDataJSON()).toEqual({bookingUrl,chartId:"7",seats:picks});
    return r.fulfill({json:{status:"validated",showingId:"301",checkoutUrl:url,selectedSeats:labels,expiresAt:Date.now()+110000}});
  });
  await page.route(origin+"/**",r=>r.fulfill({body:site(),contentType:"text/html"}));
  await page.goto("/");
  await page.getByRole("button",{name:"Ver horarios",exact:true}).tap();
  await page.getByRole("button",{name:/1:30 PM/}).tap();
  await page.getByRole("link",{name:"Elegir en CinemaFlow"}).tap();
  await page.waitForURL("**/mapa?*");
  // Exercise the actual port messages, with a localhost-only replacement for the origin check.
  await page.addScriptTag({content:port.replace("https://cinemaflow-theta.vercel.app","http://127.0.0.1:3128")});
  await page.addScriptTag({content:`const pair = new MessageChannel();
    pair.port1.onmessage=async e=>{await record(e.data);pair.port1.postMessage("validated")};
    window.postMessage("cinemaflow-map-v1",location.origin,[pair.port2]);`});
  await expect(page.getByText("Preselección activa")).toBeVisible();
  for (const label of labels) await page.locator(".tiles").getByText(label).tap();
  await page.getByRole("button",{name:"Continuar como invitado"}).tap();
  await page.waitForURL(url);
  expect(payload?.labels).toEqual(labels);
  expect(payload?.path).toBe(path);
  await apply(page,{...payload!,url});
  await expect(page.getByRole("dialog")).toContainText("F10/");
  await page.getByRole("checkbox").check();
  await page.getByRole("button",{name:"ADD"}).tap();
  await expect(page.locator("#added")).toHaveText("F10F11");
  await expect(page.locator("aside")).toContainText("Butacas marcadas");
  await expect(page.locator("#pay")).toHaveText("Pagar");
  await apply(page);
  await expect(page.locator("#added")).toHaveText("F10F11");
  await page.close();
});
test("a price change cannot silently add the second fare",async({page})=>{
  await open(page,{price:"RD$650.00"});
  await page.getByRole("checkbox").check();
  await page.getByRole("button",{name:"ADD"}).click();
  await expect(page.locator("aside")).toContainText("La tarifa cambió");
  await expect(page.locator("#added")).toHaveText("F10");
  await expect(page.locator("#pay")).toHaveText("Pagar");
});
test("without opt-in, the next fare needs a separate choice",async({page})=>{
  await open(page);
  await expect(page.getByRole("checkbox")).not.toBeChecked();
  await page.getByRole("button",{name:"ADD"}).click();
  await expect(page.getByRole("dialog")).toContainText("F11/");
  await expect(page.locator("#added")).toHaveText("F10");
  await expect(page.locator("#pay")).toHaveText("Pagar");
});
test("no click on an expired, mismatched, occupied or already started cart",async({page})=>{
  for(const data of [{...fresh(),until:0},{...fresh(),url:url.replace("301","302")},{...fresh(),labels:["F10","F10"]}]) {
    await open(page,{},data);
    await expect(page.locator('[data-test-id="continue-as-guest-button"]')).toBeVisible();
    await expect(page.locator(".selected")).toHaveCount(0);
  }
  await open(page,{cart:true});
  await expect(page.locator('[data-test-id="continue-as-guest-button"]')).toBeVisible();
  await open(page,{busy:true});
  await expect(page.locator("aside")).toContainText("Revisa");
  await expect(page.locator(".selected")).toHaveCount(0);
});
test("stop cancels the remaining seats",async({page})=>{
  await open(page);
  await expect(page.getByRole("checkbox")).toBeVisible();
  await page.getByRole("button",{name:"Detener"}).click();
  await page.getByRole("button",{name:"ADD"}).click();
  await page.waitForTimeout(1350);
  await expect(page.locator(".selected")).toHaveText("F10");
  await expect(page.locator("#added")).toHaveText("F10");
});

test("Chrome sends only a draft to the Android package and a fresh chart rejects conflicts",async({browser})=>{
  const make = async (app=false) => {
    const page = await browser.newPage({baseURL:"http://127.0.0.1:3128",viewport:{width:360,height:780},
      userAgent:"Mozilla/5.0 (Linux; Android 16) Chrome/140 Mobile"+(app?" CinemaFlowAndroid/1":""),hasTouch:true});
    await page.route("**/api/seats?*",r=>r.fulfill({json:snapshot}));
    return page;
  };
  const chrome=await make();
  const app=await make(true);
  let handoffs=0;
  app.on("request",r=>{if(r.url().includes("handoff") || r.url().startsWith(origin)) handoffs++;});
  await chrome.goto("/mapa?bookingUrl="+encodeURIComponent(bookingUrl));
  for (const label of labels) await chrome.locator(".tiles").getByText(label).tap();
  const intent = await chrome.getByRole("link",{name:"Abrir en app Android"}).getAttribute("href");
  expect(intent).toContain("intent://checkout/#Intent;scheme=cinemaflow;package=app.cinemaflow.rd;");
  const selection = JSON.parse(decodeURIComponent(intent!.split("S.selection=")[1].split(";")[0]));
  expect(selection).toEqual({path,chartId:"7",seats:picks});
  const fallback=decodeURIComponent(intent!.split("S.browser_fallback_url=")[1].split(";")[0]);
  expect(fallback).not.toContain("F10");
  await chrome.goto(fallback);
  await expect(chrome.locator(".notice")).toContainText("No se abrió la app");
  await expect(chrome.locator(".picks button")).toHaveCount(2);
  const link = (data:object)=>"/mapa?bookingUrl="+encodeURIComponent(url)+"#seats="+encodeURIComponent(JSON.stringify({...data,until:Date.now()+120000}));
  await app.goto(link(selection));
  await expect(app.locator(".picks button")).toHaveCount(2);
  expect(app.url()).not.toContain("#");
  await app.route("**/api/seats?*",r=>r.fulfill({json:{...snapshot,rows:[{...snapshot.rows[0],
    seats:snapshot.rows[0].seats.map((s,i)=>i===0?s:{...s,status:"reserved"})}]}}));
  await app.goto("about:blank");
  await app.goto(link(selection));
  await expect(app.locator(".picks button")).toHaveText("F10");
  await expect(app.locator(".notice")).toContainText("dejaron de estar libres");
  await app.goto("about:blank");
  await app.goto(link({...selection,chartId:"other"}));
  await expect(app.locator(".notice")).toContainText("cambió la sala");
  await expect(app.locator(".picks button")).toHaveCount(0);
  expect(handoffs).toBe(0);
  await chrome.close();
  await app.close();
});
