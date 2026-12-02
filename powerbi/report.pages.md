# Avenue report: pages to build in the web report editor

Build from the semantic model "Avenue Booking Data" (Create report). About an hour. Every measure is **[PROPOSED]** until the client confirms definitions (Q-16); put a text box on Overview: "Definitions are proposals pending B Street confirmation (Q-16). Booked hours are not attended hours. Payments are Stripe test mode."

**v8 design (1 Dec 2026, replaces the per-page layouts below where they differ; built by `python3 powerbi/build_report.py --bundle`)**
- Opening page **Welcome** (active page): "Avenue" wordmark (SVG measure `Avenue wordmark` in a table image cell; CSS reveal animation if the service animates SVG images, final state otherwise), one-line description, data refresh time, six section tiles (buttons that open each page), a "How to read this report" line, footnote.
- Every section page, same skeleton (canvas 1280×720, Fit to page, 24 px margin, 16 px gutter): header (AVENUE · SECTION label and the page question, 18–20 pt), navigator tabs (pill buttons, current page solid blue), help "i" button (hover explains the page), refresh time; Date range and Plan slicers; ONE multi-card KPI band (new card visual: label above value, 4 px accent bar, optional SVG icon, "vs last month" trends in its hover tooltip); a primary chart at 2/3 width with two supporting visuals stacked on the right; a plain footnote ("Figures are provisional and include test data…").
- Every visual: title as a plain question or statement, a one-line "how to read it" subtitle, a header help tooltip (hover "?"), and tooltip fields with plain names; the monthly hours chart also has a report-page tooltip (hidden page `tt_hours`).
- Phone layout: `mobile.json` per visual, 320 px wide: header, refresh time, KPI band (two cards per row), slicers, charts full width, navigator, footnote.
- Objects per section page 10–11 (7 data visuals) instead of 19–27; the generator fails if a page exceeds 25 objects or 15 data visuals, if text would not fit, or if internal words (IsDemo, Q-16, gaptest) are visible.

**Design rules (developer, 1 Dec 2026; override the plain styling below, content unchanged; not yet built)**
- Theme `powerbi/avenue.theme.json` (import: Visualizations > Theme > Theme settings > … > Import). Palette #2563EB, #F59E0B, #10B981, #8B5CF6, #EF4444, #06B6D4, #64748B; good #10B981, warning #F59E0B, bad #EF4444, neutral #64748B; page #F3F5F9, cards #FFFFFF, text #111827 / #6B7280, gridlines #E5E7EB; Segoe UI (Semibold for titles); callout 28, title 12, label 10; nothing under 10 pt.
- Canvas 1280×720, 24 px margin, 16 px gutters. Same skeleton per page: title 20 pt semibold + one-line subtitle (y 16–76), page navigator top right (icon + label, current page highlighted), slicers (Date range, Plan) and "Last refreshed" (measure `Last refreshed`) at y 84–140, a 4–5 KPI row (new card visual) at y 156–256, then at most 3–4 charts (y 272–696).
- Cards: white, 8 px radius, soft shadow, no border; plain-English titles; axis titles off; data labels when few points; light horizontal gridlines; legend on top; bars sorted descending; formats: thousands separators, $ 0 or 2 dp, hours 1 dp, % 0–1 dp.
- Status always colour + word/icon, same everywhere: Approved green ✓, Pending amber ◷, Declined/Cancelled red ✕. Tables: semibold header, right-aligned numbers, data bars or icon sets, sparklines for per-week/month trends. Only native visuals and shapes; icons only where they carry meaning.
- Five-second test: the KPI row alone gives the page's message.
- Build: `python3 powerbi/build_report.py --bundle` (positions, colours and fonts only in its `STYLE`/`GRID`/`FONT`). Fonts are CSS stacks (`'Segoe UI Semibold', wf_segoe-ui_semibold, helvetica, arial, sans-serif`); a bare name renders serif on a Mac. KPI cards are the new card visual (`cardVisual`): label 11 pt grey above a 28 pt semibold value, left aligned, 4 px accent bar on the left in the card's colour. Icons (RISKY `icons`): a 36 px oval `shape` in the card's accent colour at 85 % transparency (needs the `{"id": "default"}` selector on `fill`), with the glyph (✓ ◷ % ● ▲ ✕ ↺ ! $ + Σ ⚙) in a centred text box in the accent colour, vertically centred on the card's right; the card reserves that width as right padding. Trend line: a borderless card under the value showing '<measure> trend' coloured by '<measure> trend colour'. Donut total: a borderless card centred over the donut's plot area. Series colours by `dataPoint` metadata selectors (used blue, plan slate, good green, warning amber, bad red); per-status colours by `scopeId` (RISKY `status_colors`).

