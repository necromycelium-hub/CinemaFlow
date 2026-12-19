# CinemaFlow DR

CinemaFlow is an independent, mobile-first cinema discovery experience for the Dominican Republic. It helps people find movies, cinemas, dates, and showtimes, then hands the purchase to Caribbean Cinemas' official platform.

## Current implementation

- Next.js App Router, React, and TypeScript; responsive mobile-first interface.
- Direct server-side reads from public Caribbean Cinemas Dominican Republic cinema/showtime pages.
- Read-only API routes: `/api/health`, `/api/cinemas`, `/api/movies`, `/api/screenings`, and `/api/seats` (fail-closed until the RD seat feed is verified).\n- Seat-provider discovery route: `/api/seats/inspect`, which inspects the official listing/showing flow and its page scripts without returning guessed seat states.\n- Personal movie watchlist saved locally in the browser; no account or CinemaFlow database is required.
- No AMODB account, API key, or third-party cinema-data API required.
- Public-page responses cached for up to 15 minutes; cinema directory cached for up to 24 hours.
- Showtime links are extracted from Caribbean's own public schedule and validated against official checkout domains.
- Missing or unavailable data is shown as unavailable, never replaced with invented schedules.

## Run locally

```bash
npm install
npm run dev
```

Open http://localhost:3000. No cinema provider key is required.

## Data and booking boundaries

CinemaFlow reads public information from `https://rd.caribbeancinemas.com`. The cinema list is a maintained registry of public Dominican Republic cinema pages. Public showtimes are read from each cinema's own showtimes page; the actual showtime links take customers to Caribbean Cinemas' official checkout flow.

CinemaFlow is an independent discovery layer, not the ticket seller. Final availability, pricing, payment, and confirmation remain controlled by Caribbean Cinemas. CinemaFlow does not hold seats, issue tickets, process payments, or claim a booking is confirmed.

## Stack

- Next.js 15 / React 19
- TypeScript
- Custom responsive CSS and Lucide icons
- Vercel deployment

## Roadmap

1. Verify each supported cinema page and checkout handoff against live public pages.
2. Add parser contract tests for date/movie/showtime extraction and upstream markup changes.
3. Add monitoring for page failures and incomplete cinema coverage.
4. Add user accounts/favorites only when a dedicated CinemaFlow database and privacy model are ready.
