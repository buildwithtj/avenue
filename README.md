# Avenue

Avenue is a facility operations and membership platform owned and operated by B Street HQ. Phase 1 runs it at Flavors Culinary Hub Hyattsville, a shared commercial kitchen: members book kitchen time, check in, keep their compliance documents current and see their plan and hours; staff approve bookings and run the facility; B Street reports on it.

## How it fits together

- **Members** use a SharePoint page with an SPFx (React/TypeScript) web part, on desktop and phone browsers.
- **Staff** use a Power Apps canvas app ("Avenue Staff Console").
- **Data** lives in SharePoint lists and restricted libraries on the Avenue site.
- **Power Automate** flows, running as the service account, do every authoritative write.
- **Stripe Connect** (facility-owned account, direct charges), **Swift Sensors** and the SharePoint bridge flows are reached through a small Node integration host.
- **Power BI** gives B Street an overview report.

Members write only to their own intake items (booking requests, document submissions, check-ins). A flow re-checks each item and writes the private lists, then puts a display-only outcome back on the member's item. A member's identity is always the item's author, never a field they type. Access is enforced by list and item permissions, never by the user interface.

## Repository

| Path | Contents |
|---|---|
| `apps/member-spfx/` | Member portal (SPFx web part) |
| `apps/staff-powerapps/` | Staff console: screen generator, checks and generated screen YAML |
| `apps/integration-host/` | Node integration host: Stripe, Swift Sensors, SharePoint bridge; systemd deploy scripts |
| `apps/billing-core/`, `apps/sensors-core/`, `apps/domain-core/` | Pure modules used by the host and as rule references, with tests |
| `schema/` | SharePoint list definitions (`lists.v2.json`), offline checks, provisioning and reconcile scripts |
| `flows/expressions.md` | The Power Automate flows and their exact expressions |
| `powerbi/` | Semantic model (TMDL), theme, report generator and report definition |
| `release/release.json` | Which modules a release contains (read by the portal and staff builds) |
| `docs/` | Requirements, data and access, integrations, switches, deployment and operations, Power BI |
| `scripts/` | Secret scan (run in CI) and the host secret prompt |

## Build and test

Node 22 and Python 3 are needed.

```sh
cd apps/member-spfx && npm ci && npm run build     # lint, unit tests, sharepoint/solution/member-spfx.sppkg
cd apps/billing-core && node --test
cd apps/sensors-core && node --test
cd apps/domain-core && node --test
cd apps/integration-host && node --test
node schema/check.mjs && node --test schema/invariants.test.mjs
cd apps/staff-powerapps && python3 gen.py && python3 check.py
node scripts/secret-scan.mjs
```

Run `node --test` from inside each folder (`node --test <folder>` does not work on Node 22). CI runs the same set on every push and pull request (`.github/workflows/ci.yml`).

## Deploy

See [docs/DEPLOYMENT_AND_OPERATIONS.md](docs/DEPLOYMENT_AND_OPERATIONS.md) for the release model, the portal upload, flows, the staff app and rollback, and [docs/ADMIN_DEPLOY_STEPS.md](docs/ADMIN_DEPLOY_STEPS.md) for the one-time SharePoint admin steps.

## Rules

- No secrets in the repository, logs or documents. Copy `.env.example` to `.env` for local work; host secrets live only in `/etc/avenue/host.env` on the server.
- Stripe runs in test mode until the client approves the demonstrated flow.
- Authorise at the data or mutation boundary, never in the UI. Fail closed.
- Deactivate members; never delete them.
