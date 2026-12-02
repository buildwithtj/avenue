# Member portal (SPFx)

The members' Avenue page: a SharePoint Framework 1.24 web part (React 18, TypeScript) that runs on a modern SharePoint page on desktop and phone browsers. Members see Home, book kitchen time, follow their bookings, check in and out with the facility checklists, keep their compliance documents current, and see their plan, hours and invoices, notices, support, events, storage and team.

The portal reads the Avenue lists of the current site and writes only to the member's own intake items (booking requests, document submissions, check-ins, support, events, storage). Flows do every authoritative write and echo a display-only outcome. SharePoint permissions are the security boundary, never the page.

## Layout

| Path | Contents |
|---|---|
| `src/avenue/` | Domain logic with unit tests: availability, booking rules, calendar and time zones, plans and hours, billing view, documents, check-in, readers for the SharePoint lists (`readSource.ts`) |
| `src/webparts/avenuePortal/` | The web part, its screens (`components/`), styles and bundled images and fonts (`assets/*.generated.ts`) |
| `config/` | SPFx build, package and test configuration |
| `scripts/release.mjs` | Writes `src/avenue/release.generated.ts` from `../../release/release.json` (the modules in this release) before every build |

## Build

Node 22.14 or later (SPFx 1.24 supports Node 22, 24 and 26).

```sh
npm ci
npm run build    # lint, unit tests, package: sharepoint/solution/member-spfx.sppkg
npm start        # local dev server on https://localhost:4321
```

Do not run `npm run build` while `npm start` is running. To preview against the real site, open the portal page with `?debugManifestsFile=https%3A%2F%2Flocalhost%3A4321%2Ftemp%2Fbuild%2Fmanifests.js&loadSPFX=true&debug=true&noredir=true` and allow the debug scripts.

## Web part properties

- **Facility ID:** `flavors-hyattsville`.
- **Use demo data:** off on real pages; on, the portal shows built-in sample data for demonstrations and reads nothing.

Never put secrets in web part properties. Deployment: [docs/ADMIN_DEPLOY_STEPS.md](../../docs/ADMIN_DEPLOY_STEPS.md).
