# CinemaFlow integration plan

## Implemented foundation
- Next.js application deployed through the CinemaFlow Vercel project.
- Direct server-side reads from Caribbean Cinemas' public Dominican Republic cinema and showtimes pages.
- Read-only API endpoints for cinema directory, aggregated movie listings, and cinema-specific showtimes.
- No AMODB dependency, third-party cinema API key, or external data-provider account.
- Public showtime pages cached for up to 15 minutes; cinema registry cached for up to 24 hours.
- Checkout links extracted from official showtime anchors and validated against Caribbean Cinemas / CaribbeanPay domains.
- UI reports missing source data rather than falling back to demo listings.

## Source model
The maintained cinema registry points to public Caribbean Cinemas location pages. The server reads each location's own `/showtimes/` page and extracts date headings, movie headings, showtime labels, and official checkout links. The parser is intentionally isolated in `lib/caribbean.ts` so markup changes can be fixed without changing the UI or API contract.

## Validation still required
1. Confirm all supported cinema slugs against the current official theater directory.
2. Verify parser output for all supported locations, date blocks, and showtime links in production.
3. Add fixtures from captured public-page HTML and parser regression tests.
4. Monitor failed fetches and partial coverage; expose freshness and source errors clearly.
5. Verify checkout handoff on mobile, without implying a seat is held or a purchase confirmed.

## Booking boundary
CinemaFlow is a discovery layer. It does not reserve seats, process payment, issue tickets, or claim a booking is confirmed. Users complete purchases and receive confirmation on Caribbean Cinemas' official platform.

## Security boundaries
- Fetch only public pages from the official Caribbean Cinemas domain.
- Never collect payment-card data or login credentials.
- Validate every extracted checkout URL before exposing it to the browser.
- Keep CinemaFlow storage and credentials separate from Senlie products and infrastructure.
