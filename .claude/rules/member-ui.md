# Member portal UI rules

Source: the developer's instructions, 30 Nov to 1 Dec 2026, and the design gallery they approved (photo card A, Fraunces + Manrope, pill buttons, fading skeleton). These apply to `apps/member-spfx`. The Power BI report has its own palette and is exempt from the colours here.

## Look
- **Fonts:** Fraunces for page titles, section headings, key figures and photo-card titles; Manrope for everything else. Set only through the two font variables.
- **Type scale:** page title 36/44 (28/36 phone), key figure 28/36, section 20/28, body 16/24, label 13/20. Nothing smaller than 11px, and 11px only for tab-bar labels.
- **Spacing scale:** 4, 8, 12, 16, 24, 32, 48. Card radius 16, card padding 24 (16 phone). Equal-width grid columns.
- **Buttons:** full pills, 44px high, Manrope 600 15px, press animation (scale .96, 140ms). Icon-only buttons are 44px circles. Disabled is grey. No gloss, gradient or sheen. Hover styles only inside `@media (hover: hover)`.
- **Photos:** rounded, never square, never framed. Tiles use style A: photo fills the card, radius 16, title over a dark fade, tag bottom right, fixed height per breakpoint (240 / 200 / 180). Thumbnails are 96×72 (64×48 phone), radius 12.
- **Cards:** one level only. Inside a card use spacing and 1px `#e6ebee` dividers, never boxes inside boxes. Colour goes in a 40px circular icon, not in tile backgrounds.
- **Loaders:** a five-bar wave for small waits and busy buttons; skeleton blocks that fade in and out for sections and pages. No spinners, no static placeholders.
- **Bottom tab bar (phone):** 56px plus the safe area. **Footer (developer, 4 Dec, taller allowed):** dark ink band. Top: the Flavors white wordmark with place, kitchen time and Message Flavors, then link groups (Help and policies, Your account, At Flavors) in 4 columns on desktop, 2 on tablet, brand over 2 columns on phone. Bottom, under a hairline: "© B Street HQ" left, "Powered by Avenue" right. Links 15/24, labels 13/20, no cards, icons or More links pill; only screens the member's nav allows.

## Exception: checklists (developer, 3 Dec 2026)
- Arriving, Leaving, Wellness and the event checklists are laid out like the client's paper document: compact tables (✓, #, Item / Question, Response / Result / Temperature, Notes), the document's own headings and wording, small 16px square answer boxes in 32px-tall labels (36px on phones), 14px text, a 36px pill Send button, no cards. This overrides the 44px button, card and type-scale rules above for those screens only (`ChecklistTable.module.scss`, pinned in `styleRules.test.ts`). Below 600px each row stacks (number and text, then answers, then notes); no horizontal page scroll.

## Layout and engineering
- Every photo goes through the one shared image component, which reserves its box. No absolute positioning, no `height: auto` without a sized wrapper.
- Every list row has a text column with `min-width: 0` and fixed media and action columns. Nothing relies on content size to stay inside its card.
- No redundant controls: one Book button on Home, no duplicate shortcuts for things already in the nav.
- No dead controls. A disabled control says why. Every control has loading, empty, error and disabled states.
- Footer sits at the bottom of short pages; nothing hangs mid-screen; no horizontal page scroll at any width.
- One date picker for all sizes: a scrollable, draggable strip centred on the selected day, same tile shape on phone and desktop, real gaps between tiles, faded ends, no card behind it.
- Booking lists: one card per date; inside it each booking is a block under its time, separated by a hairline.
- Availability is stated in words ("Free all day", "Busy 2:00 – 4:00 PM", "Free at your time"), not by an unlabelled bar.
- Text is short. A review or summary screen is scannable: labels over values, not paragraphs.

## Time
- Times are shown and entered in the device's time zone and stored as UTC. Book shows the zone, and shows the kitchen-clock time when it differs. A start earlier than now cannot be picked or sent.
- Money periods (plan month, collection day, invoice dates) stay on the facility's calendar.

## Process
- Build with tests; add a style test for every rule that can be pinned.
- A build is not ready until it has been looked at on the staging page at desktop, tablet and phone width. Say what was not checked.
- Deploy to staging only on the developer's word. Never deploy to the live page.
