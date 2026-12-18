# Internal API

All catalog responses in this milestone are demo fixtures, not operator data.

## GET /api/health
Returns application health and explicitly reports `bookingsEnabled: false`.

## GET /api/cinemas
Returns the sample cinema directory.

## GET /api/screenings?cinemaId=<id>&date=YYYY-MM-DD[&movieId=<id>]
Returns sample screenings for the selected cinema and date. Invalid or missing required parameters return HTTP 400.

## GET /api/seat-map/<screeningId>
Returns a generated sample seat map for a known demo screening. Unknown IDs return HTTP 404.

These endpoints are read-only. There is deliberately no booking or payment endpoint until an authorized operator integration exists.
