# CinemaFlow integration plan

## Current foundation
- Next.js application deployed on Vercel.
- Demo discovery and seat-picker UI.
- Typed provider contract in `lib/cinema-provider.ts`.
- Demo-only read APIs for cinemas, showtimes, and seat maps.
- Initial Supabase schema with row-level security.

## Required authorization gates
1. Obtain written authorization and technical documentation from Caribbean Cinemas.
2. Confirm permitted endpoints, rate limits, seat-hold expiry, cancellation, checkout return, and webhook contract.
3. Implement a server-only provider adapter. Store credentials in Vercel environment variables.
4. Treat checkout handoff as pending until the provider confirms the booking.
5. Persist only verified booking status and provider reference.
6. Add idempotency, reconciliation, retries, audit logs, and support escalation.

## Not enabled without authorization
- Scraping private endpoints or reverse engineering authenticated traffic.
- Capturing or storing card numbers, CVV, or bank credentials.
- Claiming seats are held or sold from browser-only selections.
- Presenting fixture schedules, seat maps, or prices as live operator data.

## Production milestones
- M1: Authorized cinema and movie catalog.
- M2: Live showtimes and seat-map reads.
- M3: Official checkout handoff and verified confirmation.
- M4: Accounts, favorites, booking history, notifications.
- M5: Accessibility, monitoring, load testing, release checklist.
