#!/usr/bin/env python3
"""
Staff-app YAML checker for Avenue Phase 1 PowerApps canvas screens.
Uses Python standard library only (no PyYAML, Python 3.9 compatible).
"""

import sys
import os
import glob
import re
import argparse

ALLOWED_CONTROL_TYPES = {
    "Label",
    "Classic/Button",
    "Classic/TextInput",
    "Classic/DropDown",
    "Classic/DatePicker",
    "Classic/Toggle",
    "ListBox",
    "Image",
    "Timer",
    "Gallery@2.15.0",
    "GroupContainer@1.3.0",
    "TypedDataCard@1.0.7", "Text@0.0.51", "TextInput@0.0.54", "NumberInput@2.9.12", "ComboBox@0.0.51", "DatePicker@0.0.46", "DropDown@0.0.45", "Toggle@1.1.5",   # Data admin form cards (Studio-made, dataadmin_cards.yaml)
    "Form@2.4.4"   # edit form for attachments (Member admin > Documents); its Attachments card is added in Studio
}

EXPECTED_NAV_BUTTONS = [
    "Dashboard",
    "Requests",
    "Approved",
    "Schedule",
    "Reserve",
    "Members",
    "Compliance",
    "Check-ins",
    "Notices",
    "Checklist",
    "Settings",
    "More"
]

ALLOWED_DATA_SOURCES = {
    "AvenueBookings",
    "AvenueBookingRequests",
    "AvenueCalendar",
    "AvenueCheckIns",
    "AvenueChecklistQuestions",
    "AvenueComplianceOverrides", "AvenueComplianceCases",
    "AvenueEquipment",
    "AvenueFacilities",
    "AvenueHoursLedger",
    "AvenueMemberDocuments",
    "AvenueDocumentFiles",
    "AvenueMembers",
    "AvenueNoticeDrafts",
    "AvenueNotices",
    "AvenuePlans",
    "AvenueRequiredDocTypes",
    "AvenueApplicants", "AvenueInvoices", "AvenueHostRequests",
    "AvenueSensors", "AvenueSensorLatest", "AvenueSensorHourly", "AvenueTempExcursions",
    "AvenueSupportCases", "AvenueEventCases", "AvenueStorageCases", "AvenueStaffCapabilities",
    "AvenueResetRequests", "AvenueStaffChecklistItems", "AvenueStaffChecklistRuns", "AvenueStaffChecklistAnswers", "AvenueEventChecklists", "AvenueHaccpAnswers",
    "AvenueSupportCategories", "AvenueSupportFiles", "AvenueSupportMessages", "AvenueDocumentSubmissions", "AvenueDiningTables", "AvenueTeamMembers", "AvenueComplianceFlags"
}

ALLOWED_NAV_TARGETS = {f"Screen{i}" for i in range(1, 31)}
SKIP_NAV_FILES = {"approved-extensions.pa.yaml"}

ALLOWED_POWER_FX_FUNCTIONS = {
    "AddColumns", "Blank", "Char", "ClearCollect", "Coalesce", "Collect", "Sequence", "Select", "Min", "Max", "FirstN", "EncodeUrl",
    "Concat", "CountRows", "Date", "DateAdd", "DateDiff", "DateValue",
    "Day", "Defaults", "Distinct", "Filter", "First", "ForAll", "GUID", "GroupBy", "If", "IfError",
    "IsBlank", "IsMatch", "IsNumeric", "Launch", "Left", "Len", "LookUp",
    "Lower", "Mod", "Month", "Navigate", "Notify", "Now", "ParseJSON", "Patch",
    "RGBA", "Refresh", "Remove", "RemoveIf", "Reset", "Right", "Round", "RoundDown",
    "Set", "Sort", "SortByColumns", "Split", "StartsWith", "Substitute", "Switch", "Sum",
    "Table", "Text", "TimeZoneOffset", "Today", "Trim", "UpdateIf",
    "Upper", "Find", "User", "Value", "Weekday", "With", "Year", "SubmitForm", "EditForm", "ResetForm", "NewForm", "Choices", "And", "DataSourceInfo", "DateTime", "Day", "Hour", "Minute", "Month", "Second", "RoundUp"
}

