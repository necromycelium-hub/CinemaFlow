import { useEffect, useRef, useState, type CSSProperties } from "react";
import { Accessibility, ChevronLeft, ChevronRight, Minus, Plus } from "lucide-react";
import { type Seat, type PickedSeat, type Snapshot } from "@/lib/seats";

const states = { available: "libre", reserved: "ocupado", unavailable: "no disponible", aisle: "pasillo" };

export function Auditorium({ data, selected, toggle, busy }: {
  data: Snapshot; selected: PickedSeat[]; toggle: (seat: Seat) => void; busy: boolean;
}) {
  const { rows } = data;
  const physical = rows.filter(row => row.distanceRow !== null);
  const [position, setPosition] = useState(Math.floor(physical.length / 2));
  const [size, setSize] = useState(0);
  const scroll = useRef<HTMLDivElement>(null);
  const detail = useRef<HTMLDivElement>(null);
  function revealRow() {
    // Measure after the tap updates the chips and the instructions in the dock.
    requestAnimationFrame(() => {
      const panel = detail.current;
      const dock = document.querySelector<HTMLElement>(".order-controls");
      if (!panel?.getClientRects().length || !dock) return;
      const rect = panel.getBoundingClientRect();
      const fixed = getComputedStyle(dock).position === "fixed";
      const bottom = (fixed ? dock.getBoundingClientRect().top : window.innerHeight) - 12;
      const distance = Math.min(rect.bottom - bottom, rect.top - 8);
      if (distance > 0) window.scrollBy(0, Math.ceil(distance));
    });
  }
  function chooseRow(index: number) {
    setPosition(index);
    revealRow();
  }
  const focused = physical[Math.min(position, physical.length - 1)];
  const columns = Math.max(...rows.map(r => r.seats.length));
  const style = { "--cols": columns, "--size": size + "px" } as CSSProperties;
  const picked = new Set(selected.map(s => s.id));
  const rowName = (row: typeof focused) => row.label || row.distanceRow;
  const seatClass = (s: Seat) => s.status === "available" && picked.has(s.id) ? "picked" : s.status;
  useEffect(() => {
    const node = scroll.current;
    if (node) node.scrollLeft = (node.scrollWidth - node.clientWidth) / 2;
  }, [size]);
  function button(seat: Seat, i: number) {
    if (seat.status === "aisle") return <span key={i} className="aisle"/>;
    if (seat.status === "wheelchair") return <span key={i} className="seat wheelchair" role="img"
      aria-label="Espacio para silla de ruedas, no disponible en línea"><Accessibility aria-hidden size={17}/></span>;
    return <button key={i} className={`seat ${seatClass(seat)}`}
      aria-label={`Asiento ${seat.label}, ${picked.has(seat.id) ? "seleccionado" : states[seat.status]}`}
      aria-pressed={picked.has(seat.id)} disabled={busy || seat.status !== "available"}
      onClick={() => { toggle(seat); revealRow(); }}>{seat.label || "–"}</button>;
  }
  return <section className="auditorium" style={style} aria-label="Mapa de asientos">
    <div className="chart-heading">
      <div><strong>{data.chartName || "Mapa de sala"}</strong><span>{data.availableSeats} de {data.totalSeats} libres</span></div>
      <div className="zoom">
        <button className="icon" aria-label="Alejar" onClick={() => setSize(s => s <= 36 ? 0 : s - 6)} disabled={!size}><Minus size={16}/></button>
        <button onClick={() => setSize(0)}>Ajustar</button>
        <button className="icon" aria-label="Acercar" onClick={() => setSize(s => s ? s + 6 : 36)} disabled={size >= 54}><Plus size={16}/></button>
      </div>
      <span className="touch-tip">Toca una fila</span>
    </div>
    <div className="screen" aria-label="Pantalla">Pantalla</div>
    <div className="room" ref={scroll}>
      <div className="room-grid" style={{ minWidth: size ? size * columns + 68 : undefined }}>
        {rows.map((row, index) => <div className="seat-row" key={index}>
          <span>{rowName(row)}</span>
          <div className="chairs">{row.seats.map(button)}</div>
          <span>{rowName(row)}</span>
        </div>)}
      </div>
    </div>
    <div className="overview" aria-label="Elige una fila">
      {rows.map((row,index) => row.distanceRow === null ? <div key={index} className="gap"/> :
        <button key={index} className="seat-row" aria-pressed={focused === row} aria-label={`Fila ${rowName(row)}`}
          onClick={() => chooseRow(row.distanceRow! - 1)}>
          <span>{rowName(row)}</span>
          <span className="chairs">{row.seats.map((seat,i) => <i className={seatClass(seat)} key={i}/>)}</span>
          <span>{rowName(row)}</span>
        </button>)}
    </div>
    <div className="legend">
      <span><i className="available"/>Libre</span><span><i className="picked"/>Tu selección</span>
      <span><i className="reserved"/>Ocupado</span>
      {rows.some(row => row.seats.some(s => s.status === "wheelchair")) &&
        <span><i className="wheelchair"><Accessibility aria-hidden size={12}/></i>Silla de ruedas</span>}
      {rows.some(row => row.seats.some(s => s.status === "unavailable")) && <span><i className="unavailable"/>Bloqueado</span>}
    </div>
    <div className="row-detail" ref={detail}>
      <div className="row-title">
        <button className="icon" disabled={focused.distanceRow === 1} aria-label="Fila anterior" onClick={() => chooseRow(focused.distanceRow! - 2)}><ChevronLeft size={20}/></button>
        <div aria-live="polite"><strong>Fila {rowName(focused)}</strong> <span> · {focused.distanceRow} de {physical.length}</span></div>
        <button className="icon" disabled={focused.distanceRow === physical.length} aria-label="Fila siguiente" onClick={() => chooseRow(focused.distanceRow!)}><ChevronRight size={20}/></button>
      </div>
      <div className="tiles">{focused.seats.filter(s => s.status !== "aisle").map(button)}</div>
    </div>
  </section>;
}
