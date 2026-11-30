# Go-live runbook: live Stripe on the integration host (29 Nov 2026)

Owner: the developer, personally. Nothing here is done by an agent: an agent does not connect to the server, call Stripe, or see a secret. Settings are named by purpose; values never go in the repo, chat, tickets or logs.

**Status of the approval.** Developer-reported decision, 29 Nov 2026: "Live, client approved", superseding the STR-06 hold. **Written client confirmation is not in the repo** (see the row in [DECISIONS_AND_OPEN_QUESTIONS.md](DECISIONS_AND_OPEN_QUESTIONS.md)). Save the client's message (e-mail or chat export, without secrets) next to the other client records before step 8.

**What the code now guarantees** (`apps/integration-host/mode.mjs`, `golive.test.mjs`):
- Mode comes from the Stripe key prefix. A live key starts only with `STRIPE_LIVE_APPROVED=1` AND a complete live config (live webhook secret, live connected account in `ALLOWED_ACCOUNTS`/`STRIPE_ACCOUNT`, `BRIDGE_KEY`, https `PUBLIC_BASE_URL`/`PORTAL_URL` on a real domain, `SP_BRIDGE_FACILITIES` for the staff switches). Otherwise the process exits with code 78 and a message naming the missing setting; systemd does not restart it.
- Start-up log line shows mode and switches only (`stripe mode=live (LIVE, real charges); customer e-mail off; ...`). `GET /api/health` shows `stripeMode`, `customerEmailsEnabled`, `webhookErrors`, sensor status.
- Webhook events must match the mode (`livemode`): test events are rejected in live mode and live events in test mode.
- `PAYMENTS_REQUIRED=0` is only a fallback (test key, and only when `SP_BRIDGE_FACILITIES` is not set); in live mode the staff switches decide (section I). Overage invoice items on `invoice.upcoming` are **off in live** until `OVERAGE_BILLING=1`.
- The host has no e-mail code (a test scans for it). `SEND_EMAILS` defaults to 0. With a live key and `SEND_EMAILS` not 1, the paths that create Stripe `send_invoice` invoices (staff EventInvoice, `import-members.mjs --apply`) refuse unless `STRIPE_EMAIL_SETTINGS_VERIFIED=1` confirms you switched Stripe's own customer e-mails off (step 3).
- Logs pass through a redactor (keys, `whsec_`, bearer tokens, 13-19 digit runs). Request bodies and headers are never logged.

