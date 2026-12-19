# Internal API

CinemaFlow exposes read-only catalog endpoints through a server-side provider adapter. Provider credentials are never sent to the browser.

## GET /api/health
Returns application health, deployment environment, catalog provider configuration status, and booking capability. It never returns credentials. `catalogConfigured` is false until `AMODB_KEY` is set in the Vercel project environment.

## GET /api/cinemas
Returns the Caribbean Cinemas directory in the Dominican Republic from the configured AMODB provider. Responses are cached for up to 24 hours.

## GET /api/movies
Returns the provider's Dominican Republic now-playing catalog. Responses are cached for up to 30 minutes.

## GET /api/screenings?cinemaId=<id>&date=YYYY-MM-DD
Returns provider-published movie listings and showtimes for a cinema and date. Responses are cached for up to 30 minutes. Invalid cinema IDs or dates return HTTP 400.

## Booking boundary
CinemaFlow does not hold seats, issue tickets, process payments, or confirm reservations. A showtime handoff opens a validated official Caribbean Cinemas / CaribbeanPay URL when supplied by the provider; otherwise it opens the official Caribbean Cinemas destination. The customer completes the purchase on the operator's platform.

## Provider configuration
Set `AMODB_KEY` as an encrypted Vercel environment variable for Production, Preview, and Development as appropriate. Never commit the key or expose it through a `NEXT_PUBLIC_*` variable.