REQUIRED_SCREEN_NAMES = [
    "dashboard", "book", "members", "compliance", "checkins",
    "notices", "schedule", "checklist", "settings", "setup", "more",
    "payments", "sensors", "support", "applicants", "permissions", "reports"
]

DEMO_SCREENS = set()

UNKNOWN_QUESTION_MAP = {
    "permissions.pa.yaml": "Q-15"
}


from release import files_on, primary_nav, screens_on


V2_FILES = {"dashboard.pa.yaml", "requests.pa.yaml", "approved.pa.yaml", "settings.pa.yaml", "schedule.pa.yaml", "book.pa.yaml", "compliance.pa.yaml", "insights.pa.yaml", "checkins.pa.yaml", "notices.pa.yaml", "checklist.pa.yaml", "members.pa.yaml", "setup.pa.yaml", "more.pa.yaml", "payments.pa.yaml", "sensors.pa.yaml", "support.pa.yaml", "applicants.pa.yaml", "permissions.pa.yaml", "reports.pa.yaml", "events.pa.yaml", "storage.pa.yaml", "memberadmin.pa.yaml", "kosrun.pa.yaml", "foodrun.pa.yaml", "sessions.pa.yaml", "eventchecks.pa.yaml", "onboarding.pa.yaml", "haccp.pa.yaml", "dataadmin.pa.yaml"}   # UI v2 screens (2 Dec 2026): auto-layout containers, AutoHeight text


def v2_controls(lines):
    """(name, type, indent, line_no, {prop: value}) for every control in a pa.yaml file (properties on one line or as a block)."""
    out = []
    for i, line in enumerate(lines):
        m = re.match(r"^(\s*)-\s*([A-Za-z0-9_]+):\s*$", line)
        if not m or i + 1 >= len(lines):
            continue
        t = re.match(r"^\s*Control:\s*(\S+)", lines[i + 1])
        if not t:
            continue
        ind = len(m.group(1)); props = {}
        j = i + 2
        while j < len(lines) and not re.match(r"^\s{%d}Properties:" % (ind + 4), lines[j]) and not re.match(r"^\s{0,%d}-\s" % (ind + 2), lines[j]):
            j += 1
        j += 1
        while j < len(lines):
            p = re.match(r"^\s{%d}([A-Za-z]+):\s?(.*)$" % (ind + 6), lines[j])
            if p:
                v = p.group(2)
                if v == "|-":
                    v = ""; k = j + 1
                    while k < len(lines) and lines[k].startswith(" " * (ind + 8)):
                        v += lines[k].strip() + " "; k += 1
                props[p.group(1)] = v.strip()
            elif not lines[j].startswith(" " * (ind + 8)):
                break
            j += 1
        out.append((m.group(2), t.group(1), ind, i + 1, props))
    return out


# Finished screens whose single-line status messages still use a plain space before AM/PM; left as published (byte-identical rule). New screens get no exemption.
AMPM_LEGACY = {("approved.pa.yaml", "apAdjMsg"), ("book.pa.yaml", "bCheck"), ("requests.pa.yaml", "rqHeadS"), ("requests.pa.yaml", "rqChkConfTs"), ("requests.pa.yaml", "rqChkOvTs"), ("settings.pa.yaml", "sStripeState")}
FLAT_FILES = {"schedule.pa.yaml", "book.pa.yaml", "compliance.pa.yaml", "insights.pa.yaml", "checkins.pa.yaml", "notices.pa.yaml", "checklist.pa.yaml", "members.pa.yaml", "setup.pa.yaml", "more.pa.yaml", "payments.pa.yaml", "sensors.pa.yaml", "support.pa.yaml", "applicants.pa.yaml", "permissions.pa.yaml", "reports.pa.yaml", "events.pa.yaml", "storage.pa.yaml", "memberadmin.pa.yaml", "kosrun.pa.yaml", "foodrun.pa.yaml", "sessions.pa.yaml", "eventchecks.pa.yaml", "onboarding.pa.yaml", "haccp.pa.yaml", "dataadmin.pa.yaml"}   # flat screens: no big background card (rule in UI_V2_RULES.md)
PICKER_PROPS = {"Classic/DropDown": ["ChevronFill", "ChevronBackground", "SelectionFill", "HoverFill", "BorderColor", "FocusedBorderColor", "PaddingRight"],
                "Classic/DatePicker": ["IconFill", "IconBackground", "BorderColor", "FocusedBorderColor"],
                "ListBox": ["SelectionFill", "HoverFill", "BorderColor", "FocusedBorderColor"],
                "Classic/Toggle": ["TrueFill", "TrueHoverFill", "FalseFill", "FalseHoverFill", "HandleFill"]}


