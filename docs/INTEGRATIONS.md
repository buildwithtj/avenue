# Integrations

Stripe, Swift Sensors, Microsoft 365 connections, e-mail, and who handles failure and retry. Requirements: [REQUIREMENTS.md](REQUIREMENTS.md) (STR, PAY, SEN, COM). Exact flow expressions: [../flows/expressions.md](../flows/expressions.md). Staff switches: [SWITCHES_CONTRACT.md](SWITCHES_CONTRACT.md).

## Integration host

`apps/integration-host` is a dependency-free Node 22 server (systemd, SQLite store, Caddy for HTTPS). It is the only component that holds Stripe and Swift Sensors credentials. Routes: `GET /api/health`, `POST /api/stripe/webhook`, `POST /api/bridge/request`, `GET|POST /join`, `GET /join/done`. It reaches SharePoint only through narrow per-list Power Automate bridge flows whose URLs are host secrets. Configuration and secrets live in `/etc/avenue/host.env` on the server (mode 600), never in the repository.

## Stripe (Connect + Billing)

**Client decisions:** Avenue/B Street is the Connect platform; the facility owns its connected account; member payments are direct charges on that account and pay out to the facility; B Street never holds member funds (STR-01). Onboarding is Stripe-hosted and launched from Avenue (STR-03). Avenue never asks for or stores the facility's Stripe password, secret key, bank details or verification documents (STR-02). Stripe fees are paid by the member (STR-04); all Stripe payment methods are allowed (PAY-07).

**Approval gate (STR-05..07):** Stripe runs in **test mode** until the client approves the demonstrated flow. The host refuses a live key unless `STRIPE_LIVE_APPROVED=1` and a complete live configuration (live account, webhook secret, real HTTPS domain, bridge key) are set.

**How it works:**
- Staff connect the facility's own Stripe account from the staff Settings screen: the host creates the connected account when there is none and returns Stripe's onboarding link; `ConnectStatus` reports what Stripe still needs.
- Joining, plan checkout, the payment portal, event invoices and subscription cancellation are host requests made through `AvenueHostRequests`; staff-only kinds are refused for members.
- Nothing is created in Stripe while the `StripeBillingOn` switch is off or unreadable (fail closed). `DiscountCouponOn` attaches a 100% coupon to everything chargeable.
- Webhooks: the signature is verified on the raw body, the connected account must be allowed, events are de-duplicated by id, retries and out-of-order delivery are tolerated (a late `payment_failed` never overrides `paid`), and a success redirect is never treated as payment. Invoices are mirrored to `AvenueInvoices`, each row readable only by its member.

## Swift Sensors

Read-only temperatures from the Swift Sensors API; Swift Sensors stays the real-time alarm system (SEN-01..04). The host polls when the `SensorsOn` switch is on and the Swift credentials and the four sensor bridge flows are configured: one treemap call per poll (default every 10 minutes), state changes to `AvenueSensorLatest`, hourly summaries to `AvenueSensorHourly`, excursions after two consecutive out-of-range readings to `AvenueTempExcursions`. Polling stops at 80% of the monthly call budget (default 100,000). Readings are status only, never an alarm.

## Microsoft 365

| Connection | Used by | Notes |
|---|---|---|
| SharePoint (service account `automations@`) | all flows, the staff app | Flows run as the connection owner. A single owner is a handover risk: add co-owners. |
| Office 365 Outlook "Avenue mail (automations)" | e-mail flows | Sends from the `automations@` mailbox. Reply-to and sender name come from the facility row (`ReplyToEmail`, `FromName`). |
| Entra B2B guest access | members | External members sign in as guests of the tenant. |

## Power Automate flows

Pattern: members write only to own-items intake lists; a flow re-validates and writes authoritative state to private lists; member identity is the item author, never a submitted field; every flow that checks-then-writes runs at trigger concurrency 1; e-mail flows **mark before sending** (at most once; a failed send is not retried).

| Area | Flows |
|---|---|
| Booking | request → Pending (Approved at once for staff-sent requests; refuses inactive members, overdue payments, unknown equipment, private-event overlaps, unrenewed expired documents), publish to calendar, cancellation, hours ledger, extension request and decision, overlap note |
| Check-in | check-in submission (pass/fail computed in the flow), missed entry, overdue exit, failed-checklist alert |
| Compliance | document submission (supersedes the older document of the same type), daily status check, renewal reminders at 30, 15 and 10 days |
| E-mail | reminders 3-2-1 h, new-request alert to staff, decision e-mail (with portal link), notice e-mail (generic, BCC, once per notice) |
| Membership | membership card and the member's own mirrors (documents, hours, bookings), each row readable only by its member |
| Support, events, storage | intake to private case lists and staff replies echoed back |
| Host bridge | host requests, host inbound, facility switches (read only), sensor writers |

E-mail rules (COM-02, BKG-07): generic "sign in to view" except the booking decision message; no financial, compliance or wellness data; notice e-mails use BCC. Member e-mails stop when `MemberEmailsOn` is off.

## Failure and retry

| Event | Behaviour |
|---|---|
| SharePoint "item created" trigger | Polls; a request reaches its outcome in about 15–60 s. |
| Flow failure | Visible in run history; no automatic alert yet. A failed run leaves the member without an outcome. |
| E-mail send | Marked before sending; at most once. |
| Stripe event | Stripe retries until the host answers 2xx; the host answers 500 when it cannot read the switches, so Stripe retries later. |
| Sensor sync | A gap over one hour triggers a history backfill of up to 24 hours. |
