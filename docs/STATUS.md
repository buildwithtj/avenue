# Status

## 24 Dec 2026: staging 1.17.84.0 deployed for the developer's inspection; live portal stays 2.44.0.0
- Samia's member portal comments are built, and the live lists and six flows they need are changed (shared by staging and live; see CHANGELOG 24 Dec). Private Event, Edit Reservation, Cook Station and Employee Check-In were sent end to end as TDDAdmin; test rows removed. Committed to `staging` on GitHub 24 Dec (developer's word).
- Not tested with a real send: an employee "No" answer, the lead Check-In with "None on duty", the four new alert e-mails, the calendar with a second member.
- Known gaps: the payment server's event invoice with the $250 cleaning is built, not deployed, and does not yet add extra hours or quoted items; the portal's Storage page has no I Agree step; the failed-checklist e-mail (9e35967f) ignores the member e-mail switch.
- Flavors must give: the trash room code (typed by staff in `AvenueFacilityPrivate`), a staff alert address (`StaffAlertEmail` and `ReplyToEmail` are empty, so staff alerts reach nobody), a mixer photo.
- Questions for Samia: Q-A mixer and fryer counts; Q-B check-in link by e-mail or paid text; Q-C whether a private event uses monthly hours.
- Next: developer inspects staging; then before/after pictures beside each comment; then the staff app in React (client approved, per the developer).

