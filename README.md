# CinemaFlow

An Android-first cinema discovery and booking experience for the Dominican Republic.

## Stack
- Next.js App Router + TypeScript
- React
- Responsive PWA foundation
- Vercel-ready

## Run locally
```bash
npm install
npm run dev
```

## Current milestone
The first UI prototype includes:
- Movie discovery, search and genre filters
- Cinema and date selectors
- Interactive demo seat selection
- Responsive dark cinematic interface
- PWA manifest foundation

## Important integration boundary
All movie listings, cinema locations, showtimes, prices and seat availability in this milestone are illustrative demo content. No reservation or payment is processed.

A real booking flow requires an authorized integration with the cinema operator's inventory and checkout systems. Do not scrape, simulate, or claim successful bookings. Keep credentials in environment variables and never commit secrets.

## Roadmap
1. Confirm official data and booking integration options.
2. Replace demo catalogue with verified live listings.
3. Add Supabase-backed accounts, favorites and booking history.
4. Implement official checkout handoff or authorized payment flow.
5. Add push notifications and install experience.
