> Superseded: the round was resumed and finished on 30 Nov. Current state: [REPORT_30NOV.md](REPORT_30NOV.md).

# Paused build round: state at the stop (30 Nov 2026)

The developer stopped the round and will resume at about 4 pm. Contract for all agents: [CONTRACT_30NOV.md](CONTRACT_30NOV.md).

## Deployed
- Staging member portal: **1.17.0.0** deployed as TDDAdmin (bundle `avenue-portal-web-part_514e811aabdd30a7df34.js`). Main pages seen at desktop width and Documents at phone width; Join without payment and the reset path not yet checked on screen.
- Staging staff app: unchanged since 27 Nov. No new screen pasted.
- Client live portal (2.19.0.0) and live staff app: untouched. No e-mail sent.

## Done and in place
- SharePoint (shared site, additions only): 3 switch columns on `AvenueFacilities` (PaymentsRequired No, StripeBillingOn No, TestToolsOn Yes), 5 staff lists with staff-only permissions, new Kind and DocType choices, 141 staff checklist items (active), 154 member/event questions and 8 document types (inactive). Details and rollback: [PROVISION_30NOV.md](PROVISION_30NOV.md).
- Member portal code (502 tests): switches, no-payment join, billing-off view, reset lands on Join, join outcome handling, glass pass (1.17 blocks), driver's-licence DocType names fixed.
- Server code (135 tests): switches read from SharePoint as the authority, no-payment join, billing-off, test-mode Stripe reset, health fields. Not deployed to the server.

## Stopped mid-way
- Flows agent: NOTHING saved in any live flow (check-in flow verified On, last modified 13 Nov; the unsaved designer tab was discarded). Notes: `flows/R3_HANDOFF.md`, rollback copy `flows/r3-before/`. Not started: document flow (C), switch bridge flow (D). Open decisions: does any "No" fail a v2 check-in or only a critical "No"; verify event checklists against `AvenueEventCases`. Finding: `AvenueMembers` has no row for automations@ (only tddadmin@ is a member), so tests must create `gaptest-` booking/event rows directly or use TDDAdmin.
- Staff app agent: responsive engine (`responsive.py`) applied to all 30 generated screens, `check.py` passes, checked offline only (never in Studio). NOT started: Settings switches, Reset member tab (flag `RESET_MEMBER_ON = False`), check.py rule, doc update. Notes: `apps/staff-powerapps/HANDOFF_30NOV.md`. Open decision: Power Apps `Remove` deletes permanently (no recycle bin); a recycle-based reset needs a flow or the browser script.

## To resume
1. Member portal 1.17.0.0 is on staging (done). Still to check on screen: Join without payment, reset path, Schedule, Check in, a real phone.
2. Staff agent: switches, reset tab, check rule, docs; then paste into the STAGING app one screen first (order in its handoff), set the three Display settings by hand, test on phone and desktop, publish.
3. Flows agent: A (check-in v2), B (event checklists), C (documents/HACCP), D (switch bridge), with tests.
4. End-to-end tests, summary report (.md), commit.
Test rows still on the site from 29 Nov: AvenueBookingRequests 116, AvenueBookings 107, and the declined AvenueBookings row for `gaptest-ck29-1`.