**On every page**
- Slicer **Date range**: `Date[Date]`, style Between, top left. Sync across all pages (View > Sync slicers).
- Slicer **Plan**: `AvenuePlans[PlanName]`, style Dropdown. Sync across all pages.
- Filters pane, "Filters on all pages": `AvenueBookings[IsDemo]` is False and `AvenueMembers[IsDemo]` is False. Leave them off while checking against the demo- seed set; switch on for B Street.

## 1. Overview
| # | Visual | Wells | Title |
|---|---|---|---|
| 1 | Multi-row card | Approved bookings, Booked hours, Utilisation %, Active members, Adoption % | Key numbers |
| 2 | Line chart | X: `Date[WeekStart]`; Y: Approved bookings; secondary Y: Booked hours | Bookings by week |
| 3 | Clustered column | X: `Date[MonthLabel]`; Y: Hours used, Plan hours | Hours used vs plan hours by month |
| 4 | Card | Revenue | Paid (test mode) |
| 5 | Text box | note above | — |

## 2. Utilisation
| # | Visual | Wells | Title |
|---|---|---|---|
| 1 | Matrix (heat map) | Rows `AvenueBookings[Weekday]`; Columns `AvenueBookings[StartHour]`; Values Booked hours; Cell elements > Background color on | Booked hours by weekday and start hour |
| 2 | Bar chart | Y `AvenueEquipment[EquipmentName]`; X Equipment hours | Equipment hours |
| 3 | Table | `AvenueEquipment[EquipmentName]`, `[Category]`, Equipment hours, Equipment utilisation % | Equipment utilisation (24-hour basis) |
| 4 | Donut | Legend `AvenueBookings[Space]`; Values Booked hours | Booked hours by space |
| 5 | Line chart | X `Date[MonthLabel]`; Y Utilisation % | Plan utilisation by month |

## 3. Members
| # | Visual | Wells | Title |
|---|---|---|---|
| 1 | Multi-row card | Active members, Onboarding members, Total members, New members | Members |
| 2 | Table | `AvenueMembers[BusinessName]`, `AvenuePlans[PlanName]`, Hours used, Plan hours, Utilisation %, Extra hours, Extra hours value | Hours vs plan by member |
| 3 | Clustered bar | Y `AvenuePlans[PlanName]`; X Active members | Active members by plan |
| 4 | Line chart | X `Date[MonthLabel]`; Y Adoption % | Adoption (members with a booking / active) |
| 5 | Column chart | X `Date[MonthLabel]`; Y Extra hours | Extra (overage) hours by month |
Plan hours multiplies by the months in the range up to today: use whole-month ranges.

## 4. Approvals and check-ins
| # | Visual | Wells | Title |
|---|---|---|---|
| 1 | Multi-row card | Decline rate, Cancel rate, Average approval wait (h) | Approvals |
| 2 | Stacked column | X `Date[MonthLabel]`; Y Bookings; Legend `AvenueBookings[Status]` | Requests by status |
| 3 | Multi-row card | Check-ins recorded, Check-ins failed, Check-ins with a critical fail | Check-ins |
| 4 | Clustered column | X `AvenueCheckIns[Kind]`; Y Check-ins recorded, Check-ins failed | Check-ins by kind |
| 5 | Table | `AvenueMembers[BusinessName]`, Check-ins failed, Check-ins with a critical fail; visual filter Check-ins failed > 0 | Members with failed check-ins |

## 5. Compliance (document measures use today's date; the Date slicer does not filter documents)
| # | Visual | Wells | Title |
|---|---|---|---|
| 1 | Multi-row card | Documents current, Documents expiring in 30 days, Documents expired | Documents today |
| 2 | Stacked bar | Y `AvenueMemberDocuments[DocType]`; X the three document measures | Documents by type |
| 3 | Table | `AvenueMembers[BusinessName]`, `AvenueMemberDocuments[DocType]`, `[ExpiryDate]`, `[Verified]`; visual filter `[IsLive]` True; sort ExpiryDate ascending | Expiry dates |
| 4 | Clustered bar | Y `AvenueMembers[BusinessName]`; X Documents expired, Documents expiring in 30 days | Members needing renewals |

## 6. Revenue (Stripe test mode until STR-06)
| # | Visual | Wells | Title |
|---|---|---|---|
| 1 | Multi-row card | Invoiced amount, Paid amount, Outstanding amount | Invoices (test mode) |
| 2 | Clustered column | X `Date[MonthLabel]`; Y Invoiced amount, Paid amount | Revenue by month |
| 3 | Stacked column | X `Date[MonthLabel]`; Y Paid amount; Legend `AvenueInvoices[Kind]` | Paid by invoice kind |
| 4 | Table | `AvenueMembers[BusinessName]`, Invoiced amount, Paid amount, Outstanding amount | By member |
| 5 | Card | Extra hours value | Extra hours at plan rate (not invoiced) |

Save as "Avenue — B Street overview" in the same workspace (saved 1 Dec 2026, id 39c6b980-06a6-425d-b66a-40bd575ba131). Members never get access (RPT-05).