## A. Before touching the server (Stripe dashboard, live mode)
1. **Live Connect onboarding.** Needs the client's identity document (Samia Bingham) and "finish confirming your integration" on the platform. BLOCKED until the client supplies the document: you cannot do it for them. The connected account must be one where the facility pays Stripe fees and has the full dashboard (direct charges; Q-02 allocation, R-09). Account type and fee payer are fixed at creation: check them before the client onboards.
2. **Do not create the live account without the client present**, and do not type the client's identity data yourself beyond what the Stripe flow asks the client to enter.
3. **Switch off every customer e-mail Stripe can send** (nothing may e-mail anyone): platform Billing settings and the connected account's own Settings, both in live mode: successful-payment receipts, refund receipts, finalized-invoice e-mails, upcoming-renewal reminders, failed-payment and card-expiry e-mails, bank-debit mandate e-mails. Re-check after onboarding because a new live account starts with defaults. Then you may set `STRIPE_EMAIL_SETTINGS_VERIFIED=1`. UNKNOWN: which of these a Standard-style connected account lets the platform control; look at the connected account's own settings page.
4. **Live webhook destination** (a separate one from the sandbox `avenue-host-aws-test`): endpoint `https://<real domain>/api/stripe/webhook`, "events from connected accounts", snapshot payload. Events: `checkout.session.completed`, `invoice.paid`, `invoice.payment_failed`, `invoice.created`/`invoice.finalized`/`invoice.updated`/`invoice.voided`/`invoice.marked_uncollectible` (mirror to `AvenueInvoices`), `invoice.upcoming`, `customer.subscription.updated`, `customer.subscription.deleted`, `account.updated`. Copy the **live signing secret** (starts `whsec_`) straight into the server file in step 7; never paste it anywhere else.
5. **Live restricted or secret key** for the platform (purpose: the host's Stripe API calls). Prefer a restricted key with only the permissions the host uses (Prices, Customers, Checkout Sessions, Billing Portal, Invoices/Invoice Items, Subscriptions, Account Links, Payment Method Configurations: read/write; everything else none). Pin the API version the sandbox was tested on in `STRIPE_API_VERSION` (purpose: stable payload shape).
6. Payment methods on the live connected account: ACH and card (and wallets) as in the test setup; run `pmconfig.mjs` dry run first (step 9).

## B. DNS and certificate (client-owned domain; sslip.io is test only)
1. The client (or whoever owns their DNS) creates an A record `avenue.<client domain>` (any name) pointing at the server's public IP. UNKNOWN: who owns that domain; BLOCKED on the client until they pick the name and add the record (or delegate it to you).
2. Redeploy only the web front: `LIVE=1 DOMAIN=avenue.<domain> ... deploy.sh` (it refuses `LIVE=1` with an sslip/nip/IP name). Caddy then obtains the Let's Encrypt certificate itself; confirm `curl -sI https://avenue.<domain>/api/health` is 200 with a valid certificate. Keep ports 80 and 443 open (certificate renewal needs 80).
3. The flow `Avenue - Host requests` POSTs to the host, so its URL must change to the new hostname (the bridge flows are called by the host and keep their own URLs). Change it in staging first; editing a flow on the client tenant needs the client's go-ahead (CLAUDE.md).

## C. Server settings (`/etc/avenue/host.env`, root, mode 600; edit on the server yourself)
Keep the test values in a commented backup line elsewhere on your own machine, not in the file. Settings by purpose:
- the live Stripe key (`STRIPE_SECRET_KEY`), the live webhook signing secret (`STRIPE_WEBHOOK_SECRET`), the live connected account id (`STRIPE_ACCOUNT`, and the same id as the only entry of `ALLOWED_ACCOUNTS`: replace the two sandbox ids)
- `STRIPE_LIVE_APPROVED=1` (the explicit go-live switch; remove it to refuse live)
- `PUBLIC_BASE_URL` and `PORTAL_URL` = https URLs on real domains
- `SEND_EMAILS=0` (leave), `STRIPE_EMAIL_SETTINGS_VERIFIED=1` only after step A3
- `OVERAGE_BILLING` unset (off) until Q-06 cut-offs are answered; `JOIN_PUBLIC` deliberate choice (public sign-up page creates real Checkout sessions); no `PAYMENTS_REQUIRED` line; `SP_BRIDGE_FACILITIES` = the URL of the read-only facilities flow (section I)
- optional `STRIPE_API_VERSION`

Then `sudo systemctl restart avenue-host` and read the first journal lines: `sudo journalctl -u avenue-host -n 20`. Expected: `stripe mode=live (LIVE, real charges); customer e-mail off; overage billing off`. If it exits with code 78, the message names the missing setting; fix it, do not weaken the check.

## D. Catalogue, payment-method settings, members (live, dry run first)
```
sudo bash -c 'set -a; . /etc/avenue/host.env; cd /opt/avenue/apps/integration-host; node catalog.mjs'        # dry run: lists live prices to create
sudo bash -c '... node catalog.mjs --apply'                                                                  # creates LIVE prices (re-runnable)
sudo bash -c '... node pmconfig.mjs --apply'                                                                 # live "Avenue bank only" / "Avenue card only"
```
Legacy and odd-amount members: set `LEGACY_PRICES_CSV=<members.csv with an amount column>` for the catalog run (see section F). Check the prices in the Stripe dashboard against the client sheet before importing members.

## E. First real-charge smoke test, with refund
Use your own card or bank account, the smallest plan, and tell the client beforehand (it is a real charge on their account).
1. Confirm `/api/health`: `stripeMode":"live"`, `webhookSecretConfigured":true`, `paymentsRequired":true`, `stripeBillingOn":true` (the staff switches must both be ON for a real charge), `customerEmailsEnabled":false`.
2. Staging portal (or `/join` if `JOIN_PUBLIC=1`): start a join with your own e-mail on the cheapest plan; complete Checkout in live mode.
3. Verify in order: Stripe dashboard shows the charge on the connected account; live webhook destination shows `invoice.paid` delivered 200 (a 4xx/5xx means signature/account/mode mismatch: read `journalctl`, never print the secret); `AvenueInvoices` row appears; the applicant moves to Onboarding.
4. **Refund the charge in the Stripe dashboard** (the host has no refund code). Expect the invoice mirror to stay "paid" (refunds do not change invoice status; no credit-note sync yet: known gap). Cancel the subscription (CancelSubscription request or dashboard) and delete or deactivate the test member rows by explicit id (never delete members: deactivate).
5. Confirm no e-mail was received at the test address from Stripe or Avenue. If one arrived, stop: a Stripe e-mail setting in step A3 is still on.

## F. Legacy members
Legacy members are billed from `import-members.mjs` with an `amount` column, not through public join (closed plans are refused). Needed per legacy member: e-mail, business name, sheet plan label (any of "Legacy: Launch", "Legacy- Mobile Kitchen- 10A", "Emerging-10", ...), collection day 1-15, pay method, monthly amount. Needed from the client: the member sheet (Q12), whether odd Emerging-10/20 amounts include the 3% fee (assumed yes, UNKNOWN), and the Q11 price/count pairs.

## G. Rollback to test mode (minutes)
1. In `/etc/avenue/host.env` put the sandbox key, sandbox signing secret and sandbox account ids back and delete `STRIPE_LIVE_APPROVED`; `sudo systemctl restart avenue-host`; check the log line says `mode=test`.
2. Stripe: disable (do not delete) the live webhook destination so retries stop; leave live subscriptions alone and handle any real customer manually in the dashboard.
3. Emergency stop without a config change: `sudo systemctl stop avenue-host`. Stripe retries failed webhooks for up to 3 days and the host de-duplicates, so a short stop loses nothing.

## H. Backups, monitoring (do before the first real member pays)
- Backups: `avenue-backup.timer` (installed by `deploy.sh`) writes a SQLite snapshot daily to `/var/lib/avenue/backups` (14 kept). **Also** enable AWS EBS snapshots (or copy that folder off the instance) in the client's AWS console; a local copy dies with the disk. Test a restore once (`sqlite` file opened by `node -e`).
- Monitoring: an external uptime check (any free monitor, no e-mail to members) on `https://<domain>/api/health` expecting `ok:true`; alert on `webhookErrors` rising, `lastWebhookAt` older than expected, `stripeMode` not `live`. In Stripe, watch Webhooks > the live destination for failed deliveries. UNKNOWN: AWS alarm/notification setup on the client's account.
- Logs: `journalctl -u avenue-host`; redacted by the host, but never paste raw journal output outside your machine without a read-through.

## I. Staff switches and live mode (30 Nov 2026)
Two Yes/No columns on the `AvenueFacilities` row `flavors-hyattsville` (written by staff in the staff app Settings screen, see [CONTRACT_30NOV.md](CONTRACT_30NOV.md)) are the authority. The host reads them through a read-only flow (`SP_BRIDGE_FACILITIES`) on each request, cached at most 60 s (a failed read is retried after 5 s).
| `PaymentsRequired` | `StripeBillingOn` | Join | Webhooks | Other Stripe actions |
|---|---|---|---|---|
| ON | ON | Checkout is created (real charge in live mode) | applied | run |
| ON | OFF | refused ("billing is switched off"), nothing written | verified and recorded, no effect | refused |
| OFF | ON or OFF | applicant and member go to Onboarding, note "Payment not required", nothing created in Stripe (test and live) | as per `StripeBillingOn` | as per `StripeBillingOn` |
- **Unreadable switches** (flow down, no facility row): the join answers "Try again in a minute" (public page 503), no Stripe object is created, webhooks answer 500 so Stripe retries (the event stays pending, nothing lost), `catalog.mjs`/`pmconfig.mjs`/`import-members.mjs` `--apply` refuse. Never a default of "on".
- `StripeBillingOn` OFF: no checkout, portal session, account link, event invoice, subscription change, overage item, price, customer or subscription is created. Overage also needs `OVERAGE_BILLING=1` in live. Webhooks are still signature-checked, de-duplicated and recorded as `ignored`; **events received while billing is OFF are not replayed when it is switched ON** (invoice mirror rows for that period are missed; use Stripe's "resend event" if needed).
- The live-mode lock is unchanged: a live key still needs `STRIPE_LIVE_APPROVED=1` and the full live config. It now also needs `SP_BRIDGE_FACILITIES` (a live host with no staff off-switch is refused with exit 78) and no longer rejects `PAYMENTS_REQUIRED=0` (the env value is ignored when the list is the source). Both new columns default to No, so a fresh facility row means: no payment, no Stripe, until staff switch them on.
- `/api/health` shows `paymentsRequired`, `stripeBillingOn` (booleans, `null` when unreadable), `switchesSource` (`list`, `env` or `unreadable`) and `switchesReadAt`.
- **Member reset support:** bridge request `ResetMemberStripe` (staff only, payload `{memberEmail}`): in Stripe **test** mode it cancels the member's test subscriptions now and deletes the test customer(s) (found by the member row and by e-mail), idempotent, ids only in the log; in live mode it refuses and touches nothing. Works with `StripeBillingOn` OFF (it only deletes test data). It does not check whether the target is staff: the staff side refuses staff and owner accounts.
- **Deploy steps for this change (you run them, in this order; nothing here is done by an agent):**
  1. Create the read-only flow on `AvenueFacilities` (same pattern as the plans flow: POST `{method, suffix, headers, body}`, `GET` only, list hard-coded, reply `{status, body}`); add its URL as `SP_BRIDGE_FACILITIES` in `/etc/avenue/host.env`. Confirm the two columns exist and the row has the values you want (both No = safest).
  2. Deploy: `KEY=/path/key.pem HOST=13.207.228.174 apps/integration-host/deploy/deploy.sh`, then `sudo systemctl restart avenue-host`.
  3. Check `curl -s https://<host>/api/health`: `switchesSource":"list"`, both values as expected, `switchesReadAt` set. If `unreadable`, fix the flow before anything else.
  4. Test mode first: flip each switch in the staff Settings screen and see the health values change within a minute; try a join with each combination using a `gaptest-` member; run the staff reset on that member and join again.
  5. For live: add the flow URL before `STRIPE_LIVE_APPROVED=1` (the host refuses otherwise), keep `StripeBillingOn` OFF until section E is ready, then switch it ON in the staff app. Rollback of a mistake is switching it OFF (takes effect within 60 s, no restart).

## Still blocked on the client (or unknown)
| Item | Needed from | Effect if unanswered |
|---|---|---|
| Written confirmation of "Live, client approved" | Client | Record is developer-reported only |
| Identity document / live Connect onboarding | Samia Bingham | No live connected account, so no live charge |
| Real domain and DNS record | Client | No https endpoint for live; sslip.io refused |
| Q-M5 first payment (full month, prorated, or first charge on the chosen day) | Client | Live Checkout uses Stripe's default: **prorated to the chosen day**. The join page says so; confirm before real members pay |
| Q-06 usage cut-offs and overage timing | Client | Overage billing stays off in live (`OVERAGE_BILLING`) |
| Q-02 fee pass-through legality and fee payer | Client and their adviser | Card price = list +3% is built (Q-M1); Stripe cannot refuse debit on the card price (known gap) |
| Member sheet with legacy amounts (Q12), Q11 price/count pairs | Client | Cannot import real members |
| Which Stripe e-mails a connected account allows the platform to turn off | Developer (inspect dashboard) | Possible e-mail to members |
| 9th Swift sensor (Q-E1) and Swift data older than months | Client / Swift | 8 units stay Offline; see the sensors note in STATUS |
