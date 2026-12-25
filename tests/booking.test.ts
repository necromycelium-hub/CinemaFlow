import { test } from "node:test";
import assert from "node:assert/strict";
import { parseSchedule, parseShowing, startTime, CINEMAS } from "../lib/caribbean";
import { parseChart, parseSelection, reconcile } from "../lib/seats";
import { POST } from "../app/api/seats/handoff/route";

const url = "https://rd.caribbeancinemas.com/sambil/checkout/showing/example/301/";
const html = `<script type="application/ld+json">{"@graph":[{"@type":"Movie","name":"Ejemplo","duration":"PT1H20M","genre":"Adventure","image":"https://indy-systems.imgix.net/example?w=1000"}]}</script>
<h4>Saturday, March 14, 2099</h4><h5>Ejemplo</h5>
<a href="${url}">1:30 pm</a>
<a href="${url}">1:30 pm</a>
<a href="${url.replace("sambil","agora-mall")}">7:30 pm</a>
<a href="${url.replace("301","302")}">11:10 am</a>`;
const a = { id: "A3", name: "A1", seatType: "regular-seat", availabilityType: "available", available: true };
const b = { ...a, id: "A4", name: "A2" };
const seats = [{ id: "A3", label: "A1" }, { id: "A4", label: "A2" }];
const chart = { id: "hall", name: "Sala 5", seatChart: [[{ id:"A1", name:"A1", seatType:"aisle" }, a, b]] };

test("parses time in RD independently of server time zone", () => {
  assert.equal(startTime("2026-06-05", "12:05 AM"), Date.parse("2026-06-05T04:05:00Z"));
  assert.equal(startTime("2026-06-05", "12:05 pm"), Date.parse("2026-06-05T16:05:00Z"));
  assert.ok(Number.isNaN(startTime("2026-06-05", "16:20 PM")));
});

test("uses real artwork, skips duplicates, foreign cinemas and elapsed screenings", () => {
  const films = parseSchedule(CINEMAS[0], html, Date.parse("2099-03-14T16:00:00Z"));
  assert.equal(films.length,1);
  assert.equal(films[0].genre,"Aventura");
  assert.equal(films[0].duration,"1 h 20 min");
  assert.equal(films[0].poster_path,"https://indy-systems.imgix.net/example?w=1000");
  assert.deepEqual(films[0].showtimes.map(s => s.bookingUrl),[url]);
  assert.deepEqual(parseSchedule(CINEMAS[0], html, Date.parse("2099-03-14T17:30:00Z")),[]);
  assert.throws(() => parseSchedule(CINEMAS[0],"<h2>Unexpected</h2>"));
});

test("checkout URL binds cinema slug and showing ID", () => {
  assert.equal(parseShowing(url)?.seatMapUrl, "https://rd.caribbeancinemas.com/sambil/checkout/seats/301/");
  assert.equal(parseShowing(url.replace("sambil","novocentro-vip"))?.cinema.id, "novo-centro-vip");
  for (const unsafe of [
    url.replace("https:", "http:"), url + "?redirect=bad", url + "#A1", url.replace(".com/",".com.example/"),
    url.replace("rd.", "user@rd."), url.replace("sambil","fake"), url.replace(".com/",".com:8080/"),
  ]) assert.equal(parseShowing(unsafe), null);
});

test("keeps the physical layout and reconciles both id and label", () => {
  const data = parseChart({ ...chart, seatChart: JSON.stringify(chart.seatChart) });
  assert.equal(data.totalSeats, 2);
  assert.equal(data.rows[0].seats.length, 3);
  assert.deepEqual(reconcile(data.rows,seats),seats);
  assert.deepEqual(reconcile(data.rows,[{id:"A1",label:"A1"},{id:"A3",label:"A2"}]),[]);
  const changed = parseChart({ seatChart: [[a,{...b,reserved:true},null,{...a,id:"A5",name:"A6",availabilityType:"broken"}]] });
  assert.deepEqual(reconcile(changed.rows,seats),[seats[0]]);
  assert.equal(changed.availableSeats,1);
  assert.throws(() => parseChart({seatChart:[[a,{...b,name:"A1"}]]}));
  assert.throws(() => parseChart({seatChart:[a]}));
});

test("Sambil sala 6 keeps wheelchair spaces apart from the numbered A7 chair", () => {
  const chair = {...a, id:"A9", name:"A7"};
  const space = {...chair, id:"A10", seatType:"wheelchair", availabilityType:"unavailable", available:false};
  const data = parseChart({seatChart:[[chair,space,{...space,id:"A11",name:"A8"},{...a,id:"A12",name:"A9"}]]});
  assert.equal(data.totalSeats,2);
  assert.equal(data.availableSeats,2);
  assert.deepEqual(data.rows[0].seats.map(s => [s.label,s.status]),
    [["A7","available"],["","wheelchair"],["","wheelchair"],["A9","available"]]);
  assert.deepEqual(reconcile(data.rows,[{id:"A10",label:"A7"}]),[]);
  const pick = [{id:"A9",label:"A7"}];
  assert.deepEqual(reconcile(data.rows,pick),pick);
  assert.throws(() => parseChart({seatChart:[[chair,{...chair,id:"A10",seatType:"wheelchair"}]]}));
});

test("selection size and unique seats", () => {
  assert.equal(parseSelection(seats),true);
  for (const bad of [[],[seats[0],seats[0]],null,[{}],[{id:" ",label:"A1"}], Array.from({length:11},(_,n)=>({id:String(n),label:"A"+n}))]) {
    assert.equal(parseSelection(bad),false);
  }
});

test("handoff rechecks both sources and never sends a booking mutation", async t => {
  let current = chart;
  let listing = html;
  const calls: string[] = [];
  t.mock.method(globalThis,"fetch",async (target: string|URL, options: RequestInit) => {
    calls.push(String(target));
    assert.equal(options.cache,"no-store");
    if (String(target).endsWith("showtimes/")) return new Response(listing);
    assert.equal(String(target),"https://rd.caribbeancinemas.com/graphql");
    const body = JSON.parse(String(options.body));
    assert.match(body.query,/^query /);
    assert.doesNotMatch(body.query,/mutation|addOrUpdateOrder/);
    assert.equal(body.variables.showingId,"301");
    return Response.json({data:{seatChartForShowing:current}});
  });
  const send = (extra = {}) => POST(new Request("https://example.org/api/seats/handoff", {
    method:"POST",body:JSON.stringify({bookingUrl:url,chartId:"hall",seats,...extra}),
  }));
  assert.equal((await send({seats:[]})).status,400);
  assert.equal(calls.length,0);
  const good = await send();
  assert.equal(good.status,200);
  assert.match(good.headers.get("cache-control")!,/no-store/);
  const payload = await good.json();
  assert.deepEqual(payload.selectedSeats,["A1","A2"]);
  assert.equal(payload.selectionTransferred,false);
  assert.equal(payload.checkoutUrl,parseShowing(url)?.seatMapUrl);
  assert.equal(calls.length,2);
  const moved = await send({chartId:"other"});
  assert.equal(moved.status,409);
  assert.deepEqual((await moved.json()).seats,[]);
  current = { ...chart, seatChart:[[a,{...b,available:false}]] };
  const conflict = await send();
  assert.equal(conflict.status,409);
  assert.deepEqual((await conflict.json()).seats,[seats[0]]);
  listing = html.replaceAll("2099","2020");
  assert.equal((await send()).status,410);
});
