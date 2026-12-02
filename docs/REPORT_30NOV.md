# Build report, 30 Nov 2026 (staging only)

Nothing in this round touched the client's live member portal (2.19.0.0) or live staff app (05e28a9d), and no e-mail step was added. Flows and lists are shared with live; every change there is additive and an old-format check-in and document were re-tested unchanged.

## Deployed to staging
| Part | State | Checked by |
|---|---|---|
| Member portal 1.17.0.0 | On the staging page (bundle 514e811a) | TDDAdmin, desktop and phone width |
| Staff app "Avenue Staff Console (Staging)" | Published 30 Nov 15:51, App checker 0 errors | TDDAdmin, Studio preview |
| Flows | Check-in v2, event checklists, HACCP/new documents, host facilities bridge, member reset: saved and On | automations@, gaptest rows (all removed) |

## Tested and working
- Check-in v2 from the staging portal screen: 70 items sent as TDDAdmin on booking `gaptest-ck29-2`; flow wrote `AvenueCheckIns` 42 (AllPassed true, CriticalFail false) and echoed "Recorded" in about 30 s.
- Flow tests by direct rows: old Entry unchanged; v2 critical "No" sets CriticalFail; event arrival/departure recorded for the member's own approved case and refused otherwise; HACCP text stored with parsed fields; old document type unchanged.
- Staff switches: PaymentsRequired, StripeBillingOn, TestToolsOn toggle and read back (left No / No / Yes).
- Member reset: requested from the staff tab for a gaptest member; flow recycled the member's rows (restorable) and showed the outcome. Flow refused an owner as target.
- Staff layout: 29 of 30 screens on the responsive layout.

## Not done or not verified
- Staff app: Screen24 Data admin is still on the fixed layout (hand-added form fields would be lost on repaste). The six module screens were not tested with a new row each; document upload on behalf and the per-plan toggles are untested. Screen23's Attachments field must be re-added by hand after any repaste.
- Reset: every row written from the staff app is authored by the shared automations@ connection, so the flow's "requester is staff" check always passes; the tab's visibility and TestToolsOn are the only gate. The tab did not refuse the signed-in user's own e-mail. Keep TestToolsOn off outside testing.
- Portal on screen: Join without payment, the reset landing on Join, event checklists, HACCP form and new document types were not submitted from the screen (flow side tested by direct rows). No PDF upload tested.
- Host facilities bridge flow: never called by the server.
- Open question logged: Q-R3 (does only a critical "No" fail a check-in? Today any "No" fails).

## Scope modules (30 Oct document)
| # | Module | Staging | Blocked on |
|---|---|---|---|
| 1 | Bookings | Complete | - |
| 2 | Check-in/out and alerts | Complete with the client's checklist | Client's OK to switch the real questions on for live |
| 3 | Compliance documents | Upload, status, new types, HACCP | Renewal reminder flow e-mails members: not saved (no-mail rule) |
| 4 | Payments | Switches, billing-off view, server code ready | Server deploy, Stripe live key/domain/identity document (developer) |
| 5 | Sensors | Built and polling | Swift gateways offline since June; 9th sensor (client) |
| 6 | Communication | Complete | Staff alert address (client) |
| 7 | Onboarding | Join with or without payment; staff onboarding screen | Member sheet with e-mails; server deploy for the no-payment join |
| 8 | Reporting | Staff Reports screen | Power BI: measure definitions (Q-16) and licence |
| 9 | Operator admin | Complete (Data admin layout pending) | - |

## Test rows left on the site (remove by id)
AvenueBookingRequests 116; AvenueBookings 107 (`gaptest-ck29-2`) and the declined row 106; AvenueCheckInSubmissions 45; AvenueCheckIns 42.

## Addendum, 30 Nov evening: member reset bug
- The developer's reset of the TDDAdmin member left the member-authored intake rows in place, so the portal showed "Your membership is not active" instead of Join. Cause: the flow looked the member's site user up by a lowercased e-mail and the lookup is case-sensitive; it then searched the intake lists with no author and still wrote "Done". The same bug weakened the staff/owner refusal for a lowercase address.
- Fixed and saved (automations@): lookup by login name or e-mail as typed; Status `Incomplete` with a warning when no site user is found. Tested: owner refused in mixed case; a member with no site user ends Incomplete. NOT tested: a real recycle of member-authored intake rows (no safe user to run it on); the next reset of a member with requests is the first real test.
- TDDAdmin's 18 leftover intake rows were recycled by hand, by id. In error, 18 intake rows authored by automations@ were also recycled (booking requests 93, 94, 100, 101; document submission 3; check-in submissions 7-11, 31-33; support messages 15, 16, 24, 25; notice read 9); the developer chose to leave them in the recycle bin.
- Join screen after reset: not confirmed on screen.
