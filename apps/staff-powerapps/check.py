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
    "AvenueNoticeDrafts", "AvenueStaffMessages",
    "AvenueNotices",
    "AvenuePlans",
    "AvenueRequiredDocTypes",
    "AvenueApplicants", "AvenueInvoices", "AvenueHostRequests",
    "AvenueSensors", "AvenueSensorLatest", "AvenueSensorHourly", "AvenueTempExcursions",
    "AvenueSupportCases", "AvenueEventCases", "AvenueStorageCases", "AvenueStaffCapabilities",
    "AvenueResetRequests", "AvenueStaffChecklistItems", "AvenueStaffChecklistRuns", "AvenueStaffChecklistAnswers", "AvenueEventChecklists", "AvenueHaccpAnswers",
    "AvenueCheckInSubmissions", "AvenueEventRequests", "AvenueStorageRequests", "AvenueNoticeReads", "AvenueSupportCategories", "AvenueSupportFiles", "AvenueSupportMessages", "AvenueDocumentSubmissions", "AvenueDiningTables", "AvenueTeamMembers", "AvenueComplianceFlags"
}

ALLOWED_NAV_TARGETS = {f"Screen{i}" for i in range(1, 34)}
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
    "Upper", "Find", "User", "Value", "Weekday", "With", "Year", "SubmitForm", "EditForm", "ResetForm", "NewForm", "Choices", "And", "DataSourceInfo", "DateTime", "Day", "Hour", "Minute", "Month", "Second", "RoundUp", "Match", "DateTimeValue", "Ungroup", "Last", "Max"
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


V2_FILES = {"dashboard.pa.yaml", "requests.pa.yaml", "approved.pa.yaml", "settings.pa.yaml", "schedule.pa.yaml", "book.pa.yaml", "compliance.pa.yaml", "insights.pa.yaml", "checkins.pa.yaml", "notices.pa.yaml", "checklist.pa.yaml", "members.pa.yaml", "setup.pa.yaml", "more.pa.yaml", "payments.pa.yaml", "sensors.pa.yaml", "support.pa.yaml", "applicants.pa.yaml", "permissions.pa.yaml", "reports.pa.yaml", "events.pa.yaml", "storage.pa.yaml", "memberadmin.pa.yaml", "kosrun.pa.yaml", "foodrun.pa.yaml", "sessions.pa.yaml", "eventchecks.pa.yaml", "onboarding.pa.yaml", "haccp.pa.yaml", "dataadmin.pa.yaml", "crud1.pa.yaml", "crud2.pa.yaml", "crud3.pa.yaml"}   # UI v2 screens (2 Dec 2026): auto-layout containers, AutoHeight text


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
FLAT_FILES = {"schedule.pa.yaml", "book.pa.yaml", "compliance.pa.yaml", "insights.pa.yaml", "checkins.pa.yaml", "notices.pa.yaml", "checklist.pa.yaml", "members.pa.yaml", "setup.pa.yaml", "more.pa.yaml", "payments.pa.yaml", "sensors.pa.yaml", "support.pa.yaml", "applicants.pa.yaml", "permissions.pa.yaml", "reports.pa.yaml", "events.pa.yaml", "storage.pa.yaml", "memberadmin.pa.yaml", "kosrun.pa.yaml", "foodrun.pa.yaml", "sessions.pa.yaml", "eventchecks.pa.yaml", "onboarding.pa.yaml", "haccp.pa.yaml", "dataadmin.pa.yaml", "crud1.pa.yaml", "crud2.pa.yaml", "crud3.pa.yaml"}   # flat screens: no big background card (rule in UI_V2_RULES.md)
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
        if 'DropDown' in ctype and 'Value' in p:
            errs.append(f"{filename}:{ln}: {name}: Classic/DropDown has no 'Value' property (Studio PA2108); put the label in a Value column of Items")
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


CRUD_FILES = {"checklist.pa.yaml", "crud1.pa.yaml", "crud2.pa.yaml", "crud3.pa.yaml"}   # editors built 8 Dec 2026 (gen_crud.py)
INPUT_H = {"=If(App.Width < 600, 44, 36)", "=40", "=72", "=96"}


