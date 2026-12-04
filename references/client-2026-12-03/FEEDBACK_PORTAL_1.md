# Client feedback "Portal Feedback #1 — Member Portal" (e-mail of 2–3 Dec 2026): points, interpretation, code

Source: the client's e-mail, supplied by the developer on 3 Dec 2026. The original (PDF) and the logo file (`.ai`) are kept outside git in `.private/client-docs-2026-12-03/` because the e-mail names people. This note names no one.
Written 3 Dec 2026. "Interpretation" is this note's reading; anything marked **[PROPOSED]** is an engineering choice, not a client decision, and has a question in `docs/DECISIONS_AND_OPEN_QUESTIONS.md` (**Q-P1 … Q-P7**). Built as staging **1.17.25.0**; not deployed.

## 1. Logo at the top
- **Client:** put the Flavors logo at the top of the portal.
- **Interpretation:** the logo replaces the facility name text in the desktop sidebar. The facility switcher stays where it was. It was always a static label (there is one facility), and its chevron is kept.
- **Code:**
  - `assets/clientLogo.generated.ts` holds the logo as an SVG made with `pdftocairo -svg` from the `.ai` file and cropped to the artwork (viewBox `148 114 1703 279`).
  - `assets/index.ts` exports it as `facilityLogo`.
  - It is shown through the shared `Media` component with the new size `logo` (`Media.tsx`, `Media.module.scss`): the box is reserved by its aspect ratio, with no background, no radius and no skeleton.
  - The sidebar slot is in `AvenuePortal.tsx` (`workspace-logo`), and `Ref.module.scss` removes the switch's background and border.
  - The collapsed rail keeps the letter icon.
- **Not changed:** the phone and tablet top bars still show the Avenue mark, and inner pages still show the facility wordmark. The e-mail asked only for "the top". Q-P7 asks the client.

## 2. Home as an operating platform
- **Client:** Home should read as a business workspace, in the client's own wording:
  - a time-of-day greeting with the member's first name;
  - the title "Your Business. Your Workspace.";
  - a short lede;
  - "Make a Reservation" and "View My Reservations";
  - "Upcoming Reservations", with the next reservation, when it starts, when entry opens, today/time, how many more, and "View Booking";
  - an "Open Calendar" showing which days and times are available.
- **Interpretation and code:**
  - The greeting is "Good morning / afternoon / evening, {first name}." on the facility clock. It is in `HomeView.tsx`, shown above the title in `RefUi.tsx` `HomeHero`.
  - The title and lede use the client's exact wording.
  - The two buttons are in the hero: "Make a Reservation" is the primary, "View My Reservations" the secondary.
  - "Upcoming Reservations" is one card, built by `nextReservationLines` in `src/avenue/ui-view.ts`. It shows:
    - "Starts in … / Ends in …";
    - "Entry opens …" (from the existing entry-window rule);
    - "Today / Tomorrow / day, start – end";
    - "Waiting for Flavors to confirm" while the reservation is pending;
    - "+N" for the other upcoming reservations;
    - "View Booking", which opens it in My reservations.
    - Empty state: "No upcoming reservations."
  - "Open calendar" lists the next 7 days in words, using `openDayText` in `ui-view.ts`: "Free all day", "Busy 2:00 – 4:00 PM", or "Open all day · some equipment busy …". A day counts as busy when every cooking unit is taken or a private event holds the facility. It is checked in 30-minute steps from now, against approved reservations only. Tapping a day opens Reservations on that day. The wording and the 30-minute check are **[PROPOSED]** (Q-P6).
- **Removed from Home**, to keep only what the client named:
  - the date line, the "Open 24 hours" pill and the eyebrow;
  - the quick-shortcut row;
  - the "Your month" figures (plan hours, documents, balance due);
  - the "My plan" card;
  - the notice rail and the "Latest notices" card (the announcement bar now also shows on Home);
  - the "Coming up" 7-day agenda;
  - the "Kitchen right now" photo tiles;
  - the live-session ring card with Extend and Check in.

  All of these are still reachable from their own pages (My reservations, Membership, Billing, Documents, Notices, Check in).
