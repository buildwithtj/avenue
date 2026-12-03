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