## 22 Dec 2026 (evening): live 2.44.0.0, staging 1.17.82.0, live staff app Version 54
- Full flow test on the real site, in flow order; client canvas `docs/evidence/handover-22dec/Avenue-screens-canvas.html` (one row per job, member and staff screens together; replaces the PDF beside it, some of whose captions are one step off). Member TDDAdmin (live page), staff automations@ (staff staging copy). Stripe test mode. Committed 23 Dec 2026 (screenshots and canvas stay on this Mac: 55 MB, public repository).
- Client review of the screens: https://avenue-screens-review.vercel.app (comments, no login).
- **Live staff app (05e28a9d) = staging: Version 54 published 22 Dec** (package import, developer's word). Seen live as automations@: Dashboard, More, Applicants (12 of 12, pipeline Active 1), Food Compliance, Reports, Requests. Rollback: Versions > Version 53 > Publish this version.
- Before real billing: turn off `DiscountCouponOn` (every invoice is $0.00). StaffAlertEmail and ReplyToEmail are empty.
- Test records of this run (member "Handover Test Kitchen") are still on the site; clear them before handover, on the developer's word.
- Staff screens regenerated without reference codes but not pasted: events, notices, payments, permissions, sensors, settings, setup, storage, support. Member Admin: the Add Member button is cut off at the bottom of its card.
- Sensor names, types and ranges corrected live 22 Dec in `AvenueSensors` (client to confirm lower limits and A00JN6; A00L4N and A00JP7 offline since June, Q-12). Open: Make a Reservation does not warn about an expired document or overdue payment before sending (the flow declines it); a storage decline reason is not shown to the member. Not tested: change of plan, the in-kitchen countdown, a critical No at Check-Out, Settings tabs other than Payments.

## 22 Dec 2026: live 2.41.0.0, staging 1.17.79.0 deployed
- White-on-white text fixed (Guests label, inline error line); contrast audit of all 13 pages at 3 widths found nothing else. 958 tests, 0 failed. Not committed. Open: client answers (Q-05, Q-UI2, Terms and Privacy text, temperature page); extra Stripe test subscriptions (invoices 115, 188) await the developer's OK.

## 16 Dec 2026: live 2.38.0.0, staging 1.17.76.0 deployed (not looked at on the pages)
- Calendar company names, Home overage cost, draggable time bar (see CHANGELOG 16 Dec). Tests 82 suites, 0 failed. Pages not opened (site sign-in needs the developer's passkey): look at Make a Reservation, Calendar and Home at desktop and phone. Still pending: 17 staff screens paste, live flow edits, e-mail templates, client questions (docs/handover/client-questions-2026-12-14.md).

## 14 Dec 2026: live staff app = staging
- Live 'Avenue Staff Console' (05e28a9d) now runs the staging app's contents (package import, Version 53 published, developer's word). Rollback: Version 52. Still not pasted in either app: the 17 regenerated screens (`gen.py`), on the developer's word.

## 10 Dec 2026: staging build 1.17.75.0 built (NOT deployed, nothing committed); live config stays 2.36.0.0
- Built locally from source only: `node scripts/build-staging.mjs` (runs `npm run build`): 82 suites, 943 tests, 0 failed. `sharepoint/solution/member-spfx-staging.sppkg` = 1.17.75.0; `config/package-solution.json` restored to 2.36.0.0; the live `member-spfx.sppkg` (built for the 2.36.0.0 deploy) is byte-identical to before (sha1 84e091af...). Not uploaded, not deployed, not looked at in a browser.
- Fixes from the 9 Dec recordings of staging 1.17.74.0: Make a Reservation no longer warns "You already have a reservation at this time" about the request just sent while Reservation Sent is open (a different overlapping own reservation still warns); My Reservations shows the skeleton (no "Nothing reserved", 0, 0 h) until its first read ends and only the error line on failure; same rule applied to Calendar (no "Reserved" flash before the member's own ids), Billing (no "Not set yet." before the membership; Charges This Month has its own skeleton and error line), Documents (waits for the membership), Messages (no "No messages yet" on a failed read), Home This Week (error line instead of seven Available days), Events, Storage, My Team (skeletons), Check-In (skeleton until the reservation is picked).
- Check-In lines (developer, 10 Dec) through one rule, `checkWaitText` in `checklist.ts`; disabled Start Chat and the fallback checklist Send now say why (existing wording).
- Still blocked (not built): live Stripe (STR-06), server (Q-01), Stripe fees/refunds (Q-02, Q-08), overage cut-off (Q-06), recurring reservations (Q-P8), Pending on the Calendar and first-come notice (Q-P9, Q-AU1), other companies' names (Q-P10), storage add-on billing (Q-P11 to Q-P13), alert channel and trash-room code (Q-P14), former member restart (Q-R4), support route (Q-13), staff-written e-mail (Q-EM1), 2027 prices and onboarding fees (Q-D1, Q-D4, Q-D5, Q-D7), card fee scope (Q-M1), first payment (Q-M5).
- Next: developer's word to deploy staging 1.17.75.0 and look at it at desktop, tablet and phone; then commit the uncommitted files on `staging`.

## 9 Dec 2026: live 2.35.0.0, staging 1.17.74.0 deployed (nothing committed)
- Staging 1.17.70.0 DEPLOYED 9 Dec (developer's word; Tech DoubleKlick via the catalog API; AppCatalogVersion 1.17.70.0, CurrentVersionDeployed true; page serves avenue-portal-web-part_f846330c6835373b7f94.js): Option A "Flat Rows" Home in the 6 Dec colours, radius 12 on every card and photo, potadot-style motion on every page (`siteMotion.tsx`). 926 tests pass. Seen on staging: Home at desktop (hero from the top, clear of the sidebar, Upcoming 7+5, This Week, columns, rail) and phone 367; iframes at 1280 and 820: no error, no horizontal scroll, no block left hidden after scrolling. Checklist Notes field fixed in 1.17.71.0 (was full width on the page): 480 x 36 measured inside the module view. Not checked: other pages one by one, a real phone, Safari.
- Live 2.35.0.0 deployed (developer's word; same code as staging 1.17.68.0): client requirements restored after the fix-all (Calendar month lines, hero View My Reservations, Home "Finish setting up"), phone Home top line fixed. Rollback: previous catalog version (2.34.0.0), then Deploy.
- Staging 1.17.69.0 deployed: compact checklist Notes and Storage/Events fields, desktop hero and footer clear of the floating sidebar, Upcoming card keeps its own height. Checked at 1280 only (iframe). Not on live.
- Not checked: 1.17.69.0 at 820 and 390, a real phone, Safari; the liquid countdown and Reservation Sent animation with a real running reservation.
- Approved 9 Dec (Option A, built in 1.17.70.0): Home below the hero, four options (A Flat Rows, B Two Columns, C Summary First, D Section Rhythm and Soft Cards, motion after potadot.com.my): `docs/proposals/member-ui-next/v6/home-structured.html`, option A chosen.
- Staff console Option A refined (10 Dec 2026): all 33 screens generated and checked, not pasted; paste list `apps/staff-powerapps/PASTE_LIST_OPTION_A.md`.
- Next: developer's word on live 2.36.0.0 (= staging 1.17.69.0); commit the ~190 uncommitted files on `staging`; open items from 8 Dec below (live flow edits, staff screen paste after sign-in, e-mail template paste).

## 8 Dec 2026: one reservation at a time, first come first served, step indicator removed, logic audit (built locally, NOT deployed, not committed)
- Portal (source only; `npm run build` 844 tests, 0 failed; no version bump, no staging build): [PROPOSED] a member cannot pick or send a time that overlaps their own Pending or Approved reservation (`bookingFlow.ownOverlap`; a line names it, Continue and Confirm stay disabled). Numbered step indicator removed from Make a Reservation (developer). Audit fixes with tests: staff-made "Cancelled (hours kept)" no longer shows as Waiting; Billing extra-hour lines add up to the total; a refused Check-Out keeps the cleanup alert; a rejected renewal no longer hides an expired document on Home; Events date hint counts only that day; Join stops waiting when status reads keep failing. Not looked at in a browser.
- Data boundary: the same refusal specified for the booking request flow, plus six audit corrections, in `flows/expressions.md` (spec only, nothing live changed). Staff console (`gen.py`, `check.py` OK, not pasted): queue oldest request first with "Requested first / Requested after" marker, optional overlap decline note, extra-time list only for Approved reservations, departure wording. Cores: webhook fails closed without a clock, usage groups member ids by case and ignores float residue, sensor keys normalise timestamps. Schema: `ConnectStatus`, `ResetMemberStripe`, `CriticalFail` added to match the live lists.
- Next: developer review; live flow edits as automations@ (refusal rule and audit items 1-6); paste Requests (Screen1) and Approved (Screen2); then a staging build on the developer's word. Open: Q-AU1 (others' pending requests not readable by members, with Q-P9), Q-AU2, Q-AU3.

## 8 Dec 2026: e-mail template rollout prepared locally (nothing pasted, nothing sent)
One approved template for all 21 mails (developer, 8 Dec). Paste-ready Compose bodies with flow expressions: `flows/email-template/flows/01..21-*.txt` (generated by `flows/email-template/build.py`; header is a text wordmark until the logo has a public https host, Q-EM2). Next: a browser session as automations@ resolves the `<<CHECK: ...>>` send-action names in Code view, pastes each Compose and Body (before-copies first; flows that e-mail members need the developer's OK to save) and checks run history. Staff-written e-mail built locally only: list `AvenueStaffMessages` (schema), Send E-mail under Notices (staff `gen.py`, not pasted), flow spec in `flows/expressions.md` (not built); switching it on waits for the client (Q-EM1, COM-02).

## 8 Dec 2026: staff admin CRUD built, paste BLOCKED on sign-in
Generated and checked (`check.py` OK): `checklist.pa.yaml` (Screen7), `crud1/2/3.pa.yaml` (new Screen31/32/33), `more.pa.yaml` (Screen12). Audit: `apps/staff-powerapps/CRUD_AUDIT.md`. NOT pasted or published: make.powerapps.com showed refresh_token_expired and the Avenue Automations sign-in asks for a password, which the agent does not enter. Needs the user to sign in (Browser 2 / deviceId bb5d855e), then follow `apps/staff-powerapps/PASTE_LIST_CRUD.md`. No Preview tests (gaptest) run yet; formulas unverified in Studio.

## 8 Dec 2026: Check-In and Check-Out text moved into AvenueChecklistQuestions (built, not deployed, rows NOT loaded)
- 8 Dec 2026: LIVE 2.34.0.0 deployed (same as staging 1.17.48.0); new bundle confirmed on Member-portal.aspx.
- 8 Dec 2026: Staging 1.17.48.0 deployed: Title Case finished across the member portal (794/794; all 13 pages swept on staging). Live 2.33.0.0 does not have it yet. Staff console Title Case screens still not pasted (Power Apps sign-in).
- 8 Dec 2026: LIVE 2.33.0.0 deployed (label 161.0; rollback label 160.0). Staging 1.17.45.0 deployed: Home Compliance/Plan/Community made to stand out (status icons, hour figures, date leaves) and 8px gap between segmented options; 793/793 tests. Uploading over a package does not unpack it: each app also needed Files > Deploy (trust dialog) before the new bundle was served; done for both. Seen read-only on Member-portal-staging.aspx (bundle avenue-portal-web-part_79230babc741f9fa034b.js) at 1470, 834 and 390 (iframes): Home sections, segment gap on My Reservations, no horizontal scroll. Not checked: live page after deploy, a real phone, Safari.
- Staging 1.17.43.0 DEPLOYED 8 Dec 2026 (tests 793/793; uploaded over member-spfx-staging.sppkg only; live untouched at 2.32.0.0). Contains: list-driven checklist text, restored DateArc and ClockPicker, simpler reservation journey, Home option B, UI fixes. Seen read-only (nothing submitted) on Member-portal-staging.aspx: bundle avenue-portal-web-part_807895c91ffddef54b69.js, no error banner; Home, Make a Reservation, date row, phone date wheel and Start clock at 1470, 834 and 390 (screenshots in the session scratchpad `pickers/`). Not checked: a real phone, Safari, steps 2 and 3 as separate screens (Continue goes from step 1 straight to the Summary). Lesson: build:staging now cleans dist/release and refuses while `npm start` runs (stale live manifest made the first zip invalid).
- Staging 1.17.43.0 built (771/771). Next: staff agent loads `schema/checklist-checkin.seed.json` and `schema/checklist-text.seed.json` into the live list (Active = Yes; ids by QuestionKey), then the staff editor needs a helper that writes the encoding (`docs/DATA_AND_ACCESS.md` section 5). Until rows exist the bundled text is used, so nothing changes. Open: the last-person section (3G) behaviour and the answer-column heading rule stay in code. Not looked at on the staging page.

## 7 Dec 2026 (night, later): gap fix DEPLOYED: live 2.32.0.0 (label 160.0) and staging 1.17.42.0 (label 147.0), developer's word
- Root cause of the 12px gap: the "Checklist already sent" wrapper in `CheckInView.tsx` was a plain block, so the sent line and Checked-In Team had no spacing; it now uses the shared `.ciFlow` (gap 24px), pinned in `styleRules.test.ts`. 758/758 tests. Uploaded and deployed as before (catalog web), both CurrentVersionDeployed true; live solution id 6a7c7ab4-da56-4cca-b6eb-8f52994dbe6f. Rollback live: label 158.0 (2.31.0.0).
- Seen read-only on both pages at 834 and in a 390 iframe: gap measures 24px, new bundles load (staging 76d9a86a..., live aac367d3...), no horizontal scroll. Not checked: 1470, a real phone, Safari.

## 7 Dec 2026 (night): Check-In/Check-Out redesign DEPLOYED: live 2.31.0.0 (file label 158.0) and staging 1.17.41.0 (label 145.0), TDDAdmin, developer's word
- 757/757 tests. Uploaded through the library Upload page (each over its own file), deployed tenant-wide with skipFeatureDeployment from the catalog web (`/sites/appcatalog/_api/web/tenantappcatalog/AvailableApps(id)/Deploy`; from /sites/Avenue it is refused "only in the context of an app catalog web"). Catalog: 2.31.0.0 and 1.17.41.0, both CurrentVersionDeployed true. Live solution id 6a7c7ab4-da56-4cca-b6eb-8f52994dbe6f. Rollback live: previous file label 156.0 (2.30.0.0), then Deploy.
- Seen read-only (nothing submitted), staging bundle 432fcbbc..., live bundle 00439f19...: at 834 (the browser window) and a 390 iframe: no horizontal scroll; staging Check-In landing (flat reservation block, gap above the segmented control, one "Check-In sent at 11:01 PM Recorded" line, team rows with View Response, latest 3 sent with Show all (4)); Check-Out opens by default after the Entry; Title Case headings; My Reservations head pill and Reservation Details footer show Check-Out. Live: bundle loads, Reservation Details shows Check-Out at 834, Check-Out headings Title Case at 390.
- Not checked: 1470 (the window is 834 wide), the live landing view screenshots, the Check-In flow and Wellness faces on the real pages (the Entry is already sent; submitting was out of scope), a real phone, Safari.
- Possible overlaps #33, #37, #35, #17, #53, #7, #8 left as is for the developer.

## 7 Dec 2026 (live): LIVE member portal 2.30.0.0 and staging 1.17.40.0 DEPLOYED (TDDAdmin, developer's word); live catalog file label 156.0
- Same code on both (`npm run build` and `build:staging` 735/735 tests). Uploaded through the library's Upload page (live over member-spfx.sppkg only, staging over member-spfx-staging.sppkg only; staging label 143.0), deployed tenant-wide (skipFeatureDeployment), catalog 2.30.0.0 and 1.17.40.0, both CurrentVersionDeployed true. Rollback live: restore the previous catalog file version by label (2.29.0.0 was label 154.0; label 155.0 not identified) and Deploy again.
- In it: reservation alerts as portal notices (P2-172), support category stored as 'Reservation', phone fix (button labels `white-space: nowrap`; My Reservations controls stack below 600px; date tiles 64 x 72 so the time is not clipped).
- Seen (read-only, nothing submitted): staging bundle avenue-portal-web-part_992fcccfdc85320cec6f.js, live bundle avenue-portal-web-part_28266d796171d43bdb9f.js (both contain the alert wording, no keypad text). Live in iframes of 390 and 820: Home, bell, Notices, Reservations, My Reservations render, no "Something went wrong", no horizontal scroll. My Reservations at 390 (staging and live): Check-In full width, 44px high, on its own row under the segmented control; at 820 it sits beside the control on one line. No alert card seen (no reservation in a window).
- Not checked: Messages (not opened), date-tile times clipped or not (the account has no reservations, so no tile shows a time; tile box is 64 x 72), alert cards and their buttons, a real phone, Safari, the browser window itself at 820/390.

## 7 Dec 2026 (live): portal 2.30.0.0 built, NOT uploaded; live stays 2.29.0.0
- `config/package-solution.json` bumped to 2.30.0.0; `npm run build` 734/734 tests; `member-spfx.sppkg` carries the live solution id (6a7c7ab4...) and version 2.30.0.0 (same code as staging 1.17.39.0).
- The final OK on the App Catalog upload form was refused by the permission check (file chosen, nothing saved). Catalog still holds member-spfx.sppkg label 154.0 / 2.29.0.0. Nothing deployed, live page not opened, staging package not touched by this step.
- To finish: upload `sharepoint/solution/member-spfx.sppkg` over `member-spfx.sppkg`, deploy (skipFeatureDeployment), look at Member-portal.aspx (read-only) at 1470/820/390. Rollback: restore label 154.0.

## 7 Dec 2026 (late): staging 1.17.39.0 deployed (TDDAdmin); live untouched (2.29.0.0)
- `build:staging` 734/734 tests. Uploaded through the library's Upload form (file label 140.0, staging file only), deployed tenant-wide (skipFeatureDeployment), catalog 1.17.39.0, CurrentVersionDeployed true. `/sites/Avenue` lists only the live app as a tile, so there was no per-site update to run.
- In it: reservation alerts as portal notices (P2-172, own reservations only, windows in `avenue/reservationAlerts.ts`); support category stored as 'Reservation'.
- Seen on Member-portal-staging.aspx (bundle avenue-portal-web-part_a1e23473adbaf8645d78.js, contains the alert wording, no keypad text): Home, bell and Notices at 1470, and in same-origin iframes of 820 (size mid) and 390 (size phone): rendered, no "Something went wrong", no horizontal scroll. No alert card seen (no reservation of this account in a window). Console: only Microsoft `sp-pages-assembly` exceptions (one at page load, one after the test wiped the page body), none from the portal bundle.
- Not checked: an alert card on screen (needs a reservation in a window), a real phone or the browser window itself at 820/390 (the window would not resize), Safari, clicking the alert buttons.

## 7 Dec 2026 (flows and lists, 5 Dec mail): P2-102 and the `Reservation` support topic live; P2-176 (private-event refusal wording) now "reserved for a private event": the designers would not keep the edit, so it was changed by a helper flow (`gaptest-helper F1 refusal wording`, now Off, kept for the user to decide), checked in Code view and with a past-time gaptest request; P2-125 needs no permission change; staff Studio staging copy: `checkins` and `approved` pasted, saved and PUBLISHED on 7 Dec at 22:51 (staging copy only; the client's Avenue Staff Console untouched; App checker: Formulas 488 warnings and no errors, Data source 2 unused-source warnings, Accessibility 3793 errors and Performance 100, all of the pre-existing kind), the other 28 Part 2 screens not pasted. Next: decide whether to delete the helper flow, test-send the cleanup e-mail, paste the remaining staff screens, publish again only on the developer's word. The play link gave the account a Request access prompt (not sent); the published screens were checked through Studio Play instead. Details: `flows/expressions.md` "Live edits 7 Dec 2026".

## 7 Dec 2026 (evening): [PROPOSED] design second pass, awaiting the developer's word
- First pass (`docs/proposals/member-ui-next/index.html`) rejected by the developer on 7 Dec: accent-word headings, a whole-kitchen option, invented copy. Their corrections are now rules in `.claude/rules/member-ui.md` ("Not allowed").
- Second pass: `docs/proposals/member-ui-next/v2/index.html` (preview: launch config `design-proposal`). Home and Reservations redrawn on the real content and photos, desktop and phone; Liquid Glass on the control layer only (sidebar, notices and account buttons, phone tab bar, phone summary bar, slider handle while dragged). Nothing built in the portal.
- Needs the developer's decision before any build: top bar removed on desktop, reservation types as one segmented control, phone tab names only on the open tab, Notices opened from the bell on the phone (five tabs), Home card icons beside the heading.
- Not drawn yet: My Reservations, Calendar, Check-In/Check-Out, Membership, Billing, Documents, Notices, Messages. Not checked: a real phone, Safari, inside the SharePoint page, contrast on glass.

## 7 Dec 2026 (later): [PROPOSED] member portal design direction written, awaiting the developer's word. `docs/proposals/member-ui-next/index.html`. Nothing built. It changes the approved Home composition and the type scale in `.claude/rules/member-ui.md`, so both need approval first. Open: the staging check of 1.17.37.0 stopped at desktop width (tablet and phone not looked at); `Reservation.module.scss` holds two uncommitted layout fixes (Requested Time figures, calendar button row).

## 7 Dec 2026 (latest): portal 1.17.39.0 built, NOT deployed
- `build:staging` 734/734 tests, package `member-spfx-staging.sppkg` 1.17.39.0 (built 15:45). Upload to the App Catalog was refused by the permission check, so the catalog still holds the earlier staging file (label 139.0) and the staging page is not on 1.17.39.0. Live untouched (2.29.0.0).
- In it: reservation alerts as portal notices (P2-172, own reservations only, windows in `avenue/reservationAlerts.ts`); support category stored as 'Reservation'.
- Not checked: anything on the staging page (Home, Notices, bell at 1470, 820, 390; console), whether an alert card appears with a real reservation in a window.

## 7 Dec 2026 (earlier): staging 1.17.38.0 deployed (TDDAdmin session; catalog 1.17.38.0, CurrentVersionDeployed true, file label 138.0); live untouched (2.29.0.0)
- Two fixes first: support messages are sent as the stored 'Booking' again (members still see "Reservations"; `supportStored` beside `supportTopic`), and `equipmentChips` no longer says "Whole kitchen" (lists the equipment); new test `noWholeKitchen.test.ts`. `build:staging` 716 tests, 0 failed.
- Seen on Member-portal-staging.aspx (bundle avenue-portal-web-part_7b362c1ee8275734cce6.js, desktop width only): Home, Reservations, My Reservations (Reservation History), Calendar rendered, no "Something went wrong", no "whole kitchen". Tablet and phone NOT checked; nothing submitted.

## 7 Dec 2026: staging 1.17.37.0 deployed; site checklist rows updated; flows still to do
- Staging 1.17.37.0 uploaded and deployed by TDDAdmin (App Catalog, skipFeatureDeployment). Home: Compliance, Plan, Community as cards with icons (4 Dec meeting). Wellness answers are emoji only (faces; list Wellness questions as 👍/👎), inside Check-In.
- Looked at: Home on the staging page at desktop (1470) and phone (500, the smallest the window allows). Tablet NOT checked (the window did not resize). Wellness on staging NOT seen (the test account has no reservation today).
- Schema Part 2: dry run as TDDAdmin printed no changes; read back shows the fields and attachments on AvenueCheckInSubmissions. Already applied.
- AvenueChecklistQuestions: rows 248 (item 74) and 266 (item 92) set to the 5 Dec wording, new row 276 `mc3-q101a` (LIGHTS). 99 mc3 rows active. Old 3 Dec text is in `schema/snapshots/3dec-AvenueChecklistQuestions.json` (rollback).
- Member e-mail wording for F5/F7 approved by the developer (decision log, 7 Dec).
- Flows (as automations@, Browser 2; details and tests in `flows/expressions.md` "Part 2 flows built 7 Dec 2026" and "F5 alert flows built 7 Dec 2026"; before-copies in `flows/p2-before/`):
  - F3 check-in: trigger "created or modified" + `@empty(Outcome)`, Get_attachments, PhotoCount. Tested T1-T4.
  - F1: ReservationType stored, "can reserve for another member" done. NOT done: "is booked for a private event" → "reserved" (designer would not keep the edit; flow on its last good version).
  - F2 ReservationType to calendar, F4 DocNumber: done, tested.
  - F6: waits for the portal release (new Support category row). F7: already applied in Subject/Body of the six e-mails; text inside expressions not inspected.
  - F5 new: "Avenue - Reservation alerts" (8157f810…) and "Avenue - Check-in reminders" (00a7cc63…), On, every 5 min, runs Succeeded. `Test_only` = true (only tech@ can be mailed) and `ReservationAlertsOn` = No (read back). LIVE since 7 Dec 2026 on the developer's word: `Test_only` = `@false` in both flows (Code view checked, saved) and `ReservationAlertsOn` = Yes (read back). Rollback: set ReservationAlertsOn No, or turn N1/N2 Off. Test e-mails were not checked in the inbox. No older "ending soon" flow exists (flow list of 44 checked).
- Still open: staff screens paste; live 2.30.

## 6 Dec 2026 (latest) — client Part 2: Phase A and the portal side of Phase B BUILT, committed (110e8a4) and DEPLOYED TO STAGING as TDDAdmin (catalog 1.17.36.0, CurrentVersionDeployed true; the staging page loads bundle avenue-portal-web-part_80aea84e2476badeddb3.js, Title Case menu, no "booking" on Home). Seen on the page: Home only; the new Reservations, Storage, Check-In/Check-Out screens and widths 1470/768/390 NOT yet looked at. Schema NOT applied and flows NOT changed, so storage sends, photos and the reservation type are not end to end yet. Staging package 1.17.36.0 (`build:staging` 688/688 tests, `build` 688/688; schema check 48 lists / 526 fields, invariants 12/12; staff `check.py` 4687 controls). Live stays 2.29.0.0.
- Done in code: A2 (Requested Time slider, month + dates to 12/31/2027, Requested Equipment, Storage Notice and question), A3 (4 steps, Add-Ons, Reservation Summary), A4 (new storage rates `avenue/storageRates.ts` on Storage, Join, Policies), A7 (Check-In/Check-Out, today only, no countdown, Wellness first, item wording), B2 (ReservationType sent/read; Calendar week shows type; `SHOW_OTHER_COMPANIES = false` pending Q-P10), B3 (check-in/out photos, items 74-79 required), B4 (Permit/Certificate Number at upload, FSM + cert on My Team, Check-In prefill), B7 (Overnight Storage Declaration), B6 (staff generator: Title Case, new fields; list in `apps/staff-powerapps/PASTE_LIST_PART2.md`). A1/A5/A6 were committed earlier (74afc54).
- NOT done, needs the developer's go: (1) apply the schema on the real site (`schema/RECONCILE_PART2_2026-12-06.md`: dry run, then apply as site owner; 14 new fields + attachments on AvenueCheckInSubmissions); the portal falls back when a column is missing but storage sends and photos need it; (2) flows: check-in flow trigger must become "created or modified, Outcome empty" (photos arrive after the item), flows must copy ReservationType (request -> booking -> calendar), DocNumber, PhotoCount; (3) B5 alert e-mails (wording to show first, they e-mail members); (4) paste the staff screens (only after the schema, then refresh sources); (5) the checklist generator and list rows still hold the 3 Dec item wording (the portal rewrites items 4/74/92 and adds LIGHTS at load).
- Not checked: any of this on the staging page at 1470/768/390 (nothing is deployed), the storage rates table at phone width (10 columns, scrolls inside its box), staff row heights.
- Phase C waits for the client: Q-P8..Q-P15, Part 3 (Account) not received.

## 5 Dec 2026 (latest) — LIVE member portal 2.29.0.0 (= staging 1.17.35.0), deployed as TDDAdmin on the developer's word; rollback label 153.0 (= 2.28.0.0). Includes client Portal Feedback #1 (reservation wording, Flavors logo top / Avenue footer, approved Home, Open calendar Month/Week, four reservation types, inactive-member screen), account panel Next payment = Billing estimate, Stripe "Open payment page" link (fixes the blocked popup; checked on staging). PR #7 and #8 merged, tag live-2.29.0.0, live tree == main. Not checked on live: phone width, Billing, Open calendar. Still open: staff app (Data admin paste, memberadmin Attachments field, 10 nav-only screens, publish), flow e-mail "booking" wording (needs OK), plan change is a message to Flavors only (Q-R2/Q-06).

## 4 Dec 2026 — staging member portal 1.17.29.0 DEPLOYED (TDDAdmin; catalog 1.17.29.0, CurrentVersionDeployed true; bundle avenue-portal-web-part_5bacb07607a7a5fa8ec7.js seen loading on Member-portal-staging.aspx: one Make a Reservation, no "booking", no Kitchen right now). Commit fa90c18 on `staging`. LIVE unchanged (2.28.0.0). Fixes from the staging audit: tablet nav (More button, faded scrolling links, Check in reachable), phone Book date strip = desktop strip, one Make a Reservation on Home, Open calendar / This week / Reservations share `cookingLoad` (Free / Some equipment busy / Busy), hero buttons side by side on phone, shorter phone hero overlay (worst-pixel contrast 4.77:1 or better at 390, measured by an agent), loading splash shows Avenue's branding. 623 tests. Open: "Booking" wording inside two staff notices (list data), plain-text "Avenue" in Membership/Policies copy (developer to decide), real phone not checked. Staff app paste (20 screens) and flow wording still to do; the developer will sign in as automations@ in the built-in browser.

## 4 Dec 2026 — staging member portal 1.17.28.0 DEPLOYED (TDDAdmin; catalog 1.17.28.0, CurrentVersionDeployed true; bundle avenue-portal-web-part_1d524b782a96621f4377.js seen loading on Member-portal-staging.aspx, no hero paragraph, no "booking" in the page text). Commits ca10e13 (1.17.27.0) and c82c91e (1.17.28.0) pushed to `staging`. LIVE portal unchanged (2.28.0.0). 1.17.27.0 = client Portal Feedback #1 Home/Open calendar/Reservations, lighter hero (contrast 4.5:1+ at 1470/768/390), Flavors logo everywhere incl. loading splash, Avenue only in the footer; 1.17.28.0 removes the hero paragraph on the developer's word. 616 tests. Staff app: nav/actions "booking" lines fixed locally, 20 screens NOT yet pasted (needs the automations@ window); flow e-mail wording drafted in `.private/FLOW_EMAIL_WORDING_2026-12-04.md`, awaiting the developer's OK. Not checked: real phone/tablet, Home with data.

## 3 Dec 2026 (client feedback) — member portal staging 1.17.25.0 built on `staging`, NOT deployed: client "Portal Feedback #1" (logo in sidebar, Home in the client's wording with Upcoming Reservations and Open calendar, Book renamed Reservations with four types and no whole kitchen, equipment-clash warning with Request assistance). 595 tests pass in both builds. Seen at 343/768/1440 px with the local bundle; clash panel and Client Tasting not seen. Open: Q-P1..Q-P7. Next: deploy to staging on the developer's word. Note: references/client-2026-12-03/FEEDBACK_PORTAL_1.md.

## 3 Dec 2026 (live) — LIVE member portal is 2.28.0.0 (= staging 1.17.24.0: checklist tables, onboarding fees, storage rates), deployed as TDDAdmin on the developer's word; App Catalog label 151.0, rollback label 150.0 (= 2.27.0.0). Seen on the live page at 1470/768/390 px (Leaving, Membership); Arriving and Join not seen. PR #5 (`release/2026-12-03` -> `live`) and PR #6 (`live` -> `main`) merged, tag `live-2.28.0.0`; `live` == `main` == 466a286. See CHANGELOG.

## 3 Dec 2026 — Power BI KPI rework v14 applied and pushed
Model "Avenue Booking Data" re-applied from `powerbi/avenue.model.tmdl` as developer@ and refreshed; DAX checks match SharePoint (bookings 9 by status, hours and per day, ledger, MRR $800, 2 active members, plans, invoices, check-ins, documents; table in `powerbi/KPI_SPEC.md`). Report v14 pushed by the coordinator and checked on screen as developer@ (desktop every page; phone canvas, not saved); v14.1 fixes layout nits found there. Not matched: AvenueApplicants (developer@ cannot read the list: 0 vs 2) and time-to-decide (minute precision). Open: Q-R1..Q-R3, refresh account read on Applicants/Event/Storage lists. Not shared; refresh schedule unchanged.

## 3 Dec 2026 — client documents of 3 Dec applied to the member side: checklists in the document's exact words and table layout (Entry 67 / Exit 31 active, Ids 178-275; old 24-128 off), Custom Emerging-15 plan row (Id 21), onboarding fees and storage rates shown on Join and Membership (not charged). Staging 1.17.24.0 deployed as TDDAdmin and seen loading by itself (592 tests); Arriving and Join not seen on screen (see CHANGELOG). The LIVE page 2.27 reads the same checklist rows now (document wording; it still asks 3G of everyone). Open: Q-D1..Q-D11 (2027 prices, $500 admin fee charging, HACCP fee, EIN letter, storage readings, seven checklist items not asked). Note: references/client-2026-12-03/NOTES.md.

## 2 Dec 2026 (release) — `live` and `main` now hold product files only (PR #3, #4; both at d1ae3b0). Release model: staging → test → `scripts/release-live.sh` → PR into live → deploy live → tag → PR live → main (docs/DEPLOYMENT_AND_OPERATIONS.md). Live portal unchanged (2.27.0.0).

## 2 Dec 2026 (late) — member portal completion pass: staging 1.17.21.0 deployed and seen on screen (CHK-06 Extend from the Leaving checklist; Arriving no longer asks "HACCP plan required?", client 2 Dec). Next client input: FSM dropdown and certificate from onboarding (fields being asked). Re-scored 76% (26.5 of 35): BKG-15/16/17, CMP-01, CHK-06, ONB-03 Done (first payment decided by the developer 2 Dec). Plan hours never roll over (developer, 2 Dec). Still open: client decisions Q-06/Q-23 (overage cut-off), Q-M1 (3% on debit/ACH?), Q-07 grace, Q-08 refunds, Q-M6 wellness, Q-13 support route, Q-17, Q-14 retention, Q-25/Q-21 member list; renewal reminders 30/15/10 ON since 2 Dec (developer OK; tested on automations@ only); external guest account for PLT-04/06/08/13; STR-06 live Stripe. Branches: `staging` (was `v1`) and `main` = live (rename to `live` needs a repo admin). LIVE 2.27.0.0 deployed from `main` via PR #2 (file label 150.0; rollback label 148.0 = 2.26.0.0) and seen loading by itself.

## 2 Dec 2026 (live) — the LIVE member portal now equals staging: 2.26.0.0 deployed to Member-portal.aspx (bundle e9e6c7b4), on the developer's word. Branch `main` = live, `v1` = staging (equal now; not pushed). New versions reach members without clearing the browser (one automatic reload at most). Rollback: App Catalog file label 140.0 (= 2.19.0.0), then Deploy. Server `PORTAL_URL` now points at the live page (2 Dec; backup host.env.bak-20261202). Open: staging still runs 1.17.18 (it has no auto-update check until its next deploy). Release model: DEPLOYMENT_AND_OPERATIONS.md.

## 1 Dec 2026 (real data) — the client's checklists and required documents are now live in the SharePoint lists (developer instruction). AvenueChecklistQuestions: Entry 70, Exit 35 (sectioned, read by the staging portal; seen on screen: Leaving 8 sections / 35 items, Arriving 70 items), event 49 active; samples and "Kitchen Clean?" off. AvenueRequiredDocTypes: 14 active (staging Documents shows them). LIVE page 2.19 reads the same lists and shows the encoded checklist text until the current portal is deployed there (only 2 internal members today). Still not real: wellness questions, equipment counts, event pricing, members. Audit and rollback: docs/REAL_DATA_AUDIT_1DEC.md.

## 1 Dec 2026 (Power BI) — model "Avenue Booking Data" applied from `powerbi/avenue.model.tmdl`, credential OAuth2 as developer@, refreshed OK (14:54), DAX checks match SharePoint (bookings by status, active members, hours used Dec 2.5, invoices). Fixed double Eastern conversion and status-filter override. Report "Avenue — B Street overview" saved with theme, report v13 live: Welcome landing page + 6 sections, phone layout for every page; checked on screen on desktop and in the phone preview (not on a real phone). Model updated (MemberName, WeekLabel, plan target, trends, document status, wordmark). Scheduled refresh OFF (agent change refused; set by hand). Not shared. See docs/POWER_BI.md.

## 1 Dec 2026 (latest) — member portal 1.17.14 built on `v1`: booking times shown and entered on the device's clock (India books in IST), money periods still facility time; includes the 1.17.13 design system. 556 tests pass, staging package built. NOT deployed, NOT checked in a browser, uncommitted. Next: check Book from a device in India and in the US, then deploy on the developer's word. See CHANGELOG and DECISIONS (2026-12-01).

## 1 Dec 2026 (later) — member portal design system 1.17.13 built on `v1` (Fraunces + Manrope, pill buttons with press, rounded photo cards, wave and skeleton loaders, one card level, phone date wheel edge to edge with faded ends and real gaps). 544 tests pass, staging package built. NOT deployed, NOT checked in a browser, uncommitted. Next: look at Home, Book, My bookings, Documents, Billing, Schedule, Check in, Notices, Messages and Join at phone/mid/wide, then deploy on the developer's word. See CHANGELOG.

## 1 Dec 2026 — staging portal 1.17.10.0 deployed (not yet seen on screen: cached bundle). Staging switches: PaymentsRequired ON, StripeBillingOn ON, coupon 100% ON, Stripe sandbox. Flows agent finishing switches round (docs/SWITCHES_CONTRACT.md). Staff Settings/Payments screens generated, NOT pasted (Power Apps access). Power BI model in `powerbi/`, not applied. Branch `v1` uncommitted since 2dc9f8d. Client live portal unchanged (2.19.0.0).

## 30 Nov 2026 (late, staff app) — fixes for staff items 1-10 of the end-to-end test are in the generator (check.py OK) but NOT in the staging app: TDDAdmin could not open Studio ("Error opening app", no apps listed in B Street HQ (default)). Next: restore the account's edit access, then paste per `apps/staff-powerapps/HANDOFF_30NOV.md` Update 3, re-add the maDocForm Attachments field, App checker 0, publish, verify with gaptest rows. New questions Q-E5 (hard-coded Eastern rule), Q-E6 (owner test).

## 30 Nov 2026 (evening, flows) — R4 round saved and On: Membership card no longer fails on a join without CollectionDay; ledger writers lower-case MemberId (new rows); new flows My hours / My bookings / My documents mirror (R5/R6/R4) tested with gaptest rows (all removed). No backfill: mirrors fill on the next change of each source row. Staff app must show cancel requests on Pending bookings too. Host requests trigger is already at the 1-minute minimum. Details: flows/expressions.md "R4 built 30 Nov 2026 (evening)".

## 30 Nov 2026 (late) — member portal fixes for the end-to-end test bugs 1-7 built on `v1` (515 tests, staging package built, NOT deployed, uncommitted); see CHANGELOG. Needs the R4-R6 mirrors live to show staff bookings, verification and ledger hours. Members now see the 7 active `AvenueRequiredDocTypes` rows until staff activate the client's rows (Q-E2). New questions Q-E1 to Q-E4.

## 30 Nov 2026 (night, 18:05) — staging is on 1.17.3.0 (bundle 9a1cbff1): 1.17.2 plus photo frames, full-width kitchen tiles and the Coming up row fix. Source on branch `v1`, uncommitted (Site.module.scss, build-staging.mjs, docs). Redesign stays on `flagship-redesign`, not deployed. Client live portal unchanged (2.19.0.0).

## 30 Nov 2026 (night, later) — staging is on 1.17.2.0 (bundle 16c4fee3): pre-redesign UI with square photo corners and the My bookings empty-box fix. Its source lives only in a temporary git worktree (see CHANGELOG); the main working tree holds the undeployed flagship redesign. Nothing committed since 6d0df3a. Client live portal unchanged (2.19.0.0).

## 30 Nov 2026 (night) — staging is on 1.17.1.0 (bundle cd29359b) after a rollback. Flagship redesign of Home, My bookings and the shell is in source only (built as 1.18.0.0, 514 tests, not on staging); deploy only on the developer's word. Client live portal unchanged (2.19.0.0).

## 30 Nov 2026 (evening) — staging 1.17.1.0 LIVE on the staging page (bundle cd29359b): Join shows progress and opens the account by itself. Reset flow fixed (case-insensitive site-user lookup). Open: server on the staging link is the old build (refuses a no-payment join); Join answer takes 20-60 s (flow trigger). Client live portal unchanged (2.19.0.0).

## 30 Nov 2026 (later) — flows R3 saved and On; staging staff app published 15:51 (0 errors); check-in v2 proven from the staging portal. Report with gaps, blockers and test rows: docs/REPORT_30NOV.md. Client live portal and live staff app unchanged.

## 30 Nov 2026 — staging 1.17.0.0 LIVE on the staging page (bundle 514e811a): facility switches, no-payment join, billing-off view, glass pass. Build round paused; state and resume order: docs/RESUME_30NOV.md. Staff app and flows unchanged. Client live portal unchanged (2.19.0.0).

## 29 Nov 2026 — staging 1.16.3.0 LIVE on the staging page (bundle 975be3bc): client check-in checklist, event checklists, required documents, HACCP form, UI pass. Client live portal unchanged (2.19.0.0). NOT done: flows for the new submissions, 5 proposed lists, staff screens paste, data load, member import (no e-mails yet), server deploy / live Stripe (runbook: docs/GO_LIVE_RUNBOOK_29NOV.md). Test rows to remove by id: AvenueBookingRequests 116, AvenueBookings 107 and the declined row for gaptest-ck29-1. 

## 29 Nov 2026 (server agent) — live-readiness code and runbook written, NOT deployed, no contact with the server, Stripe or Swift. Developer reports the client approved live Stripe (recorded in DECISIONS, written confirmation missing). Host now refuses live mode without `STRIPE_LIVE_APPROVED=1` + live config; e-mail off; see [GO_LIVE_RUNBOOK_29NOV.md](GO_LIVE_RUNBOOK_29NOV.md). Blocked on the client: live Connect identity document, real domain, Q-M5/Q-06/Q-02, member sheet. Swift: 8 units matched but Offline (newest reading months old), 9th sensor pending (Q-E1); the host now reports offline/stale counts and the newest reading time in `/api/health`.




## 27 Nov 2026 (late night) — staging 1.15.10.0 LIVE on the staging page (bundle 664007db; week day-box grid; Lenis desktop smooth scroll, Schedule week grid, nav pill, titles hidden): arc date wheel (phone) / week bar (desktop), redesigned booking sheet, [PROPOSED] Flavors wordmark, AI photos, attachments on (flow R2 live). Client live portal unchanged (2.19.0.0). Next: Next-tag overlap on the arc, check the month popover and >5-unit sheet in a browser, decide how to beat the SharePoint service-worker cache, get the client's OK on the wordmark and AI photos.

## 27 Nov 2026 (night) — staging 1.15.1.0 LIVE on the staging page (bundle da52fff4): AI equipment and Home photos (Higgsfield Unlimited, no credits), phone gap and Review bar fixes. Client live portal unchanged (2.19.0.0). Nothing committed since 2970bd2.

## 27 Nov 2026 (evening) — staging 1.14.1.0 LIVE on the staging page (bundle c4c219ca): clock picker, desktop layout fixes, glass, check-in lock, attachments ON in staging (flow R2 live). Client live portal unchanged (2.19.0.0). Open: Check in phone gap, bubble echo contrast, test a real attachment end to end.

## 27 Nov 2026 (late) — staging member portal 1.13.2.0 LIVE on the staging page (bundle eaec0d22): new Start/End time picker on Book and the phone UI audit fixes (see CHANGELOG). Client live portal unchanged (2.19.0.0).

## 27 Nov 2026 (end of day) — staging member portal 1.12.0.0 LIVE on the staging page; client live portal unchanged (2.19.0.0)
- Staging page https://bstreethq.sharepoint.com/sites/Avenue/SitePages/Member-portal-staging.aspx loads bundle 358f450d (1.12: browser-audit fixes, liquid glass, unslop copy pass 2, support attachments hidden until flow R2). Uses the real Join path (MOCK_PAYMENTS false in the staging build only; server skips Stripe in test mode).
- Staff staging app 'Avenue Staff Console (Staging)' (2637a8df): Data admin CRUD (Screen24) + Support/Setup re-pasted for text Category; App checker 0 errors.
- Live flows edited and tested 27 Nov: R1 (support topic lookup, Category now Text on AvenueSupportMessages), R9 (Archived echo), R8 (re-opened echo). R2 (support attachments) NOT built.
- Data aligned with the client sheet (docs/DATA_ALIGNMENT_27NOV.md); demo/test rows recycled by id; EntryGraceMinutes 10.
- Tests on staging link: TDDAdmin onboarded on Emerging-80, plan-hours count 4 -> 8 of 80, December separate (member 12, bookings 99-101: test data, remove by id when done).

### First items for the next session
1. CLIENT'S LIVE staff app (05e28a9d) Support/Setup screens now error against the text Category column: re-paste the two screens there ONLY with the developer's OK.
2. Flow R2 (support attachments), then switch SUPPORT_ATTACHMENTS_ENABLED on.
3. Full end-to-end test pass on staging (docs/END_TO_END_TEST_GUIDE.md), unslop view audit on 1.12 at phone/tablet/desktop, one Stripe test-mode checkout.
4. Decisions pending from the developer: equipment ids 21-23, calendar id 54, demo MemberDocuments/NoticeDrafts rows, the empty /sites/Avenue-Staging site.
5. Client inputs pending: real checklist questions (e-mail attachments), member list (Current Members .xlsx), 9th sensor, Q10 rollover, Q13 reminder, STR-06 live Stripe approval.

## 27 Nov 2026 — support/event/storage flow edits LIVE (R1, R8, R9); staging staff app Category errors fixed
- Live flows edited as automations@ and tested with gaptest rows (all removed): R1 support category now checked against AvenueSupportCategories (AvenueSupportMessages.Category converted Choice -> Text); R9 archived support cases echo "Archived by Flavors"; R8 re-opened event/storage cases echo "Re-opened by Flavors". Details: flows/expressions.md "Live edits 27 Nov 2026".
- R2 (support attachments) NOT built: the portal must not offer attachments on support messages until it is.
- Staging staff app (2637a8df) only: Setup (Screen11) and Support (Screen15) re-pasted from gen.py with plain-text Category; App checker 0 errors (350 delegation warnings, 2 unused data sources); saved and published 13:17. Client app 05e28a9d untouched and still has the old Category formulas (it needs the same re-paste before its Support screen works with the Text column).

## 27 Nov 2026 — member staging 1.11.0.0 built (Liquid Glass), not deployed
- Package apps/member-spfx/sharepoint/solution/member-spfx-staging.sppkg (1.11.0.0, bundle 1f0e2b0b), 450 tests pass. Includes the 1.10 browser-audit fixes. Not yet seen in a browser. Live portal unchanged (2.19.0.0 deployed; source config 2.22.0.0).

## 27 Nov 2026 — member portal staging 1.10.0.0 BUILT, not deployed: browser audit fixes (B1-B5, V1-V12, T1-T2). Not checked in a browser yet.

## 27 Nov 2026 — staging 1.9.0.0 BUILT (unslop copy fixes), NOT deployed
- Member portal copy cleaned per docs/UNSLOP_AUDIT_MEMBER_PORTAL.md (27 fixed, 3 kept). Data follow-up: demo/test titles in Notices, Plans, Members, calendar, and the Sample checklist questions. Next: deploy staging 1.9.0.0 and check it on SharePoint.

## 25 Nov 2026 — staging staff app has Data admin (Screen24) published
- Play: https://apps.powerapps.com/play/e/Default-89dd1ecc-bb2a-4038-ad76-6be84c3e0e2c/a/2637a8df-0f29-435b-b4bf-c52a98fb3baf . Plans and Equipment CRUD and the real-row delete guard tested PASS; other data sets not individually tested. 22 pre-existing checker errors on Setup/Support (Category type). Client app untouched. See CHANGELOG 25 Nov.


## 25 Nov 2026 (latest) — staging 1.8.0.0 BUILT, not deployed
- `apps/member-spfx/sharepoint/solution/member-spfx-staging.sppkg` 1.8.0.0 (bundle avenue-portal-web-part_01310b4971184a8420f3.js), 449 tests. Client batch 1-10 (no duplicate Book actions, New message pill, one-line facility eyebrow, no dashes, capsule date strip, flatter cards/buttons, prep card, hero contrast). Not visually verified yet (no signed-in browser available to the worker). Next: sign in the built-in browser or check staging after deploy at 360/390/412/768/1280/1440.

## 25 Nov 2026 — staff app Data admin (Screen24) BUILT, not pasted
- CRUD for every workflow list on one screen (data-set picker, search, form create/edit, Deactivate, single-row typed-confirm delete; money/audit rows deletable only when gaptest-/demo-). Paste into the staging copy only, then add form fields in Studio (13 forms). Not tested in Power Apps.

## 25 Nov 2026 — staging 1.7.1.0 DEPLOYED (live portal still 2.19.0.0)
- 1.7.1.0: Home shortcut count badge is now red with a white ring (the gold badge blended into the photo). Uploaded + deployed as TDDAdmin (AppCatalogVersion 1.7.1.0, CurrentVersionDeployed true); after unregistering the service worker the staging page loads bundle avenue-portal-web-part_e128198f0274dd0c67a3.js and the badge computes red. 449 tests.

## 25 Nov 2026 — staging 1.7.0.0 DEPLOYED
- Uploaded + deployed as TDDAdmin (tenant app catalog: AppCatalogVersion 1.7.0.0, CurrentVersionDeployed true); a fresh tab of Member-portal-staging.aspx loads bundle avenue-portal-web-part_61251a177db984bf67c2.js. 449 tests pass.
- Client UI feedback round (phone first): Book page (60-day square date strip + calendar picker, highlighted time picker, equipment group cards, recent bookings on top), Home (uniform "Your month" cards with status pills and pill buttons, centred cover-flow Kitchen right now slider, compact More ways to book, clear hero photo, flat sheet), facility name restyled and "Workspace" / back buttons removed, Schedule day sheet 60% high, footer on phones, notifications scroll, plan cards stand out, Lenis-style smooth HORIZONTAL scrolling (`smoothScrollX.ts`; vertical stays native).
- Seen on SharePoint: staging Home only (card pills, slider present). Checked in the debug preview at 390 px: Book, My bookings, Schedule sheet, Membership, notifications. NOT checked: a real phone, real trackpad/mouse-drag on the slider, desktop widths after this round.

## 24 Nov 2026 (latest) — staging 1.6.0.0 BUILT, not deployed
- `apps/member-spfx/sharepoint/solution/member-spfx-staging.sppkg` 1.6.0.0 (bundle avenue-portal-web-part_164194ea1f7bb99cbeb7.js), 449 tests. Phone feedback items 1-16 (capsule cart, mode cards, range slider, Schedule groups, type system, footer, press/ripple). Verified in fresh dev frames at 360/390/412 (+800 footer); not yet seen on SharePoint staging or a real phone. Next: coordinator uploads/deploys staging, user checks on Android.

## 24 Nov 2026 — staging 1.5.0.0 BUILT, not deployed
- `apps/member-spfx/sharepoint/solution/member-spfx-staging.sppkg` 1.5.0.0 (bundle avenue-portal-web-part_04f21dbb2ea159a8f6d1.js, CSS class suffix f40341a5), 449 tests. Items A-I plus pinned hero and the edge-to-edge fixes. Live portal untouched.

## 24 Nov 2026 (latest) — staging 1.4.0.0 BUILT (mobile UI v2), not deployed
- `apps/member-spfx/sharepoint/solution/member-spfx-staging.sppkg` 1.4.0.0, 449 tests. Plan and limits: docs/MOBILE_UI_V2_PLAN.md. Live portal untouched (catalog 2.19.0.0).

## 24 Nov 2026 (latest) — staging 1.3.0.0 BUILT, not deployed (hero banner, floating tab bar, modern buttons/segmented, overflow fixes); live portal still 2.19.0.0. Measurements and limits: docs/UI_RESEARCH_NOTES.md.

## 24 Nov 2026 (latest) — STAFF app STAGING copy published (client's app untouched)
- New app "Avenue Staff Console (Staging)" (id 2637a8df-0f29-435b-b4bf-c52a98fb3baf), made with Studio Save as from the client's "Avenue Staff Console" (05e28a9d-...), which was NOT changed or published. Play link: https://apps.powerapps.com/play/e/Default-89dd1ecc-bb2a-4038-ad76-6be84c3e0e2c/a/2637a8df-0f29-435b-b4bf-c52a98fb3baf . Shares the LIVE Avenue SharePoint lists (no separate staging data yet): test with gaptest-/demo- data only.
- Pasted (cleared first): Setup (Screen11), Notices (6), Checklist (7), Support (15), Events (21), Storage (22), Applicants (16), More hub (12); Member admin (Screen23) was already in the copy from the earlier stopped session (kept; its maDocForm has the Attachments field; Max attachments 5 / 10 MB NOT set). Frozen members/compliance/payments untouched. Duplicate `_1` data sources created by Add data were removed.
- Support/Setup use `Category.Value` because Category is still a Choice (gen.py note); switch back to Text with the R1 flow edit. App checker after the fix: 0 errors, 300 delegation warnings (mostly old screens); runtime 2 and data-source 2 issues not inspected.
- Tested in the played staging app: More hub, Member admin, add member `gaptest-stg1@example.invalid` (Onboarding), edit business name (saved), demo reset with e-mail confirmation: member row removed (AvenueMembers and AvenueMyMembership 0 rows after). **The Power Apps delete is PERMANENT (not in the recycle bin)**; the published toast still says "site recycle bin" (WRONG; gen.py fixed, app not re-pasted because Studio search/replace hung and a re-paste loses the hand-added form). Layout nit in the published copy: the "Demo reset" heading overlaps the help text (fixed in gen.py, not re-pasted).
- NOT tested: Support send/attachments (flow R1/R2 not built), new application, Events/Storage re-open, document upload on behalf, Checklist edit.

## 24 Nov 2026 (latest) — demo data seeded for the tester; Check in stepper + Documents compliance UI BUILT (staging 1.2.0.0, not deployed)
- LIVE data added (44 rows, all tagged `demo-md-`; script `schema/memberdemo.seed.mjs` + `schema/memberdemo.browser.js`: report / apply / cleanup, one id at a time): 17 SAMPLE checklist questions (6 Entry, 6 Exit, 5 Wellness, text starts "Sample:", [PROPOSED] until the client answers Q-10), 6 compliance documents in varied states (Food handler card left out on purpose = Missing), 6 bookings (one Approved starting in about 20 min so Check in is open), 2 hours rows, 3 invoices (paid, paid, open; sample amounts), 3 notices (one pinned, one expiring), 3 team members, 1 support thread with a sample reply, plus flow-made rows: SupportCases demo-md-msg-1, a Calendar row and an HoursLedger row for demo-md-bk-now (cleanup finds them by BookingId / CaseId).
- NOT possible with a clean result: the Event and Storage sample requests were refused by the live flows ("your membership must be active") because `AvenueMembers` is EMPTY on the live site (0 rows). A member row for the tester would make the Membership-card flow rewrite the tester's existing MyMembership rows, so it was not added. Events, Storage and the staff Members views stay empty until staff add a member (Member admin) or we decide to.
- Check in is now a guided stepper (one question, animated tick, slide to the next, review step, Y/N keys, aria-live, reduced motion = instant). Documents: completeness ring, staggered rows, animated expand/collapse, status chips with icon and label. Staging package 1.2.0.0 built (443 tests); NOT uploaded. build-staging now sets the web part component manifest version to the solution version so browsers stop caching an old bundle.
- Verified in the debug preview on the real SharePoint page as TDDAdmin: the stepper showed the seeded questions and a Yes drew the tick and moved to question 2; Documents showed the Current / Expiring / Waiting / Expired / Missing counts and an expanded row. Not verified: the deployed staging page, phone and tablet widths, reduced motion in a real browser, a real check-in submission, the wellness flow.

## 24 Nov 2026 (latest) — member portal 2.21.0.0 (live line) / staging 1.0.0.0 BUILT with the reference console UI, NOT deployed
- Full redesign to the user's reference (https://culina-rust.vercel.app/): sidebar with collapsible rail, top bar, page headers, KPI cards, card lists. The client-review copy must ship as the separate STAGING package (`npm run build:staging`), not over the live portal. Not checked on SharePoint; checked in a local harness at 1440 and 375 px. See CHANGELOG.

## 23 Nov 2026 (latest) — member portal 2.20.0.0 BUILT, NOT deployed: reference console redesign (sidebar, KPI home, tokens). 427 tests; not yet checked visually in a browser (debug preview not completed). See CHANGELOG.

## 24 Nov 2026 (later) — member console 2.22.0.0 / staging 1.1.0.0 BUILT (not deployed): fixed sidebar, official logo, all pages on the reference blocks
- Built and tested (441 tests). Checked visually only on the SharePoint debug preview at ~1456x835 and a 343 px frame (Home, Book, My bookings, Notices, Documents, Membership, Billing, Check in, Schedule, My team); NOT screenshotted at 768/1024/2000, and Messages/Events/Storage/Policies/Join/Welcome not looked at one by one. Staging 1.0.0.0 on the client's site still shows the older build until 1.1.0.0 is uploaded. Details: docs/CHANGELOG.md 2026-11-24.

## 24 Nov 2026 (earlier) — STAGING member console LIVE beside the untouched live portal
- Staging: app "Avenue member portal staging" 1.0.0.0 (product d5270044-328c-4f85-a99d-5e985562c6a9) uploaded and deployed in the tenant app catalog as TDDAdmin; page https://bstreethq.sharepoint.com/sites/Avenue/SitePages/Member-portal-staging.aspx (new page; web part b7cbec8a-..., same facility flavors-hyattsville, so it reads/writes the SAME lists as live: test with gaptest-/demo- data only). Renders the reference UI (sidebar, header, KPI cards). SharePoint rejected "(staging)" in the app Name (parentheses); name is now "Avenue member portal staging" (scripts/build-staging.mjs fixed; the uploaded zip was patched by hand with the same name change).
- LIVE portal unchanged: catalog 2.19.0.0, page loads bundle 416264a8. The live source tree is now at 2.21.0.0 (reference UI) but is NOT uploaded; do not upload it until the client approves staging.
- Known visual nit on staging Home: the "Finish setting up" banner text and its link run together. Other pages were not each checked on SharePoint.
- Still pending: staging site + data (proposed Avenue-Staging), staging staff app, flows R1-R9, staff app redesign paste (stopped).

## 23 Nov 2026 (latest) — LIVE DEPLOY IN PROGRESS: lists + portal 2.19.0.0 LIVE (bundle 416264a8, uploaded and deployed as TDDAdmin, page loads it); flows and staff app still to do
- Portal 2.19 is live ahead of the flow edits: member attachments in Messages must not be used until R1/R2 are built.
- DONE on the live site (automations@): list reconcile (62 additive changes, nothing removed); Choice->Text conversion proven on `gaptest-ChoiceText` (values kept, new value accepted), test list recycled; 5 support topics seeded in AvenueSupportCategories (Booking, Billing, Documents, Equipment, Other).
- NOT done: Category on AvenueSupportMessages/AvenueSupportCases is still Choice (deliberate: the live Support flow reads `body/Category/Value` and builds the case with nested `addProperty`; convert both together with the R1 edit, otherwise members' messages fail). Only needed once staff add a topic beyond the five.
- NOT done: flows R1/R2/R4–R6/R8/R9 (live flow untouched, nothing saved); staff app data sources, screens and maDocForm attachments; (portal 2.19.0.0 is now LIVE, see below).
- Until the Support flow is edited, do NOT enable member attachments: the portal 2.19 upload sequence (create with Outcome "Uploading", attach, clear) needs the R2 trigger change first.

## 23 Nov 2026 (latest, overall) — redesign phases P1–P8 BUILT; member portal 2.19.0.0 packaged, NOT deployed
- Portal 2.19.0.0 (`apps/member-spfx/sharepoint/solution/member-spfx.sppkg`, bundle 416264a8, 1.03 MB): P1 nav/headers/footer/Policies/Home bento; P2 Book sticky cart + Review & send popup (GSAP 3.15.1); P3 My bookings filled date strip, Notices Recent/All + read state (AvenueNoticeReads, falls back to browser storage); P4 Membership plan cards + compare + plan-change request (Billing support message) and Billing estimate/charges/invoice detail; P5/P6 Documents required list (sheet's 7 types) + mirror merge, Check-in labels, Messages attachments + categories list (fallback to the 5). Full build: lint OK, 426 tests pass. Live debug preview checked (desktop + 375 px phone: 9 pages, no overflow, nothing under 12 px).
- Staff app, schema, flow specs, host: see the P7/P8 entry below (built locally).
- NOT live yet. Deploy order: (1) new lists + seed + Choice→Text test (STAFF_CRUD_GUIDE §3), (2) flows R1–R9 (support flow trigger change BEFORE members send attachments), (3) staff screens paste + publish, (4) portal upload + Deploy as TDDAdmin. The portal works before steps 1–3 (every new list read falls back silently) except: attachments must wait for the support flow trigger change.
- Doubts per builder: docs/doubts/P2-book.md, P3-bookings-notices.md, P4-membership-billing.md, P5P6-docs-support.md, P7-staff-schema.md.

## 23 Nov 2026 (latest) — P7/P8 staff CRUD + schema + flow specs + host plans BUILT LOCALLY, not deployed
- Staff app (generated, `gen.py` + `check.py` OK, 23 screen files): new Screen23 Member admin (profile edit, ledger counter-adjust, documents on behalf + verify/unverify, team view); Applicants (edit, staff-made application, re-open, invite checklist, documents N of M, Approve creates an Onboarding member, onboarding pipeline); Setup (plan prices/group/open-to-new + reactivate, Fridge, Dining tables tab, Support topics tab, all 11 required doc types); Notices (edit draft/published, hide after 24 h default [PROPOSED Q-R1]); Support (thread, attachments, topic/status edit, archive, reopen, topic filter); Checklist (inline edit, Wellness); Events/Storage (edit amount, re-open). members/compliance/payments.pa.yaml byte-identical. Nothing pasted into Studio.
- Schema: 43 lists (AvenueSupportCategories, AvenueSupportFiles, AvenueMyDocuments, AvenueMyHours, AvenueMyBookings; applicant Source Staff + invite booleans; support Category Text [PROPOSED], Archived). Flow specs R1–R9 in `flows/expressions.md` (not built); the Support/Events/Storage section now says LIVE. Host: optional `SP_BRIDGE_PLANS` plan source with plans.mjs fallback (83 tests).
- Next: developer review of `docs/doubts/P7-staff-schema.md`; deploy steps in `docs/STAFF_CRUD_GUIDE.md` §3 (Choice→Text test on a gaptest- list first). Blocked: R3 owner delete (Q-R5), notice expiry default (Q-R1).

## 23 Nov 2026 (latest) — member portal 2.18.0.0 BUILT, not deployed: redesign phase 1 (nav, page headers, footer, Policies and help, Home bento, hero aligned)
- Plan: docs/REDESIGN_AND_ADMIN_CRUD_PLAN.md phase P1. 368 tests pass; checked in the live debug preview (desktop 1470 px and phone 375 px): hero text now on the page grid (147 px = container), no sideways scroll, no text under 12 px. Package `apps/member-spfx/sharepoint/solution/member-spfx.sppkg` (bundle 71f76b9b). Deploy approved 23 Nov but postponed by the developer: both Chrome profiles were signed in as automations@, which has no Add permission on the tenant app catalog (checked). Deploy as TDDAdmin: upload + tenantappcatalog Deploy + hard reload.

## 23 Nov 2026 (night, latest) — member portal 2.17.0.0 LIVE: client UI feedback (date chips, schedule day drawer on phones, equipment cards). 367 tests; live page loads bundle 655fa7ea. See CHANGELOG.

## 23 Nov 2026  — member portal 2.16.0.0 LIVE: UI plan phases 2–5, F2–F4
- New notices list, motion, page polish, responsive rules, inactive-member screen, event date note, friendly load errors. 366 tests; live debug preview checked at 375 / desktop / 1920 px. Deployed and confirmed on the live page (bundle 6aff8c92). Returning browsers may need a reload or two (SharePoint service-worker cache).
- F1 LIVE: the booking flow refuses requests while PaymentStatus is PastDue/Unpaid (owner override only); cancel items no longer fail the flow. Still open: F5 (no guest accounts), F6 (needs OK to save a member e-mail flow).

## 23 Nov 2026 (latest) — member portal 2.15.0.0 LIVE: UI plan phases 0–1 (tokens, Inter font)
- Tokens, style test, Inter font replacing condensed Archivo, nothing under 12 px. 362 tests pass; live debug preview checked (desktop + phone). Deployed and confirmed on the live page. Next: phase 2 (notices list). Plan: docs/MEMBER_PORTAL_AUDIT_AND_UI_PLAN.md.

## 23 Nov 2026 (night) — staff app published with Reports, Events, Storage, Support, Permissions and the 9-card More hub; six Support/Events/Storage flows live and tested
- Re-added data sources AvenueInvoices and AvenueHostRequests to the staff app (they had dropped out). Events/Storage galleries use If(st="All", Filter, Filter) because the OR filter gave "query is not valid".
- Live render check 23 Nov (TDDAdmin): Check-in (no booking in 24 h, sent checklist shown) and Billing (hours, extra hours, next payment, invoices) load correctly. NOT done live: paid Join checkout (needs a person to enter a Stripe test card), staff Approve/Decline click on a real Events/Storage case, check-in with questions (Q-10 answers missing), sensors (Offline since 22 Jun 2026).
- Portal 2.14.1.0 LIVE (23 Nov): fixes Support — new messages were refused ("conversation not found") because the portal sent ThreadId = MessageId while the flow treats only an EMPTY ThreadId as new. The portal now leaves ThreadId out for a new conversation and reads `ThreadId || MessageId`. Verified live as TDDAdmin: Support new message -> case + Outcome; staff-style reply (case Answered) -> Reply echoed; Storage -> case; My team add/remove. Test rows removed by id. Deploy lesson: after upload run tenantappcatalog Deploy, then hard-reload (new tab if an edit form blocks navigation). The Power Automate expression editor would not apply my flow edit, so the flow is unchanged.
- Live E2E check 23 Nov (TDDAdmin, real portal): Event request Simplicity/15 Dec/10 guests -> intake -> flow -> AvenueEventCases (quote $950, Requested) -> Outcome echoed to the member. Test rows removed by id (requests 3, cases 2). Support, Storage and Team not yet clicked through live.
- Portal 2.14.0.0 is LIVE (23 Nov): the catalog upload had not been deployed (CurrentVersionDeployed=false, new bundle 404 in ClientSideAssets). Fixed by POST tenantappcatalog/AvailableApps('9d47307d-…')/Deploy; after a hard reload the portal loads avenue-portal-web-part_d7e9a2de… and the profile drawer shows Event request, Storage, My team. Lesson: after uploading an .sppkg, confirm CurrentVersionDeployed and click Deploy.
- Untested: membership-must-be-active refusal for events/storage; a reply in the same minute as a thread's first message is refused (see BUILD_DOUBTS).

## 23 Nov 2026 — sensors live and polling; all 8 units Offline (Swift last heard from them 22 Jun 2026)
- Live: Swift sign-in OK, 8 of 8 units matched, readings written to SharePoint through the sensor flows, staff Environment screen reads them. Units show Offline because Swift's newest reading is 153 days old. Open client question Q-E7 (docs/ENVIRONMENT_PLAN.md): are the gateways SG3-1010 (4N9Q) and (2G6E) powered and online, and are A00JPK/A00JQ4 really freezers and A00JP7/A00L4N really inside fridges?

## 23 Nov 2026 (00:51) — staff app published: Sensors (Screen14) and Applicants (Screen16) are live
- Live and seen working in Studio preview: Sensors screen reads the 8 loaded units (all Offline until Swift readings exist); Applicants shows the real queue (test applicant "Gaptest Kitchen", Onboarding, test-mode note). Swift sensors still need SWIFT_API_KEY/USER/PASSWORD and the four sensor flow links on the server. Frozen modules untouched.

## 23 Nov 2026 (later) — sensors built and deployed, off until the Swift credentials are set
- Live: 4 SharePoint lists + 8 sensors, 4 narrow Power Automate flows, host with the sensor job (inactive). Not live: staff Environment screen (generated, not pasted), real readings (need SWIFT_API_KEY, SWIFT_USER, SWIFT_PASSWORD and the four flow links on the server). Swift API shape UNVERIFIED until the first real call.

## 23 Nov 2026 — Stripe stays in TEST mode; payment not required; client amounts unchanged
- Server setting `PAYMENTS_REQUIRED=0` (honoured only with a `sk_test_` key) is ON: a Join request skips Stripe and moves the applicant and member to Onboarding with the note "Test mode: payment skipped. No money was charged." Tested end to end; the service-account test member row (id 5) was restored to Inactive / gaptest-biz / demo-plan-std. To require payment again: set `PAYMENTS_REQUIRED=1` (or remove it) in `/etc/avenue/host.env` and restart `avenue-host`. Going live with Stripe still needs the client's STR-06 approval and the checklist in the 22 Nov entry.
- Member portal in the tenant app catalog is 2.13.3.0 (uploaded 21 Nov by another session; it includes the Join wizard, real-invoice Billing and wellness check-in). It was not uploaded by this session today. Frozen by the developer's instruction on 23 Nov (do not alter): Compliance Documents, Payments Dashboard, Member Onboarding. Whether the staff Payments/Members screens in the published staff app already contain the regenerated versions is UNKNOWN (not checked).
- Remaining test rows from today: AvenueApplicants id 1 (Gaptest Kitchen, Onboarding), AvenueHostRequests ids 2-5 (gaptest-host-*).

## 22 Nov 2026 (evening) — host live on the AWS server (test mode); join path proven
- Done and seen working: 5 SharePoint relay flows + the Host requests flow (SharePoint -> server -> answer written back to the member's item); server deployed (49 tests) with Stripe test key, shared key, flow links; 26 Stripe sandbox prices from the sheet; two payment-method settings ("Avenue bank only", "Avenue card only"); Stripe webhook now listens to 11 events. A test Join request returned a real Stripe Checkout link and wrote the applicant row (Stage PaymentPending). Test rows `gaptest-host-*` (HostRequests ids 2-4) and applicant 1 remain; remove by id.
- Not done: a paid sandbox checkout end to end (needs someone to enter Stripe test card details), portal 2.13.0.0 upload, remaining staff screens paste, sensors (no Swift key yet).

## 21 Nov 2026 (night) — Bookings + Communication ready for client review
- **Live:** portal 2.13.3.0 (315 tests) and staff app published 22:36 IST. Under-24 h cancel: member asks with an optional message; staff choose Keep booking, Cancel (hours return) or Cancel, keep hours (new status "Cancelled (hours kept)"). Client test guide: docs/CLIENT_TEST_MESSAGE.md.
- **Next:** after the first "Cancel, keep hours", confirm the hours-ledger flow does not credit it (UNVERIFIED that it matches the whole status).

## 21 Nov 2026 (evening) — onboarding and payments build: local code done, live steps paused
- **Live (done):** 3 new SharePoint lists (AvenueApplicants, AvenueHostRequests, AvenueInvoices) and the new fields on 6 lists; dry run afterwards plans 0 steps. The 18 sheet plans are loaded into AvenuePlans with prices, groups and open-to-new flags (existing rows renamed to sheet-name ids).
- **Local only, tested:** host (47 tests), member portal 2.13.0.0 (311 tests, package built, not uploaded), staff screens regenerated (checker OK, not pasted into Studio), schema checks OK.
- **Not done:** the host-inbound relay flow (paused: a generic SharePoint REST relay open to anyone with its URL was refused as too broad; narrower design needed), the host-requests flow, host deploy with the Stripe test key, portal upload, Studio paste, sandbox end-to-end test. Defaults awaiting the client: docs/CLIENT_REVIEW_DEFAULTS.md. Next module plan: docs/ENVIRONMENT_PLAN.md.

## 21 Nov 2026 — plan for all unbuilt modules written: docs/MODULES_PLAN.md (not built; waits on Q-M1..Q-M6, Q-01 domain, Q-05/06/07/10/20/21).

## 21 Nov 2026 — profile drawer is live (member 2.12.1.0). Open questions Q-P1..Q-P4 in docs/PROFILE_DRAWER_PLAN.md.

## 21 Nov 2026 (later) — Stripe host
Host is live on the client's AWS instance (HTTPS via sslip.io, test mode). Stripe sandbox destination created. **Verified 21 Nov (sandbox): an `invoice.paid` for a test invoice on connected account `acct_1UYbYzAsg6Xog0k8` reached the host, passed the signature check, was stored (event and invoice marked paid) and returned 200.** my-invoices stays 501 until a real domain and Entra checks exist.

## 21 Nov 2026 — compliance escalation verified live (flag, hold, refusal, release, echo). Staff screens 4/8/10 republished. Payments dashboard = expected only; Stripe still needs host approval (Q-01) and a test key placed by the developer.

## 20 Nov 2026, evening (superseded where it conflicts with the 21 Nov note)
- Done and seen live: member 2.11.0.0 (compliance wizard, flag, onboarding checklist), flags -> cases flow, staff counters, Members onboarding column, expected-payments dashboard.
- Open: republish staff screens 4, 8, 10 (tab offset fix) and test Cases decisions; test echo flow and the booking hold refusal end to end; remove test rows (flags 1, cases 1) by id.
- Not built, blocked: self-serve apply-and-pay onboarding (Stripe, Q-05, Q-06); live payments; guest invitation is a SharePoint admin step.

## 20 Nov 2026 — compliance wizard and payments (live)
- Member 2.10.0.0 is deployed (tenant app catalog). Documents (account menu) opens a category-by-category compliance wizard for the client's 7 document types; Billing shows next payment, due date, $99 late fee, 3% card fee and extra-hour estimate. Wizard seen live as the TDDAdmin account (navigation and upload form only; no document was sent).
- Payments are **not connected**: no invoices or real payment until the host (Q-01) and Stripe test access exist; "Pay now (test)" is demo mode only. Members on demo-plan-std see no price until real members and plans are mapped (Q12).
- Staff app republished with Members/Compliance/Settings/Reports in the nav; only the Dashboard was looked at after publishing, plus Members. Check-ins and Checklist screens are unchanged (module off).
- Open questions 13-17 in booking_questions.md.

## Local preview work — 18 Nov

- Deployment attempt: member package version 1.2.4.0 built successfully, including 188 tests. It has not been uploaded or deployed: the automations account was denied access to the SharePoint admin center and the catalog's Upload Document control is disabled for that account. After restarting the local server, the member debug preview loaded successfully as automations. The editable staff app was inspected; existing booking formulas showed delegation warnings. No staff changes were applied or published in this attempt.
- Member Home now distributes booking and attention/today information across two desktop columns and uses a quieter olive palette. The Schedule has a seven-day overview alongside the existing equipment day view. Both were inspected in the SharePoint debug preview as the automations owner account; no booking mutations were made. These changes are local and are not published. Mobile-device and guest-account verification remain outstanding.
- Staff Schedule's seven-day view, generated navigation colors, and blank-date guards are local source changes only. The generator and static checker pass; they have not been pasted into Studio or verified in Power Apps runtime. The rest of the staff console still needs visual redesign and end-to-end testing. Large-list delegation must be checked before relying on the new staff view.

Updated 2026-11-14. Staff app published (screens 1-18); test plan in [TEST_CHECKLIST.md](TEST_CHECKLIST.md). Not a git repository, so no branch or commit. "Tested" below means exercised live as the **`automations@` owner account** (or unit tests); no guest, staff, owner or Stripe test exists. Test evidence: [evidence/](evidence/). Requirement detail: [REQUIREMENTS_TRACEABILITY.md](REQUIREMENTS_TRACEABILITY.md).

## State by level

| Level | What |
|---|---|
| Confirmed | Requirements and the 11 Nov call decisions D1–D10 ([REQUIREMENTS.md](REQUIREMENTS.md)); call decisions are not yet confirmed in writing. |
| Designed / proposed | Stripe account model, secure host (🔴 Q-01), usage ledger beyond hours, sensor sync, SPFx staff console alternative (Q-24). |
| Implemented | 20 SharePoint lists; member portal (SPFx); staff app (11 screens); 18 flows; `apps/billing-core` webhook core. Generators and schema in `schema/`, `apps/staff-powerapps/`. |
| Tested | Booking, approval, cancellation, hours, extensions, overlap notes, check-in alerts, reminders, notices, membership card, deactivation (12 Nov, live). Unit: portal 47, billing-core 9, schema check OK (13 Nov). |
| Deployed | Flows are saved and on in the default environment. Staff app saved, **not published**. Portal **deployed** 18 Nov 2026: member-spfx 2.5.1.0 in tenant app catalog `/sites/appcatalog`, tenant-wide, uploaded as the admin account. Stripe, sensors, host: nothing. |
| Blocked | Stripe code (Q-01, Q-02, Q-06), prices (Q-04), guest/staff/owner verification (admin), sensors (Q-12). See [DECISIONS_AND_OPEN_QUESTIONS.md](DECISIONS_AND_OPEN_QUESTIONS.md). |

## Current milestone: audit-gap fixes (from [SOP_SCOPE_AUDIT.md](SOP_SCOPE_AUDIT.md))

Done 13 Nov:
- Schema +new fields and 2 lists, applied and read back clean; owner role Edit → Contribute.
- Request flow: Active member required, equipment validated, renewed documents no longer block, staff booking via `OnBehalfOf`. Document flow supersedes old rows. Check-in `AllPassed` computed in the flow. Decision e-mail has a portal link. Notice e-mail marks sent first. All five **saved and code-reviewed**.
- A live test (13 Nov) failed at "Equipment ids" because array inputs were saved as text; the three affected flows were fixed (code view confirmed). **Not yet re-tested live.**
- Staff app regenerated and pasted (Setup screen, drafts, reasons, resolve failed checklist, overage in hours); app checker 0 errors; no button tested in preview.
- `billing-core`: out-of-order events handled and tested.
- Documentation reorganised (this set).

## Member portal redesign and seed data (14 Nov)
- Member Home rebuilt (`apps/member-spfx`): next booking first (date tile, facility-local time, equipment, status, one action: View booking / Check in / Book kitchen time), then "Needs your attention" (expired or expiring document, what it blocks, how to renew), then hours-left and amount-owed summaries, then the latest notice. Every member screen (Home, Bookings, Documents, booking form, Check-in, Billing, Membership, Calendar, Notices) is in the new style and was looked at in the real page, including a 390 px phone-width frame. Navigation is Home / Bookings / Documents / Billing (bottom bar on phones, top bar on desktop). 111 portal tests pass, lint clean. **Not yet seen on a real device or in a SharePoint page.**
- Seed data (prefix `demo-`, `schema/seed.*`) is **in the real Avenue site**: 3 sample members, equipment, plan, 3 documents (one expired), 3 bookings, 1 failed checklist, 1 notice, 1 draft. Flows created the matching calendar, membership-card and hours rows (verified). Cleanup: `seedCleanup()` in `schema/seed.browser.js` removes only `demo-` rows by id. Remove before real data.
- **The portal cannot be published yet:** the tenant has no app catalog (`CorporateCatalogUrl` empty, no site-collection catalog on `/sites/Avenue`) and `automations@` is refused at the SharePoint admin center. A SharePoint admin must create one, then upload `apps/member-spfx/sharepoint/solution/member-spfx.sppkg`.

## Staff date error — local fix, 18 Nov

- Staff preview reported `TimeZoneOffset` receiving a blank date. Blank guards were added locally to the Requests conflict labels and generated Schedule time labels. The generator/checker and four static guard checks passed locally; Power Apps runtime behavior and the reported screen remain **not verified**. The changes have not been pasted into Studio or published. See `apps/staff-powerapps/README.md` for the affected controls.

## Known failures and risks

- Test rows from the 13 Nov live test remain on the live site: item ids `AvenueMembers` 5, `AvenueEquipment` 1, `AvenueMemberDocuments` 6, `AvenueBookingRequests` 33 (`gaptest-` values), plus any `AvenueBookings` row with BookingId `gaptest-r1` (none had appeared when last checked). Remove by explicit id only.
- Renewal reminder 30/15/10-day branches not yet exercised by a run (only the expired notice was); first real stage e-mail goes out on the daily 14:00Z run.
- Staff upload on a member's behalf has flow support but **no staff app control**.
- No failure alerts; `StaffAlertEmail` empty; single flow owner; polling latency 15–60 s.
- Leftover Power Apps Studio tabs may hold an edit lock.
- The information sheet says extra hours are "invoiced at booking"; D5 says nothing is charged at booking (C-10).

## Next actions
00. **First delivery (Kitchen Bookings + Communication):** plan written 18 Nov ([PLAN_BOOKING_COMMUNICATION.md](PLAN_BOOKING_COMMUNICATION.md)); waiting on the developer's go-ahead, the client's filled sheet and answers Q-B1 to Q-B20. The paused audit-and-fix run is still to be resumed.
0. **Release plan:** open modules to the client in waves ([RELEASE_PLAN.md](RELEASE_PLAN.md)). `release/release.json` support is built (member build and `gen.py`); demo scripts drafted in DEMO_SCRIPTS.md; admin must create the app catalog and client sign-ins first.

1. Re-test live (request, check-in, documents; staff `OnBehalfOf`; superseded document unblocks) and clean up `gaptest-` rows. Record evidence.
2. Renewal reminders: optional stage test to the developer's test mailbox once confirmed by the user (gaptest rows are skipped by the flow guard).
3. Developer sends the client information request; record answers in [DECISIONS_AND_OPEN_QUESTIONS.md](DECISIONS_AND_OPEN_QUESTIONS.md) (Q-04, Q-06, Q-07, Q-10, Q-11 first).
4. Admin: app catalog, guest sharing, test guest/staff/owner accounts; then run P1–P9 ([DAY2_RUNBOOK.md](DAY2_RUNBOOK.md)).
5. Stripe test-mode path once DKD gives access and the host is agreed (Q-01, Q-02). No live activation before client approval.

Relevant IDs: Q-01, Q-02, Q-04, Q-06, Q-10, Q-11; STR-05/06, BKG-01/06/15, CMP-02/03, CHK-05.