- **Kept:** the "renew your document before you can make a reservation" note, and the one attention banner (documents and flags).
- **Rule tension:** the two hero buttons repeat the phone tab bar. The client's wording wins over the "no duplicate shortcuts" UI rule for these two buttons.

## 3. "Book" becomes "Reservations"; four reservation types; no whole kitchen
- **Client:**
  - Rename "Book" to "Reservations".
  - The types are: Cook Station, Private Event, Client Tasting, Annual Food Safety Inspection.
  - The client does not want "whole kitchen" booking, which lets one member take over the kitchen.
- **Interpretation:**
  - Every member-facing word changes: nav, page titles, buttons, empty states, alerts, dialogs and hold messages.
  - Internal names stay (`book`, `BookFlow`, the list and column names).
  - The phone tab bar says "Reserve" and "Upcoming", because "Reservations" does not fit at 343 px.
  - Whole kitchen is removed from member reservations.
  - The "Dining room only" option is gone, because it is not one of the four types (Q-P5).
- **Code:**
  - `src/avenue/bookingFlow.ts` defines `ReservationKind`, `RESERVATION_TYPES` and `selectionToRequest`.
  - The reservation types map to these requests:

    | Type | Request |
    |---|---|
    | Cook Station | Kitchen + the picked equipment |
    | Private Event | Whole facility, no equipment (BKG-17, staff review as before) |
    | Client Tasting | Dining + the picked equipment + guest count **[PROPOSED]** (Q-P1) |
    | Annual Food Safety Inspection | Kitchen + the picked equipment **[PROPOSED]** (Q-P2) |

  - The type name goes into the intake item's Title (`booking.ts`; no flow reads Title), so staff can see it on the request.
  - `BookFlow.tsx` has the type picker with no whole-kitchen choice.
  - The unused `BookBoard.tsx`, which still offered whole kitchen, was deleted.
  - Renames are in `AvenuePortal.tsx`, `MyBookings.tsx`, `MonthCalendar.tsx`, `MoreSheet.tsx`, `profile.ts`, `home.ts` and `ui-helpers.ts`.
- **Not changed:** prices, hour use, and the rules for who may book what. The type does not change member-hour use (Q-P4). Which equipment a Cook Station may include is unchanged (Q-P3, including the baker / mixer-and-prep-table case in the e-mail).

## 4. Equipment already booked by someone else (Cook Station)
- **Client:**
  - When a member picks equipment that is already booked, warn them.
  - Offer three choices: pick another time, pick other equipment, or request assistance.
  - With "request assistance", the admin can ask the current holder whether they would share.
- **Interpretation:**
  - Busy equipment can now be added. Before, it was greyed out and silently dropped.
  - Reservations then shows one panel listing the clashing equipment, with three buttons:
    - **Pick another time** opens the start-time picker.
    - **Pick other equipment** removes the clashing items.
    - **Request assistance** lets the member send anyway.
  - The member cannot send while a clash is unresolved.
  - With "Request assistance", the review screen shows a "Shared equipment" line. Sending creates the reservation request and also one support message (category Booking, subject "Request assistance: shared equipment"). The message names the equipment, the time and the request id. It never names the other member, and the member never learns who holds the equipment.
- **Flows (checked, not edited):**
  - "Booking request → Pending booking" already puts every member request that it does not refuse into staff review as Pending. An equipment overlap is not a refusal, so the request reaches staff.
  - "Support message to case" already accepts category Booking.
  - **No flow change is needed.**
  - The request's `StaffNote` was deliberately not used for this note, because on approval it becomes `OverlapNote`, which is e-mailed to the other overlapping members.
- **[PROPOSED], not built:**
  - Copy the request Title (the reservation type) to `AvenueBookings`, or show it in the staff app, so staff see the type next to the booking.
  - A member can still write `StaffNote` on an intake item, and the approval e-mails it as `OverlapNote`. A flow should take `OverlapNote` only from staff.
