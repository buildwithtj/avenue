# Integration host

A dependency-free Node 22 server that connects Avenue to Stripe (Connect, Billing) and Swift Sensors, and reaches SharePoint only through narrow Power Automate bridge flows. It is the only place that holds Stripe and Swift credentials. Stripe runs in test mode unless the live approval settings are present.

```sh
node --test      # all tests, no network
```

## Modules

| File | Role |
|---|---|
| `server.mjs` | HTTP server and routes: `GET /api/health`, `POST /api/stripe/webhook`, `POST /api/bridge/request`, `GET|POST /join`, `GET /join/done` |
| `mode.mjs` | Test or live mode from the key prefix; a live key without `STRIPE_LIVE_APPROVED=1` and a complete live configuration exits (code 78) |
| `bridge.mjs` | SharePoint bridge client (per-list flow URLs) and the host requests: Join, PaymentPortal, AccountLink, ConnectStatus, EventInvoice, CancelSubscription, ResetMemberStripe (staff-only kinds refused for members; identity is the item author passed by the flow) |
| `switches.mjs` | Reads the staff switches on the facility row (cached 60 s); money actions fail closed when the row cannot be read |
| `facility.mjs` | Self-service Stripe: creates or links the facility's connected account and records its status |
| `events.mjs`, `handlers.mjs` | Stripe webhook handling (via `../billing-core`): checkout, invoices mirrored to `AvenueInvoices`, first payment turns an applicant into a member, overage on `invoice.upcoming`, subscription status, `account.updated` |
| `stripeClient.mjs` | Stripe REST calls, including the 100% coupon guard |
| `plans.mjs`, `catalog.mjs`, `pmconfig.mjs` | Plan catalogue and Stripe prices and payment settings (`catalog.mjs` is a dry run unless `--apply`) |
| `join.mjs` | Public join page (only when `JOIN_PUBLIC=1`) |
| `import-members.mjs` | Loads existing members (dry run unless `--apply`) |
| `swiftClient.mjs`, `sensorJob.mjs`, `swiftdiscover.mjs` | Swift Sensors client, polling job and a discovery tool for the first run |
| `store.mjs`, `sqliteTable.mjs`, `backup.mjs` | Atomic store on SQLite (put-if-absent, compare-and-set) and the daily backup |
| `auth.mjs`, `jwt.mjs`, `graphWriter.mjs`, `tableClient.mjs`, `azure.mjs` | Entra token checks and adapters for an Azure Functions host |

## Deploy

```sh
KEY=<path to ssh key> HOST=<server address> apps/integration-host/deploy/deploy.sh
```

The script installs Node, Caddy and the systemd units (`deploy/avenue-host.service`, `deploy/avenue-backup.service`, `deploy/avenue-backup.timer`), copies `integration-host`, `billing-core` and `sensors-core` to `/opt/avenue`, and restarts the service. It sends no secrets. A real client-owned domain is required for live use (`LIVE=1 DOMAIN=<domain>`).

Secrets and settings live only in `/etc/avenue/host.env` on the server (root, mode 600). Set them with `scripts/set-host-secrets.sh`, which prompts without echoing. Names: `STRIPE_SECRET_KEY`, `STRIPE_WEBHOOK_SECRET`, `STRIPE_ACCOUNT`, `ALLOWED_ACCOUNTS`, `BRIDGE_KEY`, `SP_BRIDGE_*` (one flow URL per list), `SWIFT_API_KEY`, `SWIFT_USER`, `SWIFT_PASSWORD`, `PORTAL_URL`, `PUBLIC_BASE_URL`; optional `STRIPE_COUPON_ID`, `SWIFT_POLL_MINUTES`, `SWIFT_MONTHLY_BUDGET`, `STRIPE_API_VERSION`.

On the first real sensor run, `sudo node --env-file=/etc/avenue/host.env /opt/avenue/apps/integration-host/swiftdiscover.mjs` lists the sensors and how they match the configured units (no secrets printed).
