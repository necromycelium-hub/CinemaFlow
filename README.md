# CinemaFlow DR

CinemaFlow is an independent, mobile-first cinema discovery and booking experience prototype for the Dominican Republic.

## Current state

- Responsive Next.js App Router experience, designed mobile-first.
- Movie discovery with text search and genre filters.
- Cinema and date selectors.
- Screening-time and interactive seat-selection prototype.
- Seat selection is local UI state only; no inventory is reserved.
- Typed provider contract in `lib/cinema-provider.ts` for a future authorized cinema integration.
- PWA manifest metadata.

## Run locally

```bash
npm install
npm run dev
```

Open http://localhost:3000.

## Data and booking disclaimer

This repository is an independent prototype and is not affiliated with Caribbean Cinemas. Movie titles, posters, cinema names, showtimes, seat availability, and prices currently shown in the UI are illustrative sample content, not verified current listings.

No seat is reserved, no ticket is issued, and no payment is processed. A production booking flow requires an authorized integration supplied or approved by the cinema operator, or a documented handoff to its official checkout. Never scrape private endpoints, collect card details, or represent a local seat selection as a confirmed reservation.

## Stack

- Next.js 15 / React 19
- TypeScript
- Custom responsive CSS
- Lucide icons

## Next milestones

1. Confirm repository privacy before adding production credentials or proprietary integration details.
2. Obtain authorization and technical documentation for cinema listings, showtimes, prices, seat maps, and checkout.
3. Implement a provider adapter against the contract in `lib/cinema-provider.ts`.
4. Add Supabase-backed profiles, favorites, and booking history where appropriate.
5. Add automated tests, accessibility checks, and a verified deployment.
