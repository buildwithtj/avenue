# Staff switches contract (1 Dec 2026)

Developer's requirement (30 Nov, late): every capability is turned on or off by staff with a button; once a switch is on the feature works with no code change. All switches are Yes/No columns on the `AvenueFacilities` row `flavors-hyattsville` (shared list: additive columns only). Staff change them on the staff app's Settings screen (owner/staff with Manage members). The staging server reads the row through the read-only bridge flow "Avenue - Host facilities" (cached 60 s); flows read the row directly; the member portal reads it with the facility.

| Column | Default | When ON | When OFF | Read by |
|---|---|---|---|---|
| `PaymentsRequired` (exists) | No | A new member must complete Stripe checkout before onboarding | Join skips payment | server, portal |
| `StripeBillingOn` (exists) | No | Plans, invoices, checkout and payment actions run through Stripe | Portal shows plans and hours only; server creates nothing in Stripe | server, portal, staff app |
| `TestToolsOn` (exists) | Yes on staging | Staff see "Reset member (testing)" | Hidden | staff app, reset flow |
| `MemberEmailsOn` | **Yes** (today's behaviour) | Flows e-mail members: booking decision, 3-2-1 h reminders, missed check-in nudge, notice "sign in to view" | Those flows do everything else but send no member e-mail | flows |
| `RenewalRemindersOn` | No (**Yes since 2 Dec 2026**, developer) | The daily document renewal reminder flow e-mails a member when a document is 30, 15 and 10 days from expiry (one e-mail per stage, most urgent due stage only), and once if it is already expired and was never reminded; renewed (superseded) documents get nothing; seed/`gaptest-` rows are skipped (also needs `MemberEmailsOn`) | The flow runs and sends nothing | flow |
| `StripeEmailsOn` | No | Stripe sends its own invoice/receipt e-mails to members (replaces env `SEND_EMAILS`) | Stripe sends no customer e-mail | server |
| `DiscountCouponOn` | Yes | The server attaches the configured 100% coupon (`STRIPE_COUPON_ID`) to everything chargeable: nothing is charged | No coupon: members are charged the plan price | server, portal (shows "$0 with discount") |
| `OverageBillingOn` | No | Extra hours are billed on the monthly invoice (replaces env `OVERAGE_BILLING`) | Extra hours are recorded, not billed | server |
| `SensorsOn` | Yes | The server polls Swift Sensors and writes readings | No polling | server |

Rules
- A missing column or an unreadable row: `MemberEmailsOn` counts as ON (unchanged behaviour for the live portal's members); every other new switch counts as OFF, except the existing fail-closed money rule on the server (unreadable = create nothing in Stripe).
- Not switchable by a button: Stripe test vs live mode (decided by the keys the developer places and the live approval flag), the staff alert address (`StaffAlertEmail` text field on the same row: empty = no staff alert mail), and which checklist questions and document types are active (rows staff activate in Data admin).
- Turning a risky switch ON asks for confirmation in the staff app: `PaymentsRequired`, `StripeBillingOn`, `RenewalRemindersOn`, `StripeEmailsOn`, `OverageBillingOn`; turning `DiscountCouponOn` or `MemberEmailsOn` OFF/ON asks too (OFF for the coupon means real charges).

## Self-service setup (developer, 1 Dec 2026): the facility connects its own Stripe and sets its own e-mail addresses
Requirement: with Stripe billing switched on, the facility (Flavors) enters its own Stripe details from the admin side and can then receive payments; no developer step, no code change. The same for e-mail: staff enter their own addresses.

### Stripe account of the facility (Stripe Connect onboarding hosted by Stripe; nobody types bank details into Avenue)
- New columns on the `AvenueFacilities` row (display only, written by the host-request flow from the server's answer; not secrets): `StripeAccountId` (text), `StripeDetailsSubmitted` (Yes/No), `StripeChargesEnabled` (Yes/No), `StripePayoutsEnabled` (Yes/No), `StripeStatusAt` (date and time), `StripeStatusNote` (text: what Stripe still needs, in plain words).
- Staff-only host requests (list `AvenueHostRequests`, author must be staff/owner, as for the existing staff kinds):
  - `ConnectStatus`: the server returns the facility's Stripe status. Outcome text starts `Stripe: ready` / `Stripe: details needed` / `Stripe: not connected` / `Refused: …`, and the answer carries the fields above.
  - `AccountLink` (exists): when the facility has no connected account the server CREATES one (same platform, same mode as the server's key), remembers it, and returns Stripe's onboarding link in `Link`; when an account exists it returns a link to finish or update the details. Outcome `Stripe setup link ready`.
- The server keeps the facility's account id in its own store (SQLite) and uses it for every charge; env `STRIPE_ACCOUNT` stays only as the fallback for a facility that was configured before. The account created here is automatically allowed (no `ALLOWED_ACCOUNTS` edit needed).
- A member checkout, invoice or subscription is created only when the account can take charges. Otherwise the join/checkout answer is `Refused: online payments are not set up yet. Flavors has been told.` and nothing is created.
- Webhook `account.updated` refreshes the stored status; the staff screen shows it after its next `ConnectStatus`.
- Staff app: Settings > Payments shows a "Stripe account" block: status in words, what is still needed, one button ("Set up Stripe" / "Continue Stripe setup" / "Update Stripe details") that sends `AccountLink` and opens the returned link, and "Refresh status". Shown only while `StripeBillingOn` is ON.

### E-mail addresses staff set themselves (text fields on the same row, Settings > E-mail)
- `StaffAlertEmail` (exists): where staff alerts go; empty = no staff alert mail.
- `ReplyToEmail` (new): reply-to address on every e-mail to members; empty = none (replies go to the sending mailbox).
- `FromName` (new): display name used in the subject prefix / signature of member e-mails ("Flavors Culinary Hub" by default).
- The sending mailbox itself is the automations@ connection of the flows and cannot be changed by a field.

### Not self-service (need the developer once)
Stripe platform keys and the live approval flag on the server; the Swift Sensors credentials on the server; the real domain.
