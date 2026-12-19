# Internal API

CinemaFlow reads public cinema data directly from the Dominican Republic website operated by Caribbean Cinemas. No AMODB key, account, or external cinema-data API is required.

## GET /api/health
Returns application health, deployment environment, the direct Caribbean public-site source, and booking capability. `externalApiKeyRequired` is always false.

## GET /api/cinemas
Returns the maintained registry of supported public Caribbean Cinemas locations in the Dominican Republic, including their official cinema URLs.

## GET /api/movies?date=YYYY-MM-DD
Reads the supported cinema showtimes pages for the selected date and aggregates the movie titles and published showtime counts. Defaults to today's date in the Dominican Republic. Partial coverage is reported through `cinemasRead` and `cinemasTotal`.

## GET /api/screenings?cinemaId=<slug>&date=YYYY-MM-DD
Reads one cinema's public showtimes page and returns its published movies, local showtime strings, and official checkout links. Cinema IDs are source slugs from the maintained registry. Invalid IDs or dates return HTTP 400.

## Source and caching
The server fetches pages from `https://rd.caribbeancinemas.com`. Individual showtime pages are cached for up to 15 minutes; the cinema registry is cached for up to 24 hours. If the upstream page is unavailable or its markup changes, the endpoint returns an error rather than fabricating data.

## Booking boundary
Showtime URLs are extracted from the official public page and accepted only when their hostname belongs to Caribbean Cinemas or CaribbeanPay. CinemaFlow does not hold seats, issue tickets, process payments, or confirm reservations. The customer completes the purchase on the operator's platform.
