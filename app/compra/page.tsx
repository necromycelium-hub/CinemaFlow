import { type Metadata } from "next";
import Link from "next/link";
import { parseShowing } from "@/lib/caribbean";
import { Checkout } from "./checkout";
import "./compra.css";

export const metadata: Metadata = {
  title: "Comprar entradas · CinemaFlow",
  robots: { index:false, follow:false },
};

export default async function Purchase({ searchParams }: {
  searchParams: Promise<{bookingUrl?: string | string[]; desde?: string | string[]}>;
}) {
  const {bookingUrl, desde} = await searchParams;
  const showing = typeof bookingUrl === "string" && parseShowing(bookingUrl);
  if (!showing) return <main className="empty wrap" role="alert">
    <h2>El enlace de esta función no es válido.</h2>
    <Link className="primary" href="/">Ver cartelera</Link>
  </main>;

  // Rebuild the URL from the cinema registry and a numeric id. Never frame the raw input.
  return <Checkout key={showing.seatMapUrl} url={showing.seatMapUrl}
    cinema={showing.cinema.name} fromMap={desde === "mapa"}/>;
}