def check_v2_rules(filename, lines):
    """UI v2 rules that can be pinned (see UI_V2_RULES.md): shared picker/toggle style, touch wording, formula text quoted by mistake,
    AM/PM kept with its time, no big background card on flat screens, and containers that stretch in a vertical parent."""
    errs = []
    stack = []      # (indent, properties) of the enclosing controls
    for name, ctype, ind, ln, p in v2_controls(lines):
        while stack and stack[-1][0] >= ind:
            stack.pop()
        parent = stack[-1][1] if stack else None
        stack.append((ind, p))
        if ctype == "GroupContainer@1.3.0" and parent is not None and "Vertical" in parent.get("LayoutDirection", "") \
                and re.fullmatch(r"=AlignInContainer\.(Start|Center|End)", p.get("AlignInContainer", "")) and "Width" not in p:
            errs.append(f"[{filename}:{ln}] Container '{name}' sits in a vertical (or conditionally vertical) parent with a fixed AlignInContainer and no Width: it gets the default width and runs past a phone's edge. Stretch it when vertical, e.g. If(<wide>, AlignInContainer.Start, AlignInContainer.Stretch).")
        for prop in PICKER_PROPS.get(ctype, []):
            if prop not in p:
                errs.append(f"[{filename}:{ln}] {ctype} '{name}' lacks {prop}: build pickers and toggles with pick()/tog() so the shared style applies.")
        txt = p.get("Text", "")
        if re.search(r"Ctrl|Cmd|right-click|hover", txt, re.I) and not re.search(r"\btap\b", txt, re.I):
            errs.append(f"[{filename}:{ln}] '{name}' has mouse wording (Ctrl/Cmd/hover) with no touch variant: on a phone it must say 'tap'.")
        if ctype in ("Label", "Classic/Button") and re.match(r'="(If|Switch|With|Text|Coalesce|Concat)\(', txt):
            errs.append(f"[{filename}:{ln}] '{name}' shows formula source as literal text (btn()/txt() quoted it): assign the formula to props['Text'] after building.")
        if ctype == "Label" and "AM/PM" in txt and "Char(160)" not in txt and p.get("Wrap") != "=false" and (filename, name) not in AMPM_LEGACY:
            errs.append(f"[{filename}:{ln}] Label '{name}' formats AM/PM without a no-break space (Char(160)): AM/PM can wrap alone.")
        for k, lim in (("Width", 358), ("X", 300)):
            m = re.fullmatch(r"=(\d+)", p.get(k, ""))
            if m and int(m.group(1)) > lim and ctype != "Timer" and "X" in p:      # X = placed by coordinates (gallery template children); auto-layout children are sized by their container
                errs.append(f"[{filename}:{ln}] '{name}' has a fixed {k} of {m.group(1)}: a phone is 390 wide (358 of content), so it would run past the edge. Size it from Parent / Parent.TemplateWidth or the container.")
        if filename in FLAT_FILES and ctype == "GroupContainer@1.3.0" and ind > 0 and p.get("DropShadow", "=DropShadow.None") not in ("=DropShadow.None", ""):
            errs.append(f"[{filename}:{ln}] Container '{name}' has a shadow: flat screens use no card.")
    return errs


