# UI fixes, 29 Nov 2026 (code-level audit, 1.16 candidate)

Scope: `Site.module.scss` and `Ref.module.scss` only. Nothing was built, run or viewed in a browser. Both files compile with sass (checked). All new rules are in a block marked "1.16 UI fixes" at the end of each file. Cascade claims come from reading the stylesheets and from a small script that picks the winning `border-radius` per class; none of it has been seen on screen.

## Fixed (selector = in the 1.16 block)

| # | Page | Element | Problem | Fix | Selector |
|---|---|---|---|---|---|
| 1 | Book, My bookings | Date arc bubble | Gold "Today" dot (bottom 4 px) overlaps the booked-time line | Dot moves to the top-right corner of the bubble | `.site [data-arc] > [role='option']::after` |
| 2 | Home | "Upload documents" in the expanded attention list | `.attnList` is a direct child div of `.attn4`, so it inherited the banner grid (auto / 1fr / auto); its rows landed in separate columns and the button text wrapped | `.attnList` is one column, each row is its own 3-column grid, buttons `nowrap` | `.site .attn4 > .attnList`, `.site .attn4 > .attnList > div`, `.site .attn4 .linkBtn` |
| 3 | Messages | "Received" echo in a sent bubble | `small` dimmed to .85 and the footer to .85 again (about 4:1 on the lighter end of the gradient) | Opacity 1, white | `.site .msgMine small`, `.site .msgMine .msgOutcome`, `.site .msgMine .msgFoot` |
| 4 | Schedule week | Day boxes | Row heights not guaranteed equal; "Today" pill wrapped the head on 7 columns, pushing that box's entries down | `align-items: stretch`, `grid-auto-rows: 1fr`, box `height: 100%`; head `nowrap`; pill sits on the box's top edge (no layout effect) | `.wkGrid`, `.wkBox`, `.wkHead`, `.wkToday .wkHead em` |
| 5 | Schedule week | Past day boxes | `opacity: .7` took grey 12 px text under 4.5:1 | Grey background, solid text colours (>= 5:1) | `.wkPast`, `.wkPast .wkDow` etc. |
| 6 | Schedule week | Box | No focus ring on the focusable gridcell | 2 px ink outline | `.wkBox:focus-visible` |
| 7 | Schedule month | Out-of-month day number | #A3ACB5 on #FAFAFB, about 2.3:1 | #66707C (about 5:1) | `.mcCell.mcOut` |
| 8 | Many | Cards at 4 / 9 / 10 px | Leftovers from earlier layers: `cwCase cwBanner nmItem nmPkg nmQuote mbUsage mbSent blOverdue` (9 px !important), `biNext blBalance wlCard jnResume jnPlan jnDay jnSum bfEmpty cwCat problems` (4-10 px) | 14 px | see block ("Radii") |
| 9 | Many | Sheets, menus, toast, file chip | `sheetCenter` 6 px, `menu`/`bellMenu` 4 px, `toast` 4 px, `tkFile` 10 px | 16 / 14 / 14 / 12 px | `.site .sheetCenter`, `.menu`, `.bellMenu`, `.toast`, `.tkFile` |
| 10 | Many | Buttons and chips at 6-7 px | `chipToggle` 6 px, `cwYes`/`cwSkip` 7 px !important, `bkModes` 7 px !important with 5 px buttons, `wlYes`/`wlNo` 4 px | 999 px pills (same as `.segmented`) | `.site .chipToggle`, `.cwYes`, `.cwSkip`, `.bkModes`, `.wlYes`, `.wlNo` |
| 11 | Home | Attention banner and buttons | 9 px banner, 7 px buttons | 16 px banner, 999 px buttons | `.site .attn4 > div`, `.site .attn4 .linkBtn` |
| 12 | My bookings (phone) | Date panel | Full-bleed white band, `border-radius: 0 !important` | Rounded 16 px card, no negative margins | `.site[data-size='phone'] .datePanel` |
| 13 | Desktop sidebar | `workspace-switch`, `help-card`, `nav-item`, `icon-button`, `nav-count` | 9 / 7 / 6 / 10 px | 14 / 12 / 999 px | Ref block |
| 14 | Phone | Bell, profile chip, `iconBtn`, `tkRemove`, `chipToggle`, `segmented` buttons, Check-in halves, footer "More", Schedule unit and "Move to" buttons | 32-40 px; the 44 px rule only applies on `(pointer: coarse)` | 44 px by width | `.site[data-size='phone'] ...` |
| 15 | All | Focusable elements without their own ring | Several rely on the UA default | Low-specificity (`:where`) 2 px ink ring; every existing ring still wins | `:where(.site) :where(...):focus-visible` |
| 16 | Cleanup | `Site.module.scss` lines 1204-2171 | A 968-line exact copy of lines 200-1167 sat in the file (everything between them was identical). Compiled output checked: the same rules in the same order, minus the duplicates | Deleted the second copy | (removed) |

## Found, not changed (decide or check on screen)

