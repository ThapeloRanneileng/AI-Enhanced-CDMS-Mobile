# AI-Enhanced CDMS Mobile

Angular 21 standalone mobile companion for the AI-Enhanced CDMS project. The app is kept separate from `~/climsoft-web` and is designed for Lesotho Meteorological Services field observation capture, offline review, metadata cache access, and LMS AI/QC support.

## Run Locally

```bash
npm install
npm start
```

If port `4200` is busy, Angular can choose another local port. The app is a browser-based Angular client and can be previewed at phone width in dev tools.

## Validation

```bash
npm run build
npm test -- --watch=false
```

There is currently no `lint` script in `package.json`.

## Implemented Screens

- Dashboard: LMS context, online/offline status, pending sync count, today's observations, QC alert count, last sync time, and action cards.
- Offline Observation Entry: station, element, source/type, date/time, value, unit, comment, local validation, duplicate warning, and Save Offline.
- Sync Queue: pending/syncing/synced/failed badges, Sync Now, Retry failed, Clear synced, clear empty states, and error reasons.
- Stations / Metadata Cache: cached stations, search, detail view, online refresh, and offline messaging.
- AI/QC Alerts: cached LMS AI/QC alerts, online refresh, severity, confidence, outcome, explanation, recommended action, and local review actions.
- Reports / Summary: supervisor snapshot, today's local observations, pending/failed/synced queue metrics, QC alert severity counts, and backend status adapter.
- Settings / Sync Status: configurable API base URL, connection test, session status, storage counts, last sync, cache reset, logout, and app info.

## UI/UX Direction

The mobile interface uses a premium weather-style design language for supervisor and investor demonstrations:

- Sky, teal, deep green, and gold climate-inspired gradients
- Glassmorphism cards with soft shadows and rounded phone-native sections
- Large hero panels for field status, capture, sync, stations, AI/QC, reports, and settings
- Compact status chips, stronger hierarchy, and mobile-first spacing
- Fixed bottom navigation with safe-area padding for Home, Capture, Sync, Stations, QC, Reports, and Settings

The app remains a CDMS field companion, not a generic weather forecast app. Every screen is still centered on offline-first observation capture, LMS/CDMS metadata, sync queue operations, and LMS-trained AI/QC review.

## Offline Storage

The app uses IndexedDB through `src/app/core/services/indexed-db.service.ts`.

Stores:

- `metadata`: station/element/source cache, app settings, cached QC alerts
- `observations`: locally saved observation records
- `syncQueue`: pending submission records and retry state
- `session`: local session placeholder/auth state

Observation entry is offline-first. Saving an observation creates a local observation record and a sync queue item. Failed sync attempts keep their error reason and remain retryable.

Local observations retain station and element metadata, source/type, observer/session context, local id, created time, sync status, retry state, and optional GPS coordinates. The model is also prepared for future photo evidence flags.

## Backend Integration Assumptions

The API base URL is configurable in Settings and defaults to `http://localhost:3000` for local Angular development. The current backend routes do not use an `/api` prefix.

Prepared endpoints:

- `POST /users/login`
- `POST /users/logout`
- `GET /stations`
- `GET /elements`
- `GET /source-specifications`
- `PUT /observations/data-entry`
- `GET /observation-ai/lms-review/alerts`
- `GET /reports/status`

`POST /users/login` returns an HTTP-only `connect.sid` session cookie. Angular cannot and should not read that cookie directly; protected calls must send `withCredentials: true` so the browser includes the cookie on `GET /stations`, `GET /elements`, `GET /source-specifications`, observation sync, AI/QC alerts, reports/status, logout, and any future session checks.

Cookie-jar verification from a shell:

```bash
curl -i -c /tmp/climsoft-cookie.jar \
  -H 'Content-Type: application/json' \
  -d '{"email":"admin@climsoft.org","password":"123"}' \
  http://localhost:3000/users/login

curl -i -b /tmp/climsoft-cookie.jar http://localhost:3000/stations
curl -i -b /tmp/climsoft-cookie.jar http://localhost:3000/elements
curl -i -b /tmp/climsoft-cookie.jar http://localhost:3000/source-specifications
```

Confirmed real metadata examples include stations `LESBUT01 BUTHA-BUTHE`, `LESBUT02 OXBOW`, `LESLER08 MAPUTSOE`, `LESMAS27 MOSHOESHOE-I`, `LESQUT01 QUTHING`, and `LESTHA06 THABA-TSEKA`; elements `Rainfall`, `Maximum Temperature`, and `Minimum Temperature`; and source specifications `AWS Daily Form`, `Hourly Data Form`, `Daily Data Form`, `Monthly Data Form`, and `LMS Historical Daily CSV`.

Before retesting after old offline seed data was cached, open Settings and use Clear cache. This clears metadata, local observations, sync queue items, cached alerts, and the local session record. Then sign in to the backend and refresh metadata so Capture and Stations show backend station IDs such as `LESBUT01` instead of offline demo IDs such as `MSS001`.

The observation sync payload follows the existing CDMS observation data-entry shape. AI/QC alerts and reports/status are typed adapters with TODO comments because final backend routes may need alignment with the web CDMS implementation.

## Integration With AI-Enhanced CDMS

The mobile app uses the same core concepts as the web/backend workflow:

- stations and elements from backend metadata
- observations prepared for the shared data-entry endpoint
- LMS-trained anomaly detection represented as cached AI/QC review alerts
- supervisor-focused review and sync status views
- durable queueing so field collection is not blocked by connectivity
- Offline field mode when the backend is unavailable

The app does not implement a separate AI system. It surfaces the LMS AI/QC review concept through a typed backend adapter and cached alert model.

## Mobile Handover

Current status:

- Angular app scaffold is functional and builds successfully.
- Offline-first observation capture and sync queue behavior are implemented.
- Metadata, QC alerts, settings, and session state persist in IndexedDB.
- UI has a professional mobile-first shell with bottom navigation and card-based views.
- Service tests cover settings persistence, QC alert cache/refresh behavior, sync retry/clear actions, and observation validation.

How to demo:

1. Run `npm start`.
2. Open the local Angular URL.
3. Use Dashboard to inspect status and navigate.
4. Add an observation from Capture.
5. Optionally attach GPS location where browser permissions allow it.
6. Confirm the record appears in Sync Queue as PENDING.
7. Toggle browser offline mode to see cached Stations and AI/QC Alerts behavior.
8. Use Settings to test the API URL, inspect storage counts, and clear metadata/alert cache.

## Remaining TODOs (Future Work)

- Wire LMS AI/QC alerts and reports/status endpoints once backend contracts are stable
- Implement full session refresh and token renewal on the mobile auth flow
- Connect local AI/QC review actions to POST /lms-ai/reviewer-decisions endpoint
- Add ESLint configuration aligned with the web app project standards
- Package with Capacitor/Ionic for native Android/iOS deployment if required
- Implement automatic background sync-on-reconnect using the Network Status service