def check_crud(filename, lines):
    """Editor screens (developer, 8 Dec 2026): inputs and buttons share one height, nothing in a list row or field row leaves its template,
    and always-visible siblings placed by number do not overlap."""
    errs = []
    ctl = v2_controls(lines)
    stack = []
    sib = {}
    for name, ctype, ind, ln, p in ctl:
        while stack and stack[-1][0] >= ind:
            stack.pop()
        par = stack[-1] if stack else None
        stack.append((ind, ctype, p, name))
        if ctype in ("Classic/TextInput", "Classic/DropDown") and p.get("Height") not in INPUT_H:
            errs.append(f"[{filename}:{ln}] Input '{name}' has Height {p.get('Height')}: every input is 40 high (44 on a phone); a note box 72 or 96.")
        if ctype == "Classic/Button" and (par is None or par[1] != "Gallery@2.15.0") and p.get("Height") not in ("=If(App.Width < 600, 44, 36)",) and "Visible" in p and name.startswith(("crud", "q")) and not name.endswith(("Up", "Down")) \
                and p.get("DisplayMode") != "=DisplayMode.Disabled":      # a disabled button with no action is a status badge, not a button
            errs.append(f"[{filename}:{ln}] Button '{name}' has Height {p.get('Height')}: buttons are 40 high (44 on a phone).")
        if par is not None and par[1] == "Gallery@2.15.0":
            ts = re.fullmatch(r"=(\d+)", par[2].get("TemplateSize", ""))
            y, h = re.fullmatch(r"=(\d+)", p.get("Y", "")), re.fullmatch(r"=(\d+)", p.get("Height", ""))
            if ts and y and h and int(y.group(1)) + int(h.group(1)) > int(ts.group(1)):
                errs.append(f"[{filename}:{ln}] '{name}' ends at {int(y.group(1)) + int(h.group(1))} but its row template is {ts.group(1)} high: it would be cut off.")
            if y and h and "Visible" not in p:
                sib.setdefault(par[3], []).append((name, int(y.group(1)), int(y.group(1)) + int(h.group(1)), ln, p.get("X")))
    for g, items in sib.items():
        items.sort(key=lambda t: t[1])
        for a, b in zip(items, items[1:]):
            if b[1] < a[2] and a[4] == b[4]:      # same X: a different X formula is a different column (title and status word)
                errs.append(f"[{filename}:{b[3]}] '{b[0]}' overlaps '{a[0]}' in the template of {g}.")
    return errs


# Section-tab rows built by sec_tabs() before the loop rule existed; they render today. Fix (items_row='Start') at the next repaste of these screens.
LOOP_KNOWN = set()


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


# ---------------------------------------------------------------------------------------------------------------------------
# Layout checks (4 Dec 2026): text that can overflow, cut or doubled borders, contrast, containers with no width, at 390 / 600 / 900 / 1024 / 1366.
# A small layout engine over the generated YAML: App.Width conditions are evaluated, anything it cannot evaluate (a width read from another control,
# a data formula) counts as "unknown" and is skipped, never guessed. Widths of text use the generator's own estimate (Segoe UI, 0.55 em, 0.6 em bold).
# ---------------------------------------------------------------------------------------------------------------------------
WIDTHS = (390, 600, 900, 1024, 1366)


def _args(s):
    out, d, q, cur = [], 0, False, ""
    for ch in s:
        if ch == '"': q = not q
        if not q:
            if ch == "(": d += 1
            elif ch == ")": d -= 1
            elif ch == "," and d == 0:
                out.append(cur.strip()); cur = ""; continue
        cur += ch
    out.append(cur.strip())
    return out


def _call(s, fn):
    """Arguments of fn(...) when s is exactly one such call, else None."""
    if not s.startswith(fn + "(") or not s.endswith(")"): return None
    d, q = 0, False
    for i, ch in enumerate(s):
        if ch == '"': q = not q
        if q: continue
        d += (ch == "(") - (ch == ")")
        if ch == ")" and d == 0 and i < len(s) - 1: return None
    return _args(s[len(fn) + 1:-1])