# Section-tab rows built by sec_tabs() before the loop rule existed; they render today. Fix (items_row='Start') at the next repaste of these screens.
LOOP_KNOWN = {("settings.pa.yaml", "sSec"), ("dataadmin.pa.yaml", "daSec")}


def _branch(v, i):
    """Branch i (0 = true, 1 = false) of a property written as =If(cond, A, B), or the plain value."""
    m = re.fullmatch(r"=If\((.*), ([\w.]+), ([\w.]+)\)", v)
    return (m.group(2) if i == 0 else m.group(3)) if m else v.lstrip("=")


def check_tabs(filename, lines):
    """Tab rows must show (Member admin's tab row collapsed to ~0 high in Studio, 2 Dec 2026, and four tabs were unreachable):
    (a) no container that is a Stretch row reads its own children's Height (the row sets that height itself: a loop Studio may settle at 0);
    (b) every in-screen tab row (*InTabs) has a height, sits directly in the page body before any tab content, and every tab has content."""
    errs = []
    ctl = v2_controls(lines)
    parent = {}
    stack = []
    for k, (name, ctype, ind, ln, p) in enumerate(ctl):
        while stack and ctl[stack[-1]][2] >= ind:
            stack.pop()
        parent[k] = stack[-1] if stack else None
        stack.append(k)
    kids = {}
    for k, pk in parent.items():
        kids.setdefault(pk, []).append(k)
    def under(k, a):
        while k is not None:
            if k == a: return True
            k = parent[k]
        return False
    for k, (name, ctype, ind, ln, p) in enumerate(ctl):
        if ctype != "GroupContainer@1.3.0": continue
        d, al, h = p.get("LayoutDirection", ""), p.get("LayoutAlignItems", ""), p.get("Height", "")
        if any(_branch(d, i).endswith("Horizontal") and _branch(al, i).endswith("Stretch") for i in (0, 1)) \
                and any(re.search(r"\b%s\.Height\b" % ctl[c][0], h) for c in kids.get(k, [])) and (filename, name) not in LOOP_KNOWN:
            errs.append(f"[{filename}:{ln}] Container '{name}' is a row with LayoutAlignItems.Stretch and its Height reads its children's Height: the row sets those heights itself (a loop; Studio collapsed Member admin's tab row to 0). Use LayoutAlignItems.Start or a fixed/computed height.")
        if not name.endswith("InTabs"): continue
        if re.fullmatch(r"=0|=If\(.*, 0, 0\)", h) or not h:
            errs.append(f"[{filename}:{ln}] Tab row '{name}' has no height.")
        pk = parent[k]
        if pk is None or not ctl[pk][0].endswith("Body"):
            errs.append(f"[{filename}:{ln}] Tab row '{name}' must sit directly in the page body (it is under '{ctl[pk][0] if pk is not None else '-'}').")
        tabs = [(ctl[c][0], m.group(1), m.group(2)) for c in range(len(ctl)) if under(c, k) and ctl[c][1] == "Classic/Button"
                for m in [re.match(r'=Set\((var\w+), "([^"]+)"\)', ctl[c][4].get("OnSelect", ""))] if m]
        if not tabs:
            errs.append(f"[{filename}:{ln}] Tab row '{name}' has no tab buttons (Set(var, \"key\")).")
        for tn, var, key in tabs:
            outside = [c for c in range(len(ctl)) if not under(c, k)]
            vis = [ctl[c][4].get("Visible", "") for c in outside if var in ctl[c][4].get("Visible", "")]
            shows = any(f'"{key}"' in v for v in vis) if vis else any(var in v for c in outside for v in ctl[c][4].values())   # section tabs show by Visible; filter chips feed a list's Items
            if not shows:
                errs.append(f"[{filename}:{ln}] Tab '{tn}' sets {var} to \"{key}\" but no control outside the tab row is shown for it: the tab opens nothing.")
            if pk is not None:
                for s in kids[pk]:
                    if s == k: break
                    if any(under(c, s) and var in ctl[c][4].get("Visible", "") for c in range(len(ctl))):
                        errs.append(f"[{filename}:{ln}] Tab content '{ctl[s][0]}' comes before tab row '{name}' in the body: the tabs must come first."); break
    return errs