- Leaf radii on phone (`26 10 26 10`, `30 10 30 10`, `34 12 34 12`, `20 8 20 8`, `16 6 16 6`) on `moreTile`, `scUnit`, `bkUnits li`, `bfPrep`, `kpi-card`, `schedule/occupancy/tenants-card`, `module-view`, `notice-slide`, `ns-tile`: a deliberate phone style that contradicts the 14-16 px standard. Left as is. If the standard wins, replace with 16 px (several have `!important`).
- Other 0 radius, intentional: `.tabbar` container, `.msgChatFull`, `.mbTickets > li .mbTicket` (flat rows with dividers, phone), `.ntRows`, `.site`.
- `.msgRow` / `.msgTopic` / `.msgChat` at 22-26 px: consistent within Messages, not the card scale.
- `DateSelect.module.scss` (not mine): the desktop week pills (`.pill`) have the same Today-dot overlap as the arc. Cleanest fix there: change `.today::after` to `top: 5px; right: 6px; left: auto; bottom: auto; margin: 0`. My Site rule only covers the arc and flat bubbles.
- Duplicate or conflicting rules for the same element (last wins): `.mbNote` (14 px, 62ch vs 12 px), `.pageTitle`/`.rTitle` (27 px, 26 px !important, 22 px phone), `.greeting-row h1`, `.eyebrow.page-logo` (margin set in Site and Ref), `.tabOn .navIcon` (four stacked definitions, 1.15.8 wins), `.bell` (six definitions, 36 / 40 px), `.iconBtn` (36 / 40 / 44), `.btn` (7 px then 16 px), `.mcCell.mcSel` (12 px inside a square grid).
- Backdrop-filter still present in older rules (`.bfBar.bk7Bar`, the phone Home `.bell`); not touched (task: no additions).

## Dead rules (no class in any .tsx, checked by substring over `src/`; not removed, they sit in comma lists across layers)

Site: `monthStrip`/`monthDay`/`monthFill`/`monthOk`/`monthWait`/`monthMixed`/`monthTime`/`monthNext`/`monthFocus`/`monthBooked`/`monthToday` and `bkDays`/`bkDayOn`/`bkDayToday`/`bkMon` (replaced by the date arc), `mbSheetHead`, `mbSheetTime`, `mbWin*`, `mbWindows`, `mbPlates`, `mbSlip`, `bk7Intro`, `tkBubble`/`tkMine`/`tkTheirs`/`tkHead`/`tkMeta`/`tkChip`/`tkOpen`/`tkAnswered`/`tkClosed`/`tkBad`/`tkPair`/`tkAttach`/`tkAdd`, `dcSummary`/`dcList`/`dcRow`/`dcUpload`/`dcMain`/`dcChip`/`dcOk`/`dcWait`/`dcSoon`/`dcBad`, `hx*`, `nm*` (`nmHead nmSub nmCard nmDot nmThread nmMsgs nmMine`), `pg*`, `bento*`, `kpi*` (`kpis kpiLabel kpiNum kpiCap kpiBar kpiOver kpiChip kpiLink`), `rHead*`/`rEyebrow`/`rTitle`/`rDot`/`rLede`/`rBtn`, `heat*`, `grp*`, `rs*` (`rsTrack rsRail rsFill rsTick rsHandle rsThumb rsBubble rsLabels`), `flowSteps`, `flowNote`, `msgFab`, `msgListHead`, `footCta`, `footBrand`, `bfTicket`, `bfLayout`, `bfMain`, `bfSummary*`, `bfTitle`, `bfSlots`, `bfSlot`, `wkBody`, `wkSide`, `wkModes`, `pillOk`/`pillWait`/`pillBad`, `bookPill`, `cartCard`, `sideLogo`, `sideSub`, and others in the script output (full list kept in the audit scratch file).
Ref: `brand-*`, `insight-*`, `donut*`, `occupancy-*`, `tenant-*`, `location-*`, `module-tenant-*`, `module-split`, `module-settings`, `booking-modal`, `modal-backdrop`, `modal-heading`, `notification-popover`, `page-footer`, `ring-*`, `kpi-ring`, `kpi-unit`, `kpi-change`, `cl-dot(s)`, `util-*`, `mini-bars`, `bar-active`. (`is-done`, `is-now`, `is-current`, `is-expiring`, `is-waiting`, `is-expired`, `is-missing` and `art_*` look dead but are built dynamically in `DocumentsView.tsx` and `EquipmentArt.tsx`; keep.)

## Suspected, needs a browser

1. Selected arc bubble: with the dot at top-right, check it does not clash with the weekday label on a 56 px bubble (`WED` is about 30 px wide, centred).
2. Week day boxes at 7 columns (about 106 px content): does "10:00 AM - 11:30 AM" wrap to two clean lines, and does the "Today" pill on the top edge look right (it sits 9 px above the box, inside the 10 px row gap)?
3. `grid-auto-rows: 1fr` makes every row as tall as the tallest one, not only boxes in the same row. Say so if you want per-row only (use `align-items: stretch` alone).
4. Home attention list: confirm rows look right at 390 px, with and without the urgent (red) variant.
5. 44 px bell/chip on phone: check the top bar height still fits (36-40 px before), and the Home hero state where the bar floats over the photo.
6. Phone date panel is now a bordered card with a 12 px gutter; check it against the Book date arc, which is still an edge-to-edge band (`.bkDateCard`).
7. Pill-shaped `bkModes`: confirm its buttons fill the pill without clipping their active state.
8. Radius changes on the old desktop cards (nm*, mb*, cw*) apply at every width; check Events, Storage, Team, Membership, Documents on desktop.
9. Focus ring fallback: check it is not clipped by `overflow: hidden` parents (arc, scroll rows, sheets).
10. Removing the duplicate 968-line block: the only element that could differ is anything styled by both the removed copy and the `.mbd*` sheet rules (none shared a selector), so My bookings details should look identical.
11. Text on the sent-message gradient: Received / outcome echo should be white at full opacity; confirm it is readable on the lighter end (#1a7083).

Tests: not run (the build is owned by another agent). The new CSS adds no font-size under 12 px and no `:hover` outside a `(hover: hover)` line, which are the two `styleRules` greps.