def _split_top(s, op):
    """Split s at the top-level (outside parentheses and quotes) occurrences of op."""
    out, d, q, cur, i = [], 0, False, "", 0
    while i < len(s):
        ch = s[i]
        if ch == '"': q = not q
        if not q:
            d += (ch == "(") - (ch == ")")
            if d == 0 and s.startswith(op, i):
                out.append(cur); cur = ""; i += len(op); continue
        cur += ch; i += 1
    out.append(cur)
    return out


def ev(s, W):
    """Value of a small Power Fx expression at App.Width = W (number, bool or enum text), or None when it cannot be known."""
    if s is None: return None
    s = s.strip()
    if s.startswith("="): s = s[1:].strip()
    if s in ("true", "false"): return s == "true"
    if re.fullmatch(r"-?\d+(\.\d+)?", s): return float(s)
    if s == "App.Width": return W
    if re.fullmatch(r"[A-Za-z]+\.[A-Za-z]+", s): return s
    a = _call(s, "If")
    if a and len(a) >= 3:
        c = ev(a[0], W)
        if c is None: return None
        return ev(a[1], W) if c else ev(a[2], W) if len(a) == 3 else None
    for fn, f in (("Min", min), ("Max", max)):
        a = _call(s, fn)
        if a and len(a) == 2:
            x, y = ev(a[0], W), ev(a[1], W)
            return None if x is None or y is None else f(x, y)
    for op, fn in (("||", any), ("&&", all)):       # partial knowledge: one known false decides an &&, one known true an ||
        parts = _split_top(s, op)
        if len(parts) > 1:
            vals = [ev(x, W) for x in parts]
            if any(v is (op == "||") or v == (op == "||") for v in vals if isinstance(v, bool)): return op == "||"
            return None if any(v is None for v in vals) else (op != "||")
    m = re.fullmatch(r"!\s*\((.*)\)", s)
    if m and _call("X(" + m.group(1) + ")", "X") is not None:
        v = ev(m.group(1), W)
        return None if v is None else (not v)
    m = re.fullmatch(r"!([A-Za-z_][\w.]*(\(.*\))?)", s)
    if m:
        v = ev(m.group(1), W)
        return None if v is None else (not v)
    if re.fullmatch(r"[\sA-Za-z0-9_.()<>=!&|+\-*]+", s) and not re.search(r"(?<![<>=!])=(?!=)", s):
        e = s.replace("&&", " and ").replace("||", " or ").replace("App.Width", str(W))
        e = re.sub(r"!(?!=)", " not ", e)
        e = re.sub(r"\btrue\b", "True", e); e = re.sub(r"\bfalse\b", "False", e)
        if re.search(r"[A-Za-z_]", re.sub(r"\b(and|or|not|True|False)\b", "", e)): return None
        try: return eval(e, {"__builtins__": {}}, {})
        except Exception: return None
    return None


def _tree(lines):
    ctl = v2_controls(lines)
    parent, stack = {}, []
    for k, (name, ctype, ind, ln, p) in enumerate(ctl):
        while stack and ctl[stack[-1]][2] >= ind: stack.pop()
        parent[k] = stack[-1] if stack else None
        stack.append(k)
    kids = {}
    for k, pk in parent.items(): kids.setdefault(pk, []).append(k)
    return ctl, parent, kids


def _px(p, key, W, dflt=0):
    v = ev(p.get(key), W) if key in p else dflt
    return v if isinstance(v, (int, float)) and not isinstance(v, bool) else None


def _text_px(txt, size, bold):
    return len(txt) * size * 4 / 3 * (0.6 if bold else 0.55)


def _width(p, W, inner):
    """Width a control asks for (None = unknown): a number, Min(n, Parent.Width) or App.Width."""
    w = p.get("Width", "")
    m = re.fullmatch(r"=Min\((\d+), Parent\.Width\)", w)
    if m: return min(float(m.group(1)), inner)
    if w == "=Parent.Width": return inner
    v = ev(w, W)
    return v if isinstance(v, (int, float)) and not isinstance(v, bool) else None


