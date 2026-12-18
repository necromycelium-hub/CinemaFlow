# Security baseline

- Keep all operator credentials and Supabase service-role credentials server-side.
- Never commit `.env.local`, access tokens, payment data, or private integration documentation.
- Enable RLS for every user-owned Supabase table.
- Booking rows must only be written by trusted server-side code after provider verification.
- Validate provider webhook signatures and use idempotency keys before persisting confirmation.
- Do not store card PAN, CVV, bank login credentials, or raw payment tokens.
- Treat demo data as untrusted for availability and pricing; never use it to authorize a purchase.
- Use a dedicated Supabase project for CinemaFlow, separate from Senlie.
