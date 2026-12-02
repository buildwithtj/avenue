# Deployment and operations

Environments, configuration, release, rollback and monitoring for Avenue Phase 1.

## Environments

| Part | Where |
|---|---|
| Microsoft tenant | Owned by B Street HQ (SharePoint host `bstreethq.sharepoint.com`). Accounts by role: a B Street administrator, a Power BI Pro account, and the service account `automations@` (Power Automate Premium; owns the flows and connections; owner of the Avenue site). Passwords are never in the repository. |
| SharePoint site | `https://bstreethq.sharepoint.com/sites/Avenue`: the Avenue lists and libraries and the three groups Avenue Members, Avenue Flavors Staff and Avenue Flavors Owner. Field-level truth: `schema/lists.v2.json`. |
| Member portal | Tenant app catalog `https://bstreethq.sharepoint.com/sites/appcatalog`, package `member-spfx.sppkg` (solution "Avenue member portal", id `6a7c7ab4-da56-4cca-b6eb-8f52994dbe6f`, web part id `b292e3a9-7ad0-45e8-a4a3-20c131737313`), on the page `SitePages/Member-portal.aspx` (facility id `flavors-hyattsville`). |
| Staff console | Power Apps canvas app "Avenue Staff Console" in the environment "B Street HQ (default)". |
| Power Platform | Default environment. No Dataverse, so flows and the app are unmanaged and cannot be exported as a solution; [flows/expressions.md](../flows/expressions.md) is the record of every flow. |
| Integration host | Ubuntu server running `apps/integration-host` under systemd with Caddy for HTTPS (`apps/integration-host/deploy/`). Secrets only in `/etc/avenue/host.env` on the server. |
| Power BI | Semantic model "Avenue Booking Data" and report "Avenue — B Street overview" ([POWER_BI.md](POWER_BI.md)). |

## Configuration

- `.env.example` holds placeholders for local work only (tenant domain for `npm start`).
- Facility settings and staff switches are columns on the `AvenueFacilities` row `flavors-hyattsville`, edited on the staff Settings screen ([SWITCHES_CONTRACT.md](SWITCHES_CONTRACT.md)).
- `release/release.json` lists the modules a release contains; the portal build and the staff generator both read it.
- Host secrets (Stripe key and webhook secret, bridge flow URLs, Swift Sensors credentials) are set on the server with `scripts/set-host-secrets.sh`, which prompts without echoing and never writes them to the local disk.

## Build and verify

```sh
cd apps/member-spfx && npm ci && npm run build     # lint, unit tests, sharepoint/solution/member-spfx.sppkg
cd apps/billing-core && node --test                 # also sensors-core, domain-core, integration-host
node schema/check.mjs && node --test schema/invariants.test.mjs
cd apps/staff-powerapps && python3 gen.py && python3 check.py
node scripts/secret-scan.mjs
```

Node 22 is required. Never run `npm run build` while `npm start` is running: the production build replaces the dev server's bundle.

## Release model

Changes are built and tested on a separate staging copy (staging portal package and staging staff app) before they reach members. The flow is: staging → test → release script → PR into `live` → deploy live → tag → PR `live` → `main`.

1. **Test on staging** until the change is accepted.
2. **Release script:** a script on the staging copy builds the release tree (product files only), every build and test is run on that tree, and it is committed to a branch `release/<date>` cut from `live`.
3. **Pull request into `live`.** CI (`.github/workflows/ci.yml`) must pass; merge it.
4. **Deploy live** from `live`: raise the version in `apps/member-spfx/config/package-solution.json` and `apps/member-spfx/package.json` (the auto-update check needs it to go up), `npm run build`, upload `sharepoint/solution/member-spfx.sppkg` to the tenant App Catalog (replace), choose Deploy, and check the live page. Flows, schema and the staff app follow the steps below.
5. **Tag** the deployed commit `live-<version>`.
6. **Pull request `live` → `main`** and merge, so `main` always equals `live`.

## Deploying each part

1. **Schema:** edit `schema/lists.v2.json`, run `node schema/check.mjs`, then apply it to the site from a signed-in browser tab with `schema/reconcile.browser.js` (dry run first; changes are additive; a second dry run reads them back).
2. **Flows:** edit in the Power Automate designer through the expression editor, then re-read Code view to confirm the stored form. A true/false or date value must be a bare `@expr`; `@{...}` always yields text. Record the exact expressions in [flows/expressions.md](../flows/expressions.md). After saving, check the run history: a failed run leaves the member without an outcome.
3. **Staff app:** `python3 gen.py && python3 check.py`, paste each changed `screens/*.pa.yaml` into Studio (see `apps/staff-powerapps/README.md`), add any new data sources, run the App checker, save and publish.
4. **Member portal:** step 4 of the release model. Members get the new version on their next visit without clearing anything: on every load the portal compares its version with the site's component registry and reloads once (at most once a minute) when a newer one is deployed.
5. **Integration host:** `KEY=<ssh key path> HOST=<server> apps/integration-host/deploy/deploy.sh` (re-runnable; sends no secrets). Stripe stays in test mode until the client approves the demonstrated flow.

## Rollback

- **Member portal:** in the App Catalog restore the previous file version by its label (`GetFileByServerRelativeUrl('/sites/appcatalog/AppCatalog/member-spfx.sppkg')/versions/restoreByLabel('<label>')`), then Deploy again.
- **Flows:** turn the flow off, or restore a previous version from its version history.
- **Staff app:** restore the previous published version in Studio.
- **Schema:** additive; unused fields can stay.
- **Data:** never bulk-delete; move explicit item ids to the recycle bin. Deactivate members, never delete them.

## Monitoring and recovery

Flow run history is checked by hand; there are no run-failure alerts yet. E-mail flows mark an item before sending, so a failed send is not retried. The host writes a daily backup of its SQLite store (`deploy/avenue-backup.timer`) and reports its state at `/api/health`. Backup and recovery targets for SharePoint are an open client decision.

## Ownership

Flows and connections are owned by the service account. Tenant, app catalog, guest settings and licences belong to B Street. Adding co-owners for the flows is an administrator task.