def check_fit(filename, lines):
    """At each width: a row's visible children (fixed widths + gaps + the minimum of the stretchy ones) must fit its inner width; a column child with a fixed
    width must not exceed it; one-line literal text must fit the width it is given; a child of a row that does not fill has to say its Width (containers, labels,
    buttons, inputs with neither Width nor FillPortions get a default width and run past the edge); a bordered box must not be wider than its parent (cut border)."""
    errs, seen = [], set()
    ctl, parent, kids = _tree(lines)
    def err(k, W, msg):
        key = (ctl[k][0], msg.split(":")[0])
        if key in seen: return
        seen.add(key); errs.append(f"[{filename}:{ctl[k][3]}] '{ctl[k][0]}' at {W} px: {msg}")
    def walk(k, w, W):
        name, ctype, ind, ln, p = ctl[k]
        if ctype != "GroupContainer@1.3.0": return
        d = ev(p.get("LayoutDirection"), W)
        if d is None: return
        wrap = ev(p.get("LayoutWrap", "=false"), W)
        padl, padr, gap = _px(p, "PaddingLeft", W), _px(p, "PaddingRight", W), _px(p, "LayoutGap", W)
        if None in (padl, padr, gap): return
        inner = w - padl - padr
        vis = [c for c in kids.get(k, []) if ev(ctl[c][4].get("Visible"), W) is not False]
        maybe = [c for c in vis if "Visible" in ctl[c][4] and ev(ctl[c][4]["Visible"], W) is None]      # shown or not depending on data: tested one at a time, never summed
        vis = [c for c in vis if c not in maybe]
        horiz = d.endswith("Horizontal")
        if horiz and not wrap:
            used, sumfp, fixed = gap * max(0, len(vis) - 1), 0, 0
            cw = {}
            for c in vis:
                cp = ctl[c][4]; fp = _px(cp, "FillPortions", W)
                if fp is None: return
                if fp > 0:
                    sumfp += fp; used += _px(cp, "LayoutMinWidth", W, 0) or 0
                else:
                    x = _width(cp, W, inner)
                    if "Width" not in cp:
                        err(c, W, f"no Width and no FillPortions in the row '{name}': it gets the default width")
                        continue
                    if x is None: continue
                    cw[c] = x; used += x; fixed += x
            if used > inner + 0.5:
                err(k, W, f"children need {used:.0f} px, the row has {inner:.0f} px: they run past the edge. Wrap it, stack it below this width (rcond), or narrow them.")
            for c in maybe:
                cp = ctl[c][4]; fp = _px(cp, "FillPortions", W) or 0
                x = (_px(cp, "LayoutMinWidth", W, 0) or 0) if fp > 0 else _width(cp, W, inner)
                if x is not None and used + gap + x > inner + 0.5 and "Width" in cp:
                    err(c, W, f"alone it needs {used + gap + x:.0f} px in a row of {inner:.0f} px: it runs past the edge.")
                walk(c, x if x is not None and fp == 0 else max(0, inner - used - gap), W)
            share = max(0, inner - fixed - gap * max(0, len(vis) - 1))
            for c in vis:
                cp = ctl[c][4]; fp = _px(cp, "FillPortions", W) or 0
                cw[c] = share * fp / sumfp if fp > 0 and sumfp else cw.get(c, inner)
                walk(c, cw[c], W)
                _text_fit(c, cw[c], W)
        else:
            for c in vis + maybe:
                cp = ctl[c][4]
                x = _width(cp, W, inner) if horiz else None
                fixedw = _width(cp, W, inner)
                ain = cp.get("AlignInContainer", "")
                stretch = (not horiz) and ("Stretch" in ain or ("SetByContainer" in ain and "Stretch" in str(ev(p.get("LayoutAlignItems"), W))))
                fp = _px(cp, "FillPortions", W) or 0
                cwid = inner if (stretch or (horiz and wrap is True and fixedw is None)) else (fixedw if fixedw is not None else inner)
                if not horiz and not stretch and fixedw is not None and fixedw > inner + 0.5 and fp == 0:
                    err(c, W, f"fixed width {fixedw:.0f} px in a column that is {inner:.0f} px wide: it runs past the edge or its border is cut.")
                if horiz and wrap is True and fixedw is not None and fixedw > inner + 0.5:
                    err(c, W, f"tab/chip wider ({fixedw:.0f} px) than its wrapping row ({inner:.0f} px).")
                walk(c, min(cwid, inner) if (horiz and wrap is True) else cwid, W)
                _text_fit(c, min(cwid, inner), W)
    def _text_fit(c, wc, W):
        name, ctype, ind, ln, p = ctl[c]
        if ctype not in ("Label", "Classic/Button"): return
        m = re.fullmatch(r'="([^"]+)"', p.get("Text", ""))
        size = _px(p, "Size", W, 12)
        if not m or size is None: return
        bold = "Semibold" in p.get("FontWeight", "") or "Bold" in p.get("FontWeight", "")
        if ctype == "Label" and p.get("Wrap") != "=false": return        # wrapping text grows (AutoHeight)
        need = _text_px(m.group(1), size, bold) + (0 if ctype == "Label" else sum(_px(p, q, W, 0) or 0 for q in ("PaddingLeft", "PaddingRight")))
        if need > wc + 0.5:
            err(c, W, f"text '{m.group(1)[:40]}' needs about {need:.0f} px but its box is {wc:.0f} px: it is cut off.")
    roots = [k for k, pk in parent.items() if pk is None]
    for r in roots:
        for W in WIDTHS: walk(r, W, W)
    return errs