def check_v2(filename, lines):
    """Text never overflows: formula text either grows (AutoHeight) or is one measured line (Wrap off); literal button text fits its width;
    every control sits inside the screen's container tree (only the root container and hidden timers are top level)."""
    errs = []
    for name, ctype, ind, ln, p in v2_controls(lines):
        if ind == 0 and ctype not in ("GroupContainer@1.3.0", "Timer"):
            errs.append(f"[{filename}:{ln}] '{name}' is outside the screen's container tree (v2 screens: root container and timers only).")
        if ctype == "Label":
            txt = p.get("Text", '=""')
            literal = re.fullmatch(r'="[^"]*"', txt) is not None
            if txt != '=""' and p.get("AutoHeight") != "=true" and p.get("Wrap") != "=false":
                errs.append(f"[{filename}:{ln}] Label '{name}' has text but neither AutoHeight nor Wrap off: it can clip.")
            if not literal and p.get("Wrap") != "=false" and p.get("AutoHeight") != "=true":
                errs.append(f"[{filename}:{ln}] Label '{name}' shows formula text in a fixed-height box.")
            size, h = p.get("Size", "=12")[1:], p.get("Height", "")[1:]
            if p.get("Wrap") == "=false" and re.fullmatch(r"[\d.]+", size) and re.fullmatch(r"\d+", h) and int(h) < float(size) * 4 / 3 * 1.3:
                errs.append(f"[{filename}:{ln}] Label '{name}' is one line of {size} pt in {h} px: too low for the text.")
        if ctype == "Classic/Button":
            m = re.fullmatch(r'="([^"]+)"', p.get("Text", ""))
            size, w = p.get("Size", "=12")[1:], p.get("Width", "")[1:]
            if m and re.fullmatch(r"[\d.]+", size) and re.fullmatch(r"\d+", w) and int(w) < len(m.group(1)) * float(size) * 4 / 3 * 0.6 + 8:
                errs.append(f"[{filename}:{ln}] Button '{name}' text '{m.group(1)}' does not fit its width {w}.")
    return errs


