# Browser Draft Inspector

This tool passively observes the official Caribbean Cinemas browser session. It does not create or update orders, submit payment, or send captured data to CinemaFlow.

## Use on Android / Eruda

1. Open CinemaFlow's `/inspector` page and copy the short loader.
2. Open the official Caribbean Cinemas checkout in the same browser tab where Eruda is available.
3. Paste the loader into Eruda Console. The floating inspector should appear.
4. Press **START**, then use the normal official checkout flow.
5. When Caribbean redirects to AZUL, the page JavaScript context disappears. Captured events have already been saved in that tab's `sessionStorage`.
6. When you return to Caribbean, paste the loader again. The inspector restores the saved events.
7. Press **EXPORT** and copy each 2,200-character fragment.

## What is captured

- Only GraphQL requests whose query contains `addOrUpdateOrder`.
- A compact allowlist of order input identifiers, order-item fields, and payment status fields.
- The corresponding response order ID, state, items, and payment status.
- GraphQL error messages.

Credentials, cookies, card data, Stripe identifiers, email, phone, and address fields are redacted. Captures remain in the current tab's session storage and are not transmitted to CinemaFlow.

## Important limits

- Browser storage is origin- and tab-scoped. It survives a same-tab trip to AZUL and back, but cannot be read by AZUL or another browser tab.
- Re-run the loader after returning because JavaScript hooks do not survive a full-page navigation.
- This is diagnostic observation only. It does not prove payment merely because a payment page opened or a draft contains a payment record.
- The tool must not be used to replay captured mutations or bypass Caribbean's checkout/payment flow.
