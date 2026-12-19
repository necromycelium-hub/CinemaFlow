# CinemaFlow integration plan

## Implemented foundation
- Next.js application deployed through the CinemaFlow Vercel project.
- Server-side AMODB adapter with read-only endpoints for Dominican Republic cinemas, now-playing movies, and cinema-specific showtimes.
- Provider credentials are read only on the server from `AMODB_KEY`.
- Catalog and showtime responses are cached; UI has explicit loading and provider-error states and does not replace missing live data with fixtures.
- Booking handoff accepts only Caribbean Cinemas / CaribbeanPay hostnames.

## Activation dependency
Set `AMODB_KEY` as an encrypted Vercel environment variable and redeploy. The key is not currently configured in the project. Do not send it in chat or commit it to Git.

## Booking boundary
CinemaFlow is a discovery layer. It does not reserve seats, process payment, issue tickets, or claim a booking is confirmed. Users complete purchases and receive confirmation on Caribbean Cinemas' official platform.

## Next validation steps
1. Verify the provider response shape against real Dominican Republic records.
2. Test cinema ID, date filtering, timezone formatting, and title matching against live data.
3. Validate direct booking URLs; retain the official landing-page fallback when no trusted showtime URL exists.
4. Add automated tests for input validation, URL allowlisting, empty results, provider failures, and stale cache behavior.
5. Add accounts/favorites only with a dedicated CinemaFlow database, consent, and security review.

## Security boundaries
- Never expose provider credentials to the client or commit them.
- Do not capture payment-card data.
- Do not represent a showtime as available or a booking as confirmed unless the operator supplies that verified status.
- Keep CinemaFlow storage and credentials separate from Senlie products and infrastructure.
