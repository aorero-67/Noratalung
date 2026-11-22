# NoLaTalung 3.0 engineering audit

- Vanilla HTML, CSS and JavaScript. No build step, authentication, database or backend credentials found. Node and Playwright are development tools. `scripts/deploy.js` assembles a static site.
- `index.html` owns hash routing, language, home and destination views. `destinations.js` is the existing catalog, keyed by district, category and record ID. `mobile-ux.js` adds discovery and saved places. `smart-tourism.js` handles generated itineraries and their editor.
- `tourism-map.js` lazy-loads Leaflet with CARTO tiles. The verified reference points are separate from the older catalog coordinates. Some older records have unverified coordinates, hours and prices. Routing must use sourced points and must not invent missing values.
- The current itinerary is rule-based. A local concierge can reuse the catalog without credentials or sending messages to an external AI service.
- Risks include public provider limits, incomplete geographic coverage, old storage formats and regressions in hash navigation. Preserve all catalog records and the old itinerary format.

## Checklist

- [x] Audit source, routing, data, storage and deployment.
- [x] Share catalog destination identities and versioned browser storage.
- [x] Connect wishlist, road route and budget.
- [x] Extend homepage storytelling and add the district explorer.
- [x] Add passport, forecast and catalog-based concierge.
- [x] Run unit, interaction and responsive checks.

## Providers

Routing uses the public FOSSGIS OSRM service for car, bicycle and foot; stop optimization uses the road-time matrix. Open-Meteo supplies a seven-day forecast for each of the three sourced points. Requests have timeouts and keep saved data on failure. Configure providers and review usage terms before commercial or high-traffic deployment. The 11 district geometries come from the Royal Thai Survey Department / OCHA ROAP via geoBoundaries (represented year 2019, CC BY 3.0 IGO).

## Validation

- `node --test scripts/travel-unit.test.cjs`: browser storage recovery, cost formulas, optimization and passport/forecast logic.
- `node scripts/travel-e2e.cjs`: save → route → budget; routing retry and map dialog; district selection; passport; concierge → itinerary; forecast retry and itinerary replacement; 320, 375, 430, 768, 1024, 1440 and 1920 px overflow.
- Browser requests to OSRM (three modes and road matrix) and Open-Meteo (seven days) succeeded independently of the deterministic test fixtures.
- `node scripts/deploy.js <staging-directory>`: prepare static files for preview. It copies files only; publication is separate.

## Remaining limitations

- Three catalog entries have separately sourced coordinates for routing and forecasts. The rest remain discoverable, but unsourced coordinates cannot be used in calculations.
- The existing day-based itinerary remains in its legacy storage key. The new route/budget state imports its stops; weather edits update both where a stop is shared and clear stale road distances. Recalculate the road route after changing stops.
- The concierge is local search and recommendation, not a hosted model. Account sync, independently verified visits and official severe-weather alerts require separate services. Travel times do not include traffic or time at each stop.
- Automated browser and accessibility checks are not a full device, assistive technology or production performance audit.

## Implementation audit

- Catalog: corrected the duplicate accommodation ID in Khao Chaison while preserving the first record's URL; removed an incomplete orphan attraction and unused generic mock listings. Legacy prices, hours and photos still need a source-by-source editorial check.
- Routing: use the visitor access point for the road leg to Thale Noi, while the map reference and forecast remain tied to the wetland. Live OSRM returned a snap distance of 164 m for the access point, compared with 2,357 m for the wetland reference. Google Maps receives the routing service's snapped points. Inherited car distance is cleared when a route changes; manually entered distance is preserved.
- Itinerary: use Thai dates across time zones, preserve edits when switching languages, and label the schedule as a suggestion. Omit a budget target if the traveler left it blank.
- Interaction: restore keyboard focus on route transitions and modal close, protect the Pixel Map against a stale close animation, and keep the home introduction and district index ahead of the full discovery results. Audio and map failures show a status.
- Audit commands: `node scripts/phase-audit.cjs`, `node scripts/qa-ux-check.js --label=audit`, `node --test scripts/travel-unit.test.cjs`, and `node scripts/travel-e2e.cjs`. The phase audit records local failures separately from network errors and accepts `NOLA_TEST_URL` for a local HTTP preview.
