# CinemaFlow Roadmap

## Active priority — verified seat map inside CinemaFlow

- Continue reverse-engineering the public Caribbean Cinemas DR seat-map flow.
- Identify the real seat-state source and validate its meaning (available, occupied/reserved, blocked, aisle/house).
- Render the verified seat layout inside CinemaFlow; never infer or fabricate seat states.
- Keep the official Caribbean checkout as the final purchase handoff. CinemaFlow does not reserve or hold seats.
- Verify refresh behavior and show when the seat snapshot was last checked.

## Queued — seat distance and viewing-perspective preview

**Status: QUEUED — do not start until the real seat map is working inside CinemaFlow.**

After the in-app seat map is implemented, add a seat-viewing assistant:

1. Represent the auditorium geometry using the real seat rows/columns and the screen position, with dimensions or calibrated estimates where available.
2. Calculate an estimated distance from each selectable seat to the screen (and optionally compare seats).
3. Estimate horizontal viewing angle and off-center position relative to the screen.
4. Let the user select a seat and preview a simplified perspective of the screen as seen from that seat.
5. Make the preview clearly an estimate, not a photograph or guarantee of the exact view. Explain when measurements are approximate.
6. If reliable auditorium dimensions or seat coordinates are unavailable, label the calculations as estimates and avoid false precision.

### Intended experience

A customer selects a seat and can see:
- estimated distance to the screen;
- whether the seat is centered or off-axis;
- a simple projected screen/view cone from that seat;
- a comparison between two or more seats before opening the official checkout.

### Dependencies

- A real, verified seat map rendered inside CinemaFlow.
- Consistent row/seat coordinates and screen orientation.
- Auditorium dimensions or a documented calibration method for approximate scale.

## Later quality work

- Parser contract tests for cinema, date, movie, and showtime extraction.
- Monitoring for upstream page failures and incomplete cinema coverage.
- Better freshness indicators and manual refresh for catalogue and showtimes.