def check_screens(screens_dir):
    errors = []
    files = sorted(glob.glob(os.path.join(screens_dir, "*.pa.yaml")))
    if not files:
        print(f"Error: No .pa.yaml files found in {screens_dir}", file=sys.stderr)
        return False

    # Check required screen files exist
    found_filenames = {os.path.basename(f) for f in files}
    for req_name in sorted(files_on() - {'approved-extensions'}):
        req_file = f"{req_name}.pa.yaml"
        if req_file not in found_filenames:
            errors.append(f"Required screen file '{req_file}' is missing from {screens_dir}")

    control_locations = {}  # control_name -> list of (filename, line_num)
    total_controls = 0

    for filepath in files:
        filename = os.path.basename(filepath)
        with open(filepath, "r", encoding="utf-8") as f:
            content = f.read()
            lines = content.splitlines()

        # 1. Parse controls and their types
        # Regex to locate controls: '- <name>:' followed by properties/control
        # Handles both top-level and children controls
        in_file_controls = []
        for i, line in enumerate(lines, start=1):
            match_ctrl = re.match(r"^\s*-\s*([A-Za-z0-9_]+):", line)
            if match_ctrl:
                ctrl_name = match_ctrl.group(1)
                # Look ahead for Control: <type>
                ctrl_type = None
                for j in range(i, min(i + 6, len(lines) + 1)):
                    match_type = re.match(r"^\s*Control:\s*([^\s]+)", lines[j - 1])
                    if match_type:
                        ctrl_type = match_type.group(1)
                        break

                if ctrl_type:
                    total_controls += 1
                    in_file_controls.append((ctrl_name, ctrl_type, i))
                    if ctrl_name not in control_locations:
                        control_locations[ctrl_name] = []
                    control_locations[ctrl_name].append((filename, i))

                    # Check control type validity
                    if ctrl_type not in ALLOWED_CONTROL_TYPES:
                        errors.append(
                            f"[{filename}:{i}] Invalid control type '{ctrl_type}' for control '{ctrl_name}'"
                        )

        # 2. Check navigation row on generated screens
        if filename not in SKIP_NAV_FILES:
            nav_buttons = []
            # Extract buttons belonging to the nav row (named *Nav* and of type Classic/Button)
            # Find in control blocks
            for ctrl_name, ctrl_type, line_num in in_file_controls:
                if ctrl_type == "Classic/Button" and "Nav" in ctrl_name:
                    # Find Text property for this control
                    for k in range(line_num, min(line_num + 15, len(lines) + 1)):
                        match_text = re.match(r"^\s*Text:\s*=?\"([^\"]*)\"", lines[k - 1])
                        if match_text:
                            nav_buttons.append(match_text.group(1))
                            break

            expected_nav = [g for g, _ in primary_nav()]
            if nav_buttons != expected_nav or len(nav_buttons) > 6:
                errors.append(
                    f"[{filename}] Navigation row mismatch (at most 6 primary destinations).\n"
                    f"  Expected: {expected_nav}\n"
                    f"  Found:    {nav_buttons}"
                )

        # 3. Check Navigate(ScreenN) targets
        nav_targets = re.findall(r"Navigate\s*\(\s*([^,\s)]+)", content)
        for target in nav_targets:
            clean_target = target.strip("'\"")
            if clean_target in ALLOWED_NAV_TARGETS and clean_target not in screens_on():
                errors.append(f"[{filename}] Navigate({clean_target}) points to a screen that is not in this release.")
            if clean_target not in ALLOWED_NAV_TARGETS:
                errors.append(
                    f"[{filename}] Invalid Navigate target '{clean_target}'. Must be Screen1..Screen30."
                )

        # 4. Check Avenue<Something> data sources
        avenue_identifiers = set(re.findall(r"\b(Avenue[A-Za-z0-9_]+)\b", content))
        for ident in avenue_identifiers:
            if ident not in ALLOWED_DATA_SOURCES:
                errors.append(
                    f"[{filename}] Unauthorized Avenue data source '{ident}' used."
                )

        # 5. Check Power Fx function calls in formulas
        for line_idx, line in enumerate(lines, start=1):
            if (re.match(r"^\s*Control:", line) or
                re.match(r"^\s*-\s*[A-Za-z0-9_]+:", line) or
                re.match(r"^\s*(Properties|Children):", line)):
                continue
            stripped = re.sub(r'"(?:[^"]|"")*"', '""', line)
            matches = re.findall(r"\b([A-Za-z_][A-Za-z0-9_]*)\s*\(", stripped)
            for fn in matches:
                if fn not in ALLOWED_POWER_FX_FUNCTIONS:
                    errors.append(
                        f"[{filename}:{line_idx}] Disallowed or unknown Power Fx function '{fn}' in formula: {line.strip()}"
                    )

        # 5b. Responsive rule: no literal X / Width above 640 (screens are laid out by responsive.py; a fixed 1366-wide layout must not come back)
        for line_idx, line in enumerate(lines, start=1):
            m = re.match(r"^\s+(X|Width):\s*=(\d+)\s*$", line)
            if m and int(m.group(2)) > 640:
                errors.append(f"[{filename}:{line_idx}] Hard-coded {m.group(1)} {m.group(2)} above 640: generate it through responsive.layout_page (formula of Parent.Width).")

        # 5c. UI v2 rules (Dashboard, Requests, Approved, Settings, Schedule, Book)
        if filename in V2_FILES:
            errors += check_v2(filename, lines)
            errors += check_v2_rules(filename, lines)
            errors += check_tabs(filename, lines)

        # 6. Check demo screens contain the word 'DEMO' in at least one Label
        if filename in DEMO_SCREENS:
            has_demo_label = False
            for ctrl_name, ctrl_type, line_num in in_file_controls:
                if ctrl_type == "Label":
                    for k in range(line_num, min(line_num + 15, len(lines) + 1)):
                        match_text = re.match(r"^\s*Text:\s*=?\"([^\"]*)\"", lines[k - 1])
                        if match_text and "DEMO" in match_text.group(1):
                            has_demo_label = True
                            break
                    if has_demo_label:
                        break
            if not has_demo_label:
                errors.append(
                    f"[{filename}] Demo screen must contain the word 'DEMO' in at least one Label."
                )

        # 7. Check screens with UNKNOWN questions mention the relevant question id
        if filename in UNKNOWN_QUESTION_MAP:
            qid = UNKNOWN_QUESTION_MAP[filename]
            if qid not in content:
                errors.append(
                    f"[{filename}] Screen must mention required question id '{qid}'."
                )

    # 7b. No "booking" in staff-visible text
    for fp in files:
        filename = os.path.basename(fp)
        with open(fp, encoding="utf-8") as fh:
            for ln, w in banned_visible_words(fh.read().split("\n")):
                errors.append(f"[{filename}:{ln}] Visible text says '{w}'; use reservation/reserve.")

    # 8. Check duplicate control names across screens
    for ctrl_name, occurrences in control_locations.items():
        if len(occurrences) > 1:
            locs = ", ".join(f"{fn}:{ln}" for fn, ln in occurrences)
            errors.append(
                f"Duplicate control name '{ctrl_name}' found across screens: {locs}"
            )

    if errors:
        for err in errors:
            print(f"ERROR: {err}", file=sys.stderr)
        return False

    print(f"OK: {total_controls} controls in {len(files)} files")
    return True