def _rgba(s):
    m = re.fullmatch(r"RGBA\((\d+),\s*(\d+),\s*(\d+),\s*([\d.]+)\)", s.strip())
    return (int(m.group(1)), int(m.group(2)), int(m.group(3)), float(m.group(4))) if m else None


def _lum(c):
    f = lambda v: (v / 255 / 12.92) if v / 255 <= 0.03928 else (((v / 255) + 0.055) / 1.055) ** 2.4
    return 0.2126 * f(c[0]) + 0.7152 * f(c[1]) + 0.0722 * f(c[2])


def _over(fg, bg):
    a = fg[3]
    return tuple(fg[i] * a + bg[i] * (1 - a) for i in range(3)) + (1.0,)


def contrast(fg, bg):
    fg = _over(fg, bg) if fg[3] < 1 else fg
    a, b = _lum(fg), _lum(bg)
    return (max(a, b) + 0.05) / (min(a, b) + 0.05)


def _leaves(e, path=()):
    """[(path, colour)] of a colour formula: every RGBA leaf with the If/Switch conditions that select it, so text and fill pick the same state."""
    e = e.strip()
    c = _rgba(e)
    if c: return [(path, c)]
    a = _call(e, "If")
    if a and len(a) == 3:
        return _leaves(a[1], path + ((a[0], True),)) + _leaves(a[2], path + ((a[0], False),))
    a = _call(e, "Switch")
    if a and len(a) >= 3:
        out = []
        for i in range(1, len(a) - 1, 2): out += _leaves(a[i + 1], path + ((a[0], a[i]),))
        return out
    return [(path, _rgba(x)) for x in re.findall(r"RGBA\([^)]*\)", e) if _rgba(x)]


def _variants(expr):
    return _leaves(expr.lstrip("=")) if expr else []


def _compatible(p, q):
    d = dict(p)
    return all(d.get(c, v) == v for c, v in q)


PAGE_BG, WHITE_BG = (244, 245, 247, 1.0), (255, 255, 255, 1.0)
CONTRAST_MIN = 4.5


