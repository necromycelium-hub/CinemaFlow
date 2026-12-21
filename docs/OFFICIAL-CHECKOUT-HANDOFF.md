# Official checkout and payment handoff

## Product boundary

CinemaFlow remains the discovery and seat-planning layer. Caribbean Cinemas owns the draft order, ticket categories, concessions, payment initiation, payment status, and ticket issuance. AZUL owns the hosted payment experience. CinemaFlow must not collect card data or claim a booking from a redirect URL alone.

## Browser flow

1. CinemaFlow displays public showtimes and a read-only seat availability snapshot.
2. The customer opens the matching official Caribbean checkout URL in the same browser tab.
3. Caribbean creates or updates its own draft order using its own browser session.
4. Caribbean redirects the browser to the hosted AZUL payment page when the customer chooses to pay.
5. AZUL returns the browser to a Caribbean-controlled result route.
6. Caribbean validates the provider result and updates its order. The customer sees Caribbean's authoritative confirmation.

## Session continuity

A server-side fetch from CinemaFlow cannot transfer browser cookies into the customer's Caribbean browser. A server-created guest cookie jar is a separate session and must never be presented as the customer's browser session. CinemaFlow therefore must not call `addOrUpdateOrder` to imitate the customer's checkout or replay captured mutations.

A full-page redirect destroys in-memory JavaScript hooks, but same-tab `sessionStorage` for the Caribbean origin remains available when the browser returns to that origin. The diagnostic inspector uses this only to retain passive observations. It does not use storage to authenticate, transfer cookies, or resume payment.

## State model

- `DISCOVERED`: public movie/showtime data loaded.
- `SEATS_PREVIEWED`: read-only seat map inspected; no hold is implied.
- `OFFICIAL_CHECKOUT_OPENED`: customer has entered Caribbean's checkout.
- `PAYMENT_REDIRECTED`: browser is on AZUL; this is not proof of payment.
- `RETURNED_TO_MERCHANT`: browser returned to Caribbean; still not proof of payment.
- `CONFIRMED_BY_MERCHANT`: only an authoritative Caribbean confirmation is shown as purchased.

## Implementation rules

- Prefer same-tab navigation for the official checkout handoff so the customer's own browser session remains coherent.
- Do not put AZUL transaction URLs, payment tokens, cookies, or provider credentials into CinemaFlow analytics, logs, URLs, or persistent storage.
- Do not infer payment success from an AZUL URL, HTTP 200, a draft order, or the presence/count of a payment object.
- Never create a test order or replay an `addOrUpdateOrder` mutation for diagnostics.
- Keep seat availability explicitly provisional until Caribbean confirms the order.
