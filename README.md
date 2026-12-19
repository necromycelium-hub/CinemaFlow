# CinemaFlow DR

CinemaFlow is an independent, mobile-first cinema discovery experience for the Dominican Republic. It helps people find movies, cinemas, dates, and provider-published showtimes, then hands purchase intent to Caribbean Cinemas' official platform.

## Current implementation

- Next.js App Router, React, and TypeScript; responsive mobile-first interface.
- Server-side AMODB adapter for cinema directory, Dominican Republic now-playing movies, and cinema-specific showtimes.
- Read-only API routes: `/api/health`, `/api/cinemas`, `/api/movies`, and `/api/screenings`.
- Provider responses cached at the server edge; provider key is server-only.
- Search matches catalog and cinema-specific movie titles, including title variants and accents.
- Official checkout handoff only. CinemaFlow does not process payment or confirm a reservation.

## Provider setup

Add `AMODB_KEY` as an encrypted environment variable in the CinemaFlow Vercel project. Do not commit credentials or reuse credentials from other projects. Until this key is configured, the API returns a clear provider-configuration error rather than substituting demo data.

For local development, create a local `.env.local` with the provider key and run:

```bash
npm install
npm run dev
```

## Booking and data boundaries

CinemaFlow is an independent discovery layer, not the ticket seller. Listings and showtimes are only as current as the upstream provider. A booking URL is accepted only when its hostname belongs to Caribbean Cinemas or CaribbeanPay; otherwise the user is sent to the official Caribbean Cinemas landing page. Final availability, pricing, payment, and confirmation are controlled by the operator.

No seat is reserved, no ticket is issued, and no payment is processed by CinemaFlow. Provider credentials must remain server-side.

## Stack

- Next.js 15 / React 19
- TypeScript
- Custom responsive CSS and Lucide icons
- Vercel deployment

## Roadmap

1. Configure the provider key and verify real cinema/movie/showtime responses.
2. Validate showtime-to-official-checkout handoff for each supported cinema.
3. Add automated provider-contract tests, accessibility checks, and monitoring.
4. Add user accounts/favorites only when a dedicated CinemaFlow database and privacy model are ready.