def check_contrast(filename, lines):
    """Text colour against its fill (or, with no fill, against the nearest ancestor fill; the page grey and white when none is known) must reach 4.5:1:
    normal, hover, pressed and disabled states, secondary text, and text on coloured buttons and pills. Colour pairs in a Switch are matched by key."""
    errs = []
    ctl, parent, kids = _tree(lines)
    def bgs(k):
        j = parent[k]
        while j is not None:
            f = ctl[j][4].get("Fill")
            c = [v for _, v in _variants(f) if v[3] == 1.0] if f else []
            if c: return c
            j = parent[j]
        return [PAGE_BG, WHITE_BG]
    PAIRS = (("Color", "Fill"), ("HoverColor", "HoverFill"), ("PressedColor", "PressedFill"), ("DisabledColor", "DisabledFill"), ("SelectionColor", "SelectionFill"))
    for k, (name, ctype, ind, ln, p) in enumerate(ctl):
        if ctype not in ("Label", "Classic/Button", "Classic/TextInput", "Classic/DropDown", "Classic/DatePicker", "ListBox"): continue
        if ctype == "Label" and p.get("Text", '=""') == '=""': continue
        if ctype == "Label" and "Fill" not in p and "Color" not in p: continue
        if ctype == "Label" and re.fullmatch(r'="[^\w\s"]"', p.get("Text", "")): continue      # a lone glyph (the brand diamond) is decoration, not text
        for cp, fp_ in PAIRS:
            if cp not in p: continue
            if ctype == "Label" and cp != "Color": continue
            fv = _variants(p.get(fp_)) if fp_ in p else []
            cv = _variants(p.get(cp))
            base = bgs(k)
            for ck, c in cv:
                fills = [f for fk, f in fv if _compatible(ck, fk)] if fv else []
                targets = []
                for f in (fills or [None]):
                    if f is None: targets += base
                    elif f[3] < 1: targets += [_over(f, b) for b in base]
                    else: targets.append(f)
                worst = min((contrast(c, t), t) for t in targets) if targets else None
                if worst and worst[0] < CONTRAST_MIN:
                    errs.append(f"[{filename}:{ln}] '{name}' {cp} {c[:3]} on {tuple(int(x) for x in worst[1][:3])} is {worst[0]:.2f}:1 (needs {CONTRAST_MIN}:1).")
                    break
    return errs


def check_borders(filename, lines):
    """Borders must not be cut or doubled: a bordered box directly inside a bordered box with no padding between draws the line twice; a 1 px rule next to
    a bordered sibling, or two rules in a row, doubles the line. (A box wider than its parent, whose border would be cut, is reported by check_fit.)"""
    errs = []
    ctl, parent, kids = _tree(lines)
    bordered = lambda p: _px(p, "BorderThickness", 390, 0) not in (0, None)
    is_rule = lambda p: p.get("Height") == "=1" and p.get("Text", '=""') == '=""' and "Fill" in p
    for k, (name, ctype, ind, ln, p) in enumerate(ctl):
        pk = parent[k]
        if ctype == "GroupContainer@1.3.0" and bordered(p) and pk is not None and ctl[pk][1] == "GroupContainer@1.3.0" and bordered(ctl[pk][4]):
            pp = ctl[pk][4]
            if min(_px(pp, q, 390, 0) or 0 for q in ("PaddingTop", "PaddingRight", "PaddingBottom", "PaddingLeft")) == 0:
                errs.append(f"[{filename}:{ln}] Bordered box '{name}' sits in bordered box '{ctl[pk][0]}' with no padding on at least one side: the border is drawn twice there.")
        if is_rule(p) and pk is not None and "Gallery" not in ctl[pk][1]:
            sib = kids[pk]; i = sib.index(k)
            for j in (i - 1, i + 1):
                if 0 <= j < len(sib):
                    q = ctl[sib[j]][4]
                    if is_rule(q) or (ctl[sib[j]][1] == "GroupContainer@1.3.0" and bordered(q) and ev(q.get("Visible"), 390) is not False and ev(p.get("Visible"), 390) is not False):
                        errs.append(f"[{filename}:{ln}] Rule '{name}' touches '{ctl[sib[j]][0]}' (a rule or a bordered box): the line is doubled.")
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
            sized = literal and "RoundUp(" in p.get("Height", "") and "Self.Width" in p.get("Height", "")      # long literal note: height from its measured length at its own width
            if txt != '=""' and p.get("AutoHeight") != "=true" and p.get("Wrap") != "=false" and not sized:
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
            errors += check_fit(filename, lines)
            errors += check_contrast(filename, lines)
            errors += check_borders(filename, lines)
            if filename in CRUD_FILES:
                errors += check_crud(filename, lines)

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
                errors.append(f"[{filename}:{ln}] Visible text says '{w}'; use reservation/reserve and the Part 2 terms (Membership Hours, Additional Hours, Review Reservation, Reserved Resources).")

    # 7c. Title Case on buttons and tab labels (client Part 2, 5 Dec 2026)
    for fp in files:
        filename = os.path.basename(fp)
        with open(fp, encoding="utf-8") as fh:
            for ln, t, w in sentence_case_buttons(fh.read().split("\n")):
                errors.append(f"[{filename}:{ln}] Button/tab label '{t}' is not Title Case ('{w}' needs a capital).")

    # 7d. Option A refined (10 Dec 2026): every screen has its page head sentence; labels in Data Admin and the Data Editor are plain
    # English (no raw CamelCase column names in L:"..." field records or in label text); one font (Segoe UI).
    RAW = re.compile(r'\b[A-Z][a-z]+(?:[A-Z][a-z0-9]+)+\b')
    RAW_OK = {"PowerApps", "SharePoint", "HACCP"}
    for fp in files:
        filename = os.path.basename(fp)
        with open(fp, encoding="utf-8") as fh:
            body = fh.read()
        ctls = {n: p for n, t, i, l, p in v2_controls(body.split("\n"))}
        phs = [n for n in ctls if n.endswith("PhS")]
        if not phs or not re.fullmatch(r'="[^"]{12,}"', ctls[phs[0]].get("Text", "") or ""):
            errors.append(f"[{filename}] No page head sentence (a Label named <prefix>PhS with a plain sentence).")
        for m in re.finditer(r'Font: =([^\n]+)', body):
            if m.group(1).strip() not in ("Font.'Segoe UI'", '"Segoe UI"'):
                errors.append(f"[{filename}] Font {m.group(1).strip()} is not Segoe UI.")
                break
        if filename in ("dataadmin.pa.yaml", "crud1.pa.yaml", "crud2.pa.yaml", "crud3.pa.yaml"):
            for m in re.finditer(r'\bL:"([^"]*)"', body):
                bad = [w for w in RAW.findall(m.group(1)) if w not in RAW_OK]
                if bad:
                    errors.append(f"[{filename}] Field label '{m.group(1)}' shows a raw column name ({bad[0]}): add it to OA_LABEL in gen_optiona.py.")
            for n, pr in ctls.items():
                t = pr.get("Text", "") or ""
                if re.fullmatch(r'="[^"]*"', t) and any(w not in RAW_OK for w in RAW.findall(t[2:-1])):
                    errors.append(f"[{filename}] Label {n} text {t} shows a raw column name.")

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
# Old Part 2 terms ("extra time" is left out: two stored conflict messages still use it, see PASTE_LIST_PART2.md).
OLD_TERMS = re.compile(r"\b(plan hours|extra hours|review request|booked equipment)\b", re.I)
STORED_OLD = ("ExtensionConflict",)      # list fields whose stored text still says "booking" (written before 4 Dec 2026)
SMALL_WORDS = {"a", "an", "and", "as", "at", "but", "by", "for", "in", "of", "on", "or", "per", "the", "to", "vs"}