# Staff-visible text must say "reservation", never "booking" (developer, 4 Dec 2026). Only string literals in
# Text/Tooltip/AccessibleLabel/HintText values and Notify() calls are checked, so AvenueBookings / BookingId stay legal.
BANNED_WORD = re.compile(r"\bbook(ing|ings|ed|s)?\b", re.I)
STR_LIT = re.compile(r'"(?:[^"]|"")*"')
VISIBLE_KEYS = {"Text", "Tooltip", "AccessibleLabel", "HintText"}


def banned_visible_words(lines):
    """Yield (line number, word) for every banned word in a visible string literal."""
    i = 0
    while i < len(lines):
        m = re.match(r"^(\s*)([A-Za-z]+):(.*)$", lines[i])
        if not m:
            i += 1
            continue
        ind, key = len(m.group(1)), m.group(2)
        j, block = i + 1, [m.group(3)]
        while j < len(lines) and (not lines[j].strip() or len(lines[j]) - len(lines[j].lstrip()) > ind):
            block.append(lines[j])
            j += 1
        text = "\n".join(block)
        lits = []
        if key in VISIBLE_KEYS:
            lits = STR_LIT.findall(text)
        for n in re.finditer(r"Notify\(", text):
            depth, k, call = 1, n.end(), ""
            while k < len(text) and depth:
                if text[k] == '"':
                    q = STR_LIT.match(text, k)
                    if q:
                        lits.append(q.group(0))
                        k = q.end()
                        continue
                depth += (text[k] == "(") - (text[k] == ")")
                k += 1
        for lit in lits:
            for w in BANNED_WORD.finditer(lit):
                yield i + 1, w.group(0)
        i += 1


def main():
    parser = argparse.ArgumentParser(description="Check PowerApps YAML screen files")
    parser.add_argument("--dir", default=None, help="Directory containing .pa.yaml files")
    args = parser.parse_args()

    if args.dir:
        screens_dir = args.dir
    else:
        script_dir = os.path.dirname(os.path.abspath(__file__))
        screens_dir = os.path.join(script_dir, "screens")

    success = check_screens(screens_dir)
    sys.exit(0 if success else 1)


if __name__ == "__main__":
    main()
