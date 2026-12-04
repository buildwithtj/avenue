# Staff app UI v2: rules a screen must satisfy by construction

Applies to every new or rebuilt staff screen. Source of truth for builders: `gen.py` (generated from `.private/staff-ui/next3/src/*.py`). Reference screens: Dashboard, Requests, Approved, Settings (card style); Schedule, Reserve (flat style). Automatic checks live in `check.py` (`check_v2`, `check_v2_rules`); `python3 check.py` must pass.

## Scope and safety
- Staging app only ("Avenue Staff Console (Staging)", account Avenue Automations). Never the live app.
- Change layout only. No data formula, Patch, Filter, Navigate or OnSelect changes. Every functional control on the old screen exists on the new one: write a function map (control, purpose, formula) before and after, and diff them.
- No write actions in preview or testing: no Approve, Cancel, Keep, Extend, Save, Reserve/submit, switch flips, Set up Stripe, Refresh status.
- Never repaste Screen24 (Data admin). Never paste into a screen you are not rebuilding.
- Regenerate, then prove every other `screens/*.pa.yaml` is byte-identical (`shasum -c` against a saved baseline).

## Structure (identical on every screen)
- Header, top nav, tab row, phone bottom bar, row design, pills, icons, fonts (Segoe UI), sizes, spacing and breakpoints (1024 / 900 / 600) exactly as built: use `shell_v2`, `rowcol`, `box`, `pbtn`, `txt`, `gal`, `gthumb`, `rule`. Do not restyle them.
- Controls only inside the root container tree (root container and timers are the only top-level controls).
- New screens are flat: no large background card. Sections are `flat(...)` blocks directly on the page; header, tabs and bottom bar unchanged.
- One column below 900 wide; side-by-side only at the wider breakpoint. No horizontal scroll at 1366, 1024, 768, 390.
- Actions sit next to the content they act on (action at the end of its form or row, not in a distant toolbar).
- No empty gaps: a spacer or hidden row must not leave blank height on phone (hide the spacer with a width test, hidden sections take no space). Check button rows (day buttons, view buttons) at 390.

## Text
- Variable text: AutoHeight label (never a fixed-height box). One-line labels: Wrap off and height at least 1.3 x font size.
- Never clip. "..." only for a single-line chip or tag where the rule allows it; names do not get it.
- Unit and equipment names wrap to two lines on phone (AutoHeight), tag stays aligned; give the name the full row width on phone.
- Dates and times: date on one line, time range on the next (`when2`/`win2`). Use `nb()` so a no-break space (`Char(160)`) sits before AM/PM in every label that formats `h:mm AM/PM`.
- Member shown by business name (fallback: e-mail text before "@"). The e-mail appears once, as helper text, never repeated in the same view. On narrow widths a dropdown shows the business name only.
- Hint text must suit touch on narrow widths: no "Ctrl/Cmd-click", "hover" or "right-click"; say "tap". Keep the desktop wording on wide screens via `If(PHONE, ..., ...)`.
- Short copy. Labels over values; no paragraphs in summaries.

## Controls
- Toggles: `tog(...)` only (uses `TOG_STYLE`: teal on, neutral grey off, white handle). Never set toggle colours per screen.
- Dropdowns, date pickers, list boxes: `pick(...)` / `LB_STYLE` only. The shared style gives light neutral chevron/calendar background, teal icon, teal hover/selection, field-matching border and focus border, and padding-right for the chevron so text never sits under it. Date pickers have no HoverBorderColor/PressedBorderColor (paste error PA2108): never add them.
- Dropdown display values must fit at 390 wide: shorten on phone (`If(PHONE, short, long)`), keep the full value in helper text or the selected record.
- Buttons: `pbtn`/`btn` pills, 44 high on phone. Literal button text must fit its width (checked).
- `btn()` quotes plain text. A formula text (`If(`/`Switch(` or anything else) must be assigned after building: `e.props['Text'] = '<formula>'`. Only text starting `If(` or `Switch(` is auto-detected as formula; others silently become literal text (this broke the Schedule week and calendar buttons).
- Empty, loading and disabled states exist for every list and button; a disabled control says why.

## Responsive
- Use `PHONE`, `App.Width` breakpoints and formula heights (`hug()`); same thresholds as the built screens. Phone: one list per day / one column, action at the end, 52 px calendar cells with day number and count only.
- Check at 1366, 1024 (iPad mini), 768 and 390 (iPhone 12/13/14), including every view/tab on the screen (Schedule: Calendar, Day by equipment, 7 days).

## Studio paste procedure (per screen)
1. `python3 check.py` passes; `LC_ALL=en_US.UTF-8 pbcopy < screens/<file>.pa.yaml`.
2. In the tree search box type the screen's root container name (e.g. `sc_sch`). Click it. Read the footer breadcrumb ("ScreenN > root"): it must be the screen you are rebuilding. Only then Cmd+A and Delete. If the wrong screen is selected, Cmd+Z at once and re-check. (A mis-selection once emptied Reports.)
3. Click the empty canvas, Cmd+V. Wait for the "Please wait" dialog to clear (2 to 10 minutes). If an error dialog appears, press "Show more", fix the generator, regenerate, repeat from step 1 for that screen only.
4. Save (Cmd+S) after each screen, before touching the next.
5. App checker: warnings only (delegation), zero errors. Preview once per screen at the widths above. Publish once at the end; record version and time; rollback is the previous live version.
6. Leave the author's edit tab open if "Leave site?" appears; report it.

## Automatic checks in `check.py` (V2 files)
- No control outside the container tree; Label text is AutoHeight or Wrap off; one-line height at least 1.3 x font; literal button text fits its width.
- DropDown, DatePicker, ListBox and Toggle carry the shared style properties (chevron/icon/selection/true-fill, border, padding-right).
- Mouse-only wording (Ctrl/Cmd/hover/right-click) must have a "tap" variant.
- Label or button showing formula source as literal text (`="If(`, `="Text(` ...).
- AM/PM formatted without `Char(160)` in a wrapping label (six legacy status messages are listed in `AMPM_LEGACY`; new screens get no exemption).
- Flat screens (`FLAT_FILES`): no container shadow.
- Add each new screen file to `V2_FILES` (and `FLAT_FILES`) in `check.py` so the checks run on it.