def sentence_case_buttons(lines):
    """Yield (line, label, word) for a Classic/Button whose whole Text is one plain string literal and has a lowercase major word.
    Formulas (If/Switch/&), status chips built by formula, ids and tokens starting with a digit or symbol are not checked; a lowercase
    word right after ':' must also be a capital. Data values never reach this rule: it only reads the Text property of buttons."""
    ctype = None
    for i, l in enumerate(lines):
        m = re.match(r"^\s*Control: (\S+)", l)
        if m:
            ctype = m.group(1)
        m = re.match(r'^\s*Text: ="((?:[^"]|"")*)"\s*$', l)
        if not m or ctype != "Classic/Button":
            continue
        t = m.group(1)
        words = t.split(" ")
        for k, w in enumerate(words):
            if re.match(r"^[^A-Za-z0-9]*[a-z]", w) and (k == 0 or words[k - 1].endswith(":") or w.strip("()") not in SMALL_WORDS) and not w.startswith(("e.g.", "i.e.")):
                yield i + 1, t, w
                break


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
            lits = STR_LIT.findall(re.sub(r'"[Bb]ook\w*", "[Rr]eserv\w*"', "", text))      # Substitute(x, "booking", "reservation") rewords old text: allowed
            if key == "Text" and any(f in text for f in STORED_OLD) and "Substitute(" not in text:
                yield i + 1, "booking (stored text written with the old wording: show it through Substitute(..., \"booking\", \"reservation\"))"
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
            for w in list(BANNED_WORD.finditer(lit)) + list(OLD_TERMS.finditer(lit)):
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