- **Code:**
  - `equipmentClash` and `assistanceMessage` are in `bookingFlow.ts`.
  - The clash panel (`data-testid="clash"`), the review line and the two-step send are in `BookFlow.tsx`.
  - `EquipmentList.tsx` lets busy units be added and labels them "Add X (busy …)".
  - Styles are in `Site.module.scss` (`.clash`: a hairline, not a box).

## 5. Follow-up, 4 Dec 2026 (staging 1.17.27.0, built, NOT deployed)
Developer's review of 1.17.26 on staging: text over the photo and the hero buttons were hard to read, Home looked small and empty, the Avenue logo should be only in the footer, the word "booking" must not appear anywhere a member can see, and all copy must follow the client's principle ("Avenue provides the infrastructure. The client (Flavors) provides the environment. The user conducts their business (Member).").

### Client e-mail, sentence by sentence
| Client sentence | What the portal now does | Screen | Status |
|---|---|---|---|
| "Avenue provides the infrastructure. The client (Flavors) provides the environment. The user conducts their business (Member)." | Flavors logo at the top of every page (colour on light, white over a photo, the F mark where the slot is square: collapsed sidebar and loading splash); Avenue only as "Powered by Avenue" in the footer. | All | done |
| "I added our Flavors Culinary Hub Hyattsville logo files so it can added where the Flavors text logo is at the top to identify the location" | One `BrandLogo` component (`tone` color or white, `variant` wordmark or mark), no CSS filters: colour wordmark in the sidebar (192 px), light top bar (phone 168 px) and page heads; white wordmark only in the top bar twin shown over the phone Home photo; F mark in the collapsed sidebar and on the loading splash. Artwork from the client's AI and PSD files. | All | done |
| "the opening language places too much focus on a singular function of booking equipment. Makes it sound like a kitchen rental marketplace" | Home opens with the client's greeting, title and line; reservations are one of four columns in the client's own words (reservations, facility resources, compliance, community). "Renter" in the event checklist is now "Member". | Home, Events | done |
| "Booking is one function within that environment. The dashboard should establish that broader experience" | Home: full-width photo with the client's words, then four columns: Manage your reservations, Access facility resources, Maintain your compliance, Stay connected to your culinary community, each with a live status line and a link; then Upcoming Reservations and This week. | Home | done; status lines [PROPOSED] |
| "Good afternoon, Tech." | "Good morning / afternoon / evening, {first name}." on the facility clock. | Home | done |
| "Your Business. Your Workspace." | Exact title. | Home | done |
| "Manage your reservations, access facility resources, maintain your compliance, and stay connected to your culinary community." | Exact line under the title again (client e-mail, 4 Dec; the 1.17.28 removal is reversed). | Home | done |
| "Add two buttons: Make a Reservation / View My Reservations" | Exact labels; solid gold primary and solid white secondary on the photo. | Home | done (full-width photo, developer's pick 4 Dec) |
| "Upcoming Reservations" / "Your next reservation" / "Starts in 2 h 1 min" / "Entry opens 2:30 PM" / "Today, 3:00 PM – 6:00 PM" / "+10" | Larger block: label, Starts in (36/44), Entry opens, day and times, "+N more reservations" and View Reservation; calm empty state "No upcoming reservations." | Home | done |
| "View Booking" | "View Reservation" (developer, 4 Dec: no "booking" anywhere). | Home | done (wording changed on the developer's instruction) |
| "Add Open Calendar so member can see what days/times are available – seeing what equipment is in use is of no value without see if a full reservation is available" | Home section "Open calendar": seven large day tiles (104 px, 76 px on phone) with Free, Some busy or Busy; "See the full calendar" and each tile open the Open calendar page. | Home | done; wording and 30-minute rule [PROPOSED] (Q-P6) |
| "adding a Cook Station as one of the option and then allowing the user to select the equipment" … "another user could come and choose Cook Station and select unreserved equipment for that same time" | Cook Station is built from equipment; other members can reserve the rest at the same time. | Reservations | done |
| "if it's a double booking for the same equipment – they will get an alert that this equipment is already booked for that time and it will allow them to either select another time or equipment or request assistance from the admin" | Alert "{equipment} is already reserved at this time." with Pick Another Time, Pick Other Equipment, Request Assistance; assistance sends Flavors one message naming the equipment, never the other member. | Reservations | done |
| "A Cook Station booking can also book only prep tables and/or the mixer *this happens with out bakers) which would leave all other equipment available for 1-2 other companies" | A Cook Station can hold only the picked units; whether prep tables alone (with no cooking unit) are allowed is still open. | Reservations | question (Q-P3) |
| "The Home Screen needs a bit of work to make it useful and clean for a user. Too busy right now" | Home holds only the client's items: hero with greeting, title, line and two buttons; Upcoming Reservations beside Open calendar (equal columns on desktop, stacked on phone); the setup alert row only while documents are missing. Removed: the four theme columns, Facility resources, Your compliance, Your plan this month, Community. | Home | done |
| "Book- Change to Reservations" | Every member-facing "book/booking/booked" is now reservation / reserve / reserved; a test fails on the word anywhere a member can see. | All | done |
| "Cook Station, Private Event (uses the dining room and kitchen- no other bookings can be added …), Client Tasting (uses the dining room and kitchen), Annual Food Safety Inspection" | The four types; Private Event reserves the whole facility. | Reservations | done; Client Tasting and Inspection details Q-P1, Q-P2 |
| "I don't like the whole kitchen options as it makes it too easy for someone to try and monopolize the entire space." | No whole-kitchen choice for members. | Reservations | done |
| "Add Open Calendar …" (the full calendar) | Done on its own page: "Schedule" is renamed Open calendar (phone tab "Calendar"). Desktop and tablet: a week by hours with free, partly busy and private-event windows in words; a free block opens Reservations with that day and start filled in. Phone: a date strip and a list with Reserve. Device time zone; no start in the past. Blocks under 90 minutes show one line; the detail is in the tooltip and label. | Open calendar | done on its own page |
| (developer, 4 Dec: hero "too dark") | Lighter hero: a scrim only behind the copy, the photo natural on the right (desktop clear from 76 %, tablet .1 at the edge); phone darkens from the bottom (now to 400 px, to fit the client line) with a short top band behind the white logo. Contrast at the scrim's lightest point (.68, .60 for the logo) over a pure white photo pixel, computed and pinned by a test: at least 4.5:1; not re-measured in the browser after the line returned (UNKNOWN on screen). | Home | done |
| (Home sections, 1.17.27) | Superseded by the row above: the extra sections were removed on the client's e-mail. | Home | superseded |
| Tests | 619 tests pass in `npm run build:staging` and `npm run build` (1.17.30.0, 4 Dec, run on this Mac). | All | done |

### What changed in 1.17.27.0
- Photo hero (developer, 4 Dec: the photo fills the screen left to right, not top to bottom): full width, flush with the sidebar and the screen edge, no radius; 460 px desktop, 420 px tablet, 520 px phone. Scrim at least .86 dark for 470 px from the bottom (desktop masked to the left 760 px so the right of the photo stays clear; tablet lets the right edge show), so white text is at least 5.4:1 even over a white pixel. Greeting 16/24, title 52/60 (44/52 tablet, 36/44 phone), the client's line 18/28 at most 640 px (17/26 phone); stacked full-width 44 px buttons on phone. Sidebar logo 192 px; phone bar logo 168 px, white over the photo's dark top band. Secondary on the photo is solid white with dark text. The phone sheet's upward shadow, which greyed the hero buttons, is removed.
- Root cause of the unreadable hero: two older `!important` scrim rules (a near-clear one and a light vertical one) silently replaced every newer scrim. Both removed; a style test now fails if any `!important` scrim returns.
- Tablet top bar: the bar logo is 122 px at tablet width and the five links can shrink and scroll inside the bar; at 768 px the avatar had been pushed 10 px off the page.
- Buttons everywhere: the secondary is white with a 1px teal edge (was a pale fill that disappeared on white cards); the attention banner's action uses it too.
- Home below the photo, on the same page: the setup alert as one slim row; four columns with the client's phrases, each with a line icon, a status line and a link 8-12 px under it (My reservations, Storage, Documents, Notices); **[PROPOSED]** status lines: next reservation or "None coming up", "Storage, events, policies", "N of M documents current" (amber until all are current), the latest notice title. Then Upcoming Reservations (the next reservation, or "No upcoming reservations." with a Make a Reservation link) and This week (seven 84 px tiles like the Reservations date strip, a scrolling strip on phone), side by side on desktop. At a glance and Open calendar are removed.
- Logos: Flavors at the top (sidebar, top bar, page heads); Avenue only in the footer as "Powered by [Avenue logo]" after the copyright. The loading splash still shows the Avenue logo (shown before any page or facility is known).
- Words: no "book", "books", "booked", "booking", "bookings" in any member-visible text, aria-label, title or file name (the calendar file is now `flavors-reservation-YYYY-MM-DD.ics`). The deep link accepts `?reservation=` and still accepts `?booking=` from e-mails already sent. Internal names unchanged; the support category value stays `Booking` (flows read it) and is shown as "Reservations".
- Tone fixes: "Renter" → "Member" in the event checklist (this departs from the paper document's wording; the client's principle wins), "Reserved by another company" → "Reserved by another member", "request a slot" → "send a request", "Reserve kitchen time" → "Make a Reservation", "You cannot reserve kitchen time" → "You cannot make new reservations", clash buttons in Title Case like the client's buttons.
- Tests: 616 pass in `npm run build:staging` and `npm run build` (1.17.27.0, 4 Dec). Style pins: hero heights and type, no scroll cue or viewport-height hero, the scrim, four columns with hairlines, compact day tiles, link gap. Seen with the local bundle as TDDAdmin at 1470, 768 and 390 px (768 and 390 in same-origin frames); not seen on a real phone, and not deployed.

### Member-visible text that still says "booking" and comes from data or flows (not changed here)
- Compliance hold Outcome written by the flow, shown on Home and Documents as the "how to" text: starts with `Booking hold` (the portal matches this prefix).
- Booking intake Outcome texts (`flows/expressions.md`): "Refused automatically: only Flavors staff can book for another member.", "Refused automatically: the facility is booked for a private event at this time."
- Check-in Outcome: "Not recorded: this is not one of your approved bookings".
- E-mails: reminder subject "Reminder: your Flavors booking starts at …"; end reminder subject "Your Flavors booking ends at …" and body "Your booking ends at …"; decision e-mail link text "Open your booking" with `?booking=` (`flows/PROPOSED_FLOW_CHANGES.md`).
- SharePoint data: notice titles and bodies, equipment names and any staff-written text are shown as written.

## Tests and checks
- Builds:
  - `npm run build:staging` (1.17.25.0): 595 tests pass, 0 fail.
  - `npm run build`: 595 tests pass, 0 fail.
- New tests cover:
  - the four types, no whole kitchen, the Client Tasting payload;
  - the clash panel, its three choices and the assistance message;
  - Home's greeting, buttons, next-reservation card, empty state and open calendar;
  - `openDayText` and `nextReservationLines`;
  - style pins in `styleRules.test.ts`: logo slot, sidebar switch with no background, open-calendar and next-card grids with `min-width: 0`, a clash panel that is not a box, and a hero button that is not glossy.
- Seen on screen with the local bundle on the staging page as TDDAdmin (nothing sent):
  - phone 343 px: Home;
  - 1440 px and 768 px, in a same-origin frame: sidebar logo, navigation, Home and the Reservations type picker.
- **Not seen:** the clash panel, the Client Tasting flow, and the "Upcoming" phone tab label after its last change. These are covered by tests only.


### Check against the client's points, 4 Dec 2026 (1.17.30.0)
| Point | Status |
|---|---|
| Logo (Flavors at the top, Avenue only in the footer) | done |
| Reservations, not Book | done |
| The four types; Private Event is the whole facility | done |
| No whole-kitchen option | done |
| Cook Station built from the equipment the member needs | done |
| Double-reservation alert with three choices (another time, other equipment, request admin assistance) | done |
| Baker case (prep tables and/or mixer only) | open: prep tables with no cooking unit still Q-P3 |
| Open calendar (Home section and its own page) | done |
| Home: only the client's items | done |
