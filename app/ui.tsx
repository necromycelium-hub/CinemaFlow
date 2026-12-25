import Link from "next/link";
import { useEffect, useRef } from "react";
import { Clapperboard, X } from "lucide-react";

export function Brand() {
  return <Link className="brand" href="/" aria-label="CinemaFlow, cartelera">
    <span><Clapperboard size={21} strokeWidth={2.4}/></span>Cinema<em>Flow</em>
  </Link>;
}

export function Sheet({ children, close, label }: { children: React.ReactNode; close: () => void; label: string }) {
  const dialog = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    const node = dialog.current!;
    node.showModal();
    const overflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => { node.close(); document.body.style.overflow = overflow; };
  }, []);
  return <dialog aria-label={label} className="sheet" ref={dialog} onCancel={close}
    onClick={event => { if (event.target === event.currentTarget) close(); }}>
    <div className="sheet-inner">
      <button className="icon sheet-close" aria-label="Cerrar" onClick={close}><X size={21}/></button>
      {children}
    </div>
  </dialog>;
}

export function formatDay(date: string, short = false) {
  return new Date(date + "T12:00:00-04:00").toLocaleDateString("es-DO", {
    weekday: short ? undefined : "short", day: "numeric", month: "short", timeZone: "America/Santo_Domingo",
  }).replace(/\./g, "");
}

export function Artwork({ src, large = false }: { src?: string | null; large?: boolean }) {
  const [url] = (src || "").split("?");
  return <span className="art" aria-hidden>
    <Clapperboard size={36}/>
    {url && /* Official CDN thumbnails are already sized and optimized. */
      // eslint-disable-next-line @next/next/no-img-element
      <img key={url} src={url + "?auto=format&fit=crop&w=" + (large ? 1400 : 560)} loading={large ? "eager" : "lazy"}
        alt="" referrerPolicy="no-referrer" onError={e => { e.currentTarget.hidden = true; }} />}
  </span>;
}

export function timeLabel(value: string) {
  return value.replace(/\s*([ap]m)$/i, " $1").toUpperCase();
}
