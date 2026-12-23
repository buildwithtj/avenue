# NOTE: Category is TEXT on AvenueSupportCases/Messages (converted 27 Nov 2026 with the R1 flow edit); support formulas use plain Category.
# Generates the staff-app screen YAML (pasted into Power Apps Studio). Run: python3 gen.py
# Formulas containing ": " or " #" are emitted as YAML block scalars, which Power Apps requires.
# NOTE: Category is TEXT on AvenueSupportCases/Messages (converted 27 Nov 2026 with the R1 flow edit); support formulas use plain Category.
# Design system (shell, tokens, panels, chips, thumbnails) is defined once here; every screen uses these helpers.
import re, os, json
from release import *
import responsive

# Title Case for staff-visible headings, tab labels and buttons (client Part 2, 5 Dec 2026): first letter of every major word is a capital.
# Only capitalises, never lowercases; formulas, ids, abbreviations and tokens that start with a digit or symbol are left alone.
TC_SMALL = {'a', 'an', 'and', 'as', 'at', 'but', 'by', 'for', 'in', 'of', 'on', 'or', 'per', 'the', 'to', 'vs'}
TC_TERMS = [('Plan hours', 'Membership Hours'), ('Extra time', 'Additional Hours'), ('Extra hours', 'Additional Hours'), ('Review request', 'Review Reservation'),
            ('Booked equipment', 'Reserved Resources'), ('Booking history', 'Reservation History'), ('Cancel booking', 'Cancel Reservation')]
def tc(s):
    if re.search(r'[&{}"]', s) or s.startswith(('If(', 'Switch(')): return s
    for a, b in TC_TERMS: s = re.sub(a, b, s, flags=re.I)
    out = []
    for i, w in enumerate(s.split(' ')):
        m = re.match(r'^([^A-Za-z0-9]*)([a-z])(.*)$', w)
        if m and (i == 0 or out[-1].endswith(':') or m.group(2) + m.group(3) not in TC_SMALL) and not re.match(r'^(e\.g\.|i\.e\.|etc)', m.group(2) + m.group(3)):
            w = m.group(1) + m.group(2).upper() + m.group(3)
        out.append(w)
    return ' '.join(out)
def tc_head(q):
    """Title Case a quoted literal heading (`"Text"`); sentences (end punctuation, long) and formulas pass through."""
    if not (q.startswith('"') and q.endswith('"') and q.count('"') == 2): return q
    t = q[1:-1]
    if len(t.split()) > 12 or re.search(r'[.?!:,;]$', t): return q
    return '"' + tc(t) + '"'
FAC = '"flavors-hyattsville"'
S_FAC = 'LookUp(AvenueFacilities, FacilityId = ' + FAC + ')'

# ---------- Design tokens (define once) ----------
def _c(h, a=1):
    return f'RGBA({int(h[0:2], 16)},{int(h[2:4], 16)},{int(h[4:6], 16)},{a})'
INK, INK2, OLIVE = _c('0F4C5C'), _c('0B3A47'), _c('0F4C5C')          # Avenue teal (brand system, 18 Nov)
CREAM, SURFACE, CITRUS, CITRUS_DK = _c('F4F5F7'), _c('ffffff'), _c('C9A24D'), _c('B38D3C')   # gold = the one action colour
OK, OKTINT, OKTEXT = _c('0F4C5C'), _c('DCE8EB'), _c('0F4C5C')       # free / ok
BAD, BADTINT = _c('9B2C2C'), _c('F3E3E3')                           # error / taken
WAIT, WAITTINT = _c('6B4F10'), _c('F4EBD3')                         # waiting
MUTED, MUTEDTINT = _c('5B6370'), _c('E5E7EB')                       # cancelled / neutral
BORDER, TEXT, SUBTLE = _c('E1E4E9'), _c('1F1F1F'), _c('5B6370')
CLEAR = 'RGBA(0,0,0,0)'
GLASS, GLASS_EDGE = 'RGBA(255,255,255,0.64)', 'RGBA(15,76,92,0.10)'
GLASS_BAR = 'RGBA(11,58,71,0.93)'
GREY = SUBTLE
SEMI = 'FontWeight.Semibold'

# Owner logins (client sheet). Defined once; used by the owner override, Permissions and owner-only buttons.
OWNER_EMAILS = '["hyattsville@flavorsculinaryhub.com", "manage@appetitesbyrj.com"]'.lower()   # compared with Lower(User().Email)
def CAN(cap):
    """Staff capability toggle (AvenueStaffCapabilities, Permissions screen) for button Visible. USABILITY ONLY, NOT SECURITY:
    SharePoint still lets any staff account edit the lists; real enforcement is a flow/list-permission task (Q-15).
    No row for this e-mail = allowed (so the app works before the owner fills the list); the owner always sees everything."""
    return ('(Lower(User().Email) in ' + OWNER_EMAILS + ' || Coalesce(LookUp(AvenueStaffCapabilities, StaffEmail = Lower(User().Email)).' + cap + ', true))')
# The 11 document types (same choices as AvenueMemberDocuments.DocType in schema/lists.v2.json).
OWNER_SN_EARLY = 'Lower(User().Email) in ' + OWNER_EMAILS
DOC_TYPES = ('["Permit", "Licence", "Insurance", "Certification", "County food permit", "MD good standing", "Liability insurance", "Workers comp or waiver", "Food safety manager", "Food manager card", "Food handler card", '
             '"Government ID front", "Government ID back", "HACCP questionnaire", "Business logo", "Menu", "Vehicle registration", "License plate number", "Floor plan"]')   # + the 8 values added 30 Nov (schema/lists.v2.json)

# ---------- Required documents: ONE rule, the same as the member portal (apps/member-spfx/src/avenue/onboardingDocs.ts) ----------
# The set is the Active rows of AvenueRequiredDocTypes for the facility. Section B types count only for a mobile kitchen (plan id, name or
# group says mobile / truck / trailer). A type is on file when a non-superseded AvenueMemberDocuments row exists for the member
# (e-mails compared lower-cased) with that stored DocType value. Labels are the portal's checklist wording.
SEC_B_TYPES = '["Vehicle registration", "License plate number", "Floor plan"]'
DOC_LABELS = {'Government ID front': "Driver's licence, front", 'Government ID back': "Driver's licence, back", 'Workers comp or waiver': "Worker's compensation",
              'Food safety manager': 'Food Service Manager (FSM) certificate', 'Food manager card': 'Food Service Manager (FSM) card',
              'MD good standing': 'Good standing screenshot (MD Business Express)', 'Liability insurance': 'Certificate of insurance (COI)',
              'Vehicle registration': 'Vehicle registration (food truck or trailer)', 'Floor plan': 'Labeled floor plan', 'Menu': 'Copy of the menu'}
def doc_label(dt): return 'Switch(' + dt + ', ' + ', '.join(f'"{k}", "{v}"' for k, v in DOC_LABELS.items()) + ', ' + dt + ')'
def mobile_of(plan_id):
    return ('With({pp: LookUp(AvenuePlans, PlanId = ' + plan_id + ')}, With({ps: Lower(Coalesce(' + plan_id + ', "") & " " & Coalesce(pp.Title, "") & " " & Coalesce(pp.PlanGroup.Value, ""))}, '
            '"mobile" in ps || "truck" in ps || "trailer" in ps))')
def req_types(plan_id):
    """Required types for a member on plan `plan_id`: active rows; Section B only for a mobile kitchen."""
    return ('With({mob: ' + mobile_of(plan_id) + '}, Filter(Filter(AvenueRequiredDocTypes, FacilityId = ' + FAC + ', Active = true) As r, '
            'mob || !(r.DocType.Value in ' + SEC_B_TYPES + ' || r.AppliesTo.Value = "Mobile kitchen only")))')
def doc_on_file(mid, dt):
    """The member's non-superseded document of type dt (blank when none). The outer Filter is delegated; the lower-cased match runs on its rows."""
    return ('LookUp(Filter(AvenueMemberDocuments, MemberId = ' + mid + ') As d, Lower(d.MemberId) = Lower(' + mid + ') && d.DocType.Value = ' + dt + ' && IsBlank(d.SupersededBy))')

# Optional per-section tweaks for top-level controls (used by the tabbed Setup screen): _DY shifts integer Y, _VIS adds a Visible formula.
_DY, _VIS = 0, None

_INPUT = {'BorderColor': BORDER, 'BorderThickness': 1, 'Color': TEXT, 'Fill': SURFACE}
_DEFAULTS = {'Classic/TextInput': _INPUT, 'Classic/DropDown': _INPUT, 'Classic/DatePicker': _INPUT}

def ctl(name, control, props, variant=None, children=None, indent=0):
    pad = ' ' * indent
    props = dict(props)
    for k, v in _DEFAULTS.get(control, {}).items(): props.setdefault(k, v)
    if indent == 0:
        if _DY and isinstance(props.get('Y'), int): props['Y'] += _DY
        if _VIS and 'Visible' not in props: props['Visible'] = _VIS
    if _REC is not None: return Rec(name, control, props, variant, children, _VIS if indent == 0 else None)
    props = {k: east_text(v) if isinstance(v, str) else v for k, v in props.items()}
    out = [f'{pad}- {name}:', f'{pad}    Control: {control}']
    if variant: out.append(f'{pad}    Variant: {variant}')
    if control.startswith('Form@'): out.append(f'{pad}    Layout: Vertical')  # Studio paste requires it (PA1011)
    out.append(f'{pad}    Properties:')
    for k, v in props.items():
        v = str(v)
        f = v if v.startswith('=') else '=' + v
        if ': ' in f or ' #' in f or '\n' in f:
            out.append(f'{pad}      {k}: |-'); out += [f'{pad}        {line}' for line in f.split('\n')]
        else:
            out.append(f'{pad}      {k}: {f}')
    if children:
        out.append(f'{pad}    Children:')
        for c in children: out.append(c)
    return '\n'.join(out)

def label(name, text, x, y, w, h, **extra):
    if 'Bold' in str(extra.get('FontWeight', '')) or extra.get('Size', 0) >= 12: text = tc_head(text)
    p = {'Text': text, 'X': x, 'Y': y, 'Width': w, 'Height': h, 'Color': TEXT}; p.update(extra)
    return ctl(name, 'Label', p)

_RAD = {'RadiusTopLeft': 8, 'RadiusTopRight': 8, 'RadiusBottomLeft': 8, 'RadiusBottomRight': 8}
def button(name, text, x, y, w, h, onselect, **extra):
    """Primary (citrus) action button. Pass Fill/Color overrides for other roles; see button2 for the quiet variant."""
    p = {'Text': f'"{tc(text)}"', 'X': x, 'Y': y, 'Width': w, 'Height': h, 'OnSelect': onselect, 'Fill': CITRUS, 'Color': TEXT, 'HoverFill': CITRUS_DK, 'HoverColor': TEXT,
         'PressedFill': CITRUS_DK, 'DisabledFill': BORDER, 'DisabledColor': SUBTLE, 'BorderThickness': 0, 'Size': 12, 'FontWeight': SEMI}
    p.update(_RAD); p.update(extra)
    return ctl(name, 'Classic/Button', p)

def button2(name, text, x, y, w, h, onselect, **extra):
    """Quiet button: white with an olive outline."""
    p = {'Fill': SURFACE, 'Color': OLIVE, 'HoverFill': CREAM, 'HoverColor': OLIVE, 'PressedFill': MUTEDTINT, 'BorderColor': OLIVE, 'HoverBorderColor': OLIVE, 'PressedBorderColor': OLIVE,
         'BorderThickness': 1, 'DisabledBorderColor': BORDER}
    p.update(extra)
    return button(name, text, x, y, w, h, onselect, **p)

def panel(name, x, y, w, h, fill=GLASS, radius=14, **extra):
    """White card with a soft border and radius: a disabled button with no text (Label has no radius)."""
    p = {'Text': '""', 'X': x, 'Y': y, 'Width': w, 'Height': h, 'DisplayMode': 'DisplayMode.Disabled', 'Fill': fill, 'DisabledFill': fill, 'DisabledColor': fill,
         'BorderColor': GLASS_EDGE, 'DisabledBorderColor': GLASS_EDGE, 'BorderThickness': 1,
         'RadiusTopLeft': radius, 'RadiusTopRight': radius, 'RadiusBottomLeft': radius, 'RadiusBottomRight': radius}
    p.update(extra)
    return ctl(name, 'Classic/Button', p)

def head(name, text, x, y, w, size=16, **extra):
    p = {'Size': size, 'FontWeight': 'FontWeight.Bold', 'Color': INK}; p.update(extra)
    return label(name, tc_head(text), x, y, w, size + 14, **p)

def hint(name, text, x, y, w, h=24, **extra):
    p = {'Size': 11, 'Color': SUBTLE}; p.update(extra)
    return label(name, text, x, y, w, h, **p)

def chip_props(text, fill, color, x, y, w, h=24):
    return {'Text': text, 'X': x, 'Y': y, 'Width': w, 'Height': h, 'DisplayMode': 'DisplayMode.Disabled', 'Fill': fill, 'DisabledFill': fill, 'DisabledColor': color,
            'Color': color, 'BorderThickness': 0, 'Size': 10, 'FontWeight': 'FontWeight.Bold', 'RadiusTopLeft': 12, 'RadiusTopRight': 12, 'RadiusBottomLeft': 12, 'RadiusBottomRight': 12}

def status_chip(name, status, x, y, w=128, h=24):
    """Reservation status chip, same wording and colours as the member portal stamp: Waiting / Approved / Declined / Cancelled.
    `status` is a Power Fx expression for the status text. Returns a gallery-child tuple (use ctl(*chip) at top level)."""
    t = f'Switch({status}, "Pending", "Waiting", "Approved", "Approved", "Declined", "Declined", "Cancelled", "Cancelled", {status})'
    fill = f'Switch({status}, "Pending", {WAITTINT}, "Approved", {OKTINT}, "Declined", {BADTINT}, {MUTEDTINT})'
    col = f'Switch({status}, "Pending", {WAIT}, "Approved", {OKTEXT}, "Declined", {BAD}, {MUTED})'
    return (name, 'Classic/Button', chip_props(t, fill, col, x, y, w, h))

def pill(name, text, fill, color, x, y, w, h=24):
    return (name, 'Classic/Button', chip_props(text, fill, color, x, y, w, h))

# ---------- Equipment thumbnails ----------
GLYPH = 'If(IsBlank({c}), "-", Upper(Left({c}, 1)))'
def thumb(name, photo, cat, x, y, size):
    """Small picture of a unit: its PhotoUrl when present, else a neutral tile with an emoji by category. Returns two gallery-child tuples."""
    return [(name + 'Img', 'Image', {'Image': f'If(!IsBlank({photo}), {photo}, Blank())', 'Visible': f'!IsBlank({photo})', 'X': x, 'Y': y, 'Width': size, 'Height': size}),
            (name + 'Tile', 'Label', {'Text': GLYPH.format(c=cat), 'Visible': f'IsBlank({photo})', 'X': x, 'Y': y, 'Width': size, 'Height': size, 'Fill': MUTEDTINT, 'Color': OLIVE,
                                      'Size': max(12, size // 2), 'Align': 'Align.Center', 'VerticalAlign': 'VerticalAlign.Middle'})]

# ---------- Time helpers: THE one time rule ----------
# TIME_RULE = "device" (user, 1 Dec 2026): every time is shown and typed in the time zone of the device in use (India -> IST,
# USA -> local); stored values stay UTC. "eastern" switches the whole app back to facility time (America/New_York).
# Everything below (display, typed times, today, month windows, title suffix, hint wording) follows this one switch.
# Not switched: EPERIOD (the hours-ledger Period key written by the flows) stays the facility (Eastern) month.
TIME_RULE = 'device'
DEVICE = TIME_RULE == 'device'
TZ_TITLE = ' · Times in your time zone' if DEVICE else ' · All times Eastern'
TZ_WORD = "this device's time zone" if DEVICE else 'facility time (Eastern)'
# Offset rule copied from EPERIOD (DST: second Sunday of March to first Sunday of November).
DST_UTC = 'u >= DateAdd(DateAdd(m3, Mod(8 - Weekday(m3), 7) + 7, TimeUnit.Days), 7, TimeUnit.Hours) && u < DateAdd(DateAdd(n11, Mod(8 - Weekday(n11), 7), TimeUnit.Days), 6, TimeUnit.Hours)'
def f_local(expr, fmt):
    """Text of an instant under TIME_RULE (device: Power Apps' own local formatting; eastern: facility time). THE one display
    rule: every Text(<instant>, "<format>") in a generated formula is rewritten to this by east_text() (called from ctl())."""
    if DEVICE:
        return 'With({tLocal: ' + expr + '}, If(IsBlank(tLocal), "", TEXTE(tLocal, "' + fmt + '")))'
    return ('With({t: ' + expr + '}, If(IsBlank(t), "", With({u: DateAdd(t, TimeZoneOffset(t), TimeUnit.Minutes)}, With({m3: Date(Year(u), 3, 1), n11: Date(Year(u), 11, 1)}, '
            'TEXTE(DateAdd(u, -If(' + DST_UTC + ', 4, 5), TimeUnit.Hours), "' + fmt + '")))))')
# Instants: a format with a time of day, or an argument that is a date-time column/now (…Utc, …At, Created, Modified, Now()).
# Date-only columns (DueDate, ExpiryDate, IssueDate, EventDate) and plain dates (Today(), date pickers) are left alone.
_INSTANT = re.compile(r'(Utc|At|Created|Modified|Now\(\)|varRefreshed)\)*$')
def _close(s, i):
    """Index of the parenthesis closing the one opened at s[i], skipping string literals."""
    d, q = 0, False
    for j in range(i, len(s)):
        c = s[j]
        if c == '"': q = not q
        elif not q and c == '(': d += 1
        elif not q and c == ')':
            d -= 1
            if d == 0: return j
    return -1
def east_text(v):
    """Rewrite Text(<instant>, "<fmt>") to f_local(...) so every screen shows times under TIME_RULE (blank instant -> "")."""
    out, i = [], 0
    while True:
        k = v.find('Text(', i)
        if k < 0: out.append(v[i:]); break
        if k > 0 and (v[k - 1].isalnum() or v[k - 1] in '_.'):
            out.append(v[i:k + 5]); i = k + 5; continue
        e = _close(v, k + 4)
        inner = v[k + 5:e]
        m = re.match(r'^(.*), "([^"]*)"$', inner, re.S)
        if e < 0 or not m:
            out.append(v[i:k + 5]); i = k + 5; continue
        arg, fmt = m.group(1), m.group(2)
        if 'Date(2026' not in arg and arg.count('(') == arg.count(')') and ('h:mm' in fmt or _INSTANT.search(arg.strip())):
            out.append(v[i:k]); out.append(f_local(east_text(arg), fmt)); i = e + 1
        else:
            out.append(v[i:k + 5]); i = k + 5
    return ''.join(out).replace('TEXTE(', 'Text(')
# "today" (a date) and the instants of local midnights under TIME_RULE; the typed-time rule is f_day_start(day) + HH:MM.
def _e_today(): return 'With({tLocal: Today()}, tLocal)' if DEVICE else 'DateValue(' + f_local('Now()', 'yyyy-mm-dd') + ')'
def f_day_start(d):
    """The instant of 00:00 (device-local or facility, per TIME_RULE) on calendar day d (a date value), comparable with StartUtc/EndUtc.
    Device: a Power Apps date is local midnight, and Patch stores the matching UTC instant."""
    if DEVICE:
        return 'With({tLocal: Coalesce(' + d + ', Today())}, Date(Year(tLocal), Month(tLocal), Day(tLocal)))'
    return ('With({dd: Coalesce(' + d + ', Today())}, With({d0: Date(Year(dd), Month(dd), Day(dd))}, With({m3: Date(Year(d0), 3, 1), n11: Date(Year(d0), 11, 1)}, '
            'DateAdd(d0, If(d0 > DateAdd(m3, Mod(8 - Weekday(m3), 7) + 7, TimeUnit.Days) && d0 <= DateAdd(n11, Mod(8 - Weekday(n11), 7), TimeUnit.Days), 4, 5) * 60 - TimeZoneOffset(d0), TimeUnit.Minutes))))')
def _east(start, inner):
    """Run `inner` (Power Fx using the shift k, in minutes, of `start` under TIME_RULE; device: k = 0) once per cell."""
    if DEVICE:
        return 'With({s0: ' + start + '}, If(IsBlank(s0), "Time unavailable", With({k: 0, tLocal: s0}, ' + inner + ')))'
    return ('With({s0: ' + start + '}, If(IsBlank(s0), "Time unavailable", With({u: DateAdd(s0, TimeZoneOffset(s0), TimeUnit.Minutes)}, With({m3: Date(Year(u), 3, 1), n11: Date(Year(u), 11, 1)}, '
            'With({k: TimeZoneOffset(s0) - If(' + DST_UTC + ', 4, 5) * 60}, ' + inner + ')))))')
def _t(x, plus='', fmt='h:mm AM/PM'):
    return 'TEXTE(DateAdd(' + x + ', k' + plus + ', TimeUnit.Minutes), "' + fmt + '")'   # already shifted (k): east_text leaves TEXTE alone
# A screen "shows or accepts a time" when its YAML contains this marker (stamps TZ_TITLE on its title in write()).
TZ_MARK = 'tLocal' if DEVICE else 'TimeZoneOffset('
# Self-check of the time rule (runs on every generate).
assert east_text('Text(ThisItem.DueDate, "d mmm yyyy") & Text(Round(x, 1))') == 'Text(ThisItem.DueDate, "d mmm yyyy") & Text(Round(x, 1))'
assert 'TEXTE' not in east_text(f_local('x.EndUtc', 'h:mm'))
if DEVICE:
    assert east_text('Text(ThisItem.StartUtc, "h:mm AM/PM")') == 'With({tLocal: ThisItem.StartUtc}, If(IsBlank(tLocal), "", Text(tLocal, "h:mm AM/PM")))'
    assert 'TimeZoneOffset' not in east_text('"a" & Text(Now(), "d mmm yyyy h:mm AM/PM")') + f_day_start('d') + _e_today() + _east('s', '1')
    assert TZ_MARK in f_day_start('d') and TZ_MARK in _e_today() and TZ_MARK in _east('s', '1') and TZ_MARK in f_local('x', 'h')
else:
    assert east_text('Text(ThisItem.StartUtc, "h:mm AM/PM")').count('TimeZoneOffset') == 1
    assert east_text('"a" & Text(Now(), "d mmm yyyy h:mm AM/PM")').startswith('"a" & With({t: Now()}')
    assert east_text(f_local('x.EndUtc', 'h:mm')).count('TimeZoneOffset') == 1
def f_window(start, end, short=False, who=None):
    """'In from <start - EarlyEntryMinutes> · Reserved <start>–<end> · Clean-up until <end + CleanupMinutes>' in Eastern time, using the facility row.
    EarlyEntryMinutes and CleanupMinutes come from AvenueFacilities (Setup > Facility rules); an empty value counts as 0."""
    inner = ('"In from " & ' + _t('s0', ' - Coalesce(f.EarlyEntryMinutes, 0)') + ' & " · ' + ('' if short else 'Reserved " & ' + _t('s0') + ' & "–" & ' + _t(end) + ' & " · ') +
             'Clean-up until " & ' + _t(end, ' + Coalesce(f.CleanupMinutes, 0)'))
    return 'With({f: ' + S_FAC + '}, ' + _east(start, inner) + ')'
def f_when(start, end):
    """'Wed 19 Nov · 3:00 PM–6:00 PM' in Eastern time."""
    return _east(start, _t('s0', fmt='ddd d mmm') + ' & " · " & ' + _t('s0') + ' & "–" & ' + _t(end))

E_TODAY = _e_today()
E_MDAY = 'With({td: ' + E_TODAY + '}, Date(Year(td), Month(td), 1))'                  # first day of the facility month (a date)
E_MS = f_day_start(E_MDAY)                                                           # its 00:00 Eastern, as an instant
E_NM = f_day_start('DateAdd(' + E_MDAY + ', 1, TimeUnit.Months)')                    # 00:00 Eastern on the 1st of next month
def e_at(day, hhmm):
    """Typed HH:MM (device-local or facility, per TIME_RULE) on calendar day `day` -> the instant written to the lists (stored as UTC)."""
    return 'DateAdd(' + f_day_start(day) + ', Value(Left(' + hhmm + ', 2)) * 60 + Value(Right(' + hhmm + ', 2)), TimeUnit.Minutes)'

def conflicts(s, e, ids, fac=FAC, exclude=None):
    """Approved reservations that overlap [s, e) and hold any of the equipment ids (a table with a Value column, e.g. Split(...)).
    This is the one availability rule shared by Requests (blocks Approve) and Reserve (blocks Reserve). Touching times do not overlap."""
    ex = f', BookingId <> {exclude}' if exclude else ''
    return (f'Filter(Filter(AvenueBookings, FacilityId = {fac}, Status.Value = "Approved"{ex}, StartUtc < {e}, EndUtc > {s}) As b, '
            f'CountRows(Filter(Split(b.EquipmentIds, ";"), Trim(Value) in {ids})) > 0)')
def conflict_msg(conf, ids, prefix=''):
    """Reason text: '<unit> is reserved by <name> until <time>' for the first conflict, plus '(and N more)'."""
    return ('With({c: First(' + conf + ')}, Concat(Filter(Split(c.EquipmentIds, ";"), Trim(Value) in ' + ids + '), Coalesce(LookUp(AvenueEquipment, EquipmentId = Trim(Value)).Title, Trim(Value)), ", ") & " is reserved by " & '
            'Coalesce(LookUp(AvenueCalendar, BookingId = c.BookingId).MemberDisplayName, c.MemberId) & " until " & ' + f_local('c.EndUtc', 'h:mm AM/PM') + ')')

# ---------- App shell: dark top bar, primary navigation (grouped), tab row for groups with several screens ----------
def group_of(screen):
    for g, items in primary_nav():
        if any(s == screen for _, s in items): return g, items
    return ('More', []) if HUB_ON else (None, [])
def cy(screen):
    """Content top (y) on this screen: below the top bar, and below the tab row when its group has several screens."""
    return 88 if len(group_of(screen)[1]) > 1 else 64

_NAVN = None
BACKDROP = """"data:image/svg+xml;utf8," & EncodeUrl("<svg xmlns='http://www.w3.org/2000/svg' width='1600' height='1000' viewBox='0 0 1600 1000' preserveAspectRatio='none'><defs><linearGradient id='g' x1='0' y1='0' x2='1' y2='1'><stop offset='0' stop-color='#E3ECEF'/><stop offset='1' stop-color='#F6F7F9'/></linearGradient><filter id='b' x='-50%' y='-50%' width='200%' height='200%'><feGaussianBlur stdDeviation='90'/></filter></defs><rect width='1600' height='1000' fill='url(#g)'/><circle cx='240' cy='200' r='270' fill='#0F4C5C' fill-opacity='0.26' filter='url(#b)'/><circle cx='1400' cy='240' r='230' fill='#C9A24D' fill-opacity='0.30' filter='url(#b)'/><circle cx='880' cy='920' r='310' fill='#0F4C5C' fill-opacity='0.15' filter='url(#b)'/></svg>")"""
COMPACT = 'App.Width < 1024'          # phone and tablet: bottom bar instead of the top bar buttons
def _pk(c, d): return f'If({COMPACT}, {c}, {d})'
BOT_H, TAB_H_C = 56, 48               # compact bottom bar height, compact tab row height
def top_of(screen):
    """(desktop top, compact top) of the scrolling page area under the shell."""
    tabs = len(group_of(screen)[1]) > 1
    return (88 if tabs else 64), (48 + TAB_H_C if tabs else 48)
def nav(prefix, current, title):
    """Shell: top bar (brand, screen title), primary navigation (top buttons >= 1024 wide, bottom bar below that), tab row of the group.
    Every position is a formula of App.Width / App.Height, so the shell follows rotation and resizing."""
    global _REC
    if _REC is None and prefix in CONV_PFX: _REC = {}
    if _REC is not None:
        _REC.update(prefix=prefix, screen=current, title=title); return []
    g, items = group_of(current)
    P = primary_nav()
    R = lambda x: f'App.Width - {1366 - x}'
    parts = [ctl(f'{prefix}Bg', 'Image', {'Image': BACKDROP, 'X': 0, 'Y': 0, 'Width': 'App.Width', 'Height': 'App.Height', 'ImagePosition': 'ImagePosition.Fill'}),
             label(f'{prefix}Bar', '""', 0, 0, 1366, 48, Fill=GLASS_BAR, Width='App.Width'),
             label(f'{prefix}BarEdge', '""', 0, 47, 1366, 1, Fill='RGBA(255,255,255,0.14)', Width='App.Width'),
             label(f'{prefix}Dot', '"◆"', _pk(12, 20), 0, 20, 48, Size=14, Color=CITRUS, VerticalAlign='VerticalAlign.Middle'),
             label(f'{prefix}Brand', '"Avenue · Flavors"', _pk(28, 40), 0, _pk(130, 200), 48, Size=_pk(14, 16), FontWeight='FontWeight.Bold', Color=CREAM, VerticalAlign='VerticalAlign.Middle'),
             label(f'{prefix}Title', f'"{title}"', _pk(168, 232), 0, _pk('App.Width - 180', 380), 48, Size=_pk(11, 13), Color='RGBA(255,255,255,0.62)', VerticalAlign='VerticalAlign.Middle',
                   Align=_pk('Align.Right', 'Align.Left')),
             label(f'{prefix}BotBar', '""', 0, _pk(f'App.Height - {BOT_H}', 'App.Height'), 1366, BOT_H, Fill=GLASS_BAR, Width='App.Width', Visible=COMPACT)]
    bw, gap = 104, 4
    n = len(P)
    x = 1342 - n * (bw + gap) + gap
    pill_r = dict(RadiusTopLeft=16, RadiusTopRight=16, RadiusBottomLeft=16, RadiusBottomRight=16)
    for i, (text, its) in enumerate(P):
        on_ = text == g
        cx = f'Round(App.Width * {i} / {n}, 0) + 2'; cw = f'Round(App.Width / {n}, 0) - 4'
        parts.append(button(f'{prefix}Nav{_lblname(text)}', text, x, _pk(f'App.Height - {BOT_H - 6}', 8), _pk(cw, bw), _pk(44, 32), f'Navigate({its[0][1]})', X=_pk(cx, R(x)),
                            Fill=_pk('RGBA(60,104,116,1)' if on_ else 'RGBA(11,58,71,1)', 'RGBA(255,255,255,0.20)' if on_ else CLEAR), Color='RGBA(255,255,255,1)' if on_ else _pk('RGBA(255,255,255,0.9)', 'RGBA(255,255,255,0.72)'),
                            HoverFill='RGBA(255,255,255,0.14)', HoverColor='RGBA(255,255,255,1)', PressedFill='RGBA(255,255,255,0.26)', Size=_pk(9, 12),
                            FontWeight='FontWeight.Bold' if on_ else 'FontWeight.Normal', **pill_r))
        if on_: parts.append(label(f'{prefix}NavLine', '""', x + 30, _pk('App.Height - 8', 43), bw - 60, 3, Fill=CITRUS,
                                   X=_pk(f'Round(App.Width * {i} / {n}, 0) + Round(App.Width / {n} * 0.3, 0)', R(x + 30)), Width=_pk(f'Round(App.Width / {n} * 0.4, 0)', bw - 60)))
        x += bw + gap
    if len(items) > 1:
        m = len(items)
        parts.append(label(f'{prefix}TabBar', '""', 0, 48, 1366, _pk(TAB_H_C, 32), Fill='RGBA(255,255,255,0.58)', Width='App.Width'))
        parts.append(label(f'{prefix}TabEdge', '""', 0, _pk(48 + TAB_H_C - 1, 80), 1366, 1, Fill=GLASS_EDGE, Width='App.Width'))
        tx = 24
        for i, (text, scr) in enumerate(items):
            on_ = scr == current
            parts.append(button(f'{prefix}Tab{_lblname(text)}', text, tx, _pk(50, 52), 104, _pk(44, 24), f'Navigate({scr})', Fill='RGBA(15,76,92,0.10)' if on_ else CLEAR,
                                X=_pk(f'Round(App.Width * {i} / {m}, 0) + 2', tx), Width=_pk(f'Round(App.Width / {m}, 0) - 4', 104),
                                Color=OLIVE if on_ else SUBTLE, HoverFill='RGBA(15,76,92,0.07)', HoverColor=OLIVE, PressedFill='RGBA(15,76,92,0.14)', Size=12,
                                FontWeight='FontWeight.Bold' if on_ else 'FontWeight.Normal', **pill_r))
            tx += 108
    global _NAVN
    _NAVN = len(parts)
    return parts

def gallery(name, items, x, y, w, h, tsize, children, **extra):
    p = {'Items': items, 'X': x, 'Y': y, 'Width': w, 'Height': h, 'TemplateSize': tsize, 'Fill': CLEAR, 'BorderThickness': 0,
         'TemplateFill': f'If(ThisItem.IsSelected, {_c("f1f3e4")}, {CLEAR})'}; p.update(extra)
    kids = [ctl(*c, indent=6) if isinstance(c, tuple) else c for c in children]
    kids.append(ctl(name + 'Sep', 'Label', {'Text': '""', 'X': 8, 'Y': tsize - 1, 'Width': max(40, w - 32), 'Height': 1, 'Fill': BORDER}, indent=6))
    return ctl(name, 'Gallery@2.15.0', p, variant='BrowseLayout_Vertical_TwoTextOneImageVariant_ver5.0', children=kids)

def child(name, text, x, y, w, h, **extra):
    p = {'Text': text, 'X': x, 'Y': y, 'Width': w, 'Height': h, 'Color': TEXT}; p.update(extra)
    return (name, 'Label', p)

# Staff never see the project's own reference codes ([PROPOSED], Q-05, STR-06): taken out of every screen here, the one place all screens pass through.
_CODE = r'(Q-[A-Z]*[0-9]+|STR-[0-9]+)'
SCRUB = [(r' \[PROPOSED(, Q-R1)?\]', ''), (r'required\. staff-made', 'required. Staff-made'),
         (r' \(' + _CODE + r'((, | to | and )' + _CODE + r')*\)', ''), (r' \((Q-13 and Q-P1 are open|Q-M1 default)\)', ''),
         (r', (STR-06|Q-M1|Q-M3)\)', ')'), (r'until STR-06', 'until Flavors approves live payments'), (r'\((Q-(E1|13|22|25)|Q8 and Q9 are open): ', '('),
         (r'Open questions: Q-12 and Q-E1 \(two units share one name; confirm the ninth sensor\)', 'Still to confirm: two units share one name, and the ninth sensor')]


def scrub(text):
    for a, b in SCRUB: text = re.sub(a, b, text)
    left = re.search(r'\[PROPOSED|' + _CODE, text)
    assert not left, 'reference code left on a screen: ' + text[max(0, left.start() - 80):left.end() + 20]
    return text


def write(fname, parts):
    global _REC
    if _REC is not None:
        info, _REC = _REC, None
        return conv_write(fname, parts, info, **_CONV.pop(fname, {}))
    key = fname.replace('.pa.yaml', '')
    if not on(FILE_MODULE.get(key)) or (key == 'more' and not HUB_ON):
        if os.path.exists(os.path.join('screens', fname)): os.remove(os.path.join('screens', fname))
        return
    global _NAVN
    if _NAVN is not None and len(parts) > _NAVN and key not in ('approved-extensions',):
        tabs = any(('TabBar' in p.split('\n')[0]) for p in parts[:_NAVN])
        top, topc = (88, 48 + TAB_H_C) if tabs else (64, 48)
        shell, body = parts[:_NAVN], parts[_NAVN:]
        laid, heights = responsive.layout_page(body, top)
        shifted = ['\n'.join('        ' + ln for ln in p.split('\n')) for p in laid]
        tm = 'tm_' + key.replace('-', '_')
        ytop = _pk(topc, top)
        avail = lambda t, bot: f'App.Height - {t}' + (f' - {bot}' if bot else '')
        pgh = responsive.pick([f'Max({avail(topc, BOT_H)}, {h})' for h in heights[:2]] + [f'Max({avail(top, 0)}, {h})' for h in heights[2:]])
        wrap = ['- sc_' + key.replace('-', '_') + ':', '    Control: GroupContainer@1.3.0', '    Variant: AutoLayout', '    Properties:',
                '      X: =0', f'      Y: ={ytop}', '      Width: =App.Width', f'      Height: =If({COMPACT}, {avail(topc, BOT_H)}, {avail(top, 0)})', '      Fill: =RGBA(0, 0, 0, 0)',
                f'      PaddingTop: =Round((1 - Min(1, {tm}.Value / 420)) * 22, 0)', '      LayoutAlignItems: =LayoutAlignItems.Center',
                '      LayoutDirection: =LayoutDirection.Vertical', '      LayoutOverflowY: =LayoutOverflow.Scroll', '      DropShadow: =DropShadow.None',
                '    Children:', '    - pg_' + key.replace('-', '_') + ':', '        Control: GroupContainer@1.3.0', '        Variant: ManualLayout', '        Properties:',
                f'          Height: ={pgh}', '          Width: =Min(App.Width, 1500)', '          AlignInContainer: =AlignInContainer.Center', '          FillPortions: =0', '          Fill: =RGBA(0, 0, 0, 0)', '          DropShadow: =DropShadow.None',
                '        Children:'] + shifted
        tp = {'Duration': 420, 'AutoStart': 'true', 'Repeat': 'false', 'Visible': 'false', 'X': 0, 'Y': 0, 'Width': 10, 'Height': 10}
        if key in ON_SHOW: tp['OnTimerEnd'] = ON_SHOW[key]   # AutoStart timers restart each time the screen is shown: a screen-show refresh without OnVisible
        timer = ctl(tm, 'Timer', tp)
        parts = shell + [timer, '\n'.join(wrap)]
    _NAVN = None
    text = '\n'.join(parts) + '\n'
    # Name the zone once per screen that shows or accepts a time (the time helpers all leave TZ_MARK in the formula).
    if TZ_MARK in text:
        text = re.sub(r'(- \w+Title:\n    Control: Label\n    Properties:\n      Text: =")([^"]*)"', lambda m: m.group(1) + m.group(2) + TZ_TITLE + '"', text, count=1)
    # A link to a screen outside this release becomes a no-op, so nothing points at a missing screen.
    text = re.sub(r'Navigate\((Screen\d+)\)', lambda m: m.group(0) if m.group(1) in screens_on() else 'false', text)
    open(os.path.join('screens', fname), 'w', encoding='utf-8').write(scrub(text))

# ---------- UI v2 builders (2 Dec 2026): Dashboard (Screen3) and Requests (Screen1) only ----------
# Every v2 control sits inside one auto-layout container tree (GroupContainer AutoLayout); nothing has a design X/Y.
# A container's Height "hugs" its children (sum for a column, max for a row) by formula, because canvas containers do not size to content.
# Text: Label with AutoHeight (wraps and grows), or Wrap off with a height measured for one line (single-line list titles only).
# Sizes are Power Apps points (pt = px * 0.75): body 11 pt = 14.7 px, small 9.5 pt = 12.7 px, title 15 pt = 20 px, figure 21 pt = 28 px.
# Font: Segoe UI (Fraunces and Manrope cannot load in a canvas app). Icons: Fluent UI System Icons as SVG data URIs (see FLUENT20).
import math, urllib.parse
# Fluent UI System Icons (https://github.com/microsoft/fluentui-system-icons), MIT licence, (c) 2020 Microsoft Corporation.
# 20 px Regular path data copied from assets/<Icon>/SVG/ic_fluent_<name>_20_regular.svg on 2 Dec 2026; only the icons used are kept.
FLUENT20 = {
    'apps': 'M4.5 17.0009C3.7203 17.0009 3.07955 16.406 3.00687 15.6454L3 15.5009V4.50092C3 3.72122 3.59489 3.08047 4.35554 3.00778L4.5 3.00092H9C9.7797 3.00092 10.4204 3.5958 10.4931 4.35646L10.5 4.50092V4.75534L12.6886 2.48609C13.2276 1.92691 14.0959 1.8766 14.6956 2.34798L14.8118 2.44922L17.5694 5.17386C18.1219 5.71976 18.1614 6.5886 17.68 7.18505L17.5767 7.30053L15.266 9.50034L15.5 9.50092C16.2797 9.50092 16.9204 10.0958 16.9931 10.8565L17 11.0009V15.5009C17 16.2806 16.4051 16.9214 15.6445 16.994L15.5 17.0009H4.5ZM9.5 10.5009H4V15.5009C4 15.7157 4.13542 15.8988 4.32553 15.9696L4.41012 15.9929L4.5 16.0009H9.5V10.5009ZM15.5 10.5009H10.5V16.0009H15.5C15.7455 16.0009 15.9496 15.824 15.9919 15.5908L16 15.5009V11.0009C16 10.7555 15.8231 10.5513 15.5899 10.509L15.5 10.5009ZM10.5 7.71034V9.50034H12.29L10.5 7.71034ZM9 4.00092H4.5C4.25454 4.00092 4.05039 4.17779 4.00806 4.41104L4 4.50092V9.50092H9.5V4.50092C9.5 4.28614 9.36458 4.10299 9.17447 4.0322L9.08988 4.00897L9 4.00092ZM14.1222 3.17357C13.9396 2.99744 13.6692 2.98247 13.4768 3.12096L13.4086 3.18007L10.7926 5.89421C10.6271 6.06592 10.6086 6.32593 10.7356 6.51736L10.799 6.59475L13.4147 9.21046C13.5826 9.37838 13.8409 9.40226 14.0345 9.28022L14.1131 9.21898L16.8708 6.59231C17.0433 6.4177 17.061 6.14817 16.9248 5.95411L16.8665 5.88521L14.1222 3.17357Z',
    'arrow_exit': 'M12.5 17C12.7761 17 13 16.7761 13 16.5C13 16.2239 12.7761 16 12.5 16H6C4.89543 16 4 15.1046 4 14V6C4 4.89543 4.89543 4 6 4H12.5C12.7761 4 13 3.77614 13 3.5C13 3.22386 12.7761 3 12.5 3H6C4.34315 3 3 4.34315 3 6V14C3 15.6569 4.34315 17 6 17H12.5ZM13.6464 6.14645C13.8417 5.95118 14.1583 5.95118 14.3536 6.14645L17.8536 9.64645C18.0488 9.84171 18.0488 10.1583 17.8536 10.3536L14.3536 13.8536C14.1583 14.0488 13.8417 14.0488 13.6464 13.8536C13.4512 13.6583 13.4512 13.3417 13.6464 13.1464L16.2929 10.5H7.5C7.22386 10.5 7 10.2761 7 10C7 9.72386 7.22386 9.5 7.5 9.5H16.2929L13.6464 6.85355C13.4512 6.65829 13.4512 6.34171 13.6464 6.14645Z',
    'arrow_sync': 'M11.4142 3.63503C11.6095 3.43977 11.6095 3.12319 11.4142 2.92792L9.29289 0.806603C9.09763 0.611341 8.78104 0.611341 8.58578 0.806603C8.39052 1.00186 8.39052 1.31845 8.58578 1.51371L9.58264 2.51056C7.80518 2.60911 6.05488 3.33754 4.69671 4.6957C1.76776 7.62463 1.76776 12.3734 4.69671 15.3023C4.95359 15.5592 5.2247 15.7937 5.50757 16.0058C5.72852 16.1714 6.04191 16.1266 6.20756 15.9057C6.3732 15.6847 6.32838 15.3713 6.10743 15.2057C5.86235 15.0219 5.6271 14.8185 5.40382 14.5952C2.8654 12.0568 2.8654 7.94121 5.40382 5.40281C6.68997 4.11666 8.38002 3.48223 10.0664 3.49934C10.0915 3.49959 10.1162 3.49799 10.1404 3.49466L8.58578 5.04924C8.39052 5.24451 8.39052 5.56109 8.58578 5.75635C8.78104 5.95161 9.09763 5.95161 9.29289 5.75635L11.4142 3.63503ZM8.58578 16.363C8.39052 16.5582 8.39052 16.8748 8.58578 17.0701L10.7071 19.1914C10.9024 19.3866 11.219 19.3866 11.4142 19.1914C11.6095 18.9961 11.6095 18.6795 11.4142 18.4843L10.4174 17.4874C12.1948 17.3889 13.9451 16.6605 15.3033 15.3023C18.2322 12.3734 18.2322 7.62462 15.3033 4.69569C15.0464 4.43881 14.7753 4.20428 14.4924 3.99221C14.2715 3.82656 13.9581 3.87139 13.7924 4.09233C13.6268 4.31327 13.6716 4.62667 13.8926 4.79231C14.1377 4.97606 14.3729 5.17952 14.5962 5.40279C17.1346 7.9412 17.1346 12.0568 14.5962 14.5952C13.31 15.8813 11.62 16.5158 9.9336 16.4987C9.90849 16.4984 9.88379 16.5 9.85963 16.5033L11.4142 14.9487C11.6095 14.7535 11.6095 14.4369 11.4142 14.2416C11.219 14.0464 10.9024 14.0464 10.7071 14.2416L8.58578 16.363Z',
    'calendar_cancel': 'M14.5 3C15.8807 3 17 4.11929 17 5.5V9.59971C16.6832 9.43777 16.3486 9.30564 16 9.20703V7H4V14.5C4 15.3284 4.67157 16 5.5 16H9.20703C9.30564 16.3486 9.43777 16.6832 9.59971 17H5.5C4.11929 17 3 15.8807 3 14.5V5.5C3 4.11929 4.11929 3 5.5 3H14.5ZM14.5 4H5.5C4.67157 4 4 4.67157 4 5.5V6H16V5.5C16 4.67157 15.3284 4 14.5 4ZM19 14.5C19 16.9853 16.9853 19 14.5 19C12.0147 19 10 16.9853 10 14.5C10 12.0147 12.0147 10 14.5 10C16.9853 10 19 12.0147 19 14.5ZM14.5 15.2071L15.6464 16.3536C15.8417 16.5488 16.1583 16.5488 16.3536 16.3536C16.5488 16.1583 16.5488 15.8417 16.3536 15.6464L15.2071 14.5L16.3536 13.3536C16.5488 13.1583 16.5488 12.8417 16.3536 12.6464C16.1583 12.4512 15.8417 12.4512 15.6464 12.6464L14.5 13.7929L13.3536 12.6464C13.1583 12.4512 12.8417 12.4512 12.6464 12.6464C12.4512 12.8417 12.4512 13.1583 12.6464 13.3536L13.7929 14.5L12.6464 15.6464C12.4512 15.8417 12.4512 16.1583 12.6464 16.3536C12.8417 16.5488 13.1583 16.5488 13.3536 16.3536L14.5 15.2071Z',
    'calendar_clock': 'M17 5.5C17 4.11929 15.8807 3 14.5 3H5.5C4.11929 3 3 4.11929 3 5.5V14.5C3 15.8807 4.11929 17 5.5 17H9.59971C9.43777 16.6832 9.30564 16.3486 9.20703 16H5.5C4.67157 16 4 15.3284 4 14.5V7H16V9.20703C16.3486 9.30564 16.6832 9.43777 17 9.59971V5.5ZM5.5 4H14.5C15.3284 4 16 4.67157 16 5.5V6H4V5.5C4 4.67157 4.67157 4 5.5 4ZM14.5 19C16.9853 19 19 16.9853 19 14.5C19 12.0147 16.9853 10 14.5 10C12.0147 10 10 12.0147 10 14.5C10 16.9853 12.0147 19 14.5 19ZM14 12.5C14 12.2239 14.2239 12 14.5 12C14.7761 12 15 12.2239 15 12.5V14H16C16.2761 14 16.5 14.2239 16.5 14.5C16.5 14.7761 16.2761 15 16 15H14.5C14.2239 15 14 14.7761 14 14.5V12.5Z',
    'calendar_ltr': 'M7 11C7.55228 11 8 10.5523 8 10C8 9.44771 7.55228 9 7 9C6.44772 9 6 9.44771 6 10C6 10.5523 6.44772 11 7 11ZM8 13C8 13.5523 7.55228 14 7 14C6.44772 14 6 13.5523 6 13C6 12.4477 6.44772 12 7 12C7.55228 12 8 12.4477 8 13ZM10 11C10.5523 11 11 10.5523 11 10C11 9.44771 10.5523 9 10 9C9.44771 9 9 9.44771 9 10C9 10.5523 9.44771 11 10 11ZM11 13C11 13.5523 10.5523 14 10 14C9.44771 14 9 13.5523 9 13C9 12.4477 9.44771 12 10 12C10.5523 12 11 12.4477 11 13ZM13 11C13.5523 11 14 10.5523 14 10C14 9.44771 13.5523 9 13 9C12.4477 9 12 9.44771 12 10C12 10.5523 12.4477 11 13 11ZM17 5.5C17 4.11929 15.8807 3 14.5 3H5.5C4.11929 3 3 4.11929 3 5.5V14.5C3 15.8807 4.11929 17 5.5 17H14.5C15.8807 17 17 15.8807 17 14.5V5.5ZM4 7H16V14.5C16 15.3284 15.3284 16 14.5 16H5.5C4.67157 16 4 15.3284 4 14.5V7ZM5.5 4H14.5C15.3284 4 16 4.67157 16 5.5V6H4V5.5C4 4.67157 4.67157 4 5.5 4Z',
    'checkmark_circle': 'M10 2C14.4183 2 18 5.58172 18 10C18 14.4183 14.4183 18 10 18C5.58172 18 2 14.4183 2 10C2 5.58172 5.58172 2 10 2ZM10 3C6.13401 3 3 6.13401 3 10C3 13.866 6.13401 17 10 17C13.866 17 17 13.866 17 10C17 6.13401 13.866 3 10 3ZM13.3584 7.64645C13.532 7.82001 13.5513 8.08944 13.4163 8.28431L13.3584 8.35355L9.35355 12.3584C9.17999 12.532 8.91056 12.5513 8.71569 12.4163L8.64645 12.3584L6.64645 10.3584C6.45118 10.1632 6.45118 9.84658 6.64645 9.65131C6.82001 9.47775 7.08944 9.45846 7.28431 9.59346L7.35355 9.65131L9 11.298L12.6513 7.64645C12.8466 7.45118 13.1632 7.45118 13.3584 7.64645Z',
    'chevron_right': 'M7.64582 4.14708C7.84073 3.95147 8.15731 3.9509 8.35292 4.14582L13.8374 9.6108C14.0531 9.82574 14.0531 10.1751 13.8374 10.39L8.35292 15.855C8.15731 16.0499 7.84073 16.0493 7.64582 15.8537C7.4509 15.6581 7.45147 15.3415 7.64708 15.1466L12.8117 10.0004L7.64708 4.85418C7.45147 4.65927 7.4509 4.34269 7.64582 4.14708Z',
    'chevron_left': 'M12.3534 15.8537C12.1585 16.0493 11.8419 16.0499 11.6463 15.855L6.16178 10.39C5.94607 10.1751 5.94607 9.82574 6.16178 9.6108L11.6463 4.14582C11.8419 3.9509 12.1585 3.95147 12.3534 4.14708C12.5483 4.34269 12.5477 4.65927 12.3521 4.85418L7.18753 10.0004L12.3521 15.1466C12.5477 15.3415 12.5483 15.6581 12.3534 15.8537Z',
    'clipboard_error': 'M7.08535 3C7.29127 2.4174 7.84689 2 8.5 2H11.5C12.1531 2 12.7087 2.4174 12.9146 3H14.5C15.3284 3 16 3.67157 16 4.5V9.20703C15.6777 9.11588 15.3434 9.05337 15 9.02242V4.5C15 4.22386 14.7761 4 14.5 4H12.9146C12.7087 4.5826 12.1531 5 11.5 5H8.5C7.84689 5 7.29127 4.5826 7.08535 4H5.5C5.22386 4 5 4.22386 5 4.5V16.5C5 16.7761 5.22386 17 5.5 17H9.59971C9.78261 17.3578 10.0035 17.6929 10.2572 18H5.5C4.67157 18 4 17.3284 4 16.5V4.5C4 3.67157 4.67157 3 5.5 3H7.08535ZM8.5 3C8.22386 3 8 3.22386 8 3.5C8 3.77614 8.22386 4 8.5 4H11.5C11.7761 4 12 3.77614 12 3.5C12 3.22386 11.7761 3 11.5 3H8.5ZM19 14.5C19 16.9853 16.9853 19 14.5 19C12.0147 19 10 16.9853 10 14.5C10 12.0147 12.0147 10 14.5 10C16.9853 10 19 12.0147 19 14.5ZM14.5 12C14.2239 12 14 12.2239 14 12.5V14.5C14 14.7761 14.2239 15 14.5 15C14.7761 15 15 14.7761 15 14.5V12.5C15 12.2239 14.7761 12 14.5 12ZM14.5 17.125C14.8452 17.125 15.125 16.8452 15.125 16.5C15.125 16.1548 14.8452 15.875 14.5 15.875C14.1548 15.875 13.875 16.1548 13.875 16.5C13.875 16.8452 14.1548 17.125 14.5 17.125Z',
    'clock': 'M10 2C14.4183 2 18 5.58172 18 10C18 14.4183 14.4183 18 10 18C5.58172 18 2 14.4183 2 10C2 5.58172 5.58172 2 10 2ZM10 3C6.13401 3 3 6.13401 3 10C3 13.866 6.13401 17 10 17C13.866 17 17 13.866 17 10C17 6.13401 13.866 3 10 3ZM9.5 5C9.74546 5 9.94961 5.17688 9.99194 5.41012L10 5.5V10H12.5C12.7761 10 13 10.2239 13 10.5C13 10.7455 12.8231 10.9496 12.5899 10.9919L12.5 11H9.5C9.25454 11 9.05039 10.8231 9.00806 10.5899L9 10.5V5.5C9 5.22386 9.22386 5 9.5 5Z',
    'dismiss_circle': 'M10 2C14.4183 2 18 5.58172 18 10C18 14.4183 14.4183 18 10 18C5.58172 18 2 14.4183 2 10C2 5.58172 5.58172 2 10 2ZM10 3C6.13401 3 3 6.13401 3 10C3 13.866 6.13401 17 10 17C13.866 17 17 13.866 17 10C17 6.13401 13.866 3 10 3ZM7.80943 7.11372L7.87868 7.17157L10 9.29289L12.1213 7.17157C12.2949 6.99801 12.5643 6.97872 12.7592 7.11372L12.8284 7.17157C13.002 7.34514 13.0213 7.61456 12.8863 7.80943L12.8284 7.87868L10.7071 10L12.8284 12.1213C13.002 12.2949 13.0213 12.5643 12.8863 12.7592L12.8284 12.8284C12.6549 13.002 12.3854 13.0213 12.1906 12.8863L12.1213 12.8284L10 10.7071L7.87868 12.8284C7.70511 13.002 7.43569 13.0213 7.24082 12.8863L7.17157 12.8284C6.99801 12.6549 6.97872 12.3854 7.11372 12.1906L7.17157 12.1213L9.29289 10L7.17157 7.87868C6.99801 7.70511 6.97872 7.43569 7.11372 7.24082L7.17157 7.17157C7.34514 6.99801 7.61456 6.97872 7.80943 7.11372Z',
    'document_checkmark': 'M6 2C4.89543 2 4 2.89543 4 4V9.20703C4.32228 9.11588 4.65659 9.05337 5 9.02242V4C5 3.44772 5.44772 3 6 3H10V6.5C10 7.32843 10.6716 8 11.5 8H15V16C15 16.5523 14.5523 17 14 17H10.4003C10.2174 17.3578 9.99647 17.6929 9.74284 18H14C15.1046 18 16 17.1046 16 16V7.41421C16 7.01639 15.842 6.63486 15.5607 6.35355L11.6464 2.43934C11.3651 2.15804 10.9836 2 10.5858 2H6ZM14.7929 7H11.5C11.2239 7 11 6.77614 11 6.5V3.20711L14.7929 7ZM10 14.5C10 16.9853 7.98528 19 5.5 19C3.01472 19 1 16.9853 1 14.5C1 12.0147 3.01472 10 5.5 10C7.98528 10 10 12.0147 10 14.5ZM7.85355 12.6464C7.65829 12.4512 7.34171 12.4512 7.14645 12.6464L4.5 15.2929L3.85355 14.6464C3.65829 14.4512 3.34171 14.4512 3.14645 14.6464C2.95118 14.8417 2.95118 15.1583 3.14645 15.3536L4.14645 16.3536C4.34171 16.5488 4.65829 16.5488 4.85355 16.3536L7.85355 13.3536C8.04882 13.1583 8.04882 12.8417 7.85355 12.6464Z',
    'document_error': 'M6 2C4.89543 2 4 2.89543 4 4V9.20703C4.32228 9.11588 4.65659 9.05337 5 9.02242V4C5 3.44772 5.44772 3 6 3H10V6.5C10 7.32843 10.6716 8 11.5 8H15V16C15 16.5523 14.5523 17 14 17H10.4003C10.2174 17.3578 9.99647 17.6929 9.74284 18H14C15.1046 18 16 17.1046 16 16V7.41421C16 7.01639 15.842 6.63486 15.5607 6.35355L11.6464 2.43934C11.3651 2.15804 10.9836 2 10.5858 2H6ZM14.7929 7H11.5C11.2239 7 11 6.77614 11 6.5V3.20711L14.7929 7ZM10 14.5C10 16.9853 7.98528 19 5.5 19C3.01472 19 1 16.9853 1 14.5C1 12.0147 3.01472 10 5.5 10C7.98528 10 10 12.0147 10 14.5ZM5.5 12C5.22386 12 5 12.2239 5 12.5V14.5C5 14.7761 5.22386 15 5.5 15C5.77614 15 6 14.7761 6 14.5V12.5C6 12.2239 5.77614 12 5.5 12ZM5.5 17.125C5.84518 17.125 6.125 16.8452 6.125 16.5C6.125 16.1548 5.84518 15.875 5.5 15.875C5.15482 15.875 4.875 16.1548 4.875 16.5C4.875 16.8452 5.15482 17.125 5.5 17.125Z',
    'door_arrow_left': 'M6 2C4.89543 2 4 2.89543 4 4V16C4 17.1046 4.89543 18 6 18H10.2572C10.0035 17.6929 9.78261 17.3578 9.59971 17H6C5.44772 17 5 16.5523 5 16V4C5 3.44772 5.44772 3 6 3H14C14.5523 3 15 3.44772 15 4V9.02242C15.3434 9.05337 15.6777 9.11588 16 9.20703V4C16 2.89543 15.1046 2 14 2H6ZM8 10C8 10.5523 7.55228 11 7 11C6.44772 11 6 10.5523 6 10C6 9.44771 6.44772 9 7 9C7.55228 9 8 9.44771 8 10ZM19 14.5C19 16.9853 16.9853 19 14.5 19C12.0147 19 10 16.9853 10 14.5C10 12.0147 12.0147 10 14.5 10C16.9853 10 19 12.0147 19 14.5ZM12.1468 14.146L12.1443 14.1486C12.0974 14.196 12.062 14.2505 12.0379 14.3086C12.0139 14.3667 12.0004 14.4303 12 14.497L12 14.5L12 14.503C12.0004 14.5697 12.0139 14.6333 12.0379 14.6914C12.0623 14.7504 12.0985 14.8056 12.1464 14.8536L14.1464 16.8536C14.3417 17.0488 14.6583 17.0488 14.8536 16.8536C15.0488 16.6583 15.0488 16.3417 14.8536 16.1464L13.7071 15H16.5C16.7761 15 17 14.7761 17 14.5C17 14.2239 16.7761 14 16.5 14H13.7071L14.8536 12.8536C15.0488 12.6583 15.0488 12.3417 14.8536 12.1464C14.6583 11.9512 14.3417 11.9512 14.1464 12.1464L12.1468 14.146Z',
    'door_arrow_right': 'M6 2C4.89543 2 4 2.89543 4 4V16C4 17.1046 4.89543 18 6 18H10.2572C10.0035 17.6929 9.78261 17.3578 9.59971 17H6C5.44772 17 5 16.5523 5 16V4C5 3.44772 5.44772 3 6 3H14C14.5523 3 15 3.44772 15 4V9.02242C15.3434 9.05337 15.6777 9.11588 16 9.20703V4C16 2.89543 15.1046 2 14 2H6ZM8 10C8 10.5523 7.55228 11 7 11C6.44772 11 6 10.5523 6 10C6 9.44771 6.44772 9 7 9C7.55228 9 8 9.44771 8 10ZM14.5 19C16.9853 19 19 16.9853 19 14.5C19 12.0147 16.9853 10 14.5 10C12.0147 10 10 12.0147 10 14.5C10 16.9853 12.0147 19 14.5 19ZM14.8536 16.8536C14.6583 17.0488 14.3417 17.0488 14.1464 16.8536C13.9512 16.6583 13.9512 16.3417 14.1464 16.1464L15.2929 15H12.5C12.2239 15 12 14.7761 12 14.5C12 14.2239 12.2239 14 12.5 14H15.2929L14.1464 12.8536C13.9512 12.6583 13.9512 12.3417 14.1464 12.1464C14.3417 11.9512 14.6583 11.9512 14.8536 12.1464L16.8536 14.1464C16.9015 14.1944 16.9377 14.2496 16.9621 14.3086C16.9861 14.3667 16.9996 14.4303 17 14.497L17 14.5L17 14.503C16.9996 14.5697 16.9861 14.6333 16.9621 14.6914C16.938 14.7495 16.9026 14.804 16.8557 14.8514L16.8532 14.854L14.8536 16.8536Z',
    'home': 'M8.9975 2.38811C9.56767 1.87584 10.4323 1.87584 11.0025 2.38811L16.5025 7.32965C16.8191 7.61414 17 8.01977 17 8.44544V15.4996C17 16.328 16.3284 16.9996 15.5 16.9996H13C12.1716 16.9996 11.5 16.328 11.5 15.4996V11.9996C11.5 11.7234 11.2761 11.4996 11 11.4996H9C8.72386 11.4996 8.5 11.7234 8.5 11.9996V15.4996C8.5 16.328 7.82843 16.9996 7 16.9996H4.5C3.67157 16.9996 3 16.328 3 15.4996V8.44544C3 8.01977 3.18086 7.61414 3.4975 7.32965L8.9975 2.38811ZM10.3342 3.13197C10.1441 2.96122 9.85589 2.96122 9.66583 3.13197L4.16583 8.07351C4.06029 8.16834 4 8.30355 4 8.44544V15.4996C4 15.7757 4.22386 15.9996 4.5 15.9996H7C7.27614 15.9996 7.5 15.7757 7.5 15.4996V11.9996C7.5 11.1711 8.17157 10.4996 9 10.4996H11C11.8284 10.4996 12.5 11.1711 12.5 11.9996V15.4996C12.5 15.7757 12.7239 15.9996 13 15.9996H15.5C15.7761 15.9996 16 15.7757 16 15.4996V8.44544C16 8.30355 15.9397 8.16834 15.8342 8.07351L10.3342 3.13197Z',
    'hourglass_half': 'M13.69 14.6C13.8891 15.0402 13.9947 15.5169 14 16H6C6.00608 15.5159 6.11516 15.0387 6.32 14.6C6.52759 14.1497 6.83544 13.753 7.22 13.44L9.04 11.92C9.32073 11.6855 9.54611 11.3918 9.7 11.06C9.85933 10.7294 9.9414 10.367 9.94 10H10.06C10.0741 10.3709 10.1733 10.7336 10.35 11.06C10.5014 11.3878 10.7234 11.678 11 11.91L12.78 13.44C13.1652 13.7548 13.476 14.1509 13.69 14.6ZM5.19531 17.8438C5.42448 17.9479 5.66667 18 5.92188 18H14.0781C14.3385 17.9948 14.5833 17.9427 14.8125 17.8438C15.0417 17.7448 15.2448 17.6042 15.4219 17.4219C15.599 17.2396 15.7396 17.0339 15.8438 16.8047C15.9479 16.5755 16 16.3333 16 16.0781C16 15.6667 15.9557 15.2682 15.8672 14.8828C15.7786 14.4974 15.6536 14.125 15.4922 13.7656C15.3307 13.4062 15.1302 13.0703 14.8906 12.7578C14.651 12.4453 14.375 12.1589 14.0625 11.8984L12.2422 10.3828C12.1849 10.3359 12.1406 10.2786 12.1094 10.2109C12.0781 10.1432 12.0625 10.0729 12.0625 10C12.0625 9.84896 12.1224 9.72135 12.2422 9.61719L14.0625 8.09375C14.6979 7.5625 15.1797 6.9401 15.5078 6.22656C15.8359 5.51302 16 4.74479 16 3.92188C15.9948 3.66146 15.9427 3.41667 15.8438 3.1875C15.7448 2.95833 15.6042 2.75521 15.4219 2.57812C15.2396 2.40104 15.0339 2.26042 14.8047 2.15625C14.5755 2.05208 14.3333 2 14.0781 2H5.92188C5.66146 2.00521 5.41667 2.05729 5.1875 2.15625C4.95833 2.25521 4.75521 2.39583 4.57812 2.57812C4.40104 2.76042 4.26042 2.96615 4.15625 3.19531C4.05208 3.42448 4 3.66667 4 3.92188C4.00521 4.74479 4.17188 5.51302 4.5 6.22656C4.82812 6.9401 5.30729 7.5625 5.9375 8.09375L7.75781 9.61719C7.8151 9.66406 7.85938 9.72135 7.89062 9.78906C7.92188 9.85677 7.9375 9.92708 7.9375 10C7.9375 10.151 7.8776 10.2786 7.75781 10.3828L5.9375 11.8984C5.625 12.1641 5.34896 12.4531 5.10938 12.7656C4.86979 13.0781 4.66667 13.4141 4.5 13.7734C4.33333 14.1328 4.20833 14.5052 4.125 14.8906C4.04167 15.276 4 15.6719 4 16.0781C4.00521 16.3385 4.05729 16.5833 4.15625 16.8125C4.25521 17.0417 4.39583 17.2448 4.57812 17.4219C4.76042 17.599 4.96615 17.7396 5.19531 17.8438ZM14.4062 16.9297C14.2917 16.9766 14.1693 17 14.0391 17H5.96094C5.82031 16.9948 5.69531 16.9688 5.58594 16.9219C5.47656 16.875 5.375 16.8073 5.28125 16.7188C5.1875 16.6302 5.11719 16.5286 5.07031 16.4141C5.02344 16.2995 5 16.1745 5 16.0391C5.00521 15.3828 5.14323 14.763 5.41406 14.1797C5.6849 13.5964 6.07292 13.0938 6.57812 12.6719L8.39844 11.1484C8.57031 11.0026 8.70312 10.8307 8.79688 10.6328C8.89062 10.4349 8.9375 10.224 8.9375 10C8.9375 9.77604 8.89062 9.5625 8.79688 9.35938C8.70312 9.15625 8.57031 8.98438 8.39844 8.84375L6.57812 7.32812C6.31771 7.11458 6.09375 6.88281 5.90625 6.63281C5.71875 6.38281 5.55469 6.11198 5.41406 5.82031C5.27344 5.52865 5.16927 5.22656 5.10156 4.91406C5.03385 4.60156 5 4.28385 5 3.96094C5.00521 3.82031 5.03125 3.69531 5.07812 3.58594C5.125 3.47656 5.19271 3.375 5.28125 3.28125C5.36979 3.1875 5.47135 3.11719 5.58594 3.07031C5.70052 3.02344 5.82552 3 5.96094 3H14.0391C14.1797 3.01042 14.3047 3.03646 14.4141 3.07812C14.5234 3.11979 14.625 3.1875 14.7188 3.28125C14.8125 3.375 14.8828 3.47917 14.9297 3.59375C14.9766 3.70833 15 3.83073 15 3.96094C14.9948 4.6276 14.8568 5.25 14.5859 5.82812C14.3151 6.40625 13.9271 6.90625 13.4219 7.32812L11.6016 8.84375C11.4297 8.98438 11.2969 9.15625 11.2031 9.35938C11.1094 9.5625 11.0625 9.77604 11.0625 10C11.0625 10.224 11.1094 10.4349 11.2031 10.6328C11.2969 10.8307 11.4297 11.0026 11.6016 11.1484L13.4219 12.6719C13.9323 13.099 14.3229 13.6016 14.5938 14.1797C14.8646 14.7578 15 15.3776 15 16.0391C14.9896 16.1797 14.9635 16.3047 14.9219 16.4141C14.8802 16.5234 14.8125 16.625 14.7188 16.7188C14.625 16.8125 14.5208 16.8828 14.4062 16.9297Z',
    'lock_closed': 'M10 1C12.2091 1 14 2.79086 14 5V7.0498C15.1411 7.28142 16 8.29051 16 9.5V15.5C16 16.8807 14.8807 18 13.5 18H6.5C5.11929 18 4 16.8807 4 15.5V9.5C4 8.29051 4.85886 7.28142 6 7.0498V5C6 2.79086 7.79086 1 10 1ZM6.5 8C5.67157 8 5 8.67157 5 9.5V15.5C5 16.3284 5.67157 17 6.5 17H13.5C14.3284 17 15 16.3284 15 15.5V9.5C15 8.67157 14.3284 8 13.5 8H6.5ZM10 11.5C10.5523 11.5 11 11.9477 11 12.5C11 13.0523 10.5523 13.5 10 13.5C9.44772 13.5 9 13.0523 9 12.5C9 11.9477 9.44772 11.5 10 11.5ZM10 2C8.34315 2 7 3.34315 7 5V7H13V5C13 3.34315 11.6569 2 10 2Z',
    'mail_warning': 'M13.6029 1.55356L10.1068 8.55202C9.77438 9.21741 10.2583 10 11.0022 10H17.9978C18.7419 10 19.2258 9.21709 18.893 8.55167L15.3935 1.55322C15.0246 0.815436 13.9716 0.815638 13.6029 1.55356ZM14.9983 3.49509V6.49741C14.9983 6.77376 14.7743 6.99779 14.4979 6.99779C14.2215 6.99779 13.9975 6.77376 13.9975 6.49741V3.49509C13.9975 3.21873 14.2215 2.9947 14.4979 2.9947C14.7743 2.9947 14.9983 3.21873 14.9983 3.49509ZM14.4979 8.99934C14.2215 8.99934 13.9975 8.77531 13.9975 8.49895C13.9975 8.2226 14.2215 7.99857 14.4979 7.99857C14.7743 7.99857 14.9983 8.2226 14.9983 8.49895C14.9983 8.77531 14.7743 8.99934 14.4979 8.99934ZM4.5 4H11.2673L10.7679 5H4.5C3.67157 5 3 5.67157 3 6.5V6.802L10 10.9199L10.1707 10.8195C10.4216 10.9347 10.7037 11 11.0074 11H11.8356L10.2535 11.931C10.1231 12.0077 9.96661 12.0205 9.82751 11.9693L9.74649 11.931L3 7.963V14.5C3 15.3284 3.67157 16 4.5 16H15.5C16.3284 16 17 15.3284 17 14.5V11H18V14.5C18 15.8807 16.8807 17 15.5 17H4.5C3.11929 17 2 15.8807 2 14.5V6.5C2 5.11929 3.11929 4 4.5 4Z',
    'megaphone': 'M18 4.8016C18 3.81605 17.0658 3.09831 16.1135 3.35225L3.11351 6.81891C2.45688 6.99402 2 7.58869 2 8.26827V10.7792C2 11.4249 2.41315 11.9981 3.02566 12.2023L5 12.8604V13.75C5 15.5449 6.45507 17 8.25 17C9.62112 17 10.7932 16.1513 11.2709 14.9507L16.0257 16.5356C16.997 16.8594 18 16.1364 18 15.1126V4.8016ZM10.32 14.6337C9.97657 15.437 9.17866 16 8.25 16C7.00736 16 6 14.9926 6 13.75V13.1937L10.32 14.6337ZM16.3712 4.31848C16.6886 4.23384 17 4.47309 17 4.8016V15.1126C17 15.4538 16.6657 15.6948 16.3419 15.5869L3.34189 11.2536C3.13771 11.1855 3 10.9944 3 10.7792V8.26827C3 8.04174 3.15229 7.84352 3.37117 7.78515L16.3712 4.31848Z',
    'people': 'M4.5 6.75C4.5 5.50736 5.50736 4.5 6.75 4.5C7.99264 4.5 9 5.50736 9 6.75C9 7.99264 7.99264 9 6.75 9C5.50736 9 4.5 7.99264 4.5 6.75ZM6.75 3.5C4.95507 3.5 3.5 4.95507 3.5 6.75C3.5 8.54493 4.95507 10 6.75 10C8.54493 10 10 8.54493 10 6.75C10 4.95507 8.54493 3.5 6.75 3.5ZM12.4368 15.1453C12.9748 15.3644 13.6518 15.5 14.4995 15.5C16.381 15.5 17.4213 14.8322 17.9689 14.0656C18.2335 13.6953 18.3653 13.3257 18.4313 13.0486C18.4644 12.9096 18.4814 12.7919 18.4901 12.706C18.4945 12.663 18.4969 12.6277 18.4981 12.6013C18.4987 12.5881 18.4991 12.5771 18.4993 12.5685L18.4995 12.5574L18.4995 12.5533L18.4995 12.5515L18.4995 12.55V12.5C18.4995 11.6716 17.828 11 16.9995 11H12.3711C12.6102 11.2895 12.7912 11.6288 12.8962 12H16.9995C17.2757 12 17.4995 12.2239 17.4995 12.5V12.5462L17.4993 12.5537C17.4988 12.5633 17.4977 12.5806 17.4953 12.6045C17.4904 12.6526 17.48 12.7263 17.4585 12.817C17.4151 12.9993 17.3281 13.2422 17.1552 13.4844C16.8277 13.9428 16.1181 14.5 14.4995 14.5C13.7679 14.5 13.222 14.3862 12.8132 14.219C12.7312 14.4984 12.6116 14.8153 12.4368 15.1453ZM1.5 13C1.5 11.8954 2.39543 11 3.5 11H10C11.1046 11 12 11.8954 12 13V13.0625L12 13.064L12 13.0658L12 13.0705L11.9997 13.0835C11.9995 13.0938 11.9991 13.1074 11.9983 13.1241C11.9968 13.1574 11.9939 13.2031 11.9883 13.2593C11.9772 13.3716 11.9555 13.5272 11.913 13.7118C11.8282 14.08 11.6586 14.5719 11.3176 15.0655C10.6166 16.0801 9.26315 17 6.75 17C4.23685 17 2.8834 16.0801 2.18238 15.0655C1.8414 14.5719 1.67175 14.08 1.58697 13.7118C1.54446 13.5272 1.52278 13.3716 1.5117 13.2593C1.50614 13.2031 1.50322 13.1574 1.50169 13.1241C1.50092 13.1074 1.5005 13.0938 1.50027 13.0835L1.50005 13.0705L1.50001 13.0658L1.5 13.064L1.5 13.0625V13ZM2.5 13.0602L2.50002 13.0612L2.50063 13.0781C2.50141 13.0951 2.50313 13.1233 2.50686 13.1611C2.51433 13.2368 2.52976 13.3497 2.56146 13.4874C2.62512 13.7638 2.75235 14.1312 3.00512 14.497C3.4916 15.2012 4.51315 16 6.75 16C8.98685 16 10.0084 15.2012 10.4949 14.497C10.7477 14.1312 10.8749 13.7638 10.9385 13.4874C10.9702 13.3497 10.9857 13.2368 10.9931 13.1611C10.9969 13.1233 10.9986 13.0951 10.9994 13.0781L11 13.0612L11 13.0602V13C11 12.4477 10.5523 12 10 12H3.5C2.94772 12 2.5 12.4477 2.5 13V13.0602ZM13 7.5C13 6.67157 13.6716 6 14.5 6C15.3284 6 16 6.67157 16 7.5C16 8.32843 15.3284 9 14.5 9C13.6716 9 13 8.32843 13 7.5ZM14.5 5C13.1193 5 12 6.11929 12 7.5C12 8.88071 13.1193 10 14.5 10C15.8807 10 17 8.88071 17 7.5C17 6.11929 15.8807 5 14.5 5Z',
    'person_add': 'M9 2C6.79086 2 5 3.79086 5 6C5 8.20914 6.79086 10 9 10C11.2091 10 13 8.20914 13 6C13 3.79086 11.2091 2 9 2ZM6 6C6 4.34315 7.34315 3 9 3C10.6569 3 12 4.34315 12 6C12 7.65685 10.6569 9 9 9C7.34315 9 6 7.65685 6 6ZM4.00873 11C2.90315 11 2 11.8869 2 13C2 14.6912 2.83281 15.9663 4.13499 16.7966C5.41697 17.614 7.14526 18 9 18C9.41085 18 9.8155 17.9811 10.2105 17.9427C9.97298 17.6472 9.7654 17.3266 9.59233 16.9855C9.39798 16.9951 9.20041 17 9 17C7.26489 17 5.74318 16.636 4.67262 15.9534C3.62226 15.2837 3 14.3088 3 13C3 12.4467 3.44786 12 4.00873 12L9.59971 12C9.7826 11.6422 10.0035 11.3071 10.2572 11L4.00873 11ZM14.5 19C16.9853 19 19 16.9853 19 14.5C19 12.0147 16.9853 10 14.5 10C12.0147 10 10 12.0147 10 14.5C10 16.9853 12.0147 19 14.5 19ZM14.5 12C14.7761 12 15 12.2239 15 12.5V14H16.5C16.7761 14 17 14.2239 17 14.5C17 14.7761 16.7761 15 16.5 15H15V16.5C15 16.7761 14.7761 17 14.5 17C14.2239 17 14 16.7761 14 16.5V15H12.5C12.2239 15 12 14.7761 12 14.5C12 14.2239 12.2239 14 12.5 14H14V12.5C14 12.2239 14.2239 12 14.5 12Z',
    'receipt_money': 'M4 5C4 3.89543 4.89543 3 6 3H13C14.1046 3 15 3.89543 15 5V12H18V14C18 15.6569 16.6569 17 15 17H10.95C10.9828 16.8384 11 16.6712 11 16.5V16H14V5C14 4.44772 13.5523 4 13 4H6C5.44772 4 5 4.44772 5 5V11H4V5ZM17 13H15V16C16.1046 16 17 15.1046 17 14V13ZM7 6.5C7 6.22386 7.22386 6 7.5 6H11.5C11.7761 6 12 6.22386 12 6.5C12 6.77614 11.7761 7 11.5 7H7.5C7.22386 7 7 6.77614 7 6.5ZM7 9.5C7 9.22386 7.22386 9 7.5 9H11.5C11.7761 9 12 9.22386 12 9.5C12 9.77614 11.7761 10 11.5 10H7.5C7.22386 10 7 9.77614 7 9.5ZM10 13.5C10 12.6716 9.32843 12 8.5 12H2.5C1.67157 12 1 12.6716 1 13.5V16.5C1 17.3284 1.67157 18 2.5 18H8.5C9.32843 18 10 17.3284 10 16.5V13.5ZM9 15.5V16.5C8.72388 16.5 8.50004 16.7239 8.50004 17H7.50004C7.50004 16.1716 8.17159 15.5 9 15.5ZM8.50004 13C8.50004 13.2761 8.72388 13.5 9 13.5V14.5C8.17159 14.5 7.50004 13.8284 7.50004 13H8.50004ZM2.00004 13.5C2.27619 13.5 2.50004 13.2761 2.50004 13H3.50004C3.50004 13.8284 2.82843 14.5 2 14.5L2.00004 13.5ZM2.50004 17C2.50004 16.7239 2.27614 16.5 2 16.5V15.5C2.82843 15.5 3.50004 16.1716 3.50004 17H2.50004ZM4.00004 15C4.00004 14.1716 4.67162 13.5 5.50004 13.5C6.32847 13.5 7.00004 14.1716 7.00004 15C7.00004 15.8284 6.32847 16.5 5.50004 16.5C4.67162 16.5 4.00004 15.8284 4.00004 15Z',
    'settings': 'M1.91099 7.38266C2.28028 6.24053 2.88863 5.19213 3.69133 4.30364C3.82707 4.15339 4.04002 4.09984 4.23069 4.16802L6.14897 4.85392C6.66905 5.03977 7.24131 4.76883 7.42716 4.24875C7.44544 4.19762 7.45952 4.14507 7.46925 4.09173L7.83471 2.08573C7.87104 1.88627 8.02422 1.7285 8.22251 1.6863C8.8027 1.5628 9.39758 1.5 10.0003 1.5C10.6026 1.5 11.1971 1.56273 11.7769 1.68607C11.9752 1.72824 12.1284 1.88591 12.1648 2.08529L12.5313 4.09165C12.6303 4.63497 13.1511 4.9951 13.6944 4.89601C13.7479 4.88627 13.8004 4.87219 13.8515 4.85395L15.7698 4.16802C15.9605 4.09984 16.1734 4.15339 16.3092 4.30364C17.1119 5.19213 17.7202 6.24053 18.0895 7.38266C18.1518 7.57534 18.0918 7.78658 17.9374 7.91764L16.3825 9.23773C15.9615 9.5952 15.9101 10.2263 16.2675 10.6473C16.3027 10.6887 16.3411 10.7271 16.3825 10.7623L17.9374 12.0824C18.0918 12.2134 18.1518 12.4247 18.0895 12.6173C17.7202 13.7595 17.1119 14.8079 16.3092 15.6964C16.1734 15.8466 15.9605 15.9002 15.7698 15.832L13.8515 15.1461C13.3315 14.9602 12.7592 15.2312 12.5733 15.7512C12.5551 15.8024 12.541 15.8549 12.5312 15.9085L12.1648 17.9147C12.1284 18.1141 11.9752 18.2718 11.7769 18.3139C11.1971 18.4373 10.6026 18.5 10.0003 18.5C9.39758 18.5 8.8027 18.4372 8.22251 18.3137C8.02422 18.2715 7.87104 18.1137 7.83471 17.9143L7.46926 15.9084C7.37018 15.365 6.8494 15.0049 6.30608 15.104C6.25265 15.1137 6.20011 15.1278 6.14906 15.1461L4.23069 15.832C4.04002 15.9002 3.82707 15.8466 3.69133 15.6964C2.88863 14.8079 2.28028 13.7595 1.91099 12.6173C1.84869 12.4247 1.90876 12.2134 2.06313 12.0824L3.61798 10.7623C4.03897 10.4048 4.09046 9.77373 3.73299 9.35274C3.69784 9.31135 3.65937 9.27288 3.618 9.23775L2.06313 7.91764C1.90876 7.78658 1.84869 7.57534 1.91099 7.38266ZM2.97154 7.37709L4.26523 8.47546C4.34803 8.54576 4.42496 8.62269 4.49526 8.70548C5.2102 9.54746 5.10721 10.8096 4.26521 11.5246L2.97154 12.6229C3.26359 13.4051 3.68504 14.1322 4.21648 14.7751L5.81246 14.2044C5.91473 14.1679 6.01982 14.1397 6.12667 14.1202C7.21332 13.922 8.25487 14.6423 8.45305 15.729L8.75702 17.3975C9.16489 17.4655 9.58024 17.5 10.0003 17.5C10.42 17.5 10.8351 17.4656 11.2427 17.3976L11.5475 15.7289C11.567 15.6221 11.5951 15.517 11.6317 15.4147C12.0034 14.3746 13.1479 13.8327 14.1881 14.2044L15.784 14.7751C16.3155 14.1322 16.7369 13.4051 17.029 12.6229L15.7353 11.5245C15.6525 11.4542 15.5756 11.3773 15.5053 11.2945C14.7903 10.4525 14.8933 9.1904 15.7353 8.47544L17.029 7.37709C16.7369 6.59486 16.3155 5.86783 15.784 5.22494L14.1881 5.79559C14.0858 5.83214 13.9807 5.8603 13.8738 5.87979C12.7872 6.07796 11.7456 5.3577 11.5475 4.27119L11.2427 2.60235C10.8351 2.53443 10.42 2.5 10.0003 2.5C9.58024 2.5 9.16489 2.53448 8.75702 2.60249L8.45304 4.27105C8.43355 4.37791 8.40539 4.48299 8.36884 4.58527C7.99714 5.62542 6.8526 6.1673 5.81237 5.79556L4.21648 5.22494C3.68504 5.86783 3.26359 6.59486 2.97154 7.37709ZM7.50026 10C7.50026 8.61929 8.61954 7.5 10.0003 7.5C11.381 7.5 12.5003 8.61929 12.5003 10C12.5003 11.3807 11.381 12.5 10.0003 12.5C8.61954 12.5 7.50026 11.3807 7.50026 10ZM8.50026 10C8.50026 10.8284 9.17183 11.5 10.0003 11.5C10.8287 11.5 11.5003 10.8284 11.5003 10C11.5003 9.17157 10.8287 8.5 10.0003 8.5C9.17183 8.5 8.50026 9.17157 8.50026 10Z',
    'shield_error': 'M10 6C10.2761 6 10.5 6.22386 10.5 6.5V11.5C10.5 11.7761 10.2761 12 10 12C9.72386 12 9.5 11.7761 9.5 11.5V6.5C9.5 6.22386 9.72386 6 10 6ZM10 14.5C10.4142 14.5 10.75 14.1642 10.75 13.75C10.75 13.3358 10.4142 13 10 13C9.58579 13 9.25 13.3358 9.25 13.75C9.25 14.1642 9.58579 14.5 10 14.5ZM9.72265 2.08397C9.8906 1.97201 10.1094 1.97201 10.2774 2.08397C12.2155 3.3761 14.3117 4.1823 16.5707 4.50503C16.817 4.54021 17 4.75117 17 5V9.5C17 13.3913 14.693 16.2307 10.1795 17.9667C10.064 18.0111 9.93604 18.0111 9.82051 17.9667C5.30699 16.2307 3 13.3913 3 9.5V5C3 4.75117 3.18297 4.54021 3.42929 4.50503C5.68833 4.1823 7.78446 3.3761 9.72265 2.08397ZM9.59914 3.34583C7.85275 4.39606 5.98541 5.09055 4 5.42787V9.5C4 12.892 5.96795 15.3634 10 16.9632C14.0321 15.3634 16 12.892 16 9.5V5.42787C14.0146 5.09055 12.1473 4.39606 10.4009 3.34583L10 3.09715L9.59914 3.34583Z',
    'warning': 'M7.37013 3.55566C8.50949 1.48158 11.4895 1.48168 12.629 3.55566L18.1251 13.5605C19.2227 15.5597 17.7759 18.0046 15.4952 18.0049H4.5039C2.22288 18.0048 0.776902 15.5598 1.87498 13.5605L7.37013 3.55566ZM11.753 4.03711C10.9934 2.65441 9.00677 2.65456 8.24709 4.03711L2.75096 14.042C2.01908 15.3748 2.98329 17.0048 4.5039 17.0049H15.4952C17.0156 17.0046 17.9798 15.3747 17.2481 14.042L11.753 4.03711ZM10 12.75C10.4142 12.7501 10.75 13.0858 10.75 13.5C10.75 13.9141 10.4141 14.2499 10 14.25C9.58587 14.25 9.2501 13.9141 9.25003 13.5C9.25003 13.0858 9.58582 12.75 10 12.75ZM10 6.5C10.2761 6.50007 10.5 6.7239 10.5 7V11C10.5 11.276 10.2761 11.4999 10 11.5C9.72394 11.5 9.50011 11.2761 9.50003 11V7C9.50003 6.72386 9.72389 6.5 10 6.5Z',
}
V2_FONT = "Font.'Segoe UI'"
PHONE = 'App.Width < 600'                 # phone: one column, actions under the content
TZ_VIS = 'App.Width >= 900'               # time-zone / as-of note in the tab row: only where it fits beside the tabs (clipped at 600-899 px otherwise)
RQ_ONE = 'App.Width < 900'                # Requests: list and detail as two views (back icon) below this width
HX = {'teal': '#0F4C5C', 'gold': '#C9A24D', 'white': '#FFFFFF', 'sub': '#5B6370', 'ok': '#1F6B2A', 'bad': '#9B2C2C', 'wait': '#6B4F10', 'text': '#1F1F1F'}
TINT = {'ok': _c('E1F1E3'), 'bad': BADTINT, 'wait': WAITTINT, 'teal': _c('E3EEF1')}
LINE, PAGE, TEALSEL, OK2 = _c('E6EBEE'), _c('F5F6F8'), _c('F0F6F8'), _c('1F6B2A')
LINE2, HEADFILL, INPUTLINE = _c('EEF1F3'), _c('FAFBFC'), _c('D5DCE1')   # Option A refined (10 Dec 2026): row separators, column-head and footer band, input border
# Option A refined type scale (10 Dec 2026), px -> pt x 0.75: page title 24/32 (18), record title 20/28 (15), section 15-16 (11.5), body 14/20 (10.5),
# labels 13/20 (9.75, semibold, muted), help 12.5/18 (9.5), buttons 14 semibold (10.5), badges 12.5 (9.5).
PT = dict(page=18, title=15, h3=11.5, body=10.5, label=9.75, small=9.5, fig=21, tab=8.25, btn=10.5, pill=9.5)


def lh(pt):
    """Height in px of one line of text at `pt` (line height 1.4)."""
    return math.ceil(pt * 4 / 3 * 1.4)


def tpx(s, pt, bold=False):
    """Width in px of `s` at `pt` in Segoe UI (average glyph 0.55 em, 0.6 em bold): an upper estimate used to size buttons and pills."""
    return math.ceil(len(s) * pt * 4 / 3 * (0.6 if bold else 0.55))


def icon_uri(key, col):
    svg = "<svg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 20 20'><path d='" + FLUENT20[key] + "' fill='" + HX.get(col, col) + "'/></svg>"
    return '"data:image/svg+xml;utf8,' + urllib.parse.quote(svg, safe='') + '"'


class El:
    """One control. `yaml(indent)` renders it (and its children) through ctl(), so east_text() and the YAML block rules apply."""
    def __init__(s, name, ctype, props, kids=(), variant=None):
        s.name, s.ctype, s.props, s.kids, s.variant = name, ctype, dict(props), [k for k in kids if k], variant
    def yaml(s, ind=0):
        return ctl(s.name, s.ctype, s.props, variant=s.variant, children=[k.yaml(ind + 6) for k in s.kids] or None, indent=ind)


def _place(p, fp=0, w=None, h=None, minw=None, ain=None, vis=None):
    """Properties a child needs inside an auto-layout parent. fp = FillPortions along the parent's direction (0 = use Width/Height)."""
    p['FillPortions'] = fp
    if w is not None: p['Width'] = w
    if h is not None: p['Height'] = h
    p['LayoutMinWidth'] = minw if minw is not None else 0      # Studio's defaults (min 100 px, Stretch) would inflate small controls
    p['LayoutMinHeight'] = 0
    p['AlignInContainer'] = 'AlignInContainer.' + (ain or 'SetByContainer')
    if vis is not None: p['Visible'] = vis
    return p


def hug(kids, d, gap, pt, pb):
    """Height formula of a container from its visible children: sum + gaps for a column, the tallest for a row."""
    if d == 'v':
        return f'{pt} + {pb} + Max(0, ' + ' + '.join(f'If({k.name}.Visible, {k.name}.Height + {gap}, 0)' for k in kids) + f' - {gap})'
    return f'{pt} + {pb} + Max(' + ', '.join(f'If({k.name}.Visible, {k.name}.Height, 0)' for k in kids) + ')'


def box(name, kids, d='v', gap=0, pad=0, fill=CLEAR, r=0, border=False, shadow=False, h=None, wrap=False, justify='Start', items=None, scroll=False, **place):
    """Auto-layout container. d = 'v' (column) or 'h' (row). Height hugs the visible children unless h is given."""
    kids = [k for k in kids if k]
    pt, pr, pb, pl = pad if isinstance(pad, tuple) else (pad,) * 4
    p = {'LayoutDirection': 'LayoutDirection.' + ('Vertical' if d == 'v' else 'Horizontal'), 'LayoutGap': gap,
         'PaddingTop': pt, 'PaddingRight': pr, 'PaddingBottom': pb, 'PaddingLeft': pl, 'Fill': fill,
         'LayoutAlignItems': 'LayoutAlignItems.' + (items or ('Stretch' if d == 'v' else 'Center')),
         'LayoutJustifyContent': 'LayoutJustifyContent.' + justify, 'DropShadow': 'DropShadow.' + ('Light' if shadow else 'None')}
    if r: p.update(RadiusTopLeft=r, RadiusTopRight=r, RadiusBottomLeft=r, RadiusBottomRight=r)
    if border: p.update(BorderColor=LINE, BorderThickness=1)
    if wrap: p['LayoutWrap'] = 'true'
    if scroll: p['LayoutOverflowY'] = 'LayoutOverflow.Scroll'
    if h is None: h = hug(kids, d, gap, pt, pb)
    return El(name, 'GroupContainer@1.3.0', _place(p, h=h, **place), kids, variant='AutoLayout')


def card(name, kids, **kw):
    """White card: radius 12, 1 px hairline, no shadow (Option A refined); one level only (no cards inside cards)."""
    return box(name, kids, fill=SURFACE, r=12, border=True, **kw)


def txt(name, text, pt=PT['body'], bold=False, color=TEXT, one_line=False, align=None, onselect=None, **place):
    """Label. Wraps and grows (AutoHeight) unless one_line: then Wrap off and the height of one measured line."""
    if bold or pt >= PT['h3']: text = tc_head(text)
    p = {'Text': text, 'Size': pt, 'Font': V2_FONT, 'Color': color, 'FontWeight': 'FontWeight.Semibold' if bold else 'FontWeight.Normal',
         'PaddingTop': 0, 'PaddingBottom': 0, 'PaddingLeft': 0, 'PaddingRight': 0, 'VerticalAlign': 'VerticalAlign.Middle'}
    if one_line: p.update(Wrap='false', Height=lh(pt))
    else: p.update(Wrap='true', AutoHeight='true')
    if align: p['Align'] = 'Align.' + align
    if onselect: p['OnSelect'] = onselect
    return El(name, 'Label', _place(p, **place))


def rule(name, **place):
    """1 px divider line."""
    return El(name, 'Label', _place({'Text': '""', 'Fill': LINE, 'PaddingTop': 0, 'PaddingBottom': 0}, h=1, **place))


def btn(name, text, onselect, kind='pri', label=None, h=36, style=None, **place):
    """Pill button, width measured from its longest possible label (pass `label` when Text is a formula). kind: pri (gold), out, bad, nav."""
    sty = {'pri': dict(Fill=CITRUS, Color=TEXT, HoverFill=CITRUS_DK, PressedFill=CITRUS_DK, BorderThickness=0),
           'out': dict(Fill=SURFACE, Color=INK, HoverFill=PAGE, PressedFill=MUTEDTINT, BorderColor=_c('D5DCE0'), BorderThickness=1),
           'bad': dict(Fill=SURFACE, Color=BAD, HoverFill=BADTINT, PressedFill=BADTINT, BorderColor=BAD, BorderThickness=1),
           'teal': dict(Fill=INK, Color=SURFACE, HoverFill=INK2, PressedFill=INK2, BorderThickness=0),
           'nav': dict(Fill=CLEAR, Color='RGBA(255,255,255,0.8)', HoverFill='RGBA(255,255,255,0.12)', PressedFill='RGBA(255,255,255,0.2)', BorderThickness=0)}[kind]
    rad = h // 2 if kind == 'nav' else 8      # Option A: 8 px buttons; the navbar keeps its pills
    if not text.startswith(('If(', 'Switch(')): text = tc(text)
    label = tc(label) if label else label
    longest = label or text
    p = {'Text': text if text.startswith(('If(', 'Switch(')) else f'"{text}"', 'OnSelect': onselect, 'Size': PT['btn'], 'Font': V2_FONT, 'FontWeight': SEMI,
         'DisabledFill': MUTEDTINT, 'DisabledColor': MUTED, 'DisabledBorderColor': MUTEDTINT, 'HoverColor': sty['Color'],
         'RadiusTopLeft': rad, 'RadiusTopRight': rad, 'RadiusBottomLeft': rad, 'RadiusBottomRight': rad, 'PaddingLeft': 0, 'PaddingRight': 0}
    p.update(sty)
    p.update(style or {})
    place.setdefault('w', tpx(longest, PT['btn'], True) + 40)
    return El(name, 'Classic/Button', _place(p, h=h, **place))


def spill(name, text, tone, words, **place):
    """Status pill (colour + word). tone: ok/bad/wait/mute/gold, or Power Fx text giving one of them. Width fits the longest of `words`."""
    def pick(m): return m[tone] if tone in m else 'Switch(' + tone + ', ' + ', '.join(f'"{k}", {v}' for k, v in m.items()) + ')'
    fill = pick({'ok': TINT['ok'], 'bad': BADTINT, 'wait': WAITTINT, 'mute': MUTEDTINT, 'gold': CITRUS})
    col = pick({'ok': OK2, 'bad': BAD, 'wait': WAIT, 'mute': MUTED, 'gold': TEXT})
    w = max(tpx(x, PT['pill'], True) for x in words) + 24
    p = chip_props(text, fill, col, 0, 0, w, 24)
    for k in ('X', 'Y', 'Width', 'Height'): p.pop(k)
    p.update(Size=PT['pill'], Font=V2_FONT, FontWeight=SEMI, PaddingLeft=0, PaddingRight=0)
    return El(name, 'Classic/Button', _place(p, w=w, h=24, **place))


def img(name, key, col='teal', size=20, onselect=None, uri=None, **place):
    """Fluent icon as an Image control (SVG data URI recoloured through the path fill). uri: a Power Fx formula instead of a fixed icon."""
    p = {'Image': uri or icon_uri(key, col), 'ImagePosition': 'ImagePosition.Fit', 'PaddingTop': 0, 'PaddingBottom': 0, 'PaddingLeft': 0, 'PaddingRight': 0}
    if onselect: p['OnSelect'] = onselect
    return El(name, 'Image', _place(p, w=size, h=size, **place))


def icirc(name, key, tone='teal', size=40, uri=None, fill=None, **place):
    """Icon on a tinted circle (colour lives in the circle, not in tile backgrounds)."""
    return box(name, [img(name + 'I', key, tone if tone in HX else 'teal', 20, uri=uri)], d='h', justify='Center', items='Center', fill=fill or TINT.get(tone, TINT['teal']),
               r=size // 2, h=size, w=size, **place)


# Template children (galleries are not auto-layout): X / Width as formulas of Parent.TemplateWidth, fixed Y.
def gtxt(name, text, x, y, w, pt=PT['body'], bold=False, color=TEXT, align=None, **extra):
    """Single-line label in a gallery row: Wrap off, measured height (Segoe UI, one line)."""
    p = {'Text': text, 'X': x, 'Y': y, 'Width': w, 'Height': lh(pt if not isinstance(pt, str) else PT['body']), 'Size': pt, 'Font': V2_FONT, 'Color': color, 'Wrap': 'false',
         'FontWeight': 'FontWeight.Semibold' if bold else 'FontWeight.Normal', 'PaddingTop': 0, 'PaddingBottom': 0, 'PaddingLeft': 0, 'PaddingRight': 0,
         'VerticalAlign': 'VerticalAlign.Middle', 'OnSelect': 'Select(Parent)'}
    if align: p['Align'] = 'Align.' + align
    p.update(extra)
    return El(name, 'Label', p)


def gal(name, items, tsize, kids, fill_sel=None, sep=True, onselect=None, **place):
    """Gallery whose height is all its rows (the page scrolls, not the list). fill_sel: TemplateFill formula for the selected row."""
    p = {'Items': items, 'TemplateSize': tsize, 'Fill': CLEAR, 'BorderThickness': 0, 'TemplatePadding': 0, 'ShowScrollbar': 'false',
         'TemplateFill': fill_sel or CLEAR, 'Height': f'CountRows(Self.AllItems) * ({tsize})'}   # not Self.TemplateHeight: it fed back into itself (non-finite height)
    if onselect: p['OnSelect'] = onselect
    if sep: kids = list(kids) + [El(name + 'Sep', 'Label', {'Text': '""', 'X': 0, 'Y': 'Parent.TemplateHeight - 1', 'Width': 'Parent.TemplateWidth', 'Height': 1, 'Fill': LINE})]
    return El(name, 'Gallery@2.15.0', _place(p, **place), kids, variant='BrowseLayout_Vertical_TwoTextOneImageVariant_ver5.0')


def gpill(name, text, tone, words, x, y):
    """Status pill inside a gallery template."""
    e = spill(name, text, tone, words)
    for k in ('FillPortions', 'LayoutMinWidth', 'LayoutMinHeight', 'AlignInContainer'): e.props.pop(k, None)
    e.props.update(X=x, Y=y)
    return e


def gcirc(name, uri, fill, x, y):
    """Icon circle inside a gallery template: a disabled round button (fill) under a 20 px icon."""
    return [El(name + 'C', 'Classic/Button', {'Text': '""', 'X': x, 'Y': y, 'Width': 40, 'Height': 40, 'DisplayMode': 'DisplayMode.Disabled', 'Fill': fill,
                                             'DisabledFill': fill, 'BorderThickness': 0, 'RadiusTopLeft': 20, 'RadiusTopRight': 20, 'RadiusBottomLeft': 20, 'RadiusBottomRight': 20}),
            El(name + 'I', 'Image', {'Image': uri, 'X': x + 10, 'Y': y + 10, 'Width': 20, 'Height': 20, 'ImagePosition': 'ImagePosition.Fit'})]


# ---------- UI v2 builders added 2 Dec 2026 for Approved (Screen2) and Settings (Screen10) ----------
# Same primitives as above (box/txt/btn/spill/rule/img/icirc/hug); nothing is placed by coordinates.
def pbtn(name, text, onselect, kind='pri', label=None, style=None, **place):
    """Button 36 px high, 44 on a phone (formula height), radius 8 (Option A refined, 10 Dec 2026)."""
    st = dict(RadiusTopLeft=8, RadiusTopRight=8, RadiusBottomLeft=8, RadiusBottomRight=8)
    st.update(style or {})
    e = btn(name, text, onselect, kind=kind, label=label, h=36, style=st, **place)
    e.props['Height'] = f'If({PHONE}, 44, 36)'
    return e


HH = f'If({PHONE}, 44, 36)'      # every input and button: 36 high, 44 on a phone
def field(name, hint, default='""', h=HH, **props):
    """Text input styled like the Requests decision note (8 px radius, 1 px line, teal focus ring). Layout keywords go to _place."""
    place = {k: props.pop(k) for k in ('fp', 'w', 'minw', 'ain', 'vis') if k in props}
    p = {'HintText': hint, 'HoverFill': SURFACE, 'PressedFill': SURFACE, 'Default': default, 'Mode': 'TextMode.SingleLine', 'Size': PT['body'], 'Font': V2_FONT,
         'BorderColor': INPUTLINE, 'BorderThickness': 1, 'Color': TEXT, 'Fill': SURFACE, 'HoverBorderColor': INK, 'FocusedBorderColor': INK, 'FocusedBorderThickness': 2,
         'RadiusTopLeft': 8, 'RadiusTopRight': 8, 'RadiusBottomLeft': 8, 'RadiusBottomRight': 8, 'PaddingLeft': 12}
    p.update(props)
    return El(name, 'Classic/TextInput', _place(p, h=h, **place))


# Classic Toggle colours (property names read from Studio's property list for the control): on = teal track, off = the neutral grey of disabled controls, handle white.
TOG_GREY = _c('8A919C')
TOG_STYLE = {'TrueFill': INK, 'TrueHoverFill': INK2, 'FalseFill': TOG_GREY, 'FalseHoverFill': _c('737A86'), 'HandleFill': SURFACE, 'Color': TEXT,
             'BorderColor': f'If(Self.Value, {INK}, {TOG_GREY})', 'HoverBorderColor': f'If(Self.Value, {INK2}, {_c("737A86")})', 'PressedBorderColor': INK2,
             'DisabledBorderColor': MUTEDTINT, 'DisabledColor': TOG_GREY}


def tog(name, default, onchange, display, w=96, **place):
    """Toggle with its own state word (On / Off) as the one state indicator; coloured by TOG_STYLE."""
    p = {**TOG_STYLE, 'Default': default, 'OnChange': onchange, 'TrueText': '"On"', 'FalseText': '"Off"', 'Size': PT['body'], 'Font': V2_FONT, 'DisplayMode': display}
    return El(name, 'Classic/Toggle', _place(p, w=w, h=32, **place))


def rowcol(name, kids, min_w=0, row_if=None, gap=12, gapv=None, pad=0, fill=CLEAR, r=0, items_row='Center', **place):
    """Container that is a row when `row_if` is true (default: its own Width >= min_w) and a column otherwise. Height hugs the visible children in both forms."""
    kids = [k for k in kids if k]
    row_if = row_if or f'{name}.Width >= {min_w}'
    gapv = gap if gapv is None else gapv
    pt, pr, pb, pl = pad if isinstance(pad, tuple) else (pad,) * 4
    c = box(name, kids, d='h', gap=gap, pad=pad, fill=fill, r=r, h=f'If({row_if}, {hug(kids, "h", gap, pt, pb)}, {hug(kids, "v", gapv, pt, pb)})', **place)
    c.props['LayoutDirection'] = f'If({row_if}, LayoutDirection.Horizontal, LayoutDirection.Vertical)'
    c.props['LayoutAlignItems'] = f'If({row_if}, LayoutAlignItems.{items_row}, LayoutAlignItems.Stretch)'
    if gapv != gap: c.props['LayoutGap'] = f'If({row_if}, {gap}, {gapv})'
    return c


def swrow(cn, title, desc, toggle):
    """Switch row: title and one-line effect on the left (text column takes the rest), the toggle with its state word on the right."""
    return box(cn + 'Row', [box(cn + 'T', [txt(cn + 'Lbl', f'"{title}"', bold=True), txt(cn + 'Why', f'"{desc}"', pt=PT['small'], color=SUBTLE)], d='v', gap=2, fp=1), toggle],
               d='h', gap=16, pad=(12, 24, 12, 24))


def confirm_strip(cn, text, yes_text, yes, no, vis):
    """Confirm strip directly under the row that needs it: warning icon + question + Cancel / Yes. A row on desktop, a column (buttons side by side) on a phone."""
    NP = '!(' + PHONE + ')'
    bw = tpx('Cancel', PT['btn'], True) + 40 + 8 + tpx(yes_text, PT['btn'], True) + 40
    inner = rowcol(cn + 'In', [icirc(cn + 'Ic', 'warning', 'wait', size=32, fill=SURFACE, ain='Start', vis=NP),
                               txt(cn + 'Tx', text, pt=PT['small'], bold=True, color=WAIT, fp=f'If({NP}, 1, 0)'),
                               box(cn + 'Bt', [pbtn(cn + 'No', 'Cancel', no, kind='out', fp=f'If({PHONE}, 1, 0)'),
                                               pbtn(cn + 'Yes', 'If(varSwTo, "Yes, Turn On", "Yes, Turn Off")', yes, label=yes_text, fp=f'If({PHONE}, 1, 0)')],
                                   d='h', gap=8, justify='End', w=bw)],
                   row_if=NP, gap=12, pad=16, fill=WAITTINT, r=12)
    return box(cn + 'W', [inner], pad=(0, 12, 12, 12), vis=vis)


def sec_tabs(name, items, var, cur, narrow, reset):
    """Section list: a column of buttons on desktop (selected = teal tint), a tab row with a gold underline below `narrow`. Choosing a section cancels an open confirm (fail closed)."""
    tabs = []
    for i, (text, key) in enumerate(items):
        text = tc(text)
        on_ = f'{cur} = "{key}"'
        bw = tpx(text, PT['btn'], True) + 16
        b = btn(f'{name}B{i}', text, f'{reset}; Set({var}, "{key}")', kind='nav', h=41,
                style=dict(Fill=f'If({on_} && !({narrow}), {TEALSEL}, {CLEAR})', Color=f'If({on_}, {INK}, {SUBTLE})', HoverFill=PAGE, PressedFill=MUTEDTINT, HoverColor=INK,
                           FontWeight=f'If({on_}, FontWeight.Semibold, FontWeight.Normal)', Align=f'If({narrow}, Align.Center, Align.Left)', PaddingLeft=f'If({narrow}, 0, 16)',
                           RadiusTopLeft=f'If({narrow}, 0, 22)', RadiusTopRight=f'If({narrow}, 0, 22)', RadiusBottomLeft=f'If({narrow}, 0, 22)', RadiusBottomRight=f'If({narrow}, 0, 22)'))
        b.props['Width'] = bw
        b.props['Height'] = f'If({narrow}, 41, 44)'
        tabs.append(box(f'{name}T{i}', [b, El(f'{name}U{i}', 'Label', _place({'Text': '""', 'Fill': f'If({on_}, {CITRUS}, {CLEAR})'}, h=3, vis=narrow))],
                        d='v', w=bw, h=44, fp=f'If({narrow}, {bw}, 0)'))
    return rowcol(name, tabs, row_if=narrow, gap=4, items_row='Start', fill=f'If({narrow}, {SURFACE}, {CLEAR})', r=12)   # Start, not Stretch: Stretch makes the row set its children's Height, which its own Height reads (loop)



def nb(x):
    """Never split a time from its AM/PM: a no-break space (Char(160)) before AM / PM."""
    return 'Substitute(Substitute(' + x + ', " AM", Char(160) & "AM"), " PM", Char(160) & "PM")'


def when2(start, end):
    """Date on one line, the time range on the next (AM/PM never alone)."""
    return f_local(start, 'ddd d mmm') + ' & Char(10) & ' + nb(f_local(start, 'h:mm AM/PM') + ' & "–" & ' + f_local(end, 'h:mm AM/PM'))


def win2(start, end):
    """'In from ...' and 'Clean-up until ...' on two lines, AM/PM kept with its time."""
    return nb('Substitute(' + f_window(start, end, short=True) + ', " · ", Char(10))')


def gthumb(name, photo, cat, x, y, size=48):
    """Unit picture in a gallery row: its PhotoUrl, else a teal tile with the first letter of the category."""
    return [El(name + 'Img', 'Image', {'Image': f'If(!IsBlank({photo}), {photo}, Blank())', 'Visible': f'!IsBlank({photo})', 'X': x, 'Y': y, 'Width': size, 'Height': size, 'ImagePosition': 'ImagePosition.Fit'}),
            El(name + 'Tile', 'Label', {'Text': GLYPH.format(c=cat), 'Visible': f'IsBlank({photo})', 'X': x, 'Y': y, 'Width': size, 'Height': size, 'Fill': TINT['teal'], 'Color': INK, 'Size': PT['h3'],
                                        'Font': V2_FONT, 'Wrap': 'false', 'Align': 'Align.Center', 'VerticalAlign': 'VerticalAlign.Middle', 'FontWeight': SEMI,
                                        'PaddingTop': 0, 'PaddingBottom': 0, 'PaddingLeft': 0, 'PaddingRight': 0})]


# Picker colours (2 Dec, from Studio's property lists): the chevron / calendar button is a light neutral square with a teal icon (like the secondary buttons),
# focus and hover borders are teal like the text fields, the selected row is the teal tint. Every later screen inherits it through pick().
PICK_BORDER = {'BorderColor': _c('D5DCE0'), 'BorderThickness': 1, 'HoverBorderColor': INK, 'PressedBorderColor': INK, 'FocusedBorderColor': INK, 'FocusedBorderThickness': 2}
DD_STYLE = {**PICK_BORDER, 'Color': TEXT, 'Fill': SURFACE, 'HoverColor': TEXT, 'HoverFill': TEALSEL, 'PressedColor': TEXT, 'PressedFill': TEALSEL, 'SelectionColor': INK, 'SelectionFill': TEALSEL,
            'ChevronBackground': PAGE, 'ChevronFill': INK, 'ChevronHoverBackground': MUTEDTINT, 'ChevronHoverFill': INK, 'ChevronDisabledBackground': PAGE, 'ChevronDisabledFill': TOG_GREY,
            'PaddingLeft': 12}
DP_STYLE = {'BorderColor': PICK_BORDER['BorderColor'], 'BorderThickness': 1, 'FocusedBorderColor': INK, 'FocusedBorderThickness': 2, 'Color': TEXT, 'Fill': SURFACE, 'IconBackground': PAGE, 'IconFill': INK, 'PaddingLeft': 12}
LB_STYLE = {**PICK_BORDER, 'Color': TEXT, 'Fill': SURFACE, 'HoverColor': TEXT, 'HoverFill': TEALSEL, 'PressedColor': TEXT, 'PressedFill': TEALSEL, 'SelectionColor': INK, 'SelectionFill': TEALSEL}


def pick(name, ctype, props, h=HH, **place):
    """DropDown / DatePicker styled like the other v2 inputs (DD_STYLE / DP_STYLE). The text keeps clear of the chevron: padding-right = the chevron width (the field height) + 8."""
    p = {'Font': V2_FONT, 'Size': PT['body'], **(DD_STYLE if 'DropDown' in ctype else DP_STYLE)}
    if 'DropDown' in ctype: p['PaddingRight'] = f'If({PHONE}, 44, 36) + 8'
    p.update(props)
    return El(name, ctype, _place(p, h=h, **place))


def flat(name, kids, **kw):
    """Section with no card (rule for the screens after Settings, 2 Dec): no fill, border, radius or shadow; titles, rows, fields and actions sit on the page background. Same box otherwise."""
    return box(name, kids, **kw)


def _lblname(t):
    """Control-name stem from a label. Names keep their old spelling (Book/Bookings) so a wording change does not rename controls."""
    return re.sub("[^A-Za-z]", "", t).replace('Reservation', 'Booking').replace('Reserve', 'Book')


NAV_ICON = {'Dashboard': 'home', 'Reservations': 'calendar_ltr', 'Members': 'people', 'Notices': 'megaphone', 'Setup': 'settings', 'More': 'apps'}
NAV_SHORT = {'Dashboard': 'Home', 'Reservations': 'Reserve'}      # phone bottom bar: six items of 65 px; 'Reservations' (11 px) does not fit one


def shell_v2(px, screen, title, body, right=None, tab_count=None, key=None, actions=(), head_vis=None, aw=None, pinned=None):
    """Header (brand + primary nav at >= 1024 wide; page title below that), tab row of the group, one scrolling body, bottom tab bar below 1024.
    Option A refined (10 Dec 2026): the body starts with the page head (page_head(): breadcrumb, title, one sentence, actions, hairline);
    `pinned` is a phone action bar kept above the bottom navigation, outside the scrolling page. Returns the root container: X/Y 0, the size of the app."""
    _hide_dups(body)
    body = page_head(px, key or px, screen, title, actions, head_vis, aw) + list(body)
    g, items = group_of(screen)
    navs = []
    for label, its in primary_nav():
        on_ = label == g
        navs.append(btn(f'{px}Nav{_lblname(label)}', label, f'Navigate({its[0][1]})', kind='nav', h=36, vis='!(' + COMPACT + ')',
                        style=dict(Fill='RGBA(255,255,255,0.16)' if on_ else CLEAR, Color='RGBA(255,255,255,1)' if on_ else 'RGBA(255,255,255,0.78)',
                                   FontWeight='FontWeight.Semibold' if on_ else 'FontWeight.Normal')))
    head = box(f'{px}Head', [
        box(f'{px}Brand', [txt(f'{px}Dot', '"◆"', pt=10, color=CITRUS, one_line=True, w=16),
                           txt(f'{px}BrandT', '"Avenue · Flavors"', pt=12, bold=True, color='RGBA(255,255,255,1)', one_line=True, w=170)],
            d='h', gap=6, w=200, vis='!(' + COMPACT + ')'),
        txt(f'{px}Title', f'"{title}"', pt=13, bold=True, color='RGBA(255,255,255,1)', one_line=True, fp=1, vis=COMPACT),
        *navs,
        txt(f'{px}Gap', '""', one_line=True, fp=1, vis='!(' + COMPACT + ')'),
        box(f'{px}Av', [txt(f'{px}AvT', 'Upper(Left(User().FullName, 1))', pt=9, bold=True, color='RGBA(255,255,255,1)', align='Center', one_line=True, w=32)],
            d='h', justify='Center', fill='RGBA(255,255,255,0.18)', r=16, w=32, h=32)],
        d='h', gap=4, pad=(0, 24, 0, 24), fill=INK, h=f'If({COMPACT}, 52, 56)')
    tabs = []
    for i, (text, scr) in enumerate(items):
        on_ = scr == screen
        b = btn(f'{px}Tab{_lblname(text)}', tc(text), f'Navigate({scr})', kind='nav', h=41,
                style=dict(Fill=CLEAR, HoverFill=PAGE, PressedFill=MUTEDTINT, Color=INK if on_ else SUBTLE, HoverColor=INK,
                           FontWeight='FontWeight.Semibold' if on_ else 'FontWeight.Normal', RadiusTopLeft=0, RadiusTopRight=0, RadiusBottomLeft=0, RadiusBottomRight=0))
        b.props['Width'] = tpx(text, PT['btn'], True) + 8
        bw = b.props['Width']
        cnt = spill(f'{px}TabN{i}', tab_count, 'gold', ['999'], vis=f'{tab_count} > 0 && !({PHONE})') if (on_ and tab_count) else None   # phone: the count is in the list header
        w = f'If({PHONE}, {bw}, {bw + cnt.props["Width"] + 6})' if cnt else bw
        tabs.append(box(f'{px}TabB{i}', [box(f'{px}TabR{i}', [b, cnt], d='h', gap=6, h=41, justify='Center'),
                                         El(f'{px}TabU{i}', 'Label', _place({'Text': '""', 'Fill': CITRUS if on_ else CLEAR}, h=3))],
                        d='v', w=w, h=44, fp=f'If({PHONE}, {bw}, 0)'))      # phone: tabs share the row in proportion to their labels
    tabrow = box(f'{px}Tabs', tabs + [txt(f'{px}TabGap', '""', one_line=True, fp=1, vis='!(' + PHONE + ')')] + (right or []),
                 d='h', gap=f'If({PHONE}, 8, 24)', pad=(0, f'If({PHONE}, 16, 24)', 0, f'If({PHONE}, 16, 24)'), fill=SURFACE, h=44) if len(items) > 1 or right else None
    bot = []
    for label, its in primary_nav():
        on_ = label == g
        k = _lblname(label)
        go = f'Navigate({its[0][1]})'
        bot.append(box(f'{px}Bot{k}', [img(f'{px}BotI{k}', NAV_ICON[label], 'teal' if on_ else 'sub', 22, onselect=go),
                        txt(f'{px}BotT{k}', f'"{NAV_SHORT.get(label, label)}"', pt=PT['tab'], bold=on_, color=INK if on_ else SUBTLE, align='Center',
                            one_line=True, onselect=go, ain='Stretch')], d='v', gap=2, items='Center', justify='Center', fp=1, h=56))
    root = box(f'sc_{px}', [head, tabrow, rule(f'{px}TabLine', vis='true' if tabrow else 'false'),
                            box(f'{px}Body', body, d='v', gap=f'If({PHONE}, 16, 24)', pad=('If(' + PHONE + ', 16, 24)',) * 4, fill=PAGE, scroll=True, fp=1, h=0),
                            pinned,
                            rule(f'{px}BotLine', vis=COMPACT),
                            box(f'{px}Bot', bot, d='h', fill=SURFACE, h=56, vis=COMPACT)],
               d='v', fill=PAGE, h='App.Height')
    root.props.update(X=0, Y=0, Width='App.Width')
    for k in ('FillPortions', 'LayoutMinWidth', 'LayoutMinHeight', 'AlignInContainer'): root.props.pop(k)
    return root


def write_v2(fname, root, timers):
    """Screen = the root container plus hidden timers. Same release rule as write(): links to screens outside the release become no-ops."""
    text = '\n'.join([root.yaml(0)] + list(timers)) + '\n'
    text = re.sub(r'Navigate\((Screen\d+)\)', lambda m: m.group(0) if m.group(1) in screens_on() else 'false', text)
    open(os.path.join('screens', fname), 'w', encoding='utf-8').write(scrub(text))


# Screen key -> formula run each time the screen is shown (the page timer's OnTimerEnd; pasted YAML cannot set Screen.OnVisible).
ON_SHOW = {'dashboard': 'Refresh(AvenueBookings); Refresh(AvenueBookingRequests); Refresh(AvenueHoursLedger); Refresh(AvenueMemberDocuments); Refresh(AvenueCheckIns); Set(varRefreshed, Now())',
           'requests': 'Refresh(AvenueBookings); Refresh(AvenueBookingRequests); Refresh(AvenueCalendar)',
           'approved': 'Refresh(AvenueBookings); Refresh(AvenueBookingRequests)',
           'insights': 'Refresh(AvenueBookings); Refresh(AvenueHoursLedger); Refresh(AvenueMembers)'}

# Open follow-ups. The inner Filter is delegable and small (started/ended recently); blank checks run locally on it.
MISSED_ITEMS = 'Filter(Filter(AvenueBookings, Status.Value = "Approved", StartUtc <= Now(), EndUtc >= DateAdd(Now(), -12, TimeUnit.Hours)) As b, !IsBlank(b.MissedCheckInAt) && IsBlank(b.OutreachAt) && IsBlank(LookUp(AvenueCheckIns, BookingId = b.BookingId && Kind.Value = "Entry")))'
EXITS_ITEMS = 'Filter(Filter(AvenueBookings, Status.Value = "Approved", EndUtc <= Now(), EndUtc >= DateAdd(Now(), -24, TimeUnit.Hours)) As b, !IsBlank(b.ExitFlaggedAt) && IsBlank(b.ExitOutreachAt) && IsBlank(LookUp(AvenueCheckIns, BookingId = b.BookingId && Kind.Value = "Exit")))'
MISSED_COUNT = f'CountRows({MISSED_ITEMS})'
EXITS_COUNT = f'CountRows({EXITS_ITEMS})'

# Facility (Eastern) month as "yyyy-mm", independent of the device time zone (DECISION_LOG 2026-11-12). DST: second Sunday of March
# 07:00 UTC to first Sunday of November 06:00 UTC. Wrapped in With() by callers so the Filter below it stays delegable.
EPERIOD = ('With({u: DateAdd(Now(), TimeZoneOffset(Now()), TimeUnit.Minutes)}, With({m3: Date(Year(u), 3, 1), n11: Date(Year(u), 11, 1)}, '
           'Text(DateAdd(u, -If(u >= DateAdd(DateAdd(m3, Mod(8 - Weekday(m3), 7) + 7, TimeUnit.Days), 7, TimeUnit.Hours) && u < DateAdd(DateAdd(n11, Mod(8 - Weekday(n11), 7), TimeUnit.Days), 6, TimeUnit.Hours), 4, 5), TimeUnit.Hours), "yyyy-mm")))')


_CONV = json.loads(os.environ.get('CONV_TEST', '{}'))   # per screen file: extra arguments for conv_write (pre/post/skip/subs)
exec(open(os.path.join(os.path.dirname(os.path.abspath(__file__)), 'v2conv.py'), encoding='utf-8').read())
exec(open(os.path.join(os.path.dirname(os.path.abspath(__file__)), 'gen_optiona.py'), encoding='utf-8').read())   # Option A refined builders (10 Dec 2026)

# ---------- Dashboard (Screen3) ----------
# Member asked to cancel (Approved, under 24 h) or to withdraw a request still waiting (Pending): both set CancelRequestedAt.
CANCEL_ASKED = 'CountRows(Filter(AvenueBookings, Status.Value = "Approved" || Status.Value = "Pending", !IsBlank(CancelRequestedAt)))'
REFRESH_BOOKINGS = 'Refresh(AvenueBookings); Refresh(AvenueBookingRequests); Refresh(AvenueCalendar)'
monthHours = 'With({p: ' + EPERIOD + '}, Coalesce(Sum(Filter(AvenueHoursLedger, Period = p), Hours), 0))'
Y0 = cy('Screen3')
# KPI strip. [PROPOSED] windows: "starting soon" = within 2 hours; "ending soon" = within the facility's CheckoutAlertMinutes (empty = 0).
ENDM = 'Coalesce(' + S_FAC + '.CheckoutAlertMinutes, 0)'
PENDING_CONFLICTS = 'CountRows(Filter(Filter(AvenueBookings, Status.Value = "Pending") As p, CountRows(' + conflicts('p.StartUtc', 'p.EndUtc', 'Split(p.EquipmentIds, ";")') + ') > 0))'
kpis = [
    ('Waiting for approval', 'CountRows(Filter(AvenueBookings, Status.Value = "Pending"))', '"requests to decide"', 'Screen1', INK),
    ('Conflicts', PENDING_CONFLICTS, '"pending requests that clash"', 'Screen1', None),
    ('Starting soon', 'CountRows(Filter(AvenueBookings, Status.Value = "Approved", StartUtc >= Now(), StartUtc <= DateAdd(Now(), 2, TimeUnit.Hours)))', '"approved, within 2 hours"', 'Screen19', INK),
    ('Ending soon', 'CountRows(Filter(AvenueBookings, Status.Value = "Approved", StartUtc <= Now(), EndUtc >= Now(), EndUtc <= DateAdd(Now(), ' + ENDM + ', TimeUnit.Minutes)))', '"in progress, ending within " & ' + ENDM + ' & " min"', 'Screen2', INK)]
_DY, _VIS = 0, None
# v2 layout (2 Dec 2026): four action figures, "Needs attention" (only non-zero items; zero items folded into one "All clear" line),
# recent requests and hours this month. The counters are the same formulas as before; they are collected once per screen show into colAtt.
# Not on this screen any more (Insights / Reports show them): approved next 7 days, active members, equipment hours; hours used is in the Hours card header.
ATT = [  # caption, sub-line, count formula, target screen number, icon, tone
    ('Asked to cancel or withdraw', 'Members waiting for an answer', CANCEL_ASKED, 1, 'calendar_cancel', 'wait'),
    ('Documents expired', 'Not renewed · reservations blocked', 'CountRows(Filter(AvenueMemberDocuments, DocStatus.Value = "Expired", IsBlank(SupersededBy)))', 4, 'document_error', 'bad'),
    ('Documents expiring', 'Within 30 days', 'CountRows(Filter(AvenueMemberDocuments, DocStatus.Value = "Expiring", IsBlank(SupersededBy)))', 4, 'document_error', 'wait'),
    ('Documents to verify', 'Uploaded, not yet checked', 'CountRows(Filter(AvenueMemberDocuments, Verified = false))', 4, 'document_checkmark', 'wait'),
    ('Failed checklists to follow up', 'Last 7 days', 'CountRows(Filter(AvenueCheckIns, AllPassed = false, IsBlank(ResolvedAt), SubmittedAt >= DateAdd(Now(), -7, TimeUnit.Days)))', 5, 'clipboard_error', 'bad'),
    ('Missed entry checklists', 'Staff to follow up', MISSED_COUNT, 5, 'door_arrow_left', 'wait'),
    ('Exit checklists overdue', 'Staff to follow up', EXITS_COUNT, 5, 'door_arrow_right', 'wait'),
    ('Compliance cases to review', 'Open cases', 'CountRows(Filter(AvenueComplianceCases, FacilityId = ' + FAC + ', Status.Value = "Open"))', 4, 'shield_error', 'bad'),
    ('Reservation holds active', 'Members who cannot reserve', 'CountRows(Filter(AvenueComplianceCases, FacilityId = ' + FAC + ', Active = true))', 4, 'lock_closed', 'wait'),
    ('Applicants waiting', 'Onboarding or invite', 'CountRows(Filter(AvenueApplicants, FacilityId = ' + FAC + ', Stage.Value = "Onboarding" || Stage.Value = "InviteNeeded"))', 16, 'person_add', 'wait'),
    ('Invoices overdue', 'Past the due date', 'CountRows(Filter(AvenueInvoices, FacilityId = ' + FAC + ', Status.Value = "open", DueDate < Today()))', 13, 'receipt_money', 'bad'),
    ('Staff alert e-mail not set', 'Settings › E-mail', 'If(IsBlank(' + S_FAC + '.StaffAlertEmail), 1, 0)', 10, 'mail_warning', 'wait')]
ATT_COLLECT = 'ClearCollect(colAtt, ' + ', '.join('{Cap: "' + tc(c) + '", Sub: "' + s + '", N: ' + n + ', T: ' + str(t) + ', Ic: "' + ic + '", Tone: "' + tn + '"}' for c, s, n, t, ic, tn in ATT) + ')'
ATT_GO = 'Switch(ThisItem.T, ' + ', '.join(f'{t}, Navigate(Screen{t})' for t in sorted({a[3] for a in ATT})) + ')'
D_REFRESH = ('Refresh(AvenueBookings); Refresh(AvenueHoursLedger); Refresh(AvenueMemberDocuments); Refresh(AvenueCheckIns); Refresh(AvenueMembers); Refresh(AvenueFacilities); '
             'Refresh(AvenuePlans); Refresh(AvenueApplicants); Refresh(AvenueInvoices); Refresh(AvenueComplianceCases); ' + ATT_COLLECT + '; Set(varRefreshed, Now())')
ATT_ICON = ('Switch(ThisItem.Ic, ' + ', '.join(f'"{a}", If(ThisItem.Tone = "bad", {icon_uri(a, "bad")}, {icon_uri(a, "wait")})' for a in sorted({x[4] for x in ATT})) + ')')
ATT_FILL = f'If(ThisItem.Tone = "bad", {BADTINT}, {WAITTINT})'

KP = [  # caption (wide), caption (phone), value, target, icon, tone, value colour rule
    ('"Waiting for Approval"', '"Waiting"', kpis[0][1], 'Screen1', 'hourglass_half', 'wait', None),
    ('"Conflicts"', '"Conflicts"', kpis[1][1], 'Screen1', 'warning', None, 'conf'),
    ('"Starting in 2 Hours"', '"Starting in 2 h"', kpis[2][1], 'Screen19', 'calendar_clock', 'teal', None),
    ('"Ending in " & ' + ENDM + ' & " min"', '"Ending Soon"', kpis[3][1], 'Screen2', 'clock', 'teal', None)]
KW = f'If({PHONE}, 150, 240)'
KPER = f'If(dKpis.Width >= 4 * {KW} + 3 * 16, 4, dKpis.Width >= 2 * {KW} + 16, 2, 1)'        # cards per line: 4, 2 or 1 (never 3 + 1)
KMIN = f'RoundDown((dKpis.Width - ({KPER} - 1) * 16) / {KPER}, 0) - 1'
kp_cards = []
for i, (cw, cp, val, tgt, ic, tone, vc) in enumerate(KP):
    go = f'Navigate({tgt})'
    if vc == 'conf':
        circ = icirc(f'dKc{i}', ic, uri=f'If(Value(dKv{i}.Text) > 0, {icon_uri("warning", "bad")}, {icon_uri("checkmark_circle", "ok")})',
                     fill=f'If(Value(dKv{i}.Text) > 0, {BADTINT}, {TINT["ok"]})', vis='!(' + PHONE + ')')
    else:
        circ = icirc(f'dKc{i}', ic, tone, vis='!(' + PHONE + ')')
    kp_cards.append(card(f'dK{i}', [
        circ,
        box(f'dKt{i}', [txt(f'dKv{i}', val, pt=PT['fig'], bold=True, color=f'If(Value(Self.Text) > 0, {BAD}, {TEXT})' if vc else TEXT, one_line=True, onselect=go),
                        txt(f'dKl{i}', f'If({PHONE}, {cp}, {cw})', pt=PT['small'], color=SUBTLE, onselect=go)], d='v', fp=1),
        img(f'dKgo{i}', 'chevron_right', 'teal', 20, onselect=go, vis='!(' + PHONE + f') && Value(dKv{i}.Text) > 0') if i == 0 else None],
        d='h', gap=16, pad=(f'If({PHONE}, 12, 16)', f'If({PHONE}, 16, 20)', f'If({PHONE}, 12, 16)', f'If({PHONE}, 16, 20)'), fp=1, minw=KMIN,
        h=f'If({PHONE}, 24, 32) + Max(If(dKc{i}.Visible, 40, 0), dKt{i}.Height' + (f', If(dKgo{i}.Visible, 20, 0)' if i == 0 else '') + ')'))
    if i == 0: kp_cards[-1].props.update(BorderColor=CITRUS, BorderThickness=2)
KROW_LINES = f'(4 / {KPER})'
kpis_row = box('dKpis', kp_cards, d='h', gap=16, wrap=True, items='Start',
               h=f'{KROW_LINES} * Max(dK0.Height, dK1.Height, dK2.Height, dK3.Height) + ({KROW_LINES} - 1) * 16')

att_card = card('dAtt', [
    box('dAttH', [txt('dAttT', '"Needs attention"', pt=PT['h3'], bold=True, fp=1),
                  txt('dAttN', 'CountRows(Filter(colAtt, N > 0)) & If(CountRows(Filter(colAtt, N > 0)) = 1, " item", " items")', pt=PT['small'], color=SUBTLE, one_line=True, w=80, align='Right')],
        d='h', gap=12, pad=(16, 24, 16, 24)),
    rule('dAttL'),
    gal('dAttG', 'Filter(colAtt, N > 0)', 64, [
        *gcirc('dAttC', ATT_ICON, ATT_FILL, 24, 12),
        gtxt('dAttCap', 'ThisItem.Cap', 80, 12, 'Parent.TemplateWidth - 80 - 60', bold=True),
        gtxt('dAttSub', 'ThisItem.Sub', 80, 34, 'Parent.TemplateWidth - 80 - 60', pt=PT['small'], color=SUBTLE),
        gtxt('dAttVal', 'If(ThisItem.Cap = "Staff alert e-mail not set", "!", Text(ThisItem.N))', 'Parent.TemplateWidth - 56', 18, 32, pt=15, bold=True, align='Right')],
        onselect=ATT_GO, vis='CountRows(Filter(colAtt, N > 0)) > 0'),
    box('dAttOk', [icirc('dAttOkC', 'checkmark_circle', 'ok'),
                   txt('dAttOkT', 'If(CountRows(Filter(colAtt, N > 0)) = 0, "All clear: nothing needs attention.", "All clear: " & Lower(Concat(Filter(colAtt, N = 0), Cap, ", ")) & ".")',
                       pt=PT['small'], color=SUBTLE, fp=1)],
        d='h', gap=12, pad=(12, 24, 12, 24), fill=_c('FAFBFC'), vis='CountRows(Filter(colAtt, N = 0)) > 0'),
    box('dAttLd', [txt('dAttLdT', '"Counting…"', pt=PT['small'], color=SUBTLE)], d='v', pad=(12, 24, 12, 24), vis='CountRows(colAtt) = 0')],
    d='v', fp=1, minw=f'If({PHONE}, 200, 400)')

RECENT = 'FirstN(SortByColumns(AvenueBookings, "RequestedAt", SortOrder.Descending), 8)'
NARROW = 'dRec.Width < 600'
WIDE = f'!({NARROW})'
TW = 'Parent.TemplateWidth'
COLW = f'({TW} - 48 - 140 - 32)'
TN = f'{TW} < 600'
rec_card = card('dRec', [
    box('dRecH', [txt('dRecT', '"Recent requests"', pt=PT['h3'], bold=True, fp=1),
                  btn('dRecGo', 'Open Reservations', 'Navigate(Screen1)', kind='out', h=32)], d='h', gap=12, pad=(12, 24, 12, 24)),
    rule('dRecL'),
    box('dRecCols', [txt('dRc0', '"Member"', pt=PT['small'], bold=True, color=SUBTLE, one_line=True, fp=3),
                     txt('dRc1', '"When"', pt=PT['small'], bold=True, color=SUBTLE, one_line=True, fp=4),
                     txt('dRc2', '"Status"', pt=PT['small'], bold=True, color=SUBTLE, one_line=True, w=140)],
        d='h', gap=16, pad=(8, 24, 8, 24), vis=WIDE),
    rule('dRecL2', vis=WIDE),
    gal('dRecG', RECENT, f'If({NARROW}, 64, 48)', [
        gtxt('dRgM', 'Coalesce(LookUp(AvenueMembers, MemberId = ThisItem.MemberId).BusinessName, ThisItem.MemberId)', 24, f'If({TN}, 12, 14)',
             f'If({TN}, {TW} - 24 - 24 - 140 - 16, Round({COLW} * 3 / 7, 0))', bold=True),
        gtxt('dRgW', f_when('ThisItem.StartUtc', 'ThisItem.EndUtc'), f'If({TN}, 24, 24 + Round({COLW} * 3 / 7, 0) + 16)', f'If({TN}, 36, 14)',
             f'If({TN}, {TW} - 48, Round({COLW} * 4 / 7, 0))', pt=f'If({TN}, {PT["small"]}, {PT["body"]})', color=f'If({TN}, {SUBTLE}, {TEXT})'),   # narrow: full width under the name
        gpill('dRgS', 'Switch(ThisItem.Status.Value, "Pending", "Waiting", ThisItem.Status.Value)',
              'Switch(ThisItem.Status.Value, "Pending", "wait", "Approved", "ok", "Declined", "bad", "mute")', ['Waiting', 'Approved', 'Declined', 'Cancelled', 'No-show credited'],
              f'If({TN}, {TW} - 24 - Self.Width, {TW} - 24 - 140)', f'If({TN}, 10, 12)')],
        onselect='Navigate(Screen1)'),
    box('dRecEB', [txt('dRecE', '"No requests yet."', pt=PT['small'], color=SUBTLE)], d='v', pad=(12, 24, 12, 24), vis='CountRows(dRecG.AllItems) = 0')],
    d='v')

HOURS = 'With({p: ' + EPERIOD + '}, SortByColumns(AddColumns(GroupBy(AddColumns(Filter(AvenueHoursLedger, Period = p), Mid, Lower(MemberId)), Mid, Rows), Total, Sum(Rows, Hours)), "Total", SortOrder.Descending))'
PLAN_OF = 'LookUp(AvenuePlans, PlanId = LookUp(AvenueMembers, MemberId = ThisItem.Mid).PlanId).MonthlyHours'
BAR_FILL = f'If(IsBlank({PLAN_OF}), {_c("8A919C")}, ThisItem.Total > {PLAN_OF}, {BAD}, {INK})'
RND4 = dict(RadiusTopLeft=4, RadiusTopRight=4, RadiusBottomLeft=4, RadiusBottomRight=4)
hrs_card = card('dHrs', [
    box('dHrsH', [txt('dHrsT', '"Hours this month"', pt=PT['h3'], bold=True, fp=1),
                  txt('dHrsN', 'Text(Round(' + monthHours + ', 1)) & " h used"', pt=PT['small'], color=SUBTLE, one_line=True, w=110, align='Right')], d='h', gap=12, pad=(12, 24, 12, 24)),
    rule('dHrsL'),
    gal('dHrsG', HOURS, 44, [
        gtxt('dHgM', 'Coalesce(LookUp(AvenueMembers, MemberId = ThisItem.Mid).BusinessName, If(IsBlank(Find("@", ThisItem.Mid)), ThisItem.Mid, Left(ThisItem.Mid, Find("@", ThisItem.Mid) - 1)))',
             24, 12, f'Round(({TW} - 48) * 0.32, 0)', bold=True),
        El('dHgTrack', 'Classic/Button', dict({'Text': '""', 'DisplayMode': 'DisplayMode.Disabled', 'X': f'24 + Round(({TW} - 48) * 0.32, 0) + 12', 'Y': 18,
                                               'Width': f'{TW} - 48 - Round(({TW} - 48) * 0.32, 0) - 12 - 124', 'Height': 8, 'Fill': LINE, 'DisabledFill': LINE, 'BorderThickness': 0}, **RND4)),
        El('dHgBar', 'Classic/Button', dict({'Text': '""', 'DisplayMode': 'DisplayMode.Disabled', 'X': 'dHgTrack.X', 'Y': 18, 'Height': 8, 'BorderThickness': 0,
                                             'Width': f'Max(8, Round(dHgTrack.Width * Min(1, ThisItem.Total / Max(0.1, Coalesce({PLAN_OF}, ThisItem.Total))), 0))',
                                             'Fill': BAR_FILL, 'DisabledFill': BAR_FILL}, **RND4)),
        gtxt('dHgV', f'Text(Round(ThisItem.Total, 1)) & If(IsBlank({PLAN_OF}), " h · no plan", " of " & {PLAN_OF} & " h")', f'{TW} - 24 - 112', 12, 112,
             pt=PT['small'], color=f'If(!IsBlank({PLAN_OF}) && ThisItem.Total > {PLAN_OF}, {BAD}, {SUBTLE})', align='Right')]),
    box('dHrsEB', [txt('dHrsE', '"No hours reserved this month."', pt=PT['small'], color=SUBTLE)], d='v', pad=(12, 24, 0, 24), vis='CountRows(dHrsG.AllItems) = 0'),
    box('dHrsFB', [txt('dHrsF', '"Hours follow the facility month (Eastern). A red bar is over the plan\'s monthly hours."', pt=PT['small'], color=SUBTLE)], d='v', pad=(12, 24, 16, 24))],
    d='v')
right_col = box('dRight', [rec_card, hrs_card], d='v', gap=24, fp=1, minw=f'If({PHONE}, 200, 400)')
TWO = f'dCols.Width >= 2 * If({PHONE}, 200, 400) + 24'
cols = box('dCols', [att_card, right_col], d='h', gap=24, wrap=True, items='Start',
           h=f'If({TWO}, Max(dAtt.Height, dRight.Height), dAtt.Height + 24 + dRight.Height)')
as_of = [txt('dAsOf', '"Your time zone · figures as of " & If(IsBlank(varRefreshed), "opening", Text(varRefreshed, "h:mm AM/PM"))', pt=PT['small'], color=SUBTLE, one_line=True,
             w=tpx('Your time zone · figures as of 12:59 PM', PT['small']) + 8, align='Right', vis=TZ_VIS),
         box('dRefB', [img('dRefI', 'arrow_sync', 'teal', 18, onselect=D_REFRESH)], d='h', justify='Center', items='Center', fill=SURFACE, border=True, r=16, w=32, h=32)]
root = shell_v2('d', 'Screen3', 'Dashboard', [kpis_row, cols], right=as_of, key='dashboard')
tmD = ctl('tm_dashboard', 'Timer', {'Duration': 300, 'AutoStart': 'true', 'Repeat': 'false', 'Visible': 'false', 'X': 0, 'Y': 0, 'Width': 10, 'Height': 10,
                                     'OnTimerEnd': ON_SHOW['dashboard'] + '; ' + ATT_COLLECT})
write_v2('dashboard.pa.yaml', root, [tmD])

# ---------- Insights (Screen20), UI v2 (2 Dec 2026): flat; figures, then four bar lists. Power BI for B Street: docs/POWER_BI.md ----------
MS = E_MDAY                                   # facility month, as dates (for date-only columns such as DueDate)
NM = 'DateAdd(' + MS + ', 1, TimeUnit.Months)'
MONTH_APPROVED = 'With({ms: ' + E_MS + ', nm: ' + E_NM + '}, Filter(AvenueBookings, Status.Value = "Approved", StartUtc >= ms, StartUtc < nm))'
ACTIVE_M = 'Filter(AvenueMembers, FacilityId = ' + FAC + ', Status.Value = "Active")'
PLAN_H = 'Sum(ForAll(' + ACTIVE_M + ' As m, {V: Coalesce(LookUp(AvenuePlans, PlanId = m.PlanId).MonthlyHours, 0)}), V)'
def cnt(st): return 'CountRows(Filter(AvenueBookings, Status.Value = "' + st + '"))'
ik = [
    ('Approved, next 7 days', 'CountRows(Filter(AvenueBookings, Status.Value = "Approved", StartUtc >= Now(), StartUtc <= DateAdd(Now(), 7, TimeUnit.Days)))', 'upcoming'),
    ('Waiting for approval', cnt('Pending'), 'requests to decide'),
    ('Reservations this month', 'CountRows(' + MONTH_APPROVED + ')', 'approved, facility month'),
    ('Hours used this month', f'Text(Round({monthHours}, 1)) & " h"', 'all members'),
    ('Plan hours available', 'Text(' + PLAN_H + ') & " h"', 'active members, per month'),
    ('Utilisation', 'With({ph: ' + PLAN_H + '}, If(ph = 0, "n/a", Text(Round(100 * ' + monthHours + ' / ph, 0)) & "%"))', 'hours used / membership hours'),
    ('Active members', 'CountRows(' + ACTIVE_M + ')', 'on a plan today'),
    # Numerator = active members with a ledger row this facility month (same set as the denominator; e-mails compared lower-cased).
    ('Members who reserved', 'With({p: ' + EPERIOD + '}, With({ids: ForAll(Distinct(Filter(AvenueHoursLedger, Period = p), Lower(MemberId)), Value)}, Text(CountRows(Filter(' + ACTIVE_M + ' As m, Lower(m.MemberId) in ids))) & " of " & Text(CountRows(' + ACTIVE_M + '))))', 'active members, this month'),
    ('Average reservation', 'With({r: ' + MONTH_APPROVED + '}, If(CountRows(r) = 0, "n/a", Text(Round(Sum(r, DateDiff(StartUtc, EndUtc, TimeUnit.Minutes)) / 60 / CountRows(r), 1)) & " h"))', 'length this month'),
    ('Approval rate', 'With({a: ' + cnt('Approved') + ', d: ' + cnt('Declined') + '}, If(a + d = 0, "n/a", Text(Round(100 * a / (a + d), 0)) & "%"))', 'approved of decided'),
    ('Cancel rate', 'With({a: CountRows(AvenueBookings), d: ' + cnt('Cancelled') + '}, If(a = 0, "n/a", Text(Round(100 * d / a, 0)) & "%"))', 'of all requests'),
    ('Cancel / withdraw asks', CANCEL_ASKED, 'members asking, to decide')]
IKW = f'If({PHONE}, 150, 170)'
IKPER = f'If(ixKp.Width >= 6 * {IKW} + 80, 6, ixKp.Width >= 4 * {IKW} + 48, 4, ixKp.Width >= 3 * {IKW} + 32, 3, ixKp.Width >= 2 * {IKW} + 16, 2, 1)'
IKMIN = f'RoundDown((ixKp.Width - ({IKPER} - 1) * 16) / {IKPER}, 0) - 1'
ix_tiles = [box(f'ixKpi{i}', [txt(f'ixKpiCap{i}', f'"{cap}"', pt=PT['small'], bold=True, color=SUBTLE),
                              txt(f'ixKpiVal{i}', val, pt=PT['fig'], bold=True, color=INK, one_line=True),
                              txt(f'ixKpiSub{i}', f'"{sub}"', pt=PT['small'], color=SUBTLE)], d='v', gap=2, pad=(12, 16, 12, 16), fill=SURFACE, r=12, border=True, fp=1, minw=IKMIN)
            for i, (cap, val, sub) in enumerate(ik)]
ix_kp = box('ixKp', ix_tiles, d='h', gap=16, wrap=True, items='Start',
            h=f'(12 / {IKPER}) * Max(' + ', '.join(t.name + '.Height' for t in ix_tiles) + f') + (12 / {IKPER} - 1) * 16')


def ix_bars(g, title, items, name_f, val_f, mx, fill, words_w=72):
    """Heading + a list of rows: name (wraps), a bar sized against `mx`, the figure on the right. Items formula as before."""
    TWV = 'Parent.TemplateWidth'
    nw = f'Round(({TWV} - 24) * If({PHONE}, 0.42, 0.38), 0)'
    trk = f'{TWV} - (12 + {nw} + 12) - 12 - {words_w} - 8'
    bar = El(g + 'Bar', 'Classic/Button', dict({'Text': '""', 'DisplayMode': 'DisplayMode.Disabled', 'X': f'12 + {nw} + 12', 'Y': f'If({PHONE}, 24, 17)', 'Height': 10, 'BorderThickness': 0,
                                                 'Width': f'Max(4, Min({trk}, ThisItem.N * {trk} / Max(1, {mx})))', 'Fill': fill, 'DisabledFill': fill}, **RND4))
    rows = gal(g, items, f'If({PHONE}, 60, 44)', [
        gtxt(g + 'Nm', name_f, 12, 12, nw, Wrap='true', AutoHeight='true', Height=lh(PT['body'])),
        bar,
        gtxt(g + 'V', val_f, f'{TWV} - 12 - {words_w}', 12, words_w, bold=True, align='Right')])
    return flat(g + 'Sec', [txt(g + 'Hd', f'"{title}"', pt=PT['h3'], bold=True), rule(g + 'Ln'), rows,
                            box(g + 'EB', [txt(g + 'E', '"Nothing to show."', pt=PT['small'], color=SUBTLE)], d='v', pad=(8, 0, 0, 0), vis=f'CountRows({g}.AllItems) = 0')], d='v', gap=8, fp=1, minw=f'If({PHONE}, 200, 300)')


ix_wk = ix_bars('ixWeekGal', 'Approved reservations, next 7 days',
    'With({td: ' + E_TODAY + '}, ForAll(Sequence(7) As q, With({d: DateAdd(td, q.Value - 1, TimeUnit.Days)}, With({s: ' + f_day_start('d') + ', e: ' + f_day_start('DateAdd(d, 1, TimeUnit.Days)') + '}, {D: d, N: CountRows(Filter(AvenueBookings, Status.Value = "Approved", StartUtc >= s, StartUtc < e))}))))',
    'Text(ThisItem.D, "ddd d mmm")', 'Text(ThisItem.N)', '6', f'If(ThisItem.N > 0, {OLIVE}, {BORDER})')
ix_mx = ix_bars('ixMixGal', 'Requests by status',
    'ForAll(Table({S: "Pending"}, {S: "Approved"}, {S: "Declined"}, {S: "Cancelled"}) As q, {S: q.S, N: CountRows(Filter(AvenueBookings, Status.Value = q.S))})',
    'ThisItem.S', 'Text(ThisItem.N)', '20', f'If(ThisItem.S = "Approved", {OLIVE}, If(ThisItem.S = "Pending", {CITRUS}, If(ThisItem.S = "Declined", {BAD}, {SUBTLE})))')
ix_pl = ix_bars('ixPlansGal', 'Active members by plan',
    'ForAll(Filter(AvenuePlans, FacilityId = ' + FAC + ', Active = true) As q, {Name: q.Title, N: CountRows(Filter(AvenueMembers, FacilityId = ' + FAC + ', PlanId = q.PlanId, Status.Value = "Active"))})',
    'ThisItem.Name', 'Text(ThisItem.N)', '10', OLIVE)
ix_eq = ix_bars('ixEqGal', 'Reserved hours by equipment, last 30 days',
    'ForAll(Filter(AvenueEquipment, FacilityId = ' + FAC + ', Active = true, Kind.Value = "Equipment", Category.Value <> "Fridge") As q, {Name: q.Title, N: Sum(Filter(Filter(AvenueBookings, Status.Value = "Approved", StartUtc >= DateAdd(Now(), -30, TimeUnit.Days), StartUtc < Now()), q.EquipmentId in Split(EquipmentIds, ";")), DateDiff(StartUtc, EndUtc, TimeUnit.Minutes)) / 60})',
    'ThisItem.Name', 'Text(Round(ThisItem.N, 1)) & " h"', '20', OLIVE)
ix_r1 = rowcol('ixR1', [ix_wk, ix_mx], row_if='App.Width >= 900', gap=24, items_row='Start')
ix_r2 = rowcol('ixR2', [ix_pl, ix_eq], row_if='App.Width >= 900', gap=24, items_row='Start')
finish_v2('insights.pa.yaml', 'insights', 'zix', 'Screen20', 'Insights', [ix_kp, ix_r1, ix_r2])


DANGER = dict(Fill=SURFACE, Color=BAD, BorderColor=BAD, BorderThickness=1, HoverFill=BADTINT, HoverColor=BAD, HoverBorderColor=BAD, PressedFill=BADTINT)
# ---------- Compliance (Screen4): Documents | Cases | Overrides ----------

parts = nav('c', 'Screen4', 'Compliance')
_DY = cy('Screen4') - 60
CD_VIS = 'Coalesce(varCmpTab, "docs") = "docs"'
CC_VIS = 'Coalesce(varCmpTab, "docs") = "cases"'
CO_VIS = 'Coalesce(varCmpTab, "docs") = "over"'
_cases_open = 'CountRows(Filter(AvenueComplianceCases, FacilityId = ' + FAC + ', Status.Value = "Open"))'
for i, (tid, cap, w, vis) in enumerate([('docs', 'Documents', 150, CD_VIS), ('cases', 'Cases', 190, CC_VIS), ('over', 'Owner overrides', 170, CO_VIS)]):
    x = 20 + [0, 158, 356][i]
    capx = f'"{cap}"' if tid != 'cases' else '"Cases (" & ' + _cases_open + ' & " open)"'
    parts.append(button(f'cTab{tid.capitalize()}', cap, x, 60, w, 36, f'Set(varCmpTab, "{tid}")', Text=capx, Fill=f'If({vis}, {OLIVE}, {SURFACE})', Color=f'If({vis}, {CREAM}, {OLIVE})',
                        BorderColor=OLIVE, BorderThickness=1, HoverFill=f'If({vis}, {OLIVE}, {CREAM})', HoverColor=f'If({vis}, {CREAM}, {OLIVE})', PressedFill=INK2, Size=13))
# ----- Tab 1: documents -----
_VIS = CD_VIS
parts.append(label('cDocsHead', '"Member documents (expired first)"', 20, 104, 640, 30, FontWeight='FontWeight.Semibold'))
parts.append(gallery('cDocs', 'SortByColumns(Filter(AvenueMemberDocuments, FacilityId = ' + FAC + '), "ExpiryDate", SortOrder.Ascending)', 20, 138, 640, 586, 70, [
    child('cDocTitle', 'ThisItem.DocType.Value & " · " & ThisItem.MemberId', 8, 4, 600, 28, FontWeight='FontWeight.Semibold'),
    child('cDocMeta', '"Expires " & Text(ThisItem.ExpiryDate, "d mmm yyyy") & " · " & If(IsBlank(ThisItem.SupersededBy), ThisItem.DocStatus.Value, "replaced by a newer upload") & If(ThisItem.Verified, " · verified", " · not verified")', 8, 34, 600, 26,
          Size=12, Color='If(ThisItem.DocStatus.Value = "Expired" && IsBlank(ThisItem.SupersededBy), RGBA(164,38,44,1), RGBA(96,94,92,1))')]))
parts.append(label('cSel', 'If(IsBlank(cDocs.Selected), "Select a document", cDocs.Selected.DocType.Value & " for " & cDocs.Selected.MemberId)', 690, 104, 640, 30, FontWeight='FontWeight.Semibold'))
parts.append(button('cOpen', 'Open file', 690, 142, 180, 40,
    'Launch(LookUp(AvenueDocumentFiles, SourceSubmissionId = cDocs.Selected.SourceSubmissionId).\'Link to item\')', Visible='(' + CD_VIS + ') && !IsBlank(cDocs.Selected)'))
parts.append(button('cVerify', 'Mark verified', 880, 142, 180, 40,
    'Patch(AvenueMemberDocuments, cDocs.Selected, {Verified: true}); Notify("Marked as verified.", NotificationType.Success)', Visible='(' + CD_VIS + ') && !IsBlank(cDocs.Selected) && !cDocs.Selected.Verified'))
parts.append(label('cDocHelp', '"Something wrong with this document? Open the Cases tab to raise a case or place a reservation hold on the member."', 690, 192, 640, 40, Size=11, Color='RGBA(96,94,92,1)'))
# ----- Tab 2: cases (member flags and staff holds) -----
_VIS = CC_VIS
CASE_SORT = 'Sort(Filter(AvenueComplianceCases, FacilityId = ' + FAC + '), If(Status.Value = "Open", 0, If(Status.Value = "Hold", 1, If(Status.Value = "More information", 2, 3))), SortOrder.Ascending)'
parts.append(label('cCaseHead', '"Compliance Cases (Open First) · " & CountRows(Filter(AvenueComplianceCases, FacilityId = ' + FAC + ', Active = true)) & " reservation hold(s) active"', 20, 104, 640, 30, FontWeight='FontWeight.Semibold'))
parts.append(gallery('cCases', CASE_SORT, 20, 138, 640, 586, 70, [
    child('cCaseTitle', 'ThisItem.DocType.Value & " · " & ThisItem.MemberId', 8, 4, 600, 28, FontWeight='FontWeight.Semibold'),
    child('cCaseMeta', 'ThisItem.Status.Value & If(ThisItem.Active, " · RESERVATION HOLD", "") & " · " & Text(ThisItem.Created, "d mmm, h:mm AM/PM")', 8, 34, 600, 26,
          Size=12, Color='If(ThisItem.Active, RGBA(164,38,44,1), If(ThisItem.Status.Value = "Open", RGBA(154,91,0,1), RGBA(96,94,92,1)))')]))
parts.append(label('cCaseSel', 'If(IsBlank(cCases.Selected), "Select a case", cCases.Selected.DocType.Value & " · " & cCases.Selected.MemberId & " · " & cCases.Selected.Status.Value)', 690, 104, 640, 30, FontWeight='FontWeight.Semibold'))
parts.append(label('cCaseWhy', 'If(IsBlank(cCases.Selected), "", "Member said: " & cCases.Selected.Reason)', 690, 138, 640, 56, Size=12, Color='RGBA(96,94,92,1)'))
parts.append(ctl('cCaseMsg', 'Classic/TextInput', {'Default': '""', 'HintText': '"Message to the member (they see it on Home and Documents)"', 'Mode': 'TextMode.MultiLine', 'X': 690, 'Y': 200, 'Width': 640, 'Height': 70}))
def _decide(status, active, need_msg):
    ok = 'Patch(AvenueComplianceCases, cCases.Selected, {Status: {Value: "' + status + '"}, StaffMessage: Trim(cCaseMsg.Text), Active: ' + active + '}); Reset(cCaseMsg); Notify("Saved. The member is told within a minute.", NotificationType.Success)'
    msg = 'If(IsBlank(Trim(cCaseMsg.Text)), Notify("Write a message the member will see.", NotificationType.Warning), IfError(' + ok + ', Notify("Could not save the case.", NotificationType.Error)))' if need_msg else 'IfError(' + ok + ', Notify("Could not save the case.", NotificationType.Error))'
    return msg
_sel = '!IsBlank(cCases.Selected)'
parts.append(button('cCaseClear', 'Clear: no issue', 690, 282, 200, 40, _decide('Cleared', 'false', False), Visible='(' + CC_VIS + ') && ' + _sel))
parts.append(button('cCaseInfo', 'Ask for more information', 900, 282, 230, 40, _decide('More information', 'false', True), Visible='(' + CC_VIS + ') && ' + _sel))
parts.append(button('cCaseHold', 'Reservation hold', 690, 330, 200, 40, _decide('Hold', 'true', True), Visible='(' + CC_VIS + ') && ' + _sel, **DANGER))
parts.append(button('cCaseRelease', 'Release hold', 900, 330, 230, 40, _decide('Released', 'false', False), Visible='(' + CC_VIS + ') && ' + _sel + ' && cCases.Selected.Active'))
parts.append(label('cCaseHelp', '"A hold refuses the member\'s new reservation requests (checked by the reservation flow, not by this screen). Clearing or releasing lets them reserve again."', 690, 380, 640, 44, Size=11, Color='RGBA(96,94,92,1)'))
parts.append(label('cHoldHead', '"Hold a member without a flag"', 690, 440, 640, 30, FontWeight='FontWeight.Semibold'))
parts.append(ctl('cHoldWho', 'Classic/TextInput', {'Default': '""', 'HintText': '"Member sign-in e-mail"', 'X': 690, 'Y': 476, 'Width': 640, 'Height': 36}))
parts.append(ctl('cHoldWhy', 'Classic/TextInput', {'Default': '""', 'HintText': '"Reason (the member sees this)"', 'Mode': 'TextMode.MultiLine', 'X': 690, 'Y': 520, 'Width': 640, 'Height': 70}))
parts.append(button('cHoldGo', 'Place hold', 690, 600, 200, 40,
    'If(!IsMatch(Trim(cHoldWho.Text), Match.Email) || IsBlank(Trim(cHoldWhy.Text)), Notify("Enter the member e-mail and a reason.", NotificationType.Warning), IfError(Patch(AvenueComplianceCases, Defaults(AvenueComplianceCases), {Title: "Hold", FacilityId: ' + FAC + ', MemberId: Lower(Trim(cHoldWho.Text)), Reason: "Placed by staff", Status: {Value: "Hold"}, StaffMessage: Trim(cHoldWhy.Text), Active: true}); Reset(cHoldWho); Reset(cHoldWhy); Notify("Hold placed.", NotificationType.Success), Notify("Could not place the hold.", NotificationType.Error)))', **DANGER))
# ----- Tab 3: owner overrides -----
_VIS = CO_VIS
parts.append(label('cOvHead', '"Owner override (expired documents)"', 20, 104, 640, 30, FontWeight='FontWeight.Semibold'))
parts.append(label('cOvHelp', '"Only the Flavors owner can grant or revoke an override; SharePoint refuses it for staff."', 20, 134, 640, 40, Size=11, Color='RGBA(96,94,92,1)'))
parts.append(ctl('cOvMember', 'Classic/TextInput', {'Default': 'If(IsBlank(cDocs.Selected), "", cDocs.Selected.MemberId)', 'HintText': '"Member e-mail"', 'X': 20, 'Y': 180, 'Width': 420, 'Height': 36}))
parts.append(ctl('cOvReason', 'Classic/TextInput', {'Default': '""', 'HintText': '"Reason (recorded)"', 'Mode': 'TextMode.MultiLine', 'X': 20, 'Y': 225, 'Width': 640, 'Height': 70}))
parts.append(button('cOvGrant', 'Grant override', 20, 305, 200, 40,
    'If(IsBlank(cOvMember.Text) || IsBlank(cOvReason.Text), Notify("Enter the member and a reason.", NotificationType.Warning), IfError(Patch(AvenueComplianceOverrides, Defaults(AvenueComplianceOverrides), {Title: "Override", FacilityId: ' + FAC + ', MemberId: Lower(Trim(cOvMember.Text)), Reason: cOvReason.Text, Active: true}); Reset(cOvReason); Notify("Override granted.", NotificationType.Success), Notify("Only the Flavors owner can grant overrides.", NotificationType.Error)))'))
parts.append(label('cOvListHead', '"Active overrides"', 20, 360, 640, 30, FontWeight='FontWeight.Semibold'))
parts.append(gallery('cOvList', 'Filter(AvenueComplianceOverrides, Active = true)', 20, 394, 640, 330, 60, [
    child('cOvItem', 'ThisItem.MemberId & " · by " & ThisItem.\'Created By\'.DisplayName & " · " & Text(ThisItem.Created, "d mmm yyyy")', 8, 4, 470, 26),
    child('cOvWhy', 'ThisItem.Reason', 8, 30, 470, 24, Size=11, Color='RGBA(96,94,92,1)'),
    ('cOvRevoke', 'Classic/Button', {'Text': '"Revoke"', 'X': 500, 'Y': 10, 'Width': 120, 'Height': 34,
        'OnSelect': 'IfError(Patch(AvenueComplianceOverrides, ThisItem, {Active: false}); Notify("Override revoked.", NotificationType.Success), Notify("Only the Flavors owner can revoke overrides.", NotificationType.Error))'})]))
_VIS = None
write('compliance.pa.yaml', parts)
_DY = 0

# ---------- Check-ins (Screen5) ----------

parts = nav('k', 'Screen5', 'Check-ins')
_DY = cy('Screen5') - 60
# Overnight Storage Declaration (client 5 Dec 2026, P2-175): the Check-Out answer shown on each row; the toggle lists only check-outs of the last 24 h that declared overnight storage.
K_DECL = 'IfError(Text(LookUp(Table(ParseJSON(ThisItem.Answers)), Text(ThisRecord.Value.q) = "Overnight Storage Declaration").Value.v), "")'
K_BASE = 'SortByColumns(Filter(AvenueCheckIns, FacilityId = ' + FAC + '), "SubmittedAt", SortOrder.Descending)'
K_DECL_ONLY = 'Filter(' + K_BASE + ', Kind.Value = "Exit", SubmittedAt >= DateAdd(Now(), -24, TimeUnit.Hours), "Yes: Member Refrigerator" in Answers)'
parts.append(label('kRecentHead', '"Recent checklists (failed in red)"', 20, 60, 380, 30, FontWeight='FontWeight.Semibold'))
parts.append(ctl('kDeclOnly', 'Classic/Toggle', {'Default': 'false', 'TrueText': '"Declared Overnight Storage: On"', 'FalseText': '"Declared Overnight Storage: Off"', 'X': 410, 'Y': 60, 'Width': 250, 'Height': 30}))
parts.append(gallery('kRecent', 'If(kDeclOnly.Value, ' + K_DECL_ONLY + ', ' + K_BASE + ')', 20, 95, 640, 330, 64, [
    child('kRecTitle', 'ThisItem.Kind.Value & " · " & ThisItem.MemberId', 8, 4, 380, 28, FontWeight='FontWeight.Semibold', Color='If(ThisItem.AllPassed, RGBA(36,36,36,1), RGBA(164,38,44,1))'),
    child('kRecDecl', 'If(ThisItem.Kind.Value = "Exit", ' + K_DECL + ', "")', 396, 4, 230, 28, Size=12, Align='Align.Right', Color='RGBA(96,94,92,1)'),
    child('kRecMeta', 'Text(ThisItem.SubmittedAt, "ddd d mmm, h:mm AM/PM") & " · reservation " & ThisItem.BookingId & If(ThisItem.AllPassed, "", If(IsBlank(ThisItem.ResolvedAt), " · FAILED", " · failed, resolved")) & If(IsBlank(ThisItem.PhotoCount), "", " · Photos " & ThisItem.PhotoCount)', 8, 32, 600, 24, Size=12, Color='RGBA(96,94,92,1)')]))
parts.append(label('kAnsHead', 'If(IsBlank(kRecent.Selected), "Select a checklist to see the answers", "Answers")', 690, 60, 640, 30, FontWeight='FontWeight.Semibold'))
parts.append(label('kAnswers', 'If(IsBlank(kRecent.Selected), "", IfError(Concat(Table(ParseJSON(kRecent.Selected.Answers)), Text(ThisRecord.Value.q) & "  →  " & Text(ThisRecord.Value.a), Char(10)), kRecent.Selected.Answers))',
                   690, 95, 640, 150, VerticalAlign='VerticalAlign.Top'))
# A failed checklist stays open until staff log what was done (who, when, what): resolved by/at/note on AvenueCheckIns (CHK-05).
FAIL_OPEN = '!IsBlank(kRecent.Selected) && !kRecent.Selected.AllPassed && IsBlank(kRecent.Selected.ResolvedAt)'
parts.append(ctl('kFailNote', 'Classic/TextInput', {'Default': '""', 'HintText': '"Follow-up on this failed checklist (what was done)"', 'X': 690, 'Y': 250, 'Width': 640, 'Height': 46, 'Mode': 'TextMode.MultiLine', 'Visible': FAIL_OPEN}))
parts.append(button('kFailResolve', 'Log follow-up and resolve', 690, 302, 260, 34,
    'Patch(AvenueCheckIns, kRecent.Selected, {ResolvedAt: Now(), ResolvedBy: User().Email, ResolutionNote: kFailNote.Text}); Reset(kFailNote); Refresh(AvenueCheckIns)',
    DisplayMode='If(IsBlank(Trim(kFailNote.Text)), DisplayMode.Disabled, DisplayMode.Edit)', Visible=FAIL_OPEN))
parts.append(label('kFailDone', 'If(!IsBlank(kRecent.Selected) && !kRecent.Selected.AllPassed && !IsBlank(kRecent.Selected.ResolvedAt), "Resolved by " & kRecent.Selected.ResolvedBy & " on " & Text(kRecent.Selected.ResolvedAt, "d mmm, h:mm AM/PM") & ": " & kRecent.Selected.ResolutionNote, "")', 690, 250, 640, 80, Size=12, Color='RGBA(96,94,92,1)'))
parts.append(label('kMissHead', '"Missed entry checklist: member reminded, staff to follow up"', 690, 360, 640, 30, FontWeight='FontWeight.Semibold'))
# Reservations the "Avenue - Missed entry checklist" flow has flagged (MissedCheckInAt) that still have no entry checklist and no
# logged outreach. The inner Filter is fully delegable (keeps the row set small); IsBlank is applied locally. Logging outreach resolves the case so it never reopens (CHK-04).
parts.append(gallery('kMissed',
    MISSED_ITEMS,
    690, 395, 640, 230, 56, [
    child('kMissTitle', 'Coalesce(LookUp(AvenueMembers, MemberId = ThisItem.MemberId).BusinessName, "Member") & " · " & ThisItem.MemberId', 8, 4, 600, 26, FontWeight='FontWeight.Semibold'),
    child('kMissMeta', 'ThisItem.Space.Value & " · " & Text(ThisItem.StartUtc, "h:mm AM/PM") & "–" & Text(ThisItem.EndUtc, "h:mm AM/PM") & " · reminded " & Text(ThisItem.MissedCheckInAt, "h:mm AM/PM")', 8, 30, 600, 22, Size=12, Color='RGBA(96,94,92,1)')]))
parts.append(ctl('kOutreachNote', 'Classic/TextInput', {'Default': '""', 'HintText': '"What was done (call, message, resolved on site)"', 'X': 690, 'Y': 635, 'Width': 640, 'Height': 60, 'Mode': 'TextMode.MultiLine'}))
parts.append(button('kRefresh', 'Refresh', 690, 705, 160, 36, 'Refresh(AvenueCheckIns); Refresh(AvenueBookings); Refresh(AvenueMembers)'))
parts.append(label('kExitHead', '"Exit checklist overdue: member reminded, staff to follow up"', 20, 440, 640, 30, FontWeight='FontWeight.Semibold'))
parts.append(gallery('kExits', EXITS_ITEMS, 20, 475, 640, 160, 56, [
    child('kExitTitle', 'Coalesce(LookUp(AvenueMembers, MemberId = ThisItem.MemberId).BusinessName, "Member") & " · " & ThisItem.MemberId', 8, 4, 600, 26, FontWeight='FontWeight.Semibold'),
    child('kExitMeta', 'ThisItem.Space.Value & " · ended " & Text(ThisItem.EndUtc, "h:mm AM/PM") & " · reminded " & Text(ThisItem.ExitFlaggedAt, "h:mm AM/PM")', 8, 30, 600, 22, Size=12, Color='RGBA(96,94,92,1)')]))
parts.append(ctl('kExitNote', 'Classic/TextInput', {'Default': '""', 'HintText': '"What was done (call, extension agreed, resolved on site)"', 'X': 20, 'Y': 645, 'Width': 640, 'Height': 50, 'Mode': 'TextMode.MultiLine'}))
parts.append(button('kExitResolve', 'Log outreach and resolve', 20, 705, 260, 36,
    'Patch(AvenueBookings, kExits.Selected, {ExitOutreachAt: Now(), ExitOutreachBy: User().Email, ExitOutreachNote: kExitNote.Text}); Reset(kExitNote); Refresh(AvenueBookings)',
    DisplayMode='If(IsBlank(kExits.Selected) || IsBlank(Trim(kExitNote.Text)), DisplayMode.Disabled, DisplayMode.Edit)'))
parts.append(button('kResolve', 'Log outreach and resolve', 860, 705, 260, 36,
    'Patch(AvenueBookings, kMissed.Selected, {OutreachAt: Now(), OutreachBy: User().Email, OutreachNote: kOutreachNote.Text}); Reset(kOutreachNote); Refresh(AvenueBookings)',
    DisplayMode='If(IsBlank(kMissed.Selected) || IsBlank(Trim(kOutreachNote.Text)), DisplayMode.Disabled, DisplayMode.Edit)'))
write('checkins.pa.yaml', parts)
_DY = 0

# ---------- Notices (Screen6) ----------
# Drafts and withdrawn notices live in AvenueNoticeDrafts (staff only); only published notices sit in AvenueNotices, which members can read.
# Withdrawing copies the notice to AvenueNoticeDrafts (State = Withdrawn) and then removes it from AvenueNotices (SOP-08, fail closed).
Y0 = cy('Screen6')
DANGER = dict(Fill=SURFACE, Color=BAD, BorderColor=BAD, BorderThickness=1, HoverFill=BADTINT, HoverColor=BAD, HoverBorderColor=BAD, PressedFill=BADTINT)

parts = nav('n', 'Screen6', 'Notices')
# Editing: varNEdit holds the draft being edited (a row of AvenueNoticeDrafts). Editing a PUBLISHED notice = withdraw it (the Withdrawn copy is
# kept as the record) + open a new Draft copy here; Publish then creates a fresh notice. Members see it as a new notice (new id).
# Expiry [PROPOSED, Q-R1]: "Hide after N hours", default 24, empty = keep until withdrawn. Expired notices are hidden, never deleted.
# A draft stores ExpiresAt = save time + N h; publishing a draft keeps the same N h from the publish time (DateDiff from Modified).
NE = 'varNEdit'
CANPOST = CAN('PostNotices')
parts.append(panel('nPanelNew', 24, Y0, 640, 688))
parts.append(head('nNewHead', 'If(IsBlank(' + NE + '), "Write a notice", "Editing draft: " & ' + NE + '.Title)', 44, Y0 + 12, 560, 20))
parts.append(hint('nNewHelp', '"Publishing shows it to all members in the portal. Any e-mail only says there is a new notice (COM-02). Drafts stay private to staff."', 44, Y0 + 52, 600, 36))
parts.append(ctl('nNoticeTitle', 'Classic/TextInput', {'Default': 'If(IsBlank(' + NE + '), "", ' + NE + '.Title)', 'HintText': '"Title"', 'X': 44, 'Y': Y0 + 96, 'Width': 600, 'Height': 40, 'Size': 14}))
parts.append(ctl('nBody', 'Classic/TextInput', {'Default': 'If(IsBlank(' + NE + '), "", ' + NE + '.Body)', 'HintText': '"Notice text"', 'Mode': 'TextMode.MultiLine', 'X': 44, 'Y': Y0 + 144, 'Width': 600, 'Height': 200}))
parts.append(label('nCatLbl', '"Category"', 44, Y0 + 360, 120, 24, Size=12, FontWeight='FontWeight.Bold', Color=SUBTLE))
parts.append(ctl('nCategory', 'Classic/DropDown', {'Items': '["General", "Maintenance", "Schedule", "Urgent"]', 'Default': 'If(IsBlank(' + NE + '), "General", Coalesce(' + NE + '.Category.Value, "General"))', 'X': 44, 'Y': Y0 + 386, 'Width': 190, 'Height': 36}))
parts.append(label('nPinLbl', '"Pin to top"', 260, Y0 + 360, 120, 24, Size=12, FontWeight='FontWeight.Bold', Color=SUBTLE))
parts.append(ctl('nPinned', 'Classic/Toggle', {'Default': 'If(IsBlank(' + NE + '), false, Coalesce(' + NE + '.Pinned, false))', 'X': 260, 'Y': Y0 + 388, 'Width': 90, 'Height': 30}))
parts.append(label('nExpLbl', '"Hide after (hours)"', 380, Y0 + 360, 200, 24, Size=12, FontWeight='FontWeight.Bold', Color=SUBTLE))
N_LEFT = 'DateDiff(' + NE + '.Modified, ' + NE + '.ExpiresAt, TimeUnit.Hours)'
parts.append(ctl('nExpHours', 'Classic/TextInput', {'Default': 'If(IsBlank(' + NE + '), "24", If(IsBlank(' + NE + '.ExpiresAt), "", Text(Max(1, ' + N_LEFT + '))))', 'HintText': '"Empty = keep"', 'Format': 'TextFormat.Number',
                                                    'X': 380, 'Y': Y0 + 386, 'Width': 120, 'Height': 36}))
parts.append(hint('nExpHelp', '"24 h by default [PROPOSED, Q-R1]; empty keeps it until withdrawn. Expired notices are hidden, not deleted."', 508, Y0 + 382, 140, 48, Size=9))
N_OK = '!IsBlank(Trim(nNoticeTitle.Text)) && !IsBlank(Trim(nBody.Text)) && (IsBlank(Trim(nExpHours.Text)) || (IsNumeric(nExpHours.Text) && Value(nExpHours.Text) > 0))'
N_EXP = 'If(IsBlank(Trim(nExpHours.Text)), Blank(), DateAdd(Now(), Value(nExpHours.Text), TimeUnit.Hours))'
N_EXTRA = 'Category: {Value: nCategory.Selected.Value}, Pinned: nPinned.Value, ExpiresAt: ' + N_EXP
N_RESET = 'Reset(nNoticeTitle); Reset(nBody); Reset(nCategory); Reset(nPinned); Reset(nExpHours)'
N_DRAFT_ROW = 'LookUp(AvenueNoticeDrafts, ID = ' + NE + '.ID)'
N_WARN = 'Notify("Enter a title and the notice text; hide-after must be empty or a number of hours above 0.", NotificationType.Warning)'
parts.append(button('nPublish', 'Publish', 44, Y0 + 452, 200, 44,
    'If(!(' + N_OK + '), ' + N_WARN + ', IfError(Patch(AvenueNotices, Defaults(AvenueNotices), {Title: Left(Trim(nNoticeTitle.Text), 255), Body: nBody.Text, FacilityId: ' + FAC + ', PublishedAt: Now(), Active: true, ' + N_EXTRA + '}); '
    'If(!IsBlank(' + NE + '), Remove(AvenueNoticeDrafts, ' + N_DRAFT_ROW + ')); Set(' + NE + ', Blank()); ' + N_RESET + '; Notify("Notice published.", NotificationType.Success), Notify("Could not publish the notice.", NotificationType.Error)))', Visible=CANPOST))
parts.append(button2('nDraft', 'Save as draft', 256, Y0 + 452, 200, 44,
    'If(!(' + N_OK + '), ' + N_WARN + ', IfError(Patch(AvenueNoticeDrafts, If(IsBlank(' + NE + '), Defaults(AvenueNoticeDrafts), ' + N_DRAFT_ROW + '), {Title: Left(Trim(nNoticeTitle.Text), 255), Body: nBody.Text, FacilityId: ' + FAC + ', State: {Value: "Draft"}, ' + N_EXTRA + '}); '
    'Set(' + NE + ', Blank()); ' + N_RESET + '; Notify("Draft saved. Members cannot see it.", NotificationType.Success), Notify("Could not save the draft.", NotificationType.Error)))', Visible=CANPOST))
parts.append(button2('nEditCancel', 'Stop editing', 468, Y0 + 452, 176, 44, 'Set(' + NE + ', Blank()); ' + N_RESET, Visible='!IsBlank(' + NE + ')'))
parts.append(hint('nEditHelp', '"Stop editing keeps the draft as it was last saved."', 44, Y0 + 504, 600, 24, Visible='!IsBlank(' + NE + ')'))
parts.append(panel('nPanelList', 680, Y0, 662, 336))
parts.append(head('nListHead', '"Published (members can read these)"', 700, Y0 + 12, 620, 16))
N_WITHDRAW_COPY = 'Patch(AvenueNoticeDrafts, Defaults(AvenueNoticeDrafts), {Title: ThisItem.Title, Body: ThisItem.Body, FacilityId: ThisItem.FacilityId, State: {Value: "Withdrawn"}, Category: ThisItem.Category, Pinned: ThisItem.Pinned, ExpiresAt: ThisItem.ExpiresAt, PublishedAt: ThisItem.PublishedAt, WithdrawnAt: Now(), WithdrawnBy: User().Email})'
parts.append(gallery('nList', 'SortByColumns(Filter(AvenueNotices, Active = true), "Pinned", SortOrder.Descending, "PublishedAt", SortOrder.Descending)', 688, Y0 + 52, 646, 276, 76, [
    child('nItemTitle', 'ThisItem.Title', 8, 6, 400, 28, FontWeight='FontWeight.Bold', Size=13),
    child('nItemMeta', 'If(ThisItem.Pinned = true, "PINNED · ", "") & Coalesce(ThisItem.Category.Value, "General") & " · " & Text(ThisItem.PublishedAt, "d mmm yyyy, h:mm AM/PM") & If(IsBlank(ThisItem.ExpiresAt), "", If(ThisItem.ExpiresAt < Now(), " · EXPIRED (hidden from members)", " · hides " & Text(ThisItem.ExpiresAt, "d mmm, h:mm AM/PM")))', 8, 36, 400, 34, Size=10, Color=SUBTLE),
    ('nEdit', 'Classic/Button', {'Text': '"Edit"', 'X': 420, 'Y': 20, 'Width': 80, 'Height': 34, 'Size': 12, 'FontWeight': SEMI, **_RAD, 'Fill': SURFACE, 'Color': OLIVE, 'BorderColor': OLIVE, 'BorderThickness': 1, 'Visible': CANPOST,
        'OnSelect': 'IfError(' + N_WITHDRAW_COPY + '; Set(' + NE + ', Patch(AvenueNoticeDrafts, Defaults(AvenueNoticeDrafts), {Title: ThisItem.Title, Body: ThisItem.Body, FacilityId: ThisItem.FacilityId, State: {Value: "Draft"}, Category: ThisItem.Category, Pinned: ThisItem.Pinned, ExpiresAt: ThisItem.ExpiresAt})); Remove(AvenueNotices, ThisItem); '
                    'Notify("Withdrawn for editing (members no longer see it). Change it on the left and press Publish.", NotificationType.Information), Notify("Could not open the notice for editing.", NotificationType.Error))'}),
    ('nWithdraw', 'Classic/Button', dict({'Text': '"Withdraw"', 'X': 508, 'Y': 20, 'Width': 120, 'Height': 34, 'Size': 12, 'FontWeight': SEMI, **_RAD, 'Visible': CANPOST,
        'OnSelect': 'IfError(' + N_WITHDRAW_COPY + '; Remove(AvenueNotices, ThisItem); Notify("Notice withdrawn. Members can no longer read it.", NotificationType.Information), Notify("Could not withdraw the notice.", NotificationType.Error))'}, **DANGER))]))
parts.append(panel('nPanelDrafts', 680, Y0 + 352, 662, 336))
parts.append(head('nDraftHead', '"Drafts and withdrawn (staff only)"', 700, Y0 + 364, 620, 16))
N_KEEP = 'DateDiff(ThisItem.Modified, ThisItem.ExpiresAt, TimeUnit.Minutes)'
parts.append(gallery('nDrafts', 'SortByColumns(AvenueNoticeDrafts, "Created", SortOrder.Descending)', 688, Y0 + 404, 646, 276, 76, [
    child('nDrTitle', 'ThisItem.Title', 8, 6, 350, 28, FontWeight='FontWeight.Bold', Size=13),
    child('nDrMeta', 'Coalesce(ThisItem.Category.Value, "General") & If(ThisItem.Pinned = true, " · pinned", "") & " · " & ThisItem.State.Value & If(ThisItem.State.Value = "Withdrawn", " · by " & ThisItem.WithdrawnBy & " " & Text(ThisItem.WithdrawnAt, "d mmm, h:mm AM/PM"), " · saved " & Text(ThisItem.Modified, "d mmm, h:mm AM/PM"))', 8, 36, 350, 34, Size=10, Color=SUBTLE),
    ('nDrEdit', 'Classic/Button', {'Text': '"Edit"', 'X': 368, 'Y': 20, 'Width': 72, 'Height': 34, 'Size': 12, 'FontWeight': SEMI, **_RAD, 'Fill': SURFACE, 'Color': OLIVE, 'BorderColor': OLIVE, 'BorderThickness': 1,
        'Visible': 'ThisItem.State.Value = "Draft" && ' + CANPOST, 'OnSelect': 'Set(' + NE + ', ThisItem)'}),
    ('nDrPublish', 'Classic/Button', {'Text': '"Publish"', 'X': 448, 'Y': 20, 'Width': 90, 'Height': 34, 'Size': 12, 'FontWeight': SEMI, 'Fill': CITRUS, 'Color': SURFACE, 'HoverFill': CITRUS_DK, 'BorderThickness': 0, **_RAD, 'Visible': CANPOST,
        'OnSelect': 'If(!IsBlank(ThisItem.ExpiresAt) && ' + N_KEEP + ' <= 0, Notify("Its hide-after time had already passed when it was saved. Edit it and set new hours.", NotificationType.Warning), IfError(Patch(AvenueNotices, Defaults(AvenueNotices), {Title: ThisItem.Title, Body: ThisItem.Body, FacilityId: ThisItem.FacilityId, Category: ThisItem.Category, Pinned: ThisItem.Pinned, '
                    'ExpiresAt: If(IsBlank(ThisItem.ExpiresAt), Blank(), DateAdd(Now(), ' + N_KEEP + ', TimeUnit.Minutes)), PublishedAt: Now(), Active: true}); Remove(AvenueNoticeDrafts, ThisItem); Notify("Notice published.", NotificationType.Success), Notify("Could not publish the notice.", NotificationType.Error)))'}),
    ('nDrDelete', 'Classic/Button', dict({'Text': '"Delete"', 'X': 546, 'Y': 20, 'Width': 80, 'Height': 34, 'Size': 12, 'FontWeight': SEMI, **_RAD, 'Visible': CANPOST,
        'OnSelect': 'If(ThisItem.State.Value = "Draft", IfError(Remove(AvenueNoticeDrafts, ThisItem); Notify("Draft deleted.", NotificationType.Information), Notify("Could not delete the draft.", NotificationType.Error)), Notify("Withdrawn notices are kept as a record.", NotificationType.Warning))'}, **DANGER))]))

# ---------- Send E-mail (Notices, below the notices; developer approved 8 Dec 2026; client OK pending against COM-02) ----------
# Staff write a heading and plain text; saving State = Send starts "Avenue - Staff message e-mail" (flows/expressions.md), which sends it in the
# e-mail template and writes State / RecipientCount / SentAt / Outcome back. The app writes only AvenueStaffMessages (staff-only list).
# Built with the v2 builders and passed as conv_write's `post`, so the generated names of later screens do not move.
SMV, SMA, SMB = 'varSmEdit', 'varSmAsk', 'varSmBusy'
SM_AUD = 'smAudience.Selected.Value'
SM_ACT = f'Filter(AvenueMembers, FacilityId = {FAC}, Status.Value = "Active")'
SM_N = (f'Switch({SM_AUD}, "One member business", CountRows(Filter({SM_ACT}, BusinessName = smBiz.Selected.Value)), '
        f'"One member", If(IsBlank(smMember.Selected.MemberId), 0, 1), CountRows({SM_ACT}))')
SM_WHY = (f'If(IsBlank(Trim(smHead.Text)), "Enter a heading.", Len(smHead.Text) > 120, "The heading is longer than 120 characters.", '
          f'IsBlank(Trim(smMsg.Text)), "Enter the message.", Len(smMsg.Text) > 4000, "The message is longer than 4000 characters.", '
          f'{SM_N} = 0, "No active member matches this audience.", "")')
SM_ROW = f'If(IsBlank({SMV}), Defaults(AvenueStaffMessages), LookUp(AvenueStaffMessages, ID = {SMV}.ID))'
SM_REC = (f'Title: Left(Trim(smHead.Text), 120), Heading: Left(Trim(smHead.Text), 120), Message: Left(smMsg.Text, 4000), FacilityId: {FAC}, Audience: {{Value: {SM_AUD}}}, '
          f'TargetBusiness: If({SM_AUD} = "One member business", smBiz.Selected.Value, ""), TargetMemberId: If({SM_AUD} = "One member", smMember.Selected.MemberId, "")')
SM_RESET = f'Set({SMV}, Blank()); Set({SMA}, false); Reset(smAudience); Reset(smBiz); Reset(smMember); Reset(smHead); Reset(smMsg)'
SM_SAVE = (f'If(IsBlank(Trim(smHead.Text)) || IsBlank(Trim(smMsg.Text)), Notify("Enter a heading and the message.", NotificationType.Warning), '
           f'Set({SMB}, true); IfError(Patch(AvenueStaffMessages, {SM_ROW}, {{{SM_REC}, State: {{Value: "Draft"}}}}); {SM_RESET}; '
           f'Notify("Draft saved. Members cannot see it.", NotificationType.Success), Notify("Could not save the draft.", NotificationType.Error)); Set({SMB}, false))')
SM_SEND = (f'Set({SMB}, true); IfError(Patch(AvenueStaffMessages, {SM_ROW}, {{{SM_REC}, State: {{Value: "Send"}}}}); {SM_RESET}; '
           f'Notify("Sending. The result shows under Recent E-mails.", NotificationType.Success), Notify("Could not send the e-mail.", NotificationType.Error)); Set({SMB}, false)')
SM_EDIT = f'If(IsBlank({SMV}), "{{x}}", {SMV}.{{f}})'
SM_DM = f'If({SMB}, DisplayMode.Disabled, DisplayMode.Edit)'
SM_MLBL = 'Coalesce(BusinessName, MemberId) & " (" & MemberId & ")"'
sm_tw = 'Parent.TemplateWidth'
SM_STATE_COL = f'Switch(ThisItem.State.Value, "Sent", {OK2}, "Failed", {BAD}, {WAIT})'
sm_rows = [
    gtxt('smRowHead', 'ThisItem.Heading', 0, 8, f'{sm_tw} - 112', bold=True),
    gtxt('smRowState', 'ThisItem.State.Value', f'{sm_tw} - 104', 8, 104, pt=PT['small'], bold=True, color=SM_STATE_COL, align='Right'),
    gtxt('smRowMeta', 'Coalesce(ThisItem.Audience.Value, "") & If(IsBlank(ThisItem.SentAt), ", saved " & Text(ThisItem.Modified, "d mmm, h:mm AM/PM"), ", sent " & Text(ThisItem.SentAt, "d mmm, h:mm AM/PM"))',
         0, 32, f'{sm_tw} - 112', pt=PT['small'], color=SUBTLE),
    gtxt('smRowOut', 'Coalesce(ThisItem.Outcome, If(ThisItem.State.Value = "Draft", "Draft: tap to edit", ""))', 0, 52, f'{sm_tw} - 112', pt=PT['small'], color=SUBTLE),
    El('smRowDel', 'Classic/Button', {**dict(DANGER), 'Text': '"Delete"', 'X': f'{sm_tw} - 88', 'Y': 36, 'Width': 88, 'Height': 32, 'Size': PT['small'], 'Font': V2_FONT, 'FontWeight': SEMI,
        'RadiusTopLeft': 16, 'RadiusTopRight': 16, 'RadiusBottomLeft': 16, 'RadiusBottomRight': 16, 'Visible': f'ThisItem.State.Value = "Draft" && {CANPOST}',
        'OnSelect': f'IfError(Remove(AvenueStaffMessages, ThisItem); If({SMV}.ID = ThisItem.ID, {SM_RESET}); Notify("Draft deleted.", NotificationType.Information), Notify("Could not delete the draft.", NotificationType.Error))'})]
# Send stays disabled (smWhy says why) until heading, message and audience are complete; every write button is disabled while a write runs.
SM_SEND_DM = f'If({SMB} || !IsBlank({SM_WHY}), DisplayMode.Disabled, DisplayMode.Edit)'
sm_draft = pbtn('smDraft', f'If({SMB}, "Saving", "Save Draft")', SM_SAVE, kind='out', label='Save Draft', vis=CANPOST)
sm_send = pbtn('smSend', 'Send', f'Set({SMA}, true)', vis=CANPOST)
sm_yes = pbtn('smAskYes', f'If({SMB}, "Sending", "Yes, Send")', SM_SEND, kind='bad', label='Yes, Send')
sm_draft.props['DisplayMode'] = SM_DM
sm_send.props['DisplayMode'] = sm_yes.props['DisplayMode'] = SM_SEND_DM
sm_section = flat('smSec', [
    rule('smLine'),
    txt('smTitle', '"Send E-mail"', pt=PT['title'], bold=True),
    txt('smHelp', '"Members get it in the Avenue e-mail template. Drafts stay private to staff. Sending needs the Member e-mails switch on."', pt=PT['small'], color=SUBTLE),
    rowcol('smWho', [
        box('smAudW', [txt('smAudL', '"Send to"', pt=PT['small'], bold=True),
                       pick('smAudience', 'Classic/DropDown', {'Items': '["All active members", "One member business", "One member"]', 'AccessibleLabel': '"Send to"',
                            'Default': SM_EDIT.format(x='All active members', f='Audience.Value'), 'OnChange': f'Set({SMA}, false)', 'DisplayMode': SM_DM}, h=HH)], d='v', gap=4, fp=1, minw=200),
        box('smBizW', [txt('smBizL', '"Business"', pt=PT['small'], bold=True),
                       pick('smBiz', 'Classic/DropDown', {'Items': f'Sort(Distinct(Filter({SM_ACT}, !IsBlank(BusinessName)), BusinessName), Value)', 'AccessibleLabel': '"Business"',
                            'Default': SM_EDIT.format(x='', f='TargetBusiness'), 'OnChange': f'Set({SMA}, false)', 'DisplayMode': SM_DM}, h=HH)],
            d='v', gap=4, fp=1, minw=200, vis=f'{SM_AUD} = "One member business"'),
        box('smMemW', [txt('smMemL', '"Member"', pt=PT['small'], bold=True),
                       pick('smMember', 'Classic/DropDown', {'Items': f'ForAll(SortByColumns(AddColumns({SM_ACT}, Lbl, {SM_MLBL}), "Lbl"), {{Value: Lbl, MemberId: MemberId}})', 'AccessibleLabel': '"Member"',
                            'Default': f'If(IsBlank({SMV}), "", With({{m: LookUp(AvenueMembers, MemberId = {SMV}.TargetMemberId)}}, Coalesce(m.BusinessName, {SMV}.TargetMemberId) & " (" & {SMV}.TargetMemberId & ")"))',
                            'OnChange': f'Set({SMA}, false)', 'DisplayMode': SM_DM}, h=HH)],
            d='v', gap=4, fp=1, minw=200, vis=f'{SM_AUD} = "One member"'),
        txt('smNoMem', '"No active members yet."', pt=PT['small'], color=SUBTLE, fp=1, vis=f'CountRows({SM_ACT}) = 0')], min_w=640, items_row='Start'),
    box('smHeadW', [txt('smHeadL', '"Heading"', pt=PT['small'], bold=True),
                    field('smHead', '"Heading (up to 120 characters)"', default=SM_EDIT.format(x='', f='Heading'), h=HH, MaxLength=120, DisplayMode=SM_DM, OnChange=f'Set({SMA}, false)')], d='v', gap=4),
    box('smMsgW', [txt('smMsgL', '"Message"', pt=PT['small'], bold=True),
                   field('smMsg', '"Message (plain text)"', default=SM_EDIT.format(x='', f='Message'), h=160, Mode='TextMode.MultiLine', MaxLength=4000, DisplayMode=SM_DM, OnChange=f'Set({SMA}, false)'),
                   txt('smCount', 'Len(smMsg.Text) & " of 4000 characters"', pt=PT['small'], color=f'If(Len(smMsg.Text) > 4000, {BAD}, {SUBTLE})', align='Right')], d='v', gap=4),
    txt('smWarn', '"Do not include payment, compliance or health details. Members read the details in Avenue."', pt=PT['small'], bold=True, color=WAIT),
    box('smPrev', [txt('smPrevL', '"Preview"', pt=PT['small'], bold=True, color=SUBTLE),
                   txt('smPrevH', 'If(IsBlank(Trim(smHead.Text)), "Heading", smHead.Text)', pt=PT['title'], bold=True, color=f'If(IsBlank(Trim(smHead.Text)), {SUBTLE}, {INK})'),
                   txt('smPrevM', 'If(IsBlank(Trim(smMsg.Text)), "The message appears here.", smMsg.Text)', color=f'If(IsBlank(Trim(smMsg.Text)), {SUBTLE}, {TEXT})')],
        d='v', gap=8, pad=16, fill=SURFACE, r=12, border=True),
    txt('smCountN', f'"Recipients: " & {SM_N}', bold=True),
    txt('smWhy', SM_WHY, pt=PT['small'], color=WAIT, vis=f'!IsBlank({SM_WHY})'),
    box('smBtns', [
        sm_draft, sm_send,
        pbtn('smStop', 'Stop Editing', SM_RESET, kind='out', vis=f'!IsBlank({SMV})')], d='h', gap=12, h=f'If({PHONE}, 44, 36)'),
    box('smAskBox', [txt('smAskT', f'"Send to " & {SM_N} & If({SM_N} = 1, " recipient?", " recipients?")', bold=True, color=WAIT),
                     txt('smAskH', '"It cannot be recalled once sent."', pt=PT['small'], color=WAIT),
                     box('smAskB', [pbtn('smAskNo', 'Cancel', f'Set({SMA}, false)', kind='out'),
                                    sm_yes], d='h', gap=8, h=f'If({PHONE}, 44, 36)')],
        d='v', gap=8, pad=16, fill=WAITTINT, r=12, vis=f'{SMA} && {CANPOST}'),
    txt('smListT', '"Recent E-mails"', pt=PT['h3'], bold=True),
    gal('smList', f'FirstN(SortByColumns(Filter(AvenueStaffMessages, FacilityId = {FAC}), "Created", SortOrder.Descending), 10)', 76, sm_rows,
        onselect=f'If(ThisItem.State.Value = "Draft", Set({SMV}, ThisItem); Set({SMA}, false), Notify("Sent and failed e-mails are kept as a record.", NotificationType.Information))'),
    txt('smListEmpty', '"No staff e-mails yet."', pt=PT['small'], color=SUBTLE, vis='CountRows(smList.AllItems) = 0')], d='v', gap=16)
_CONV['notices.pa.yaml'] = {'post': [sm_section]}
write('notices.pa.yaml', parts)

# ---------- Checklist setup (Screen7): rebuilt as a full editor in gen_crud.py (8 Dec 2026) ----------
_DY = 0

def RD_N(m): return 'CountRows(Filter(' + req_types(m + '.PlanId') + ' As q, !IsBlank(' + doc_on_file(m + '.MemberId', 'q.DocType.Value') + ')))'   # required types on file
def RD_T(m): return 'CountRows(' + req_types(m + '.PlanId') + ')'                                                                    # required types for this member
RD_ITEM, RD_SEL = RD_N('ThisItem'), RD_N('mList.Selected')
def DEACT(sel, reason):
    """Deactivate a member (never delete): Status Inactive with reason, cancel future reservations, ask the host to end the Stripe subscription.
    Shared by Members (Screen8, frozen output) and Member admin (Screen23)."""
    return ('With({m: ' + sel + '}, IfError(Patch(AvenueMembers, m, {Status: {Value: "Inactive"}, ChangeReason: Trim(' + reason + '.Text) & " (" & User().Email & ", " & Text(Now(), "d mmm yyyy h:mm AM/PM") & ")"}); Reset(' + reason + '); ForAll(Filter(Filter(AvenueBookings, MemberId = m.MemberId, StartUtc > Now()) As b0, Lower(b0.MemberId) = Lower(m.MemberId) && (b0.Status.Value = "Approved" || b0.Status.Value = "Pending")) As b, Patch(AvenueBookings, b, {Status: {Value: "Cancelled"}, OverlapNote: "Cancelled because the membership was deactivated."})); If(!IsBlank(m.SubscriptionId), Patch(AvenueHostRequests, Defaults(AvenueHostRequests), {Title: "CancelSubscription", FacilityId: ' + FAC + ', RequestId: "cancel-" & Text(GUID()), Kind: {Value: "CancelSubscription"}, Payload: "{""memberEmail"":""" & m.MemberId & """}"})); Notify("Member deactivated; future reservations cancelled and hours returned. Their Stripe subscription ends at the end of the paid period.", NotificationType.Success), Notify("Could not deactivate the member.", NotificationType.Error)))')
# ---------- Members (Screen8) ----------

parts = nav('m', 'Screen8', 'Members')
_DY = cy('Screen8') - 60
parts.append(label('mListHead', '"Members"', 20, 60, 640, 30, FontWeight='FontWeight.Semibold'))
parts.append(gallery('mList', 'SortByColumns(Filter(AvenueMembers, FacilityId = ' + FAC + '), "BusinessName", SortOrder.Ascending)', 20, 95, 640, 650, 60, [
    child('mItemTitle', 'Coalesce(ThisItem.BusinessName, "(no business name)") & " · " & ThisItem.MemberId', 8, 4, 600, 26, FontWeight='FontWeight.Semibold'),
    child('mItemMeta', 'ThisItem.Status.Value & " · plan " & Coalesce(ThisItem.PlanId, "not set") & If(IsBlank(ThisItem.CollectionDay), "", " · day " & ThisItem.CollectionDay) & " · documents " & '+RD_ITEM+' & " of " & ' + RD_T('ThisItem') + ' & If(IsBlank(ThisItem.PaymentStatus.Value), "", " · payment " & Switch(ThisItem.PaymentStatus.Value, "PastDue", "OVERDUE", "Unpaid", "UNPAID", "OwnerOverride", "owner override", ThisItem.PaymentStatus.Value))', 8, 32, 600, 22, Size=12,
          Color='If(ThisItem.Status.Value = "Inactive" || ThisItem.PaymentStatus.Value = "PastDue" || ThisItem.PaymentStatus.Value = "Unpaid", RGBA(164,38,44,1), RGBA(96,94,92,1))')]))
parts.append(label('mSel', 'If(IsBlank(mList.Selected), "Select a member", mList.Selected.BusinessName & " · " & mList.Selected.Status.Value)', 690, 60, 640, 30, FontWeight='FontWeight.Semibold'))
parts.append(ctl('mStatus', 'Classic/DropDown', {'Items': 'If(!IsBlank(mList.Selected) && mList.Selected.Status.Value = "Inactive", ["Inactive", "Invited", "Paid", "Onboarding", "Active"], ["Invited", "Paid", "Onboarding", "Active"])', 'Default': 'If(IsBlank(mList.Selected), "Active", mList.Selected.Status.Value)', 'X': 690, 'Y': 95, 'Width': 200, 'Height': 36}))
parts.append(ctl('mPlanEdit', 'Classic/TextInput', {'Default': 'If(IsBlank(mList.Selected), "", mList.Selected.PlanId)', 'HintText': '"Plan id"', 'X': 900, 'Y': 95, 'Width': 150, 'Height': 36}))
parts.append(ctl('mDayEdit', 'Classic/TextInput', {'Default': 'If(IsBlank(mList.Selected) || IsBlank(mList.Selected.CollectionDay), "", Text(mList.Selected.CollectionDay))', 'HintText': '"Day 1-15"', 'Format': 'TextFormat.Number', 'X': 1060, 'Y': 95, 'Width': 90, 'Height': 36}))
parts.append(ctl('mReason', 'Classic/TextInput', {'Default': '""', 'HintText': '"Reason (needed to deactivate or reactivate)"', 'X': 1060, 'Y': 140, 'Width': 270, 'Height': 36}))
REACT = '!IsBlank(mList.Selected) && mList.Selected.Status.Value = "Inactive" && mStatus.Selected.Value <> "Inactive"'
parts.append(button('mSave', 'Save', 1160, 95, 100, 36,
    'If(!IsBlank(mDayEdit.Text) && !(Value(mDayEdit.Text) >= 1 && Value(mDayEdit.Text) <= 15 && Value(mDayEdit.Text) = RoundDown(Value(mDayEdit.Text), 0)), Notify("Collection day must be a whole number from 1 to 15.", NotificationType.Warning), IfError(Patch(AvenueMembers, mList.Selected, {Status: {Value: mStatus.Selected.Value}, PlanId: Trim(mPlanEdit.Text), CollectionDay: If(IsBlank(mDayEdit.Text), Blank(), Value(mDayEdit.Text)), ChangeReason: If(IsBlank(Trim(mReason.Text)), mList.Selected.ChangeReason, Trim(mReason.Text) & " (" & User().Email & ", " & Text(Now(), "d mmm yyyy h:mm AM/PM") & ")")}); Reset(mReason); Notify("Member saved. Their membership card updates within a minute.", NotificationType.Success), Notify("Could not save the member.", NotificationType.Error)))',
    DisplayMode='If(IsBlank(mList.Selected) || (' + REACT + ' && IsBlank(Trim(mReason.Text))), DisplayMode.Disabled, DisplayMode.Edit)'))
parts.append(button('mDeactivate', 'Deactivate and cancel reservations', 690, 140, 360, 36,
    DEACT('mList.Selected', 'mReason'),
    DisplayMode='If(IsBlank(mList.Selected) || mList.Selected.Status.Value = "Inactive" || IsBlank(Trim(mReason.Text)), DisplayMode.Disabled, DisplayMode.Edit)', Fill='RGBA(164,38,44,1)'))
parts.append(label('mDeactHelp', 'If(IsBlank(mList.Selected), "", "Onboarding: " & ' + RD_SEL + ' & " of " & ' + RD_T('mList.Selected') + ' & " required documents on file. ") & "Removing their sign-in to the site is a SharePoint admin step (guest access); this keeps all history."', 690, 178, 640, 38, Size=11, Color='RGBA(96,94,92,1)'))
parts.append(label('mUpHead', '"Upcoming reservations"', 690, 220, 360, 30, FontWeight='FontWeight.Semibold'))
# Owner-only override of the overdue reservation block (BKG-14). ponytail: a UI gate only (owner logins from the client sheet); SharePoint
# still lets staff edit AvenueMembers (logged in docs/CLIENT_REVIEW_DEFAULTS.md, Q-15). Move to an owner-write list if staff must be stopped.
parts.append(button('mOverride', 'Allow reservations (override)', 1060, 216, 270, 34,
    'IfError(Patch(AvenueMembers, mList.Selected, {PaymentStatus: {Value: "OwnerOverride"}, ChangeReason: "Overdue reservation block lifted by " & User().Email & ", " & Text(Now(), "d mmm yyyy h:mm AM/PM")}); Notify("Override saved: new reservations are allowed until the next payment status change.", NotificationType.Success), Notify("Could not save the override.", NotificationType.Error))',
    Visible='!IsBlank(mList.Selected) && (mList.Selected.PaymentStatus.Value = "PastDue" || mList.Selected.PaymentStatus.Value = "Unpaid") && Lower(User().Email) in ' + OWNER_EMAILS))
parts.append(gallery('mUpcoming', 'If(IsBlank(mList.Selected), Blank(), SortByColumns(Filter(AvenueBookings, MemberId = mList.Selected.MemberId, StartUtc > Now()), "StartUtc", SortOrder.Ascending))', 690, 254, 640, 196, 40, [
    child('mUpItem', 'ThisItem.Space.Value & " · " & Text(ThisItem.StartUtc, "ddd d mmm, h:mm AM/PM") & " · " & ThisItem.Status.Value', 8, 6, 600, 28)]))
parts.append(label('mAddHead', '"Add a member"', 690, 465, 640, 30, FontWeight='FontWeight.Semibold'))
parts.append(label('mAddHelp', '"Normally members join by paying first (Stripe, not set up yet). Use this for members who already pay outside Avenue. Site access is granted separately by a SharePoint admin."', 690, 495, 640, 40, Size=11, Color='RGBA(96,94,92,1)'))
parts.append(ctl('mBiz', 'Classic/TextInput', {'Default': '""', 'HintText': '"Business name"', 'X': 690, 'Y': 540, 'Width': 640, 'Height': 36}))
parts.append(ctl('mEmail', 'Classic/TextInput', {'Default': '""', 'HintText': '"Member sign-in e-mail"', 'X': 690, 'Y': 585, 'Width': 420, 'Height': 36}))
parts.append(ctl('mPlan', 'Classic/TextInput', {'Default': '""', 'HintText': '"Plan id (optional)"', 'X': 1120, 'Y': 585, 'Width': 120, 'Height': 36}))
parts.append(ctl('mDay', 'Classic/TextInput', {'Default': '""', 'HintText': '"Day 1-15"', 'Format': 'TextFormat.Number', 'X': 1250, 'Y': 585, 'Width': 80, 'Height': 36}))
parts.append(button('mAdd', 'Add member', 690, 635, 200, 40,
    'If(IsBlank(Trim(mBiz.Text)) || !IsMatch(Trim(mEmail.Text), Match.Email), Notify("Enter a business name and a valid e-mail.", NotificationType.Warning), !IsBlank(mDay.Text) && !(Value(mDay.Text) >= 1 && Value(mDay.Text) <= 15 && Value(mDay.Text) = RoundDown(Value(mDay.Text), 0)), Notify("Collection day must be a whole number from 1 to 15.", NotificationType.Warning), IfError(Patch(AvenueMembers, Defaults(AvenueMembers), {Title: Left(Trim(mBiz.Text), 255), FacilityId: ' + FAC + ', MemberId: Lower(Trim(mEmail.Text)), BusinessName: Trim(mBiz.Text), PlanId: Trim(mPlan.Text), CollectionDay: If(IsBlank(mDay.Text), Blank(), Value(mDay.Text)), Status: {Value: "Active"}}); Reset(mBiz); Reset(mEmail); Reset(mPlan); Reset(mDay); Notify("Member added.", NotificationType.Success), Notify("Could not add the member. The e-mail may already be registered.", NotificationType.Error)))'))
write('members.pa.yaml', parts)
_DY = 0

# ---------- Reserve for a member (Screen9), UI v2 (2 Dec 2026): form card, then availability and checks with the Reserve action at the end ----------
_DY, _VIS = 0, None
# Typed times are HH:MM on the picked day under TIME_RULE, converted by e_at(); a start before Now() is refused (B_CHECK).
B_START = e_at('bDate.SelectedDate', 'bStart.Text')
B_END = e_at('bDate.SelectedDate', 'bEnd.Text')
TIME_OK = 'IsMatch(bStart.Text, "([01][0-9]|2[0-3]):[0-5][0-9]") && IsMatch(bEnd.Text, "([01][0-9]|2[0-3]):[0-5][0-9]")'
# Same availability rule as Requests (conflicts() above): an approved reservation holding the same unit at an overlapping time blocks the reservation.
B_IDS = 'Split(Concat(bEquip.SelectedItems, EquipmentId, ";"), ";")'
B_CONF = 'With({s: ' + B_START + ', e: ' + B_END + '}, ' + conflicts('s', 'e', B_IDS) + ')'
B_NCONF = 'If(' + TIME_OK + ' && bSpace.Selected.Value = "Kitchen" && CountRows(bEquip.SelectedItems) > 0, CountRows(' + B_CONF + '), 0)'
B_CHECK = ('If(IsBlank(bMember.Selected), "Choose a member.", !(' + TIME_OK + '), "Enter times as HH:MM.", ' + B_END + ' <= ' + B_START + ', "The end must be after the start.", '
           + B_START + ' < Now(), "The start is in the past.", bSpace.Selected.Value = "Kitchen" && CountRows(bEquip.SelectedItems) = 0, "Choose the equipment.", '
           + 'bSpace.Selected.Value = "Dining" && !(Value(bPeople.Text) > 0), "Enter the number of people.", '
           + 'With({n: ' + B_NCONF + '}, If(n > 0, "Not available: " & ' + conflict_msg(B_CONF, B_IDS) + ' & If(n > 1, " (and " & (n - 1) & " more)", "") & ". Choose another time or unit.", '
           + 'If(CountRows(Filter(Filter(AvenueMemberDocuments, MemberId = bMember.Selected.Id) As d, Lower(d.MemberId) = Lower(bMember.Selected.Id) && d.DocStatus.Value = "Expired" && IsBlank(d.SupersededBy))) > 0 && IsBlank(LookUp(AvenueComplianceOverrides, MemberId = bMember.Selected.Id && Active = true)), "This member has an expired document that has not been renewed. Only the Flavors owner can override (the flow checks this too).", ""))))')
H40 = f'If({PHONE}, 44, 36)'


def cap(name, text, **kw):
    return txt(name, text, pt=PT['small'], bold=True, color=SUBTLE, **kw)


SPACE_K = 'bSpace.Selected.Value = "Kitchen"'
dt_row = rowcol('bDtRow', [pick('bDate', 'Classic/DatePicker', {'DefaultDate': E_TODAY}, h=H40, w=200),
                           field('bStart', '"09:00"', default='"09:00"', h=H40, w=120), field('bEnd', '"13:00"', default='"13:00"', h=H40, w=120)], min_w=472, gap=12)
form_card = flat('bFormCard', [
    box('bFormH', [txt('bFormHead', '"Reservation details"', pt=PT['h3'], bold=True)], d='v', pad=(0, 0, 12, 0)),
    rule('bFormL'),
    box('bFormB', [
        box('bMemberB', [cap('bMemberLbl', '"Member"'),
                         pick('bMember', 'Classic/DropDown', {'Items': 'ForAll(SortByColumns(Filter(AvenueMembers, FacilityId = ' + FAC + ', Status.Value = "Active"), "BusinessName", SortOrder.Ascending), {Value: If(' + PHONE + ', Coalesce(BusinessName, MemberId), BusinessName & " · " & MemberId), Id: MemberId})'}, h=H40),
                         txt('bMemberHint', 'bMember.Selected.Id', pt=PT['small'], color=SUBTLE, vis=PHONE + ' && !IsBlank(bMember.Selected)')], d='v', gap=6),
        box('bSpaceB', [cap('bSpaceLbl', '"What"'), pick('bSpace', 'Classic/DropDown', {'Items': '["Kitchen", "Dining", "Whole facility"]', 'Default': '"Kitchen"'}, h=H40, w=280, ain='Start')], d='v', gap=6),
        box('bDateB', [cap('bDateLbl', '"Date, from, to (HH:MM, ' + TZ_WORD + ')"'), dt_row], d='v', gap=6),
        # A ListBox shows the Value column: AvenueEquipment has none, so the rows rendered blank. Active units by SortOrder, named "Title (category)".
        box('bEquipB', [cap('bEquipLbl', 'If(' + PHONE + ', "Equipment (kitchen; tap to select several)", "Equipment (kitchen; Ctrl/Cmd-click to pick several)")'),
                        El('bEquip', 'ListBox', _place({'Items': 'ForAll(SortByColumns(Filter(AvenueEquipment, FacilityId = ' + FAC + ', Active = true), "SortOrder", SortOrder.Ascending), {Value: Title & " (" & Category.Value & ")", EquipmentId: EquipmentId})',
                                                        'SelectMultiple': 'true', 'Font': V2_FONT, 'Size': PT['body'], **LB_STYLE}, h=204))],
            d='v', gap=6, vis=SPACE_K),
        box('bPeopleB', [cap('bPeopleLbl', '"Number of people"'), field('bPeople', '"Number of people"', default='""', h=H40, w=200, ain='Start', Format='TextFormat.Number')], d='v', gap=6, vis='bSpace.Selected.Value = "Dining"'),
        box('bNoteB', [cap('bNoteLbl', '"Note to the member (optional)"'), field('bNote', '"Shown to the member with the outcome"', default='""', h=88, Mode='TextMode.MultiLine')], d='v', gap=6)],
        d='v', gap=16, pad=(16, 0, 24, 0))],
    d='v', fp=f'If(App.Width < 900, 0, 1)')
BOOK_GO = ('With({s: ' + B_START + ', e: ' + B_END + ', rid: "staff-" & Text(GUID())}, IfError(Patch(AvenueBookingRequests, Defaults(AvenueBookingRequests), {Title: "Staff reservation", FacilityId: ' + FAC + ', RequestId: rid, Space: {Value: bSpace.Selected.Value}, EquipmentIds: If(bSpace.Selected.Value = "Kitchen", Concat(bEquip.SelectedItems, EquipmentId, ";"), ""), PeopleCount: If(bSpace.Selected.Value = "Dining", Value(bPeople.Text), Blank()), StartUtc: s, EndUtc: e, OnBehalfOf: Lower(bMember.Selected.Id), StaffNote: Trim(bNote.Text)}); Set(varLastReq, rid); Reset(bNote); Reset(bEquip); Reset(bPeople); Notify("Sent. Avenue checks it and reserves it within a minute; the result shows below.", NotificationType.Success), Notify("Could not send the reservation request.", NotificationType.Error)))')
check_card = flat('bCheckCard', [
    box('bCheckH', [txt('bCheckHead', '"Availability and checks"', pt=PT['h3'], bold=True)], d='v', pad=(0, 0, 12, 0)),
    rule('bCheckL'),
    box('bCheckB', [
        txt('bHelp', '"Sent to the same checks as a member request (active member, documents, equipment, private events). Approved straight away if they pass. Times are in ' + TZ_WORD + '; a start in the past cannot be sent."', pt=PT['small'], color=SUBTLE),
        txt('bAvail', 'If(IsBlank(bCheck.Text), If(bSpace.Selected.Value = "Kitchen" && CountRows(bEquip.SelectedItems) > 0 && ' + TIME_OK + ', "Available: all " & CountRows(bEquip.SelectedItems) & " selected unit(s) are available at this time.", "Ready to reserve."), "")', bold=True, color=OKTEXT, vis='!IsBlank(Self.Text)'),
        txt('bCheck', B_CHECK, bold=True, color=BAD, vis='!IsBlank(Self.Text)'),
        txt('bOverlap', 'If(' + TIME_OK + ', With({s: ' + B_START + ', e: ' + B_END + '}, With({n: CountRows(Filter(AvenueBookings, Status.Value = "Approved", StartUtc < e, EndUtc > s))}, If(n = 0, "No approved reservations at this time.", n & " approved reservation(s) overlap this time (any equipment). Check Approved or Schedule before reservation."))), "")', pt=PT['small'], color=SUBTLE),
        pbtn('bCreate', 'Reserve', BOOK_GO, kind='pri', style={'DisplayMode': 'If(IsBlank(bCheck.Text), DisplayMode.Edit, DisplayMode.Disabled)'}, ain='Start')],
        d='v', gap=16, pad=(16, 0, 16, 0)),
    rule('bResL'),
    box('bResB', [txt('bResHead', '"Result"', pt=PT['h3'], bold=True),
                  txt('bResult', 'If(IsBlank(varLastReq), "Nothing sent yet.", "Last request: " & Coalesce(LookUp(AvenueBookingRequests, RequestId = varLastReq).Outcome, "being checked (press Refresh in a minute)"))', color=SUBTLE),
                  pbtn('bRefresh', 'Refresh result', 'Refresh(AvenueBookingRequests); Refresh(AvenueBookings)', kind='out', ain='Start')], d='v', gap=12, pad=(16, 0, 24, 0))],
    d='v', fp=f'If(App.Width < 900, 0, 1)')
page = box('bPage', [form_card, check_card], d='h', gap=24, items='Start', h='Max(bFormCard.Height, bCheckCard.Height)')
page.props['LayoutDirection'] = 'If(App.Width < 900, LayoutDirection.Vertical, LayoutDirection.Horizontal)'
page.props['LayoutGap'] = 24
page.props['LayoutAlignItems'] = 'If(App.Width < 900, LayoutAlignItems.Stretch, LayoutAlignItems.Start)'
page.props['Height'] = 'If(App.Width < 900, bFormCard.Height + 24 + bCheckCard.Height, Max(bFormCard.Height, bCheckCard.Height))'
b_tz = [txt('bTz', '"' + TZ_TITLE.strip(' ·') + '"', pt=PT['small'], color=SUBTLE, one_line=True, w=tpx(TZ_TITLE, PT['small']) + 8, align='Right', vis=TZ_VIS)]
root = shell_v2('b', 'Screen9', 'Reserve on behalf of a member', [page], right=b_tz, key='book')
write_v2('book.pa.yaml', root, [])

# ---------- Settings (Screen10), UI v2 (2 Dec 2026): section list left (tab row on a phone), one card per group, one section shown at a time ----------
_DY, _VIS = 0, None
S_FAC = 'LookUp(AvenueFacilities, FacilityId = ' + FAC + ')'
SW_CAN = CAN('ManageMembers')   # staff capability (owner always passes); usability only, the list permission is the boundary (Q-15)
# ---- Switches: one toggle per column of docs/SWITCHES_CONTRACT.md, saved at once on the AvenueFacilities row. Blank column = contract default
# (MemberEmailsOn ON, every other switch OFF). The contract's risky changes go through the confirm strip (varSwConfirm = column, varSwTo = new value).
# A column missing from the list is a Studio formula error, not a runtime blank: create the columns before pasting (no Power Fx guard exists for that).
#   (control, column, title, what it does when ON, blank default, confirm when: 'on' | 'both' | None)
# Facility Stripe account (docs/SWITCHES_CONTRACT.md "Self-service setup"): status columns written by the host-request flow; one shared status text.
_SF = S_FAC
STRIPE_ACCT_STATE = ('If(IsBlank(' + _SF + '.StripeAccountId), "Not connected yet", !Coalesce(' + _SF + '.StripeChargesEnabled, false), "Details needed: " & Coalesce(' + _SF + '.StripeStatusNote, "finish the Stripe setup"), '
                     '"Ready to receive payments" & If(Coalesce(' + _SF + '.StripePayoutsEnabled, false), "", ". Payouts not enabled yet")) & '
                     'If(IsBlank(' + _SF + '.StripeStatusAt), "", " · Checked " & ' + f_local(_SF + '.StripeStatusAt', 'd mmm yyyy h:mm AM/PM') + ')')
STRIPE_ACCT_BTN = 'If(IsBlank(' + _SF + '.StripeAccountId), "Set Up Stripe", !Coalesce(' + _SF + '.StripeChargesEnabled, false), "Continue Stripe Setup", "Update Stripe Details")'
HR_STRIPE = 'LookUp(AvenueHostRequests, RequestId = varStripeReq)'
def host_req(kind, pfx):
    """Staff host request (same pattern as the other staff kinds): one AvenueHostRequests item; the answer comes back in Outcome / Link."""
    return ('Set(varStripeReq, "' + pfx + '-" & Text(GUID())); IfError(Patch(AvenueHostRequests, Defaults(AvenueHostRequests), {Title: "' + kind + '", FacilityId: ' + FAC + ', RequestId: varStripeReq, Kind: {Value: "' + kind + '"}, Payload: "{}"}); '
            'Notify("Asking Stripe. The answer can take up to two minutes; press Check again.", NotificationType.Information), Notify("Could not send the request.", NotificationType.Error))')
SW_GROUPS = [
    ('sGrPay', 'Payments', [
        ('swPay', 'PaymentsRequired', 'Payments required', 'A new member must complete Stripe checkout before onboarding continues.', False, 'on'),
        ('swBill', 'StripeBillingOn', 'Stripe billing', 'Plans, invoices, checkout and payment actions run through Stripe (test mode until STR-06).', False, 'on'),
        ('swCoupon', 'DiscountCouponOn', '100% discount coupon', 'The server attaches the 100% coupon to everything it charges, so members pay $0.', False, 'both'),
        ('swOver', 'OverageBillingOn', 'Bill Additional Hours', 'Additional hours are billed on the monthly invoice (when off they are only recorded).', False, 'on')]),
    ('sGrMail', 'E-mail', [
        ('swMail', 'MemberEmailsOn', 'Member e-mails', 'Flows e-mail members: reservation decisions, 3-2-1 h reminders, missed check-in nudges and new notices.', True, 'both'),
        ('swRenew', 'RenewalRemindersOn', 'Document renewal reminders', 'A daily flow e-mails members whose documents are expiring or expired (also needs Member e-mails).', False, 'on'),
        ('swStripeMail', 'StripeEmailsOn', 'Stripe receipts and invoices by e-mail', 'Stripe sends its own invoice and receipt e-mails to members.', False, 'on')]),
    ('sGrOther', 'Other', [
        ('swSensors', 'SensorsOn', 'Sensors', 'The server polls Swift Sensors and saves the readings.', False, None),
        ('swTest', 'TestToolsOn', 'Test tools', 'Shows the Reset member (testing) tab on Member admin. Leave OFF on the live site.', False, None)])]
SW_ALL = [s for _, _, rows in SW_GROUPS for s in rows]
SW_ASKED = [s for s in SW_ALL if s[5]]
SW_RESET = '; '.join('Reset(' + s[0] + ')' for s in SW_ASKED)
def sw_cur(col, dflt): return 'Coalesce(' + S_FAC + '.' + col + ', ' + ('true' if dflt else 'false') + ')'
SW_ASK = {('PaymentsRequired', True): 'Turn ON Payments required? New members must complete Stripe checkout before onboarding continues. Checkout runs in Stripe TEST mode until the client approves (STR-06).',
          ('StripeBillingOn', True): 'Turn ON Stripe billing? Plans, invoices, checkout and overage billing will run through Stripe (test mode until STR-06) and the server may create Stripe objects.',
          ('DiscountCouponOn', True): 'Turn ON the 100% discount coupon? The server attaches it to everything it charges: members pay $0.',
          ('DiscountCouponOn', False): 'Turn OFF the 100% discount coupon? Members will be charged the plan price from the next charge on.',
          ('OverageBillingOn', True): 'Turn ON Bill Additional Hours? Additional hours will be added to members\' monthly invoices.',
          ('MemberEmailsOn', True): 'Turn ON Member e-mails? Flows will e-mail members again (reservation decisions, reminders, nudges, notices).',
          ('MemberEmailsOn', False): 'Turn OFF Member e-mails? Flows keep working but members get no reservation, reminder, nudge or notice e-mails.',
          ('RenewalRemindersOn', True): 'Turn ON Document renewal reminders? Members with expiring or expired documents will be e-mailed daily.',
          ('StripeEmailsOn', True): 'Turn ON Stripe receipts and invoices by e-mail? Stripe will e-mail members its own invoices and receipts.'}

SEC = 'Coalesce(varSetSec, "Payments")'
SEC_ONE = 'App.Width < 900'          # below this the section list becomes a tab row on top
SW_DISPLAY = 'If(' + SW_CAN + ' && IsBlank(varSwConfirm), DisplayMode.Edit, DisplayMode.Disabled)'
CAN_MODE = 'If(' + SW_CAN + ', DisplayMode.Edit, DisplayMode.Disabled)'
RESET_ASK = SW_RESET + '; Set(varSwConfirm, "")'
PAD_ROW = (12, 24, 12, 24)


def sw_unit(cn, col, title, desc, dflt, ask):
    """One switch: its row, and (when the contract asks for it) its own confirm strip directly under it."""
    cur = sw_cur(col, dflt)
    save = ('IfError(Patch(AvenueFacilities, ' + S_FAC + ', {' + col + ': Self.Value}); Refresh(AvenueFacilities); Notify("' + title + ': " & If(Self.Value, "ON", "OFF") & ".", NotificationType.Success), '
            'Notify("Could not save the switch.", NotificationType.Error); Reset(' + cn + '))')
    confirm = 'Set(varSwConfirm, "' + col + '"); Set(varSwTo, Self.Value); Notify("Confirm the change in the strip under the switch.", NotificationType.Warning)'
    if ask == 'both': body = confirm
    elif ask == 'on': body = 'If(Self.Value, ' + confirm + ', ' + save + ')'
    else: body = save
    row = swrow(cn, title, desc, tog(cn, cur, 'If(Self.Value = ' + cur + ', false, ' + body + ')', SW_DISPLAY))
    kids = [row]
    if ask:
        t_on, t_off = SW_ASK.get((col, True)), SW_ASK.get((col, False))
        text = '"' + t_on + '"' if not t_off else 'If(varSwTo, "' + t_on + '", "' + t_off + '")'
        yes = ('IfError(Patch(AvenueFacilities, ' + S_FAC + ', {' + col + ': varSwTo}); Refresh(AvenueFacilities); Notify("Switch saved: " & If(varSwTo, "ON", "OFF") & ".", NotificationType.Success); Set(varSwConfirm, ""), '
               'Notify("Could not save the switch.", NotificationType.Error); ' + RESET_ASK + ')')
        kids.append(confirm_strip('sCf' + cn[2:], text, 'Yes, turn off', yes, RESET_ASK, f'varSwConfirm = "{col}"'))
    return box(cn + 'U', kids, d='v')


def with_rules(name, kids):
    """Card children separated by 1 px dividers (a divider shows only when its section above and below it do)."""
    out = []
    for i, k in enumerate(kids):
        if i: out.append(rule(f'{name}R{i}', vis=k.props.get('Visible') or 'true'))
        out.append(k)
    return out


def card_head(name, title, tag=None):
    return box(name + 'H', [txt(name, f'"{title}"', pt=PT['h3'], bold=True, fp=1), tag], d='h', gap=12, pad=(16, 24, 16, 24))


def labelled(cn, lbl, inp, save=None, hint=None):
    """Caption, input (and its own Save on the same row), optional hint."""
    row = box(cn + 'Rw', [inp, save], d='h', gap=12) if save else inp
    return box(cn + 'B', [txt(cn + 'Lbl', f'"{lbl}"', bold=True), row, txt(cn + 'Hint', f'"{hint}"', pt=PT['small'], color=SUBTLE) if hint else None], d='v', gap=8, pad=PAD_ROW)


# ---- Facility timings ----
t_help = txt('sHelp', '"Facility settings used by Avenue\'s automations. Defaults are proposals until Flavors confirms them (Q-10)."', pt=PT['small'], color=SUBTLE)
timings = card('sCardTim', with_rules('sCardTim', [
    card_head('sFacHead', 'Facility timings'),
    box('sTimB', [t_help,
                  txt('sEntryLbl', '"Minutes after the start before a missing entry checklist is chased"', bold=True),
                  field('sEntry', '"0 to 240"', default='Text(' + S_FAC + '.EntryGraceMinutes)', Format='TextFormat.Number', w=160, ain='Start', h=f'If({PHONE}, 44, 36)'),
                  txt('sExitLbl', '"Minutes after the end before a missing exit checklist is chased"', bold=True),
                  field('sExit', '"0 to 240"', default='Text(' + S_FAC + '.ExitGraceMinutes)', Format='TextFormat.Number', w=160, ain='Start', h=f'If({PHONE}, 44, 36)'),
                  pbtn('sSave', 'Save minutes',
                       'If(!(Value(sEntry.Text) >= 0 && Value(sEntry.Text) <= 240 && Value(sExit.Text) >= 0 && Value(sExit.Text) <= 240), Notify("Minutes must be between 0 and 240.", NotificationType.Warning), IfError(Patch(AvenueFacilities, ' + S_FAC + ', {EntryGraceMinutes: Value(sEntry.Text), ExitGraceMinutes: Value(sExit.Text)}); Refresh(AvenueFacilities); Notify("Settings saved.", NotificationType.Success), Notify("Could not save the settings.", NotificationType.Error)))',
                       kind='pri', ain='Start')], d='v', gap=8, pad=PAD_ROW)]), d='v', vis=SEC + ' = "Timings"')

# ---- Payments: four switches, then the Stripe account block while Stripe billing is ON ----
SV = 'Coalesce(' + S_FAC + '.StripeBillingOn, false)'
gname, gtitle, rows = SW_GROUPS[0]
stripe_blk = box('sStripeB', [
    txt('sStripeHead', '"Stripe account"', bold=True),
    txt('sStripeState', STRIPE_ACCT_STATE, color=INK),
    rowcol('sStripeBtns', [pbtn('sStripeLink', STRIPE_ACCT_BTN, host_req('AccountLink', 'acct'), kind='pri', label='Continue Stripe setup', style={'DisplayMode': CAN_MODE}),
                           pbtn('sStripeStatus', 'Refresh status', host_req('ConnectStatus', 'conn'), kind='out', style={'DisplayMode': CAN_MODE}),
                           pbtn('sStripeCheck', 'Check again', 'Refresh(AvenueHostRequests); Refresh(AvenueFacilities)', kind='out', vis='!IsBlank(varStripeReq)'),
                           pbtn('sStripeGo', 'Open Stripe', 'Launch(' + HR_STRIPE + '.Link)', kind='pri', vis='!IsBlank(varStripeReq) && !IsBlank(' + HR_STRIPE + '.Link)')], min_w=640, gap=12),
    txt('sStripeOut', 'If(IsBlank(varStripeReq), "", Coalesce(' + HR_STRIPE + '.Outcome, "Asking Stripe… The answer can take up to two minutes; press Check again."))', pt=PT['small'], color=WAIT, vis='!IsBlank(varStripeReq)'),
    txt('sStripeWhy', '"Stripe asks for the business and bank details on its own secure page. Avenue never sees them."', pt=PT['small'], color=SUBTLE)],
    d='v', gap=12, pad=PAD_ROW, vis=SV)
pay_units = [sw_unit(*r) for r in rows]
payments = card('sCardPay', with_rules('sCardPay', [card_head(gname, gtitle, spill('sPayTest', '"Stripe Test Mode (STR-06)"', 'wait', ['Stripe Test Mode (STR-06)']))] + pay_units + [stripe_blk]),
                d='v', vis=SEC + ' = "Payments"')

# ---- E-mail: three switches, then the three e-mail fields (each with its own Save) ----
gname, gtitle, rows = SW_GROUPS[1]
mail_units = [sw_unit(*r) for r in rows]
mail_fields = []
#   (control, column, label, hint text, e-mail?)
for cn, col, lbl, hnt, is_mail in [('sEmail', 'StaffAlertEmail', 'Staff alerts go to', 'Leave empty for no staff alerts', True),
                                   ('sReplyTo', 'ReplyToEmail', "Members' replies go to", 'Leave empty to use the sending mailbox', True),
                                   ('sFromName', 'FromName', 'Name shown in e-mails', 'Flavors Culinary Hub', False)]:
    v = 'Trim(' + cn + '.Text)'
    check_ = ('!IsBlank(' + v + ') && !IsMatch(' + v + ', Match.Email), Notify("Enter a valid e-mail or leave it empty.", NotificationType.Warning), ' if is_mail
              else 'Len(' + v + ') > 80, Notify("Use 80 characters or fewer.", NotificationType.Warning), ')
    mail_fields.append(labelled(cn, lbl,
        field(cn, '"' + hnt + '"', default=S_FAC + '.' + col, fp=1, h=f'If({PHONE}, 44, 36)', DisplayMode=CAN_MODE),
        pbtn(cn + 'Save', 'Save',
             'If(' + check_ + 'IfError(Patch(AvenueFacilities, ' + S_FAC + ', {' + col + ': ' + ('Lower(' + v + ')' if is_mail else v) + '}); Refresh(AvenueFacilities); Notify("' + lbl + ': saved.", NotificationType.Success), Notify("Could not save.", NotificationType.Error); Reset(' + cn + ')))',
             kind='out', w=88, style={'DisplayMode': CAN_MODE}),
        hint=hnt if is_mail else None))
mail = card('sCardMail', with_rules('sCardMail', [card_head(gname, gtitle)] + mail_units + mail_fields), d='v', vis=SEC + ' = "E-mail"')

# ---- Other ----
gname, gtitle, rows = SW_GROUPS[2]
other = card('sCardOth', with_rules('sCardOth', [card_head(gname, gtitle)] + [sw_unit(*r) for r in rows]), d='v', vis=SEC + ' = "Other"')

# ---- Plans and billing ----
PL_TEMPLATE = f'If({PHONE}, 140, 104)'
TWp = 'Parent.TemplateWidth'
def pl_toggle(name, default, true_t, false_t, x, y, w, prop):
    return El(name, 'Classic/Toggle', {**TOG_STYLE, 'Default': default, 'TrueText': true_t, 'FalseText': false_t, 'X': x, 'Y': y, 'Width': w, 'Height': 32, 'Size': PT['body'], 'Font': V2_FONT,
                                       'DisplayMode': CAN_MODE,
                                       'OnChange': 'If(Self.Value = ' + default + ', false, IfError(Patch(AvenuePlans, LookUp(AvenuePlans, PlanId = ThisItem.PlanId), {' + prop + ': Self.Value}); Refresh(AvenuePlans), Notify("Could not save the plan.", NotificationType.Error)))'})
plans = card('sCardPl', with_rules('sCardPl', [
    card_head('sPlHead', 'Plans and billing'),
    box('sPlModeB', [txt('sPlMode', 'If(' + SV + ', "Stripe billing is ON (test mode until STR-06): plans below are the ones members can pick.", "Stripe billing is OFF: members see plans and hours but no payment actions.")', pt=PT['small'], color=SUBTLE)], d='v', pad=(0, 24, 12, 24)),
    gal('sPlanGal', 'SortByColumns(Filter(AvenuePlans, FacilityId = ' + FAC + '), "Active", SortOrder.Descending, "PlanId", SortOrder.Ascending)', PL_TEMPLATE, [
        gtxt('sPlName', 'ThisItem.PlanId & " · " & Coalesce(ThisItem.PlanGroup.Value, "") & " · " & Text(Coalesce(ThisItem.MonthlyHours, 0)) & " h a month"', 24, 12, f'{TWp} - 48', bold=True),
        gtxt('sPlMeta', 'If(IsBlank(ThisItem.PriceCents), "price not set", "$" & Text(ThisItem.PriceCents / 100, "0.00") & " a month")', 24, 34, f'{TWp} - 48', pt=PT['small'], color=SUBTLE),
        pl_toggle('sPlActive', 'Coalesce(ThisItem.Active, false)', '"Active"', '"Inactive"', 24, 62, 130, 'Active'),
        pl_toggle('sPlOpen', 'Coalesce(ThisItem.OpenToNew, false)', '"Open to new members"', '"Closed to new members"', f'If({PHONE}, 24, 170)', f'If({PHONE}, 100, 62)', 230, 'OpenToNew')]),
    box('sPlHelpB', [txt('sPlHelp', '"Hours and prices are edited on Setup > Plans. These toggles only change whether a plan is active and open to new members. Changing a plan does not change Stripe prices or existing subscriptions (STR-06)."', pt=PT['small'], color=SUBTLE)],
        d='v', pad=PAD_ROW)]), d='v', vis=SEC + ' = "Plans"')

# ---- page: section list + the shown card ----
sections = [('Timings', 'Timings'), ('Payments', 'Payments'), ('E-mail', 'E-mail'), ('Other', 'Other'), ('Plans', 'Plans')]
content = box('sContent', [txt('sSwLocked', '"You need the Manage members permission to change switches."', pt=PT['small'], color=BAD, vis='!' + SW_CAN),
                           timings, payments, mail, other, plans], d='v', gap=16, fp=f'If({SEC_ONE}, 0, 1)')
secnav = sec_tabs('sSec', sections, 'varSetSec', SEC, SEC_ONE, RESET_ASK)
secnav.props['Width'] = f'If({SEC_ONE}, 0, 220)'
page = rowcol('sPage', [secnav, content], row_if=f'!({SEC_ONE})', gap=24, gapv=16, items_row='Start')
tz = [txt('sTz', '"' + TZ_TITLE.strip(' ·') + '"', pt=PT['small'], color=SUBTLE, one_line=True, w=tpx(TZ_TITLE, PT['small']) + 8, align='Right', vis=TZ_VIS)]
root = shell_v2('s', 'Screen10', 'Settings', [page], right=tz, key='settings')
write_v2('settings.pa.yaml', root, [])
_DY = 0


# ---------- Setup (Screen11): equipment, facility rules, plans / documents / hours ----------
Y0 = cy('Screen11')
Y1, H = Y0 + 56, 752 - (Y0 + 56)
parts = nav('u', 'Screen11', 'Setup')
EQ_VIS = 'Coalesce(varSetupTab, "equip") = "equip"'
RU_VIS = 'Coalesce(varSetupTab, "equip") = "rules"'
P_VIS = 'Coalesce(varSetupTab, "equip") = "plans"'
TB_VIS = 'Coalesce(varSetupTab, "equip") = "tables"'
TP_VIS = 'Coalesce(varSetupTab, "equip") = "topics"'
for i, (tid, cap, w, vis) in enumerate([('equip', 'Equipment', 168, EQ_VIS), ('rules', 'Facility rules', 168, RU_VIS), ('plans', 'Plans, documents, hours', 232, P_VIS),
                                        ('tables', 'Dining tables', 168, TB_VIS), ('topics', 'Support topics', 168, TP_VIS)]):
    x = 24 + [0, 176, 352, 592, 768][i]
    parts.append(button(f'uTab{tid.capitalize()}', cap, x, Y0, w, 40, f'Set(varSetupTab, "{tid}")', Fill=f'If({vis}, {OLIVE}, {SURFACE})', Color=f'If({vis}, {CREAM}, {OLIVE})',
                        BorderColor=OLIVE, BorderThickness=1, HoverFill=f'If({vis}, {OLIVE}, {CREAM})', HoverColor=f'If({vis}, {CREAM}, {OLIVE})', PressedFill=INK2, Size=13))

# ----- Tab 1: Equipment (master list left, edit form right) -----
_DY, _VIS = 0, EQ_VIS
CATS = '["Stove", "Grill", "Oven", "Warmer", "Pizza oven", "Fridge", "Mixer", "Prep table", "Other"]'
EQ_SEL = 'uEqGal.Selected'
parts.append(panel('uEqPanelList', 24, Y1, 520, H))
parts.append(head('uEqHead', '"Equipment units"', 44, Y1 + 12, 440, 16))
# Delegable: Filter on FacilityId + SortByColumns on the numeric SortOrder.
parts.append(gallery('uEqGal', 'SortByColumns(Filter(AvenueEquipment, FacilityId = ' + FAC + '), "SortOrder", SortOrder.Ascending)', 32, Y1 + 48, 504, H - 48 - 124, 72,
    thumb('uEqRow', 'ThisItem.PhotoUrl', 'Coalesce(ThisItem.Category.Value, ThisItem.Kind.Value)', 8, 10, 52) + [
    child('uEqItem', 'ThisItem.Title', 72, 10, 280, 26, FontWeight='FontWeight.Bold', Size=13),
    child('uEqCatLine', 'Coalesce(ThisItem.Category.Value, ThisItem.Kind.Value, "no category") & If(IsBlank(ThisItem.Location), "", " · " & ThisItem.Location)', 72, 38, 280, 22, Size=11, Color=SUBTLE),
    ('uEqFlags', 'Classic/Button', chip_props('If(!ThisItem.Active, "Inactive", If(IsBlank(ThisItem.BookableByMembers), "Reservable", If(ThisItem.BookableByMembers, "Reservable", "Staff only")))',
        'If(!ThisItem.Active, ' + BADTINT + ', If(ThisItem.BookableByMembers = false, ' + WAITTINT + ', ' + OKTINT + '))',
        'If(!ThisItem.Active, ' + BAD + ', If(ThisItem.BookableByMembers = false, ' + WAIT + ', ' + OKTEXT + '))', 372, 24, 120))]))
parts.append(head('uEqAddHead', '"Add a unit"', 44, Y1 + H - 112, 300, 14))
parts.append(ctl('uEqNew', 'Classic/TextInput', {'Default': '""', 'HintText': '"Name, e.g. Stove #3"', 'X': 44, 'Y': Y1 + H - 80, 'Width': 220, 'Height': 36}))
parts.append(ctl('uEqNewCat', 'Classic/DropDown', {'Items': CATS, 'Default': '"Stove"', 'X': 272, 'Y': Y1 + H - 80, 'Width': 140, 'Height': 36}))
parts.append(button('uEqAdd', 'Add', 420, Y1 + H - 80, 104, 36,
    'If(IsBlank(Trim(uEqNew.Text)), Notify("Enter the unit name.", NotificationType.Warning), IfError(Patch(AvenueEquipment, Defaults(AvenueEquipment), {Title: Left(Trim(uEqNew.Text), 255), FacilityId: ' + FAC + ', EquipmentId: Lower(Substitute(Trim(uEqNew.Text), " ", "-")), Kind: {Value: If(uEqNewCat.Selected.Value = "Prep table", "Prep table", "Equipment")}, Category: {Value: uEqNewCat.Selected.Value}, SortOrder: Coalesce(First(SortByColumns(Filter(AvenueEquipment, FacilityId = ' + FAC + '), "SortOrder", SortOrder.Descending)).SortOrder, 0) + 10, BookableByMembers: true, Active: true}); Reset(uEqNew); Notify("Unit added. Select it to add a description, photo and location.", NotificationType.Success), Notify("Could not add it. The id (name in lower case with dashes) may already exist: find it in the list and tick Active instead.", NotificationType.Error)))', Visible='(' + EQ_VIS + ') && ' + CAN('ManageEquipment')))
parts.append(hint('uEqHelp', '"The list is PARTIAL until the client\'s Equipment tab arrives (Q-B7). Names are what members see."', 44, Y1 + H - 36, 480, 28, Size=10))

parts.append(panel('uEqPanelEdit', 560, Y1, 782, H))
parts.append(head('uEqEditHead', 'If(IsBlank(' + EQ_SEL + '), "Select a unit to edit", "Edit: " & ' + EQ_SEL + '.Title)', 580, Y1 + 12, 740, 16))
# Preview of the typed photo link, else a neutral tile with an emoji for the category.
parts.append(ctl('uEqPrevImg', 'Image', {'Image': 'If(IsBlank(Trim(uEqPhoto.Text)), Blank(), Trim(uEqPhoto.Text))', 'X': 580, 'Y': Y1 + 56, 'Width': 96, 'Height': 96, 'Visible': '(' + EQ_VIS + ') && !IsBlank(Trim(uEqPhoto.Text))'}))
parts.append(label('uEqPrevTile', GLYPH.format(c='uEqCat.Selected.Value'), 580, Y1 + 56, 96, 96, Fill=MUTEDTINT, Color=OLIVE, Size=40, Align='Align.Center', VerticalAlign='VerticalAlign.Middle', Visible='(' + EQ_VIS + ') && IsBlank(Trim(uEqPhoto.Text))'))
parts.append(ctl('uEqTitle', 'Classic/TextInput', {'Default': EQ_SEL + '.Title', 'HintText': '"Name"', 'X': 692, 'Y': Y1 + 56, 'Width': 630, 'Height': 36, 'Size': 14}))
parts.append(ctl('uEqCat', 'Classic/DropDown', {'Items': CATS, 'Default': EQ_SEL + '.Category.Value', 'X': 692, 'Y': Y1 + 100, 'Width': 200, 'Height': 36}))
parts.append(ctl('uEqGroup', 'Classic/TextInput', {'Default': EQ_SEL + '.GroupId', 'HintText': '"Group id (e.g. convection-oven)"', 'X': 900, 'Y': Y1 + 100, 'Width': 250, 'Height': 36}))
parts.append(ctl('uEqSort', 'Classic/TextInput', {'Default': 'Text(' + EQ_SEL + '.SortOrder)', 'HintText': '"Sort order"', 'Format': 'TextFormat.Number', 'X': 1158, 'Y': Y1 + 100, 'Width': 164, 'Height': 36}))
parts.append(ctl('uEqDesc', 'Classic/TextInput', {'Default': EQ_SEL + '.Description', 'HintText': '"Description (members see it)"', 'Mode': 'TextMode.MultiLine', 'X': 580, 'Y': Y1 + 168, 'Width': 742, 'Height': 72}))
parts.append(ctl('uEqLoc', 'Classic/TextInput', {'Default': EQ_SEL + '.Location', 'HintText': '"Location"', 'X': 580, 'Y': Y1 + 252, 'Width': 280, 'Height': 36}))
parts.append(ctl('uEqPhoto', 'Classic/TextInput', {'Default': EQ_SEL + '.PhotoUrl', 'HintText': '"Photo URL: paste a hosted image link (https://...)"', 'X': 868, 'Y': Y1 + 252, 'Width': 454, 'Height': 36}))
parts.append(hint('uEqPhotoHelp', '"Photo: paste a link to an image hosted anywhere the members can open it. Empty shows a tile with a symbol for the category in both apps."', 580, Y1 + 292, 742, 36))
parts.append(label('uEqBookLbl', '"Reservable by members"', 580, Y1 + 340, 170, 30, Size=12))
parts.append(ctl('uEqBook', 'Classic/Toggle', {'Default': 'Coalesce(' + EQ_SEL + '.BookableByMembers, true)', 'X': 755, 'Y': Y1 + 340, 'Width': 95, 'Height': 30}))
parts.append(label('uEqActLbl', '"Active"', 865, Y1 + 340, 60, 30, Size=12))
parts.append(ctl('uEqActive', 'Classic/Toggle', {'Default': 'Coalesce(' + EQ_SEL + '.Active, true)', 'X': 930, 'Y': Y1 + 340, 'Width': 95, 'Height': 30}))
parts.append(button('uEqSave', 'Save unit', 580, Y1 + 392, 200, 44,
    'IfError(Patch(AvenueEquipment, ' + EQ_SEL + ', {Title: Left(Trim(uEqTitle.Text), 255), Category: {Value: uEqCat.Selected.Value}, Kind: {Value: If(uEqCat.Selected.Value = "Prep table", "Prep table", "Equipment")}, GroupId: Trim(uEqGroup.Text), SortOrder: If(IsBlank(Trim(uEqSort.Text)), Blank(), Value(uEqSort.Text)), Description: uEqDesc.Text, Location: Trim(uEqLoc.Text), PhotoUrl: Trim(uEqPhoto.Text), BookableByMembers: uEqBook.Value, Active: uEqActive.Value}); Refresh(AvenueEquipment); Notify("Unit saved.", NotificationType.Success), Notify("Could not save the unit.", NotificationType.Error))',
    DisplayMode='If(IsBlank(' + EQ_SEL + ') || IsBlank(Trim(uEqTitle.Text)) || IsBlank(uEqCat.Selected) || (!IsBlank(Trim(uEqSort.Text)) && !IsNumeric(uEqSort.Text)), DisplayMode.Disabled, DisplayMode.Edit)', Visible='(' + EQ_VIS + ') && ' + CAN('ManageEquipment')))
parts.append(hint('uEqSaveHelp', '"To retire a unit, untick Active and Save. It disappears from member reservation but its history stays."', 580, Y1 + 444, 742, 24))

# ----- Tab 2: Facility rules (AvenueFacilities) -----
_VIS = RU_VIS
# Around a reservation: early entry, clean-up, reminder (same fields the member portal reads) and the two check-in alert timings.
AROUND = [('uRuEarly', 'EarlyEntryMinutes', 'Early entry: minutes before the start', 'Free and not reserved hours; does not block another reservation that starts then.'),
          ('uRuClean', 'CleanupMinutes', 'Clean-up: minutes after the end', 'Free time to clean after the reserved end; not charged.'),
          ('uRuAlert', 'CheckoutAlertMinutes', 'Clean-up reminder: minutes before the end', 'One reminder e-mail and an in-page banner with Extend.'),
          ('uRuEntry', 'EntryGraceMinutes', 'Entry check-in alert: minutes after the start', 'Chases a missing entry checklist. Not early entry.'),
          ('uRuExit', 'ExitGraceMinutes', 'Exit check-in alert: minutes after the end', 'Chases a missing exit checklist. Not clean-up time.')]
LIMITS = [('uRuMin', 'MinBookingMinutes', 'Minimum reservation, minutes'), ('uRuMax', 'MaxBookingMinutes', 'Maximum reservation, minutes'),
          ('uRuStep', 'BookingStepMinutes', 'Reservation step, minutes'), ('uRuComp', 'MaxCompaniesInKitchen', 'Max companies in the kitchen at once'),
          ('uRuPrep', 'MinPrepTables', 'Minimum prep tables per company')]
RULES = [(n, f) for n, f, *_ in AROUND] + [(n, f) for n, f, _ in LIMITS]
parts.append(panel('uRuPanelAround', 24, Y1, 640, H))
parts.append(head('uRuHead', '"Around a reservation"', 44, Y1 + 12, 560, 16))
for i, (nm, fld, cap, tip) in enumerate(AROUND):
    y = Y1 + 56 + i * 68
    parts.append(label(nm + 'Lbl', f'"{cap}"', 44, y, 600, 20, Size=12, FontWeight='FontWeight.Bold'))
    parts.append(ctl(nm, 'Classic/TextInput', {'Default': 'Text(' + S_FAC + '.' + fld + ')', 'HintText': '"Empty = not set"', 'Format': 'TextFormat.Number', 'X': 44, 'Y': y + 24, 'Width': 120, 'Height': 34}))
    parts.append(hint(nm + 'Tip', f'"{tip}"', 176, y + 26, 470, 32))
parts.append(label('uRuExample', '"Example: a reservation 3:00 PM–6:00 PM. Members can come in from " & Text(DateAdd(Date(2026, 1, 1), 15 * 60 - If(IsNumeric(uRuEarly.Text), Value(uRuEarly.Text), 0), TimeUnit.Minutes), "h:mm AM/PM") & " and have until " & Text(DateAdd(Date(2026, 1, 1), 18 * 60 + If(IsNumeric(uRuClean.Text), Value(uRuClean.Text), 0), TimeUnit.Minutes), "h:mm AM/PM") & " to clean, not charged."',
                   44, Y1 + 56 + 5 * 68 + 8, 600, 48, Size=13, FontWeight='FontWeight.Bold', Color=OLIVE))
parts.append(panel('uRuPanelLimits', 680, Y1, 662, 352))
parts.append(head('uRuLimHead', '"Reservation limits"', 700, Y1 + 12, 560, 16))
for i, (nm, fld, cap) in enumerate(LIMITS):
    y = Y1 + 52 + i * 58
    parts.append(label(nm + 'Lbl', f'"{cap}"', 700, y + 4, 330, 24, Size=12))
    parts.append(ctl(nm, 'Classic/TextInput', {'Default': 'Text(' + S_FAC + '.' + fld + ')', 'HintText': '"Empty = not set"', 'Format': 'TextFormat.Number', 'X': 1042, 'Y': y, 'Width': 120, 'Height': 34}))
parts.append(panel('uRuPanelAuto', 680, Y1 + 368, 662, H - 368))
parts.append(head('uRuAutoHead', '"Approval"', 700, Y1 + 380, 560, 16))
parts.append(label('uRuAutoLbl', '"Approve automatically when everything is free"', 700, Y1 + 420, 400, 28, Size=13, FontWeight='FontWeight.Bold'))
parts.append(ctl('uRuAuto', 'Classic/Toggle', {'Default': 'Coalesce(' + S_FAC + '.AutoApproveWhenFree, false)', 'X': 1120, 'Y': Y1 + 420, 'Width': 95, 'Height': 30}))
parts.append(label('uRuAutoHint', '"Needs client confirmation: the client approves every reservation by hand. Leave off until they confirm. When on, only a request with free equipment, an active member and no expired document is approved automatically."', 700, Y1 + 456, 622, 64, Size=11, Color=WAIT))
RU_FIELDS = [n for n, _ in RULES]
RU_OK = ' && '.join(f'(IsBlank(Trim({n}.Text)) || (IsNumeric({n}.Text) && Value({n}.Text) >= 0))' for n in RU_FIELDS)
RU_RANGE = '!(!IsBlank(Trim(uRuMin.Text)) && !IsBlank(Trim(uRuMax.Text)) && Value(uRuMin.Text) > Value(uRuMax.Text)) && (IsBlank(Trim(uRuStep.Text)) || Value(uRuStep.Text) > 0)'
RU_SET = ', '.join(f'{fld}: If(IsBlank(Trim({n}.Text)), Blank(), Value({n}.Text))' for n, fld in RULES) + ', AutoApproveWhenFree: uRuAuto.Value'
parts.append(button('uRuSave', 'Save rules', 700, Y1 + H - 64, 220, 44,
    'If(!(' + RU_OK + '), Notify("Each rule must be empty or a number from 0 up.", NotificationType.Warning), !(' + RU_RANGE + '), Notify("Minimum cannot be above maximum, and the step must be above 0.", NotificationType.Warning), IfError(Patch(AvenueFacilities, ' + S_FAC + ', {' + RU_SET + '}); Refresh(AvenueFacilities); Notify("Rules saved. Members see the new times in the portal.", NotificationType.Success), Notify("Could not save the rules.", NotificationType.Error)))'))
parts.append(hint('uRuHelp', '"Empty means not set; nothing is assumed (Q-B1 to Q-B8). The member portal reads these same fields."', 932, Y1 + H - 62, 400, 40, Size=10))

# ----- Tab 3: Plans, required documents, hours adjustment (original content, shifted under the tab row) -----
_VIS = P_VIS
parts.append(panel('uPlanPanelL', 16, Y1, 656, 440))
parts.append(panel('uPlanPanelR', 680, Y1, 662, H))
_DY = Y1 - 56
PL_SEL = 'uPlanGal.Selected'
parts.append(label('uPlanHead', '"Plans (select one to load it; inactive plans are greyed)"', 20, 60, 640, 30, FontWeight='FontWeight.Semibold'))
# All plans, active first. Remove = Active false (members keep their plan id); Reactivate turns it back on. Plans are never deleted.
parts.append(gallery('uPlanGal', 'SortByColumns(Filter(AvenuePlans, FacilityId = ' + FAC + '), "Active", SortOrder.Descending, "PlanId", SortOrder.Ascending)', 20, 95, 640, 190, 40, [
    child('uPlanItem', 'If(ThisItem.Active, "", "INACTIVE · ") & ThisItem.PlanId & " · " & ThisItem.MonthlyHours & " h · " & If(IsBlank(ThisItem.PriceCents), "price not set", "$" & Text(ThisItem.PriceCents / 100, "#,##0") & " bank / $" & Text(Coalesce(ThisItem.CardPriceCents, 0) / 100, "#,##0") & " card") & " · " & Coalesce(ThisItem.PlanGroup.Value, "-") & If(ThisItem.OpenToNew = false, " · closed to new", "")', 8, 6, 480, 28,
          Size=11, Color='If(ThisItem.Active, ' + TEXT + ', ' + SUBTLE + ')'),
    ('uPlanRemove', 'Classic/Button', {'Text': 'If(ThisItem.Active, "Remove", "Reactivate")', 'X': 500, 'Y': 3, 'Width': 120, 'Height': 34, 'Visible': CAN('ManageMembers'),
        'OnSelect': 'IfError(Patch(AvenuePlans, LookUp(AvenuePlans, PlanId = ThisItem.PlanId), {Active: !ThisItem.Active}); Notify(If(ThisItem.Active, "Plan removed: hidden from new members, existing members keep it.", "Plan reactivated."), NotificationType.Information), Notify("Could not save the plan.", NotificationType.Error))'})]))
parts.append(ctl('uPlanId', 'Classic/TextInput', {'Default': 'Coalesce(' + PL_SEL + '.PlanId, "")', 'HintText': '"Plan id"', 'X': 20, 'Y': 295, 'Width': 150, 'Height': 36}))
parts.append(ctl('uPlanHours', 'Classic/TextInput', {'Default': 'If(IsBlank(' + PL_SEL + '), "", Text(' + PL_SEL + '.MonthlyHours))', 'HintText': '"Hours / month"', 'Format': 'TextFormat.Number', 'X': 180, 'Y': 295, 'Width': 120, 'Height': 36}))
parts.append(ctl('uPlanRate', 'Classic/TextInput', {'Default': 'If(IsBlank(' + PL_SEL + '.ExtraHourRate), "", Text(' + PL_SEL + '.ExtraHourRate))', 'HintText': '"$ per extra hour"', 'Format': 'TextFormat.Number', 'X': 310, 'Y': 295, 'Width': 130, 'Height': 36}))
parts.append(ctl('uPlanGroup', 'Classic/DropDown', {'Items': '["Emerging", "Mobile Kitchen", "Legacy"]', 'Default': 'Coalesce(' + PL_SEL + '.PlanGroup.Value, "Emerging")', 'X': 450, 'Y': 295, 'Width': 210, 'Height': 36}))
parts.append(ctl('uPlanPrice', 'Classic/TextInput', {'Default': 'If(IsBlank(' + PL_SEL + '.PriceCents), "", Text(' + PL_SEL + '.PriceCents / 100, "0.00"))', 'HintText': '"$ a month (bank)"', 'X': 20, 'Y': 341, 'Width': 150, 'Height': 36}))
parts.append(ctl('uPlanCard', 'Classic/TextInput', {'Default': 'If(IsBlank(' + PL_SEL + '.CardPriceCents), "", Text(' + PL_SEL + '.CardPriceCents / 100, "0.00"))', 'HintText': '"$ a month (card)"', 'X': 180, 'Y': 341, 'Width': 150, 'Height': 36}))
parts.append(label('uPlanOpenLbl', '"Open to new members"', 340, 341, 160, 36, Size=12, VerticalAlign='VerticalAlign.Middle'))
parts.append(ctl('uPlanOpen', 'Classic/Toggle', {'Default': 'Coalesce(' + PL_SEL + '.OpenToNew, true)', 'X': 500, 'Y': 344, 'Width': 90, 'Height': 30}))
PL_MONEY = lambda n: '(IsBlank(Trim(' + n + '.Text)) || (IsNumeric(' + n + '.Text) && Value(' + n + '.Text) >= 0))'
PL_CENTS = lambda n: 'If(IsBlank(Trim(' + n + '.Text)), Blank(), Round(Value(' + n + '.Text) * 100, 0))'
parts.append(button('uPlanSave', 'Save plan', 20, 387, 160, 36,
    'If(IsBlank(Trim(uPlanId.Text)) || !IsNumeric(uPlanHours.Text), Notify("Enter a plan id and its hours per month.", NotificationType.Warning), !(' + PL_MONEY('uPlanPrice') + ' && ' + PL_MONEY('uPlanCard') + ' && ' + PL_MONEY('uPlanRate') + '), Notify("Prices and the rate must be empty or a number from 0 up.", NotificationType.Warning), '
    'With({ex: LookUp(AvenuePlans, PlanId = Trim(uPlanId.Text))}, IfError(Patch(AvenuePlans, Coalesce(ex, Defaults(AvenuePlans)), {Title: Coalesce(ex.Title, Trim(uPlanId.Text)), FacilityId: ' + FAC + ', PlanId: Trim(uPlanId.Text), MonthlyHours: Value(uPlanHours.Text), ExtraHourRate: If(IsBlank(uPlanRate.Text), Blank(), Value(uPlanRate.Text)), '
    'PriceCents: ' + PL_CENTS('uPlanPrice') + ', CardPriceCents: ' + PL_CENTS('uPlanCard') + ', PlanGroup: {Value: uPlanGroup.Selected.Value}, OpenToNew: uPlanOpen.Value, Active: true}); Notify("Plan saved. An existing id is updated; its display name is kept.", NotificationType.Success), Notify("Could not save the plan.", NotificationType.Error))))',
    Visible='(' + P_VIS + ') && ' + CAN('ManageMembers')))
parts.append(label('uPlanHelp', '"Prices come from the client sheet (card = bank + 3 %, Q-M1). Changing a price here does not change Stripe prices or existing subscriptions (STR-06, Q-R2). Type a new id to add a plan."', 190, 383, 470, 50, Size=10, Color=SUBTLE))
parts.append(label('uReqHead', '"Required documents (Section B types: mobile kitchens only)"', 690, 60, 640, 30, FontWeight='FontWeight.Semibold'))
parts.append(label('uReqHelp', '"Leave empty until Flavors decides (Q-11). Nothing is assumed."', 690, 90, 640, 24, Size=11, Color='RGBA(96,94,92,1)'))
parts.append(gallery('uReqGal', 'Filter(AvenueRequiredDocTypes, FacilityId = ' + FAC + ', Active = true)', 690, 118, 640, 110, 36, [
    child('uReqItem', 'ThisItem.DocType.Value', 8, 4, 480, 28),
    ('uReqRemove', 'Classic/Button', {'Text': '"Remove"', 'X': 500, 'Y': 1, 'Width': 120, 'Height': 32, 'OnSelect': 'Patch(AvenueRequiredDocTypes, ThisItem, {Active: false}); Notify("No longer required.", NotificationType.Information)'})]))
parts.append(ctl('uReqType', 'Classic/DropDown', {'Items': DOC_TYPES, 'X': 690, 'Y': 236, 'Width': 220, 'Height': 36}))
parts.append(button('uReqAdd', 'Require', 920, 236, 120, 36,
    'If(!IsBlank(LookUp(AvenueRequiredDocTypes, DocType.Value = uReqType.Selected.Value && Active = true)), Notify("Already required.", NotificationType.Warning), IfError(Patch(AvenueRequiredDocTypes, Defaults(AvenueRequiredDocTypes), {Title: uReqType.Selected.Value, FacilityId: ' + FAC + ', DocType: {Value: uReqType.Selected.Value}, Active: true}); Notify("Now required.", NotificationType.Success), Notify("Could not save.", NotificationType.Error)))'))
def REQ_GAP(m): return 'Filter(' + req_types(m + '.PlanId') + ' As q, With({dd: ' + doc_on_file(m + '.MemberId', 'q.DocType.Value') + '}, IsBlank(dd) || dd.DocStatus.Value = "Expired"))'
parts.append(label('uMissHead', '"Members missing or expired on a required document"', 690, 285, 640, 30, FontWeight='FontWeight.Semibold'))
parts.append(gallery('uMissGal',
    'Filter(Filter(AvenueMembers, FacilityId = ' + FAC + ', Status.Value = "Active") As m, CountRows(' + REQ_GAP('m') + ') > 0)',
    690, 318, 640, 140, 40, [
    child('uMissName', 'Coalesce(ThisItem.BusinessName, ThisItem.MemberId)', 8, 4, 280, 28, FontWeight='FontWeight.Semibold'),
    child('uMissWhat', 'Concat(' + REQ_GAP('ThisItem') + ', ' + doc_label('DocType.Value') + ', ", ")', 290, 4, 330, 28, Size=12, Color='RGBA(164,38,44,1)')]))
parts.append(label('uAdjHead', '"Hours adjustment (staff or owner; recorded with who and why)"', 690, 470, 640, 30, FontWeight='FontWeight.Semibold'))
parts.append(ctl('uAdjMember', 'Classic/DropDown', {'Items': 'ForAll(SortByColumns(Filter(AvenueMembers, FacilityId = ' + FAC + '), "BusinessName", SortOrder.Ascending), {Value: BusinessName & " · " & MemberId, Id: MemberId})', 'X': 690, 'Y': 505, 'Width': 640, 'Height': 36}))
parts.append(ctl('uAdjHours', 'Classic/TextInput', {'Default': '""', 'HintText': '"Hours (+ add used, - give back)"', 'Format': 'TextFormat.Number', 'X': 690, 'Y': 550, 'Width': 200, 'Height': 36}))
parts.append(ctl('uAdjWhy', 'Classic/TextInput', {'Default': '""', 'HintText': '"Reason (required)"', 'X': 900, 'Y': 550, 'Width': 430, 'Height': 36}))
parts.append(button('uAdjSave', 'Record adjustment', 690, 598, 220, 38,
    'With({id: "adj-" & Text(GUID())}, IfError(Patch(AvenueHoursLedger, Defaults(AvenueHoursLedger), {Title: "Adjustment", FacilityId: ' + FAC + ', EntryId: id, ChargeKey: id, MemberId: Lower(uAdjMember.Selected.Id), BookingId: "", Period: ' + EPERIOD + ', Hours: Value(uAdjHours.Text), Reason: {Value: "Adjustment"}, Note: Trim(uAdjWhy.Text) & " (by " & User().Email & ")"}); Reset(uAdjHours); Reset(uAdjWhy); Notify("Adjustment recorded.", NotificationType.Success), Notify("Could not record the adjustment.", NotificationType.Error)))',
    DisplayMode='If(IsBlank(uAdjMember.Selected) || !IsNumeric(uAdjHours.Text) || Value(uAdjHours.Text) = 0 || IsBlank(Trim(uAdjWhy.Text)), DisplayMode.Disabled, DisplayMode.Edit)'))
parts.append(label('uAdjHelp', '"Counts in the staff dashboard hours. The member portal counts approved reservations, so it does not show adjustments yet."', 690, 642, 640, 40, Size=11, Color='RGBA(96,94,92,1)'))
_DY = 0

# ----- Tab 4: Dining tables (AvenueDiningTables, catalog). Never deleted: untick Active to retire. -----
_VIS = TB_VIS
TB_SEL = 'uTbGal.Selected'
parts.append(panel('uTbPanelList', 24, Y1, 520, H))
parts.append(head('uTbHead', '"Dining tables"', 44, Y1 + 12, 440, 16))
parts.append(gallery('uTbGal', 'SortByColumns(Filter(AvenueDiningTables, FacilityId = ' + FAC + '), "TableId", SortOrder.Ascending)', 32, Y1 + 48, 504, H - 64, 48, [
    child('uTbItem', 'ThisItem.TableId & " · " & Coalesce(Text(ThisItem.Seats), "?") & " seats" & If(ThisItem.Active, "", " · INACTIVE")', 8, 8, 460, 30, Color='If(ThisItem.Active, ' + TEXT + ', ' + SUBTLE + ')')]))
parts.append(panel('uTbPanelEdit', 560, Y1, 782, 300))
parts.append(head('uTbEditHead', '"Add or edit a table (select one on the left to load it)"', 580, Y1 + 12, 740, 16))
parts.append(ctl('uTbId', 'Classic/TextInput', {'Default': 'Coalesce(' + TB_SEL + '.TableId, "")', 'HintText': '"Table id, e.g. table-1"', 'X': 580, 'Y': Y1 + 56, 'Width': 260, 'Height': 36}))
parts.append(ctl('uTbSeats', 'Classic/TextInput', {'Default': 'If(IsBlank(' + TB_SEL + '), "", Text(' + TB_SEL + '.Seats))', 'HintText': '"Seats"', 'Format': 'TextFormat.Number', 'X': 850, 'Y': Y1 + 56, 'Width': 120, 'Height': 36}))
parts.append(label('uTbActLbl', '"Active"', 990, Y1 + 56, 60, 36, Size=12, VerticalAlign='VerticalAlign.Middle'))
parts.append(ctl('uTbActive', 'Classic/Toggle', {'Default': 'Coalesce(' + TB_SEL + '.Active, true)', 'X': 1050, 'Y': Y1 + 59, 'Width': 90, 'Height': 30}))
parts.append(button('uTbSave', 'Save table', 580, Y1 + 108, 180, 40,
    'If(IsBlank(Trim(uTbId.Text)) || !IsNumeric(uTbSeats.Text) || Value(uTbSeats.Text) < 1, Notify("Enter a table id and a seat count from 1.", NotificationType.Warning), IfError(Patch(AvenueDiningTables, Coalesce(LookUp(AvenueDiningTables, TableId = Lower(Trim(uTbId.Text))), Defaults(AvenueDiningTables)), '
    '{Title: Lower(Trim(uTbId.Text)), FacilityId: ' + FAC + ', TableId: Lower(Trim(uTbId.Text)), Seats: Value(uTbSeats.Text), Active: uTbActive.Value}); Notify("Table saved. An existing id is updated.", NotificationType.Success), Notify("Could not save the table.", NotificationType.Error)))',
    Visible='(' + TB_VIS + ') && ' + CAN('ManageEquipment')))
parts.append(hint('uTbHelp', '"Seat counts come from the client (Q-22: about 50 seats with the current set-up). To retire a table untick Active and Save; it is kept."', 580, Y1 + 160, 740, 40))

# ----- Tab 5: Support topics (AvenueSupportCategories). The member portal and the support flow read the Active titles. -----
_VIS = TP_VIS
TP_SEL = 'uTpGal.Selected'
TP_USED = 'CountRows(Filter(AvenueSupportCases, FacilityId = ' + FAC + ', Category = ' + TP_SEL + '.Title))'
parts.append(panel('uTpPanelList', 24, Y1, 520, H))
parts.append(head('uTpHead', '"Support topics members can choose"', 44, Y1 + 12, 440, 16))
parts.append(gallery('uTpGal', 'SortByColumns(Filter(AvenueSupportCategories, FacilityId = ' + FAC + '), "SortOrder", SortOrder.Ascending)', 32, Y1 + 48, 504, H - 64, 48, [
    child('uTpItem', 'Text(ThisItem.SortOrder) & ". " & ThisItem.Title & If(ThisItem.Active, "", " · hidden")', 8, 8, 460, 30, Color='If(ThisItem.Active, ' + TEXT + ', ' + SUBTLE + ')')]))
parts.append(panel('uTpPanelEdit', 560, Y1, 782, 340))
parts.append(head('uTpEditHead', 'If(IsBlank(' + TP_SEL + '), "Add a topic", "Edit: " & ' + TP_SEL + '.Title)', 580, Y1 + 12, 740, 16))
parts.append(hint('uTpTitleLbl', '"Topic Name"', 580, Y1 + 52, 300))
parts.append(hint('uTpOrderLbl', '"Order"', 890, Y1 + 52, 100))
parts.append(ctl('uTpTitle', 'Classic/TextInput', {'Default': 'Coalesce(' + TP_SEL + '.Title, "")', 'HintText': '"Topic, e.g. Billing"', 'X': 580, 'Y': Y1 + 76, 'Width': 300, 'Height': 36}))
parts.append(ctl('uTpOrder', 'Classic/TextInput', {'Default': 'If(IsBlank(' + TP_SEL + '), "", Text(' + TP_SEL + '.SortOrder))', 'HintText': '"Order"', 'Format': 'TextFormat.Number', 'X': 890, 'Y': Y1 + 76, 'Width': 100, 'Height': 36}))
parts.append(hint('uTpActLbl', '"Shown to Members"', 1000, Y1 + 52, 140))
parts.append(ctl('uTpActive', 'Classic/Toggle', {'Default': 'Coalesce(' + TP_SEL + '.Active, true)', 'X': 1000, 'Y': Y1 + 76, 'Width': 90, 'Height': 30}))
TP_OK = '!IsBlank(Trim(uTpTitle.Text)) && IsNumeric(uTpOrder.Text)'
# A topic in use keeps its title (cases store the text they were sent with), so Save refuses a rename then.
parts.append(button('uTpSave', 'Save changes', 580, Y1 + 128, 170, 40,
    'If(' + TP_USED + ' > 0 && Trim(uTpTitle.Text) <> ' + TP_SEL + '.Title, Notify("Cases use this topic, so it cannot be renamed. Hide it and add a new topic instead.", NotificationType.Warning), IfError(Patch(AvenueSupportCategories, LookUp(AvenueSupportCategories, ID = ' + TP_SEL + '.ID), {Title: Left(Trim(uTpTitle.Text), 255), SortOrder: Value(uTpOrder.Text), Active: uTpActive.Value}); Notify("Topic saved.", NotificationType.Success), Notify("Could not save the topic.", NotificationType.Error)))',
    DisplayMode='If(!IsBlank(' + TP_SEL + ') && ' + TP_OK + ', DisplayMode.Edit, DisplayMode.Disabled)'))
parts.append(button2('uTpAdd', 'Add as new topic', 760, Y1 + 128, 190, 40,
    'If(!IsBlank(LookUp(AvenueSupportCategories, FacilityId = ' + FAC + ' && Title = Trim(uTpTitle.Text))), Notify("That topic already exists.", NotificationType.Warning), IfError(Patch(AvenueSupportCategories, Defaults(AvenueSupportCategories), {Title: Left(Trim(uTpTitle.Text), 255), FacilityId: ' + FAC + ', SortOrder: Value(uTpOrder.Text), Active: uTpActive.Value}); Notify("Topic added.", NotificationType.Success), Notify("Could not add the topic.", NotificationType.Error)))',
    DisplayMode='If(' + TP_OK + ', DisplayMode.Edit, DisplayMode.Disabled)'))
# Delete: owner only (UI gate, not security) and only when no support case uses the topic; otherwise hide it (Active off).
parts.append(button('uTpDelete', 'Delete (owner, unused only)', 960, Y1 + 128, 260, 40,
    'If(' + TP_USED + ' > 0, Notify("Cases use this topic: untick Shown to members instead.", NotificationType.Warning), IfError(Remove(AvenueSupportCategories, LookUp(AvenueSupportCategories, ID = ' + TP_SEL + '.ID)); Notify("Topic deleted.", NotificationType.Information), Notify("Could not delete the topic.", NotificationType.Error)))',
    DisplayMode='If(!IsBlank(' + TP_SEL + ') && ' + TP_USED + ' = 0, DisplayMode.Edit, DisplayMode.Disabled)', Visible='(' + TP_VIS + ') && ' + OWNER_SN_EARLY,
    Fill=SURFACE, Color=BAD, BorderColor=BAD, BorderThickness=1, HoverFill=BADTINT, HoverColor=BAD, PressedFill=BADTINT))
parts.append(hint('uTpHelp', 'If(IsBlank(' + TP_SEL + '), "", Text(' + TP_USED + ') & " support cases use this topic. ") & "A topic in use cannot be renamed or deleted (cases keep the text they were sent with); hide it instead. The support flow accepts only topics shown to members."', 580, Y1 + 180, 740, 56))
_DY, _VIS = 0, None
write('setup.pa.yaml', parts)


# ---------- Schedule board (Screen19), UI v2 (2 Dec 2026): toolbar, then Day by equipment / 7-day overview / Calendar ----------
# Times follow TIME_RULE (helpers f_local / f_day_start above).
_DY, _VIS = 0, None
WEEK = 'Coalesce(varScheduleWeek, false)'
MONTH = 'Coalesce(varSchedMonth, false)'
SCH_DAY = 'Coalesce(varSchedDay, ' + E_TODAY + ')'
# Delegable part: Filter on FacilityId, Status, StartUtc, EndUtc inside With(). The equipment match below it runs locally on that one day.
SCH_DAY_BOOKINGS = 'With({s: ' + f_day_start(SCH_DAY) + ', e: ' + f_day_start('DateAdd(' + SCH_DAY + ', 1, TimeUnit.Days)') + '}, Filter(AvenueBookings, FacilityId = ' + FAC + ', Status.Value = "Approved", StartUtc < e, EndUtc > s))'
SCH_ON_UNIT = 'Filter(' + SCH_DAY_BOOKINGS + ' As b, b.Space.Value = "Whole facility" || CountRows(Filter(Split(b.EquipmentIds, ";"), Trim(Value) = schUnits.Selected.Id)) > 0)'
MSTART = 'DateAdd(' + SCH_DAY + ', 1 - Day(' + SCH_DAY + '), TimeUnit.Days)'
GSTART = 'DateAdd(' + MSTART + ', -(Weekday(' + MSTART + ') - 1), TimeUnit.Days)'
# The grid shows 42 days from GSTART; the data covers 42 days either side too, so a click on a next- or last-month day shows real counts.
LOADM = 'ClearCollect(colMonth, With({s: ' + f_day_start(GSTART) + ', e: ' + f_day_start('DateAdd(' + GSTART + ', 42, TimeUnit.Days)') + '}, Filter(AvenueBookings, FacilityId = ' + FAC + ', Status.Value = "Approved", StartUtc < DateAdd(e, 42, TimeUnit.Days), EndUtc > DateAdd(s, -42, TimeUnit.Days))))'
DV = '!' + WEEK + ' && !' + MONTH          # day by equipment
WV = WEEK + ' && !' + MONTH                # 7-day overview
TW = 'Parent.TemplateWidth'
NP = '!(' + PHONE + ')'
ONE = 'App.Width < 900'                    # day view: units and reservations stacked below this width
STATUS_T = 'Switch(ThisItem.Status.Value, "Pending", "Waiting", "Approved", "Approved", "Declined", "Declined", "Cancelled", "Cancelled", ThisItem.Status.Value)'
STATUS_TONE = 'Switch(ThisItem.Status.Value, "Pending", "wait", "Approved", "ok", "Declined", "bad", "mute")'
WHO = 'Coalesce(LookUp(AvenueMembers, MemberId = ThisItem.MemberId).BusinessName, ThisItem.MemberId)'
WHAT = 'ThisItem.Space.Value & If(IsBlank(ThisItem.EquipmentIds), "", " · " & CountRows(Filter(Split(ThisItem.EquipmentIds, ";"), !IsBlank(Trim(Value)))) & " items")'
END_I = 'Coalesce(ThisItem.ActualEndUtc, ThisItem.EndUtc)'

# ---- toolbar ----
PREV_GO = 'Set(varSchedDay, If(' + MONTH + ', DateAdd(' + SCH_DAY + ', -1, TimeUnit.Months), DateAdd(' + SCH_DAY + ', If(' + WEEK + ', -7, -1), TimeUnit.Days))); If(' + MONTH + ', ' + LOADM + ')'
NEXT_GO = 'Set(varSchedDay, If(' + MONTH + ', DateAdd(' + SCH_DAY + ', 1, TimeUnit.Months), DateAdd(' + SCH_DAY + ', If(' + WEEK + ', 7, 1), TimeUnit.Days))); If(' + MONTH + ', ' + LOADM + ')'
PH1 = f'If({PHONE}, 1, 0)'
b_prev = pbtn('schPrev', 'If(' + MONTH + ', "← Month", If(' + WEEK + ', "← Week", "← Day"))', PREV_GO, kind='out', label='← Month', fp=PH1)
b_today = pbtn('schToday', 'Today', 'Set(varSchedDay, ' + E_TODAY + '); If(' + MONTH + ', ' + LOADM + ')', kind='out', fp=PH1)
b_next = pbtn('schNextDay', 'If(' + MONTH + ', "Month →", If(' + WEEK + ', "Week →", "Day →"))', NEXT_GO, kind='out', label='Month →', fp=PH1)
b_ref = pbtn('schRefresh', 'Refresh', 'Refresh(AvenueBookings); Refresh(AvenueEquipment); Refresh(AvenueMembers); Refresh(AvenueFacilities); If(' + MONTH + ', ' + LOADM + ')', kind='out', fp=PH1)
navb = box('schNavB', [b_prev, b_today, b_next, b_ref], d='h', gap=8, w=sum(b.props['Width'] for b in (b_prev, b_today, b_next, b_ref)) + 24)
date = pick('schDate', 'Classic/DatePicker', {'DefaultDate': SCH_DAY, 'OnChange': 'Set(varSchedDay, schDate.SelectedDate); If(' + MONTH + ', ' + LOADM + ')'}, h=f'If({PHONE}, 44, 36)', w=200)
navt = rowcol('schNavT', [date, navb], row_if=NP, gap=8, w=200 + 8 + navb.props['Width'])


def vbtn(name, text, label, go, on_):
    return pbtn(name, text, go, kind='out', label=label, fp=PH1,
                style=dict(Fill=f'If({on_}, {INK}, {SURFACE})', Color=f'If({on_}, RGBA(255,255,255,1), {INK})', HoverFill=f'If({on_}, {INK2}, {PAGE})', HoverColor=f'If({on_}, RGBA(255,255,255,1), {INK})',
                           PressedFill=INK2, BorderColor=f'If({on_}, {INK}, {_c("D5DCE0")})'))
v_cal = vbtn('schMonthView', 'Calendar', 'Calendar', 'Set(varSchedMonth, true); Set(varScheduleWeek, false); ' + LOADM, MONTH)
v_day = vbtn('schDayView', f'If({PHONE}, "By Equipment", "Day by Equipment")', 'Day by Equipment', 'Set(varScheduleWeek, false); Set(varSchedMonth, false)', DV)
v_week = vbtn('schWeekView', f'If({PHONE}, "7 Days", "7-Day Overview")', '7-Day Overview', 'Set(varScheduleWeek, true); Set(varSchedMonth, false)', WV)
views = box('schViews', [v_cal, v_day, v_week], d='h', gap=8, w=sum(b.props['Width'] for b in (v_cal, v_day, v_week)) + 16)
BARW = navt.props['Width'] + views.props['Width'] + 16
bar = flat('schBar', [rowcol('schBarR', [navt, txt('schBarGap', '""', one_line=True, fp=f'If(schBarR.Width >= {BARW}, 1, 0)', vis=f'schBarR.Width >= {BARW}'), views], min_w=BARW, gap=16)])
dayhead = txt('schDayHead', 'If(' + MONTH + ', Text(' + SCH_DAY + ', "mmmm yyyy"), If(' + WEEK + ', "Seven days from " & Text(' + SCH_DAY + ', "ddd d mmm"), Text(' + SCH_DAY + ', "dddd d mmmm yyyy")))', pt=PT['title'], bold=True, color=INK)

# ---- day by equipment: units, and the selected unit's reservations ----
PW = max(tpx(x, PT['pill'], True) for x in ['Free', '99 reservations']) + 24
units_card = flat('schUnitsCard', [
    box('schUnitH', [txt('schUnitHead', '"Equipment"', pt=PT['h3'], bold=True),
                     txt('schUnitHelp', '"Select a unit. The tag shows how many approved reservations it has that day."', pt=PT['small'], color=SUBTLE)], d='v', gap=4, pad=(16, 12, 12, 12)),
    rule('schUnitL'),
    gal('schUnits',
        'With({day: ' + SCH_DAY_BOOKINGS + '}, ForAll(SortByColumns(Filter(AvenueEquipment, FacilityId = ' + FAC + ', Active = true), "SortOrder", SortOrder.Ascending) As q, {Id: q.EquipmentId, Name: q.Title, Cat: q.Category.Value, Photo: q.PhotoUrl, N: CountRows(Filter(day As b, b.Space.Value = "Whole facility" || CountRows(Filter(Split(b.EquipmentIds, ";"), Trim(Value) = q.EquipmentId)) > 0))}))',
        80, gthumb('schUnit', 'ThisItem.Photo', 'ThisItem.Cat', 12, 12) + [
            gtxt('schUnitName', 'ThisItem.Name', 72, 10, f'{TW} - 72 - 12', bold=True, Wrap='true', AutoHeight='true', Height=lh(PT['body']), OnSelect='Select(Parent)'),
            gtxt('schUnitCat', 'Coalesce(ThisItem.Cat, "Equipment")', 72, 'schUnitName.Y + schUnitName.Height + 2', f'{TW} - 72 - 12 - {PW} - 8', pt=PT['small'], color=SUBTLE),
            gpill('schUnitN', 'If(ThisItem.N = 0, "Available", ThisItem.N & If(ThisItem.N = 1, " reservation", " reservations"))', 'If(ThisItem.N = 0, "ok", "wait")', ['Available', '99 reservations'], f'{TW} - 12 - {PW}', 'schUnitName.Y + schUnitName.Height - 1')],
        fill_sel=f'If(ThisItem.IsSelected, {TEALSEL}, {CLEAR})')],
    d='v', w='If(App.Width < 1200, 340, 400)', fp=0)
book_card = flat('schBookCard', [
    box('schBookH', [txt('schBookHead', 'If(IsBlank(schUnits.Selected), "Select a unit", schUnits.Selected.Name)', pt=PT['h3'], bold=True),
                     txt('schBookSub', '"Approved reservations that day: when the member may come in, the reserved time, and the free clean-up window."', pt=PT['small'], color=SUBTLE)], d='v', gap=4, pad=(16, 12, 12, 12)),
    rule('schBookL'),
    gal('schBookings', 'SortByColumns(' + SCH_ON_UNIT + ', "StartUtc", SortOrder.Ascending)', 120, [
        gtxt('schWho', WHO, 12, 10, f'{TW} - 12 - 12 - 124 - 8', bold=True),
        gpill('schChip', STATUS_T, STATUS_TONE, ['Waiting', 'Approved', 'Declined', 'Cancelled'], f'{TW} - 12 - 124', 10),
        gtxt('schWhen', f_when('ThisItem.StartUtc', END_I) + ' & If(IsBlank(ThisItem.ActualEndUtc), "", " (departure corrected)")', 12, 34, f'{TW} - 12 - 12'),
        gtxt('schWin', 'Substitute(' + f_window('ThisItem.StartUtc', END_I, short=True) + ', " · ", "  ·  ")', 12, 56, f'{TW} - 12 - 12', pt=PT['small'], color=SUBTLE),
        gtxt('schStatus', 'If(Now() < ThisItem.StartUtc, "Upcoming", If(Now() < ' + END_I + ', "In progress", "Finished")) & " · " & ThisItem.Space.Value & If(IsBlank(ThisItem.CancelRequestedAt), "", " · cancel requested") & If(ThisItem.ExtensionDecision = "Pending", " · additional hours requested", "")', 12, 76, f'{TW} - 12 - 12', pt=PT['small'], color=SUBTLE),
        gtxt('schType', 'If(IsBlank(ThisItem.ReservationType.Value), "", "Type: " & ThisItem.ReservationType.Value)', 12, 94, f'{TW} - 12 - 12', pt=PT['small'], color=SUBTLE)]),
    box('schEmptyB', [txt('schEmpty', 'If(!IsBlank(schUnits.Selected) && CountRows(schBookings.AllItems) = 0, "No approved reservations for this unit on this day.", "")', pt=PT['small'], color=SUBTLE)],
        d='v', pad=(12, 12, 4, 12), vis='!IsBlank(schUnits.Selected) && CountRows(schBookings.AllItems) = 0'),
    box('schNoteB', [txt('schNote', '"Whole-facility reservations show on every unit. Times are in ' + TZ_WORD + '. Pending requests are not shown here; they are on Requests."', pt=PT['small'], color=SUBTLE)], d='v', pad=(8, 12, 16, 12))],
    d='v', fp=f'If({ONE}, 0, 1)')
day_row = rowcol('schDayRow', [units_card, book_card], row_if='!(' + ONE + ')', gap=24, items_row='Start', vis=DV)

# ---- 7-day overview ----
blocks = []
for i in range(7):
    week_day = 'DateAdd(' + SCH_DAY + ', ' + str(i) + ', TimeUnit.Days)'
    week_next = 'DateAdd(' + SCH_DAY + ', ' + str(i + 1) + ', TimeUnit.Days)'
    week_items = 'With({s: ' + f_day_start(week_day) + ', e: ' + f_day_start(week_next) + '}, Filter(AvenueBookings, FacilityId = ' + FAC + ', Status.Value = "Approved", StartUtc < e, EndUtc > s))'
    wd = pbtn('schWeekDay' + str(i), 'x', 'Set(varSchedDay, ' + week_day + '); Set(varScheduleWeek, false)', kind='pri', label='Wed 30 Nov',
              style=dict(Fill=INK, Color='RGBA(255,255,255,1)', HoverFill=INK2, PressedFill=INK2, HoverColor='RGBA(255,255,255,1)'))
    wd.props['Text'] = 'Text(' + week_day + ', "ddd d mmm")'      # btn() quotes plain text, so the formula is set here
    blocks.append(box(f'schWk{i}', [
        wd,
        gal('schWeekBookings' + str(i), 'SortByColumns(' + week_items + ', "StartUtc", SortOrder.Ascending)', 78, [
            gtxt('schWeekTime' + str(i), f_local('ThisItem.StartUtc', 'h:mm AM/PM') + ' & Char(160) & "–" & Char(160) & ' + f_local(END_I, 'h:mm AM/PM'), 8, 6, f'{TW} - 16', pt=PT['small'], bold=True),
            gtxt('schWeekMember' + str(i), WHO, 8, 28, f'{TW} - 16', pt=PT['small']),
            gtxt('schWeekDetails' + str(i), WHAT, 8, 50, f'{TW} - 16', pt=PT['small'], color=SUBTLE)])],
        d='v', gap=8, fp=f'If(schWeekRow.Width >= 980, 1, 0)'))
week_row = rowcol('schWeekRow', blocks, min_w=980, gap=12, gapv=24, items_row='Start')
week_card = flat('schWeekCard', [
    box('schWeekH', [txt('schWeekHead', '"The week at a glance"', pt=PT['h3'], bold=True),
                     txt('schWeekHelp', '"Approved reservations · select a date for the equipment view · times in ' + TZ_WORD + '"', pt=PT['small'], color=SUBTLE)], d='v', gap=4, pad=(16, 12, 12, 12)),
    rule('schWeekL'),
    box('schWeekBody', [week_row], d='v', pad=(16, 0, 8, 0)),
    box('schWeekNoteB', [txt('schWeekNote', '"Showing approved reservations only. Pending requests remain in Requests. Verify large-list limits before operational use."', pt=PT['small'], color=SUBTLE)], d='v', pad=(4, 12, 16, 12))],
    d='v', vis=WV)

# ---- calendar ----
rows = []
for r in range(6):
    cells = []
    for c in range(7):
        d = 'DateAdd(' + GSTART + ', ' + str(r * 7 + c) + ', TimeUnit.Days)'
        n = 'CountRows(Filter(colMonth, StartUtc < ' + f_day_start('DateAdd(' + d + ', 1, TimeUnit.Days)') + ', EndUtc > ' + f_day_start(d) + '))'
        sel = 'Text(' + d + ', "yyyymmdd") = Text(' + SCH_DAY + ', "yyyymmdd")'
        e = pbtn('schMonthCell' + str(r * 7 + c), f'Text(Day({d})) & If({n} > 0, Char(10) & {n} & If({PHONE}, "", If({n} = 1, " reservation", " reservations")), "")', 'Set(varSchedDay, ' + d + ')', kind='out', label='99 reservations', fp=1,
                 style=dict(Fill='If(' + sel + ', ' + INK + ', If(' + n + ' > 0, ' + TINT['ok'] + ', ' + SURFACE + '))',
                            Color='If(' + sel + ', RGBA(255,255,255,1), If(Month(' + d + ') <> Month(' + SCH_DAY + '), ' + SUBTLE + ', ' + TEXT + '))',
                            HoverFill=TEALSEL, HoverColor=INK, Size=PT['small'], RadiusTopLeft=8, RadiusTopRight=8, RadiusBottomLeft=8, RadiusBottomRight=8))
        e.props['Height'] = f'If({PHONE}, 52, 64)'
        e.props['Text'] = f'Text(Day({d})) & If({n} > 0, Char(10) & {n} & If({PHONE}, "", If({n} = 1, " reservation", " reservations")), "")'
        cells.append(e)
    rows.append(box(f'schMonthR{r}', cells, d='h', gap=4))
dow = box('schDow', [txt('schMonthDow' + str(c), '"' + nm + '"', pt=PT['small'], bold=True, color=SUBTLE, align='Center', fp=1) for c, nm in enumerate(['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'])], d='h', gap=4)
cal_card = flat('schCalCard', [
    box('schMonthH', [txt('schMonthHead', '"Shared calendar"', pt=PT['h3'], bold=True),
                      txt('schMonthHelp', '"Approved reservations only. Select a day to see who has what. Times in ' + TZ_WORD + '."', pt=PT['small'], color=SUBTLE)], d='v', gap=4, pad=(16, 12, 12, 12)),
    rule('schMonthL'),
    box('schGrid', [dow] + rows, d='v', gap=4, pad=(12, 0, 16, 0))],
    d='v', fp='If(!(App.Width < 1000), 1, 0)')
day_card = flat('schDayCard', [
    box('schMonthDayH', [txt('schMonthDayHead', 'Text(' + SCH_DAY + ', "dddd d mmmm")', pt=PT['h3'], bold=True)], d='v', pad=(16, 12, 12, 12)),
    rule('schMonthDayL'),
    gal('schMonthDay', 'SortByColumns(' + SCH_DAY_BOOKINGS + ', "StartUtc", SortOrder.Ascending)', 100, [
        gtxt('schMonthWho', WHO, 12, 10, f'{TW} - 12 - 12', bold=True),
        gtxt('schMonthWhen', f_when('ThisItem.StartUtc', END_I), 12, 34, f'{TW} - 12 - 12'),
        gtxt('schMonthWin', 'Substitute(' + f_window('ThisItem.StartUtc', END_I, short=True) + ', " · ", "  ·  ")', 12, 56, f'{TW} - 12 - 12', pt=PT['small'], color=SUBTLE),
        gtxt('schMonthWhat', WHAT, 12, 76, f'{TW} - 12 - 12', pt=PT['small'], color=SUBTLE)]),
    box('schMonthEmptyB', [txt('schMonthEmpty', 'If(CountRows(schMonthDay.AllItems) = 0, "No approved reservations this day. The kitchen is available.", "")', pt=PT['small'], color=SUBTLE)],
        d='v', pad=(12, 12, 16, 12), vis='CountRows(schMonthDay.AllItems) = 0')],
    d='v', w='If(App.Width < 1200, 320, 380)')
month_row = rowcol('schMonthRow', [cal_card, day_card], row_if='!(App.Width < 1000)', gap=24, items_row='Start', vis=MONTH)

sch_tz = [txt('schTz', '"' + TZ_TITLE.strip(' ·') + '"', pt=PT['small'], color=SUBTLE, one_line=True, w=tpx(TZ_TITLE, PT['small']) + 8, align='Right', vis=TZ_VIS)]
root = shell_v2('sch', 'Screen19', 'Schedule', [bar, dayhead, day_row, week_card, month_row], right=sch_tz, key='schedule')
write_v2('schedule.pa.yaml', root, [])


# ---------- Requests (Screen1): waiting requests left, details and decision right ----------
Y0 = cy('Screen1')
SEL = 'galQueue.Selected'
RQ_IDS = 'Split(' + SEL + '.EquipmentIds, ";")'
# Prep tables and the fridge are interchangeable and assigned by the portal from approved reservations only, so two waiting
# requests often carry the same ones. They are not compared by id; Approve assigns free ones (RQ_ALLOC) and refuses when too few are free.
RQ_CAT = 'LookUp(AvenueEquipment, EquipmentId = Trim(Value)).Category.Value'
RQ_FIXED = 'Filter(' + RQ_IDS + ', !(' + RQ_CAT + ' in ["Prep table", "Fridge"]))'
RQ_CONF = conflicts(SEL + '.StartUtc', SEL + '.EndUtc', RQ_FIXED, fac=SEL + '.FacilityId')
RQ_HELD = 'ForAll(Split(Concat(Filter(AvenueBookings, FacilityId = ' + SEL + '.FacilityId, Status.Value = "Approved", StartUtc < ' + SEL + '.EndUtc, EndUtc > ' + SEL + '.StartUtc), EquipmentIds & ";"), ";"), Trim(Value))'
RQ_FREE = 'Sort(Filter(AvenueEquipment, FacilityId = ' + SEL + '.FacilityId, Category.Value = "{c}", Active = true, !(EquipmentId in held)), ThisRecord.SortOrder)'
RQ_SPACE = ('CountRows(Filter(AvenueBookings, FacilityId = ' + SEL + '.FacilityId, Status.Value = "Approved", StartUtc < ' + SEL + '.EndUtc, EndUtc > ' + SEL + '.StartUtc, '
            'Space.Value = "Whole facility" || ' + SEL + '.Space.Value = "Whole facility" || (Space.Value = "Dining" && ' + SEL + '.Space.Value = "Dining"))) > 0')
def rq_with(body):
    return ('With({held: ' + RQ_HELD + '}, With({nPrep: CountRows(Filter(' + RQ_IDS + ', ' + RQ_CAT + ' = "Prep table")), wantFridge: CountRows(Filter(' + RQ_IDS + ', ' + RQ_CAT + ' = "Fridge")) > 0, '
            'freePrep: ' + RQ_FREE.format(c='Prep table') + ', freeFridge: ' + RQ_FREE.format(c='Fridge') + ', clash: ' + RQ_SPACE + ', past: ' + SEL + '.StartUtc < Now()}, ' + body + '))')
RQ_WHY = ('If(past, "This request\'s start time has passed. Decline it.", clash, "The dining room or the whole facility is reserved then.", CountRows(freePrep) < nPrep, "Only " & CountRows(freePrep) & " prep tables are free then.", '
          'wantFridge && CountRows(freeFridge) = 0, "Both refrigerators are in use then.", "")')
RQ_N = 'CountRows(' + RQ_CONF + ')'
BIZ = 'Coalesce(LookUp(AvenueMembers, MemberId = {m}).BusinessName, {m})'
# The member's note sent with "Ask to cancel / Withdraw" (their own AvenueBookingRequests item, CancelBookingId = the reservation).
CANCEL_MSG = lambda b: 'Coalesce(LookUp(AvenueBookingRequests, CancelBookingId = ' + b + '.BookingId && !IsBlank(Message)).Message, "no message")'
W = '!IsBlank(' + SEL + '.CancelRequestedAt)'   # a waiting request the member asked to withdraw
_DY, _VIS = 0, None
# v2 layout (2 Dec 2026): list left, detail right; below 900 px wide the list and the detail are two views (back icon).
# The decision (note, Decline, Approve / Withdraw) sits in the detail header (below 600 px: under the checks). All decision formulas are unchanged.
V = '!IsBlank(' + SEL + ')'
N_WAIT = 'CountRows(Filter(AvenueBookings, Status.Value = "Pending"))'
SHOW_LIST = f'!({RQ_ONE}) || !Coalesce(varRqDetail, false)'
SHOW_DET = f'!({RQ_ONE}) || Coalesce(varRqDetail, false)'
BACK = 'Set(varRqDetail, false)'
EQ_NAMES = 'Concat(Split(' + SEL + '.EquipmentIds, ";"), Coalesce(LookUp(AvenueEquipment, EquipmentId = Trim(Value)).Title, Value), " · ")'
EQ_N = 'CountRows(Filter(Split(' + SEL + '.EquipmentIds, ";"), !IsBlank(Trim(Value))))'
OVERLAPS = 'Filter(AvenueCalendar, FacilityId = ' + SEL + '.FacilityId, StartUtc < ' + SEL + '.EndUtc, EndUtc > ' + SEL + '.StartUtc)'
APPROVE_GO = rq_with('If(' + RQ_N + ' > 0 || past || clash || CountRows(freePrep) < nPrep || (wantFridge && CountRows(freeFridge) = 0), Notify("This request cannot be approved as it stands. Decline it with a reason.", NotificationType.Warning), '
                     'IfError(Patch(AvenueBookings, ' + SEL + ', {Status: {Value: "Approved"}, DecidedBy: User().Email, DecidedAt: Now(), OverlapNote: txtNote.Text, '
                     'EquipmentIds: With({ids: Concat(' + RQ_FIXED + ', Trim(Value) & ";") & Concat(FirstN(freePrep, nPrep), EquipmentId & ";") & If(wantFridge, First(freeFridge).EquipmentId, "")}, If(Right(ids, 1) = ";", Left(ids, Len(ids) - 1), ids))}); '
                     'Set(varRqNote, ""); Reset(txtNote); ' + REFRESH_BOOKINGS + '; Set(varRqDetail, false); Notify("Approved. It appears on the shared calendar shortly.", NotificationType.Success), Notify("Could not approve the request. Try again.", NotificationType.Error)))')
APPROVE_MODE = rq_with('If(' + RQ_N + ' > 0 || past || clash || CountRows(freePrep) < nPrep || (wantFridge && CountRows(freeFridge) = 0), DisplayMode.Disabled, DisplayMode.Edit)')
DECLINE_GO = ('Patch(AvenueBookings, ' + SEL + ', {Status: {Value: "Declined"}, DecidedBy: User().Email, DecidedAt: Now(), OverlapNote: txtNote.Text}); Set(varRqNote, ""); Reset(txtNote); ' + REFRESH_BOOKINGS +
              '; Set(varRqDetail, false); Notify("Declined.", NotificationType.Information)')
WITHDRAW_GO = ('IfError(Patch(AvenueBookings, ' + SEL + ', {Status: {Value: "Cancelled"}, CancelRequestedAt: Blank(), DecidedBy: User().Email, DecidedAt: Now(), OverlapNote: Coalesce(Trim(txtNote.Text), "Withdrawn at the member\'s request")}); Set(varRqNote, ""); Reset(txtNote); ' + REFRESH_BOOKINGS + '; '
               'Set(varRqDetail, false); Notify("Request withdrawn. The member sees it as cancelled.", NotificationType.Success), Notify("Could not update the request.", NotificationType.Error))')


def rq_actions(sfx, vis, h=40, fp=0):
    """Decline + Approve (or Withdraw when the member asked to withdraw). sfx keeps control names unique (header / phone row)."""
    return [btn('btnDecline' + sfx, 'Decline', DECLINE_GO, kind='bad', h=h, vis=f'{vis} && !{W}', fp=fp),
            btn('btnApprove' + sfx, 'Approve', APPROVE_GO, h=h, vis=f'{vis} && !{W}', fp=fp, style={'DisplayMode': APPROVE_MODE}),
            btn('btnWithdraw' + sfx, 'Withdraw request', WITHDRAW_GO, h=h, vis=f'{vis} && {W}', fp=fp)]


# ---- list ----
TW = 'Parent.TemplateWidth'
# [PROPOSED] First come, first served (developer, 8 Dec 2026): the queue is oldest request first, and a request that overlaps another
# member's waiting request on the same fixed equipment (prep tables and the fridge are interchangeable, as in RQ_FIXED), the dining
# room or the whole facility says whether it came first. Information only: staff still decide (BKG-04/05).
FIRST_MINE = ('ForAll(Filter(Split(ThisItem.EquipmentIds, ";"), !IsBlank(Trim(Value)) && !(LookUp(AvenueEquipment, EquipmentId = Trim(Value)).Category.Value in ["Prep table", "Fridge"])), '
              '{Value: Trim(Value)})')
FIRST_RIVALS = ('Filter(Filter(AvenueBookings, FacilityId = ThisItem.FacilityId, Status.Value = "Pending", StartUtc < ThisItem.EndUtc, EndUtc > ThisItem.StartUtc) As o, '
                'Lower(o.MemberId) <> Lower(ThisItem.MemberId) && (o.Space.Value = "Whole facility" || ThisItem.Space.Value = "Whole facility" || '
                '(o.Space.Value = "Dining" && ThisItem.Space.Value = "Dining") || CountRows(Filter(Split(o.EquipmentIds, ";"), Trim(Value) in mine.Value)) > 0))')
FIRST_AT = 'Coalesce(ThisItem.RequestedAt, ThisItem.Created)'
FIRST_TXT = ('With({mine: ' + FIRST_MINE + '}, With({r: ' + FIRST_RIVALS + '}, If(CountRows(r) = 0, "", '
             'With({f: First(SortByColumns(Filter(r, Coalesce(RequestedAt, Created) < ' + FIRST_AT + ' || (Coalesce(RequestedAt, Created) = ' + FIRST_AT + ' && ID < ThisItem.ID)), "RequestedAt", SortOrder.Ascending))}, '
             'If(IsBlank(f), "Requested first", "Requested after " & ' + BIZ.format(m='f.MemberId') + ' & ", " & ' + f_local('Coalesce(f.RequestedAt, f.Created)', 'ddd d mmm, h:mm AM/PM') + ')))))')
OVERLAP_NOTE = 'Another member reserved this equipment first.'   # [PROPOSED] optional decline note (developer, 8 Dec 2026)
# Option A refined (10 Dec 2026): list card (count and refresh, column head, rows on three lines + the first-come line) and record card (header with
# Decline / Approve, facts strip, Equipment with pictures and an Available / Reserved word, Entry and Clean-up, Checks, Note to the Member, footer
# repeating the decision; on a phone the decision sits in a bar pinned above the bottom navigation). Decision formulas unchanged.
SPACE_OF = lambda r: 'If(' + r + '.Space.Value = "Whole facility", "Whole kitchen", ' + r + '.Space.Value)'
q_rows = [
    El('rqRowBar', 'Label', {'Text': '""', 'X': 0, 'Y': 0, 'Width': 3, 'Height': 'Parent.TemplateHeight', 'Fill': INK, 'Visible': f'ThisItem.IsSelected && !({RQ_ONE})'}),
    gtxt('lblRowMember', BIZ.format(m='ThisItem.MemberId'), 16, 14, f'{TW} - 16 - 16 - 124 - 12', bold=True),
    gpill('rqRowChip', 'If(IsBlank(ThisItem.CancelRequestedAt), "Waiting", "Withdraw asked")', 'If(IsBlank(ThisItem.CancelRequestedAt), "wait", "bad")', ['Waiting', 'Withdraw asked'],
          f'{TW} - 16 - Self.Width', 12),
    gtxt('lblRowWhen', nb(f_when('ThisItem.StartUtc', 'ThisItem.EndUtc')), 16, 38, f'{TW} - 32', pt=PT['label'], color=SUBTLE),
    gtxt('lblRowWin', SPACE_OF('ThisItem') + ' & If(ThisItem.Space.Value = "Dining", ", " & ThisItem.PeopleCount & " people", '
         '", " & CountRows(Filter(Split(ThisItem.EquipmentIds, ";"), !IsBlank(Trim(Value)))) & " items") & If(IsBlank(ThisItem.ReservationType.Value), "", ", " & ThisItem.ReservationType.Value)',
         16, 58, f'{TW} - 32', pt=PT['small'], color=SUBTLE),
    gtxt('lblRowFirst', FIRST_TXT, 16, 76, f'{TW} - 32', pt=PT['small'], bold=True, color=f'If(StartsWith(Self.Text, "Requested first"), {OKTEXT}, {WAIT})')]
q_tools = [box('rqListH', [txt('lblQueueHead', '"Waiting for approval"', pt=PT['h3'], bold=True, color=INK, fp=1),
                           spill('rqListN', N_WAIT, 'gold', ['999']),
                           box('rqRefB', [img('rqRefI', 'arrow_sync', 'teal', 18, onselect='Refresh(AvenueBookings); Refresh(AvenueCalendar); Refresh(AvenueEquipment); Refresh(AvenueFacilities)')],
                               d='h', justify='Center', items='Center', fill=SURFACE, border=True, r=8, w=36, h=36)], d='h', gap=12)]
q_list = list_card('rqList', q_tools, ('Member and Time', 'Status'), [
    gal('galQueue', 'SortByColumns(Filter(AvenueBookings, Status.Value = "Pending"), "RequestedAt", SortOrder.Ascending)', 100, q_rows,
        fill_sel=f'If(ThisItem.IsSelected && !({RQ_ONE}), {TEALSEL}, {CLEAR})', onselect='Set(varRqDetail, true)'),
    box('rqListF', [txt('rqListFT', f'If({N_WAIT} = 0, "Nothing is waiting for approval.", "That is everything waiting. New requests appear here within a minute.")', pt=PT['small'], color=SUBTLE)],
        d='v', pad=(12, 16, 14, 16))], vis=SHOW_LIST, one=RQ_ONE)


def fact(name, cap, val):
    return box(name, [txt(name + 'C', f'"{cap}"', pt=PT['small'], bold=True, color=SUBTLE), txt(name + 'V', val, pt=PT['body'])], d='v', gap=2, fp=1)


def check(name, title, sub, tone_formula, ic_ok, ic_bad, vis=None):
    """One check as a tinted box (green, red, amber or teal by tone): title and an explanation that wraps."""
    fill = f'Switch({tone_formula}, "ok", {TINT["ok"]}, "bad", {BADTINT}, "wait", {WAITTINT}, {TINT["teal"]})'
    col = f'Switch({tone_formula}, "ok", {OK2}, "bad", {BAD}, "wait", {WAIT}, {INK})'
    return box(name, [txt(name + 'Ic', f'Switch({tone_formula}, "ok", "✓", "bad", "✕", "wait", "!", "i")', pt=PT['body'], bold=True, color=col, one_line=True, w=16),
                      box(name + 'T', [txt(name + 'Tt', title, bold=True, color=col), txt(name + 'Ts', sub, pt=PT['label'], color=col)], d='v', gap=2, fp=1)],
               d='h', gap=10, pad=(12, 14, 12, 14), fill=fill, r=10, items='Start', vis=vis)


checks = box('rqChecks', [
    check('rqChkConf', f'With({{n: {RQ_N}}}, If(n = 0, "No equipment conflict", n & If(n = 1, " equipment conflict", " equipment conflicts")))',
          f'With({{n: {RQ_N}}}, If(n = 0, "No approved reservation uses these units at that time.", "Resolve before approving: " & {conflict_msg(RQ_CONF, RQ_FIXED)} & If(n > 1, " (and " & (n - 1) & " more)", "")))',
          f'If({RQ_N} = 0, "ok", "bad")', 'checkmark_circle', 'dismiss_circle'),
    check('rqChkWhy', '"Cannot be approved as it stands"', rq_with(RQ_WHY), '"bad"', 'checkmark_circle', 'dismiss_circle', vis=rq_with(RQ_WHY) + ' <> ""'),
    check('rqChkWd', '"Member asked to withdraw"', CANCEL_MSG(SEL), '"wait"', 'checkmark_circle', 'calendar_cancel', vis=W),
    check('rqChkOv', f'With({{n: CountRows({OVERLAPS})}}, If(n = 0, "Nothing else reserved at the same time", n & If(n = 1, " approved reservation", " approved reservations") & " at the same time"))',
          f'With({{o: {OVERLAPS}}}, If(CountRows(o) = 0, "Overlapping approved reservations would be listed here.", "You decide whether an overlap is acceptable." & Concat(o, Char(10) & "• " & MemberDisplayName & " · " & '
          + f_local('StartUtc', 'h:mm AM/PM') + ' & "–" & ' + f_local('EndUtc', 'h:mm AM/PM') + ' & " · " & Space.Value & If(Space.Value = "Whole facility" || ' + SEL + '.Space.Value = "Whole facility" || '
          'CountRows(Filter(Split(EquipmentIds, ";"), Trim(Value) in Split(' + SEL + '.EquipmentIds, ";"))) > 0, " · same equipment or whole facility", ""))))',
          f'If(CountRows({OVERLAPS}) = 0, "teal", "wait")', 'clock', 'warning')],
    d='v', gap=8)
# Equipment rows: picture (PhotoUrl, else a letter tile), name and category, and whether the unit is free then (prep tables and the fridge are assigned on approval).
EQ_ITEMS = 'Filter(AvenueEquipment, Trim(EquipmentId) in ForAll(Split(' + SEL + '.EquipmentIds, ";"), Trim(Value)))'
EQ_FREE = 'CountRows(' + conflicts(SEL + '.StartUtc', SEL + '.EndUtc', 'Table({Value: ThisItem.EquipmentId})', fac=SEL + '.FacilityId') + ') = 0'
EQ_WORD = 'If(' + EQ_FREE + ', "Available", "Reserved")'
rq_eq = gal('rqEqGal', EQ_ITEMS, 64, [
    *gthumb('rqEqT', 'ThisItem.PhotoUrl', 'ThisItem.Category.Value', 12, 12, 40),
    gtxt('rqEqN', 'ThisItem.Title', 64, 12, f'{TW} - 64 - 112', bold=True),
    gtxt('rqEqC', 'ThisItem.Category.Value', 64, 34, f'{TW} - 64 - 112', pt=PT['small'], color=SUBTLE),
    gpill('rqEqB', EQ_WORD, 'If(' + EQ_WORD + ' = "Available", "ok", "bad")', ['Available', 'Reserved'], f'{TW} - 12 - {tpx("Reserved", PT["pill"], True) + 24}', 20)])
rq_eq.props['Visible'] = EQ_N + ' > 0'
equip = box('rqEq', [rq_eq, txt('rqEqV', '"Not in the equipment list: " & ' + EQ_NAMES, pt=PT['small'], color=SUBTLE, vis=f'CountRows({EQ_ITEMS}) < {EQ_N}')], d='v', gap=8, r=10, border=True)
txtNote = El('txtNote', 'Classic/TextInput', _place({'HintText': f'If({PHONE}, "Decision note (optional)", "Decision note (optional, saved with the reservation)")', 'HoverFill': SURFACE, 'PressedFill': SURFACE, 'Default': 'Coalesce(varRqNote, "")', 'Mode': 'TextMode.MultiLine', 'Size': PT['body'], 'Font': V2_FONT,
                                                     'BorderColor': INPUTLINE, 'BorderThickness': 1, 'Color': TEXT, 'Fill': SURFACE, 'HoverBorderColor': INK, 'FocusedBorderColor': INK, 'FocusedBorderThickness': 2,
                                                     'RadiusTopLeft': 8, 'RadiusTopRight': 8, 'RadiusBottomLeft': 8, 'RadiusBottomRight': 8, 'PaddingLeft': 12}, h=72))
GAP = f'If({PHONE}, 16, 24)'
rqPreset = txt('rqPreset', '"Use note: ' + OVERLAP_NOTE + '"', pt=PT['small'], color=INK, onselect='Set(varRqNote, "' + OVERLAP_NOTE + '"); Reset(txtNote)')
RQ_DATE = f_local(SEL + '.StartUtc', 'ddd mmm d')
RQ_TIME = nb(f_local(SEL + '.StartUtc', 'h:mm AM/PM') + ' & " – " & ' + f_local(SEL + '.EndUtc', 'h:mm AM/PM'))
RQ_LEN = 'With({h: Round(DateDiff(' + SEL + '.StartUtc, ' + SEL + '.EndUtc, TimeUnit.Minutes) / 60, 1)}, Text(h) & If(h = 1, " hour", " hours"))'
RQ_TYPE = 'If(IsBlank(' + SEL + '.ReservationType.Value), "", ' + SEL + '.ReservationType.Value & ", ") & ' + SPACE_OF(SEL) + ' & If(' + SEL + '.Space.Value = "Dining", ", " & ' + SEL + '.PeopleCount & " people", "")'
RQ_AW = acts_w(rq_actions('W', 'true')[:2])
detail = record_card('rqDetail', [
    back_link('rqBack', '"All requests"', BACK, vis=RQ_ONE),
    box('rqEmpty', [txt('rqEmptyT', f'If({N_WAIT} = 0, "Nothing to decide right now.", "Select a request to see the details and decide.")', color=SUBTLE, align='Center')],
        d='v', pad=(48, 24, 48, 24), vis='!' + V),
    rec_head('rqDHead', BIZ.format(m=SEL + '.MemberId'), spill('rqDetChip', f'If({W}, "Withdraw asked", "Waiting")', f'If({W}, "bad", "wait")', ['Waiting', 'Withdraw asked']),
             nb('"Requested " & ' + f_local(SEL + '.RequestedAt', 'ddd d mmm, h:mm AM/PM') + ' & ", " & ' + SEL + '.MemberId'), rq_actions('', 'true'), aw=RQ_AW, vis=V),
    facts_strip('rqFacts', [('Date', RQ_DATE), ('Time', RQ_TIME), ('Length', RQ_LEN), ('Type', RQ_TYPE)], vis=V),
    sec('rqSEq', 'Equipment', 'What the member reserved, and whether it is free then.', [equip], vis=f'{V} && {EQ_N} > 0', first=True),
    sec('rqSWin', 'Entry and Clean-up', 'Time around the reservation, from the facility rules.', [txt('rqF2V', win2(SEL + '.StartUtc', SEL + '.EndUtc'), pt=PT['body'])], vis=V),
    sec('rqSChk', 'Checks', 'Approve stays off until every check passes.', [checks], vis=V),
    sec('rqSNote', 'Note to the Member', 'Optional. Saved with the reservation.', [txtNote, rqPreset], vis=V),
    rec_foot('rqFoot', '"' + TZ_TITLE.strip(' ·') + '"', right=rq_actions('F', 'true'), rw=RQ_AW, vis=V)], vis=SHOW_DET)
page = two_col('rqPage', q_list, detail)
rq_pin = pinned_bar('rqActP', rq_actions('P', 'true', h=44, fp=1), vis=f'{PHONE} && {V} && ({SHOW_DET})')
tz = [txt('rqTz', '"' + TZ_TITLE.strip(' ·') + '"', pt=PT['small'], color=SUBTLE, one_line=True, w=tpx(TZ_TITLE, PT['small']) + 8, align='Right', vis=TZ_VIS)]
root = shell_v2('rq', 'Screen1', 'Requests', [page], right=tz, tab_count=N_WAIT, key='requests', head_vis=SHOW_LIST,
                actions=[pbtn('rqGoBook', 'Reserve for a Member', 'Navigate(Screen9)')], pinned=rq_pin)
tmR = ctl('tm_requests', 'Timer', {'Duration': 300, 'AutoStart': 'true', 'Repeat': 'false', 'Visible': 'false', 'X': 0, 'Y': 0, 'Width': 10, 'Height': 10, 'OnTimerEnd': ON_SHOW['requests']})
tmQ = ctl('tmrQueueRefresh', 'Timer', {'AutoStart': 'true', 'AutoPause': 'true', 'Duration': 15000, 'Repeat': 'true', 'Visible': 'false', 'X': 0, 'Y': 0, 'Width': 10, 'Height': 10,
                                        'OnTimerEnd': 'Refresh(AvenueBookings); Refresh(AvenueCalendar)'})
write_v2('requests.pa.yaml', root, [tmR, tmQ])

# ---------- Approved (Screen2), UI v2 (2 Dec 2026): approved reservations left, details and actions right; below 900 px wide list and detail are two views ----------
_DY, _VIS = 0, None
SA = 'galApproved.Selected'
VA = '!IsBlank(' + SA + ')'
ADJ_OK_TIME = 'IsMatch(apAdjTime.Text, "([01][0-9]|2[0-3]):[0-5][0-9]")'
# The corrected departure is a time on the reservation's end day under TIME_RULE: f_day_start(that day) + HH:MM. [PROPOSED] same-day only.
ADJ_AT = 'With({d: DateValue(' + f_local(SA + '.EndUtc', 'yyyy-mm-dd') + ')}, DateAdd(' + f_day_start('d') + ', Value(Left(apAdjTime.Text, 2)) * 60 + Value(Right(apAdjTime.Text, 2)), TimeUnit.Minutes))'
ADJ_OK = VA + ' && ' + ADJ_OK_TIME + ' && !IsBlank(Trim(apAdjWhy.Text)) && ' + ADJ_AT + ' > ' + SA + '.StartUtc'
CR = '!IsBlank(' + SA + '.CancelRequestedAt)'
N_APP = 'CountRows(Filter(AvenueBookings, Status.Value = "Approved"))'
N_EXT = 'CountRows(Filter(AvenueBookings, ExtensionDecision = "Pending", Status.Value = "Approved"))'   # audit 8 Dec 2026: never extra time on a cancelled reservation
AP_LIST = f'!({RQ_ONE}) || !Coalesce(varApDetail, false)'
AP_DET = f'!({RQ_ONE}) || Coalesce(varApDetail, false)'
AP_BACK = 'Set(varApDetail, false)'
A_END = 'Coalesce(' + SA + '.ActualEndUtc, ' + SA + '.EndUtc)'
# Actions: formulas as before; Set(varApDetail, false) added where the reservation leaves the list (narrow widths return to the list).
CANCEL_GO = ('Patch(AvenueBookings, ' + SA + ', {Status: {Value: "Cancelled"}, DecidedBy: User().Email, DecidedAt: Now(), OverlapNote: txtNote2.Text}); Reset(txtNote2); ' + REFRESH_BOOKINGS +
             '; Set(varApDetail, false); Notify("Cancelled. Hours are returned and the calendar entry is removed shortly.", NotificationType.Success)')
# One button, two jobs (as live): no-show credit, or, on an under-24 h cancel request, cancel without returning hours
# ("Cancelled (hours kept)" is not credited by the hours-ledger flow).
NOSHOW_GO = ('If(' + CR + ', If(IsBlank(Trim(txtNote2.Text)), Notify("Write the reason for the member in the note first.", NotificationType.Warning), IfError(Patch(AvenueBookings, ' + SA + ', {Status: {Value: "Cancelled (hours kept)"}, CancelRequestedAt: Blank(), DecidedBy: User().Email, DecidedAt: Now(), OverlapNote: Trim(txtNote2.Text)}); Reset(txtNote2); Set(varApDetail, false); Notify("Cancelled. The hours stay used.", NotificationType.Success), Notify("Could not update the reservation.", NotificationType.Error))), '
             'Patch(AvenueBookings, ' + SA + ', {Status: {Value: "No-show credited"}, DecidedBy: User().Email, DecidedAt: Now(), OverlapNote: txtNote2.Text}); Reset(txtNote2); Set(varApDetail, false); Notify("No-show credited. Hours are returned.", NotificationType.Success))')
# Refuse an under-24 h cancel request (live control name: Button1): clears CancelRequestedAt; the echo flow then shows the member "Approved · Note: <reason>".
KEEP_GO = ('If(IsBlank(Trim(txtNote2.Text)), Notify("Write the reason for the member in the note first.", NotificationType.Warning), IfError(Patch(AvenueBookings, ' + SA + ', {CancelRequestedAt: Blank(), OverlapNote: Trim(txtNote2.Text)}); Reset(txtNote2); ' + REFRESH_BOOKINGS + '; Notify("Reservation kept. The member sees your note.", NotificationType.Success), Notify("Could not update the reservation.", NotificationType.Error)))')
ADJ_GO = ('With({tt: ' + ADJ_AT + ', b: ' + SA + '}, IfError(Patch(AvenueBookings, b, {ActualEndUtc: tt, OverlapNote: Trim(Coalesce(b.OverlapNote, "") & " · Departure corrected to " & ' + f_local('tt', 'h:mm AM/PM') + ' & " by " & User().Email & ": " & Trim(apAdjWhy.Text))}); Reset(apAdjTime); Reset(apAdjWhy); Refresh(AvenueBookings); Notify("Departure recorded. Hours are not recalculated from it yet.", NotificationType.Success), Notify("Could not record the departure.", NotificationType.Error)))')
# Why "Adjust departure" is disabled (shown under the row); the "Will be recorded" line is the old text.
ADJ_MSG = ('If(' + VA + ', If(!' + ADJ_OK_TIME + ', "Enter the new departure as HH:MM.", IsBlank(Trim(apAdjWhy.Text)), "Write the reason for the change.", !(' + ADJ_AT + ' > ' + SA + '.StartUtc), "The departure must be after the reservation starts.", '
           '"Will be recorded as " & ' + f_local(ADJ_AT, 'h:mm AM/PM') + ' & " (reserved end " & ' + f_local(SA + '.EndUtc', 'h:mm AM/PM') + ' & ")"), "") & If(' + VA + ' && !IsBlank(' + SA + '.ActualEndUtc), "  ·  currently corrected to " & ' + f_local(SA + '.ActualEndUtc', 'h:mm AM/PM') + ', "")')
# ---------- Extra time (BKG-08) ----------
X_END = 'With({d: DateValue(' + f_local('galApproved.Selected.EndUtc', 'yyyy-mm-dd') + ')}, ' + e_at('d', 'xNewEnd.Text') + ')'
X_TIME = 'IsMatch(xNewEnd.Text, "([01][0-9]|2[0-3]):[0-5][0-9]")'
X_OK = '!IsBlank(galApproved.Selected) && ' + X_TIME + ' && ' + X_END + ' > galApproved.Selected.EndUtc && galApproved.Selected.ExtensionDecision <> "Pending"'
X_MSG = ('If(' + X_OK + ', With({e: ' + X_END + ', b: galApproved.Selected}, With({n: CountRows(Filter(AvenueBookings, Status.Value = "Approved", BookingId <> b.BookingId, StartUtc < e, EndUtc > b.EndUtc))}, If(n = 0, "No other approved reservation in the Additional Hours.", n & " approved reservation(s) overlap the Additional Hours."))), '
         'If(IsBlank(galApproved.Selected), "", !' + X_TIME + ', "Enter the new end as HH:MM.", ' + X_END + ' <= galApproved.Selected.EndUtc, "The new end must be after the reserved end.", "A member request for this reservation is waiting: decide it above."))')

TW = 'Parent.TemplateWidth'
def nb(x):
    """Never split a time from its AM/PM: a no-break space (Char(160)) before AM / PM."""
    return 'Substitute(Substitute(' + x + ', " AM", Char(160) & "AM"), " PM", Char(160) & "PM")'
HAS_NAME = '!IsBlank(LookUp(AvenueMembers, MemberId = {m}).BusinessName)'
# list title: business name; else the part of the e-mail before "@" (the full e-mail is in the detail)
ROW_TITLE = 'Coalesce(LookUp(AvenueMembers, MemberId = ThisItem.MemberId).BusinessName, If(IsBlank(Find("@", ThisItem.MemberId)), ThisItem.MemberId, Left(ThisItem.MemberId, Find("@", ThisItem.MemberId) - 1)))'
CW = max(tpx(x, PT['pill'], True) for x in ['Approved', 'Cancel requested']) + 24
SPACE_TXT = 'If(ThisItem.Space.Value = "Whole facility", "Whole kitchen", ThisItem.Space.Value)'
XN_GO = 'With({e: ' + X_END + ', b: galApproved.Selected}, Patch(AvenueBookings, b, {ExtensionTo: e, ExtensionRequestedAt: Now(), ExtensionRequestId: "staff-" & Text(GUID()), ExtensionConflict: If(CountRows(Filter(AvenueBookings, Status.Value = "Approved", BookingId <> b.BookingId, StartUtc < e, EndUtc > b.EndUtc)) > 0, "Extended by staff over an overlapping reservation", "No other approved reservation in the Additional Hours"), ExtensionDecision: "Approved", ExtendedBy: User().Email, ExtendedAt: Now()}); Reset(xNewEnd); Notify("Extended. The calendar and hours update and the member is e-mailed within a minute.", NotificationType.Success))'
# ---- list (Option A refined, 10 Dec 2026: rows on three lines, list card 380) ----
ap_list = list_card('apList', [box('apListH', [txt('lblApprovedHead', '"Approved"', pt=PT['h3'], bold=True, fp=1), spill('apListN', N_APP, 'gold', ['999']),
                                               box('apRefB', [img('btnRefresh2', 'arrow_sync', 'teal', 18, onselect='Refresh(AvenueBookings); Refresh(AvenueFacilities)')],
                                                   d='h', justify='Center', items='Center', fill=SURFACE, border=True, r=8, w=36, h=36)], d='h', gap=12)],
    ('Member and Time', 'Status'), [
    gal('galApproved', 'SortByColumns(Filter(AvenueBookings, Status.Value = "Approved"), "StartUtc", SortOrder.Ascending)', 96, [
        El('apRowBar', 'Label', {'Text': '""', 'X': 0, 'Y': 0, 'Width': 3, 'Height': 'Parent.TemplateHeight', 'Fill': INK, 'Visible': f'ThisItem.IsSelected && !({RQ_ONE})'}),
        gtxt('lblAppRow1', ROW_TITLE, 16, 14, f'{TW} - 16 - 16 - {CW} - 12', bold=True),
        gpill('apRowChip', 'If(!IsBlank(ThisItem.CancelRequestedAt), "Cancel requested", "Approved")', 'If(!IsBlank(ThisItem.CancelRequestedAt), "wait", "ok")', ['Approved', 'Cancel requested'],
              f'{TW} - 16 - {CW}', 12),
        gtxt('lblAppRow2', nb(f_when('ThisItem.StartUtc', 'Coalesce(ThisItem.ActualEndUtc, ThisItem.EndUtc)')), 16, 38, f'{TW} - 32', pt=PT['label'], color=SUBTLE),
        gtxt('lblAppRow3', SPACE_TXT + ' & If(IsBlank(ThisItem.ReservationType.Value), "", ", " & ThisItem.ReservationType.Value) & If(IsBlank(ThisItem.ActualEndUtc), "", ", departure corrected")',
             16, 60, f'{TW} - 32', pt=PT['small'], color=SUBTLE)],
        fill_sel=f'If(ThisItem.IsSelected && !({RQ_ONE}), {TEALSEL}, {CLEAR})', onselect='Set(varApDetail, true)'),
    box('apListF', [txt('apListFT', f'If({N_APP} = 0, "No approved reservations.", "That is everything approved.")', pt=PT['small'], color=SUBTLE)], d='v', pad=(12, 16, 14, 16))],
    vis=AP_LIST, one=RQ_ONE)

# ---- record ----
chk_cr = check('apChkCr', '"Member asked to cancel"', '"Their note: " & ' + CANCEL_MSG(SA), '"wait"', 'checkmark_circle', 'calendar_cancel', vis=CR)
note2 = field('txtNote2', '"Note (recorded with the reservation)"', h=72, Mode='TextMode.MultiLine')
acts = rowcol('apAct', [pbtn('btnCancel', 'Cancel Reservation (Hours Return)', CANCEL_GO, kind='bad'),
                        pbtn('btnNoShow', 'If(' + CR + ', "Cancel, Keep Hours", "No-Show: Credit Hours Back")', NOSHOW_GO, kind='out', label='No-Show: Credit Hours Back'),
                        pbtn('btnKeep', 'Keep Reservation', KEEP_GO, kind='teal', vis=CR)], min_w=708, gap=12, items_row='Center')
adj = box('apAdj', [
    rowcol('apAdjRow', [field('apAdjTime', '"HH:MM"', w=100), field('apAdjWhy', '"Reason (required), e.g. left 6:40 PM per camera"', fp='If(apAdjRow.Width >= 500, 1, 0)'),
                        pbtn('apAdjBtn', 'Adjust Departure', ADJ_GO, kind='out', style={'DisplayMode': 'If(' + ADJ_OK + ', DisplayMode.Edit, DisplayMode.Disabled)'})], min_w=500, gap=12),
    txt('apAdjMsg', ADJ_MSG, pt=PT['small'], color=SUBTLE)], d='v', gap=8)
ext1 = box('apXt', [
    rowcol('apXRow', [field('xNewEnd', '"HH:MM"', w=100),
                      pbtn('xExtendNow', 'Extend Now', XN_GO, kind='out', style={'DisplayMode': 'If(' + X_OK + ', DisplayMode.Edit, DisplayMode.Disabled)'}),
                      txt('xExtOverlap', X_MSG, pt=PT['small'], color=SUBTLE, fp='If(apXRow.Width >= 460, 1, 0)')], min_w=460, gap=12)], d='v', gap=8)
AP_LEN = 'With({h: Round(DateDiff(' + SA + '.StartUtc, ' + A_END + ', TimeUnit.Minutes) / 60, 1)}, Text(h) & If(h = 1, " hour", " hours"))'
ap_detail = record_card('apDetail', [
    back_link('apBack', '"All approved"', AP_BACK, vis=RQ_ONE),
    box('apEmpty', [txt('apEmptyT', f'If({N_APP} = 0, "No approved reservations.", "Select a reservation to see the details.")', color=SUBTLE, align='Center')], d='v', pad=(48, 24, 48, 24), vis='!' + VA),
    rec_head('apDHead', BIZ.format(m=SA + '.MemberId'),
             spill('apDetChip', f'If({CR}, "Cancel requested", Switch({SA}.Status.Value, "Pending", "Waiting", {SA}.Status.Value))',
                   f'If({CR}, "wait", Switch({SA}.Status.Value, "Pending", "wait", "Declined", "bad", "Approved", "ok", "mute"))', ['Approved', 'Cancel requested']),
             SA + '.MemberId', vis=VA),
    facts_strip('apFacts', [('Date', f_local(SA + '.StartUtc', 'ddd mmm d')), ('Time', nb(f_local(SA + '.StartUtc', 'h:mm AM/PM') + ' & " – " & ' + f_local(A_END, 'h:mm AM/PM'))),
                            ('Length', AP_LEN), ('Type', 'If(IsBlank(' + SA + '.ReservationType.Value), "", ' + SA + '.ReservationType.Value & ", ") & If(' + SA + '.Space.Value = "Whole facility", "Whole kitchen", ' + SA + '.Space.Value)')], vis=VA),
    sec('apSWin', 'Entry and Clean-up', 'Time around the reservation, from the facility rules.', [txt('apF2V', nb(f_window(SA + '.StartUtc', A_END, short=True)), pt=PT['body'])], vis=VA, first=True),
    sec('apSDec', 'Cancel or No-Show', 'Hours return on a cancel or a no-show credit. The note is recorded with the reservation.', [chk_cr, note2, acts], vis=VA),
    sec('apSAdj', 'Adjust Departure', 'When a member leaves earlier or later than reserved, record the real departure (same day as the reserved end, HH:MM in ' + TZ_WORD + '). Hours are not recalculated from it yet.', [adj], vis=VA),
    sec('apSExt', 'Extend This Reservation', 'Staff or owner: the new end as HH:MM, on the same day.', [ext1], vis=VA)], vis=AP_DET)
ap_page = two_col('apPage', ap_list, ap_detail)

# ---- extra time requests from members (all reservations) ----
ext_card = box('apExtCard', [
    box('xHeadB', [txt('xHead', '"Extra Time Requests (Members)"', pt=PT['h3'], bold=True, fp=1), spill('xN', N_EXT, 'gold', ['999'])], d='h', gap=12, pad=(14, 24, 14, 24)),
    rule('xHeadL'),
    gal('xGal', 'SortByColumns(Filter(AvenueBookings, ExtensionDecision = "Pending", Status.Value = "Approved"), "ExtensionRequestedAt", SortOrder.Ascending)', 80, [
        gtxt('xRow1', 'ThisItem.MemberId', 24, 12, f'{TW} - 24 - 16', bold=True),
        gtxt('xRow2', nb('ThisItem.Space.Value & ", ends " & Text(ThisItem.EndUtc, "ddd d mmm, h:mm AM/PM") & " → " & Text(ThisItem.ExtensionTo, "h:mm AM/PM")'), 24, 34, f'{TW} - 24 - 16', pt=PT['label'], color=SUBTLE),
        gtxt('xRow3', 'Substitute(Substitute(ThisItem.ExtensionConflict, "booking", "reservation"), "Booking", "Reservation")', 24, 56, f'{TW} - 24 - 16', pt=PT['small'], color='If(StartsWith(ThisItem.ExtensionConflict, "No other"), ' + SUBTLE + ', ' + BAD + ')')],
        fill_sel=f'If(ThisItem.IsSelected, {TEALSEL}, {CLEAR})'),
    box('xEmptyB', [txt('xEmpty', '"No additional-hours requests are waiting."', pt=PT['small'], color=SUBTLE)], d='v', pad=(12, 24, 16, 24), vis=N_EXT + ' = 0'),
    rowcol('xActB', [pbtn('xDecline', 'Decline',
                       'Patch(AvenueBookings, xGal.Selected, {ExtensionDecision: "Declined", ExtendedBy: User().Email, ExtendedAt: Now()}); Notify("Declined. The member is e-mailed.", NotificationType.Information)',
                       kind='bad', style={'DisplayMode': 'If(IsBlank(xGal.Selected), DisplayMode.Disabled, DisplayMode.Edit)'}),
                  pbtn('xApprove', 'Approve Extra Time',
                       'Patch(AvenueBookings, xGal.Selected, {ExtensionDecision: "Approved", ExtendedBy: User().Email, ExtendedAt: Now()}); Notify("Approved. The reservation, calendar and hours update and the member is e-mailed within a minute.", NotificationType.Success)',
                       kind='teal', style={'DisplayMode': 'If(IsBlank(xGal.Selected), DisplayMode.Disabled, DisplayMode.Edit)'})],
        min_w=360, gap=12, pad=(14, 24, 14, 24), items_row='Center', vis=N_EXT + ' > 0')],
    d='v', fill=SURFACE, r=12, border=True, vis=AP_LIST)
ap_tz = [txt('apTz', '"' + TZ_TITLE.strip(' ·') + '"', pt=PT['small'], color=SUBTLE, one_line=True, w=tpx(TZ_TITLE, PT['small']) + 8, align='Right', vis=TZ_VIS)]
root = shell_v2('ap', 'Screen2', 'Approved Reservations', [ap_page, ext_card], right=ap_tz, key='approved', head_vis=AP_LIST)
tmA = ctl('tm_approved', 'Timer', {'Duration': 300, 'AutoStart': 'true', 'Repeat': 'false', 'Visible': 'false', 'X': 0, 'Y': 0, 'Width': 10, 'Height': 10, 'OnTimerEnd': ON_SHOW['approved']})
write_v2('approved.pa.yaml', root, [tmA])



# ---------- More Hub (Screen12) ----------
# More hub, UI v2 (2 Dec 2026): one row per feature (title, one line, chevron); two columns from 900 wide
hub_cards = [
    ('Setup (Screen11)', 'Navigate(Screen11)', 'Equipment, facility rules, plans, required documents, and hours adjustments.'),
    ('Payments (Screen13)', 'Navigate(Screen13)', 'Review member invoices, payment statuses, and billing records.'),
    ('Sensors (Screen14)', 'Navigate(Screen14)', 'Monitor refrigerator and freezer temperatures and telemetry.'),
    ('Support (Screen15)', 'Navigate(Screen15)', 'Messages from members: read, reply and close.'),
    ('Applicants (Screen16)', 'Navigate(Screen16)', 'Review prospective member applications and onboarding progress.'),
    ('Permissions (Screen17)', 'Navigate(Screen17)', 'Owner only: which staff may use which screens.'),
    ('Reports (Screen18)', 'Navigate(Screen18)', 'Reservations and hours per month, documents, invoices and equipment use.'),
    ('Events (Screen21)', 'Navigate(Screen21)', 'Private-event and dining requests: approve, quote and request the invoices.'),
    ('Storage (Screen22)', 'Navigate(Screen22)', 'Fridge, freezer and dry-storage requests from members.'),
    ('Member admin (Screen23)', 'Navigate(Screen23)', 'Edit members, hours ledger, documents on a member\'s behalf, team list.'),
    ('Data admin (Screen24)', 'Navigate(Screen24)', 'Older generic editor. Use the Data Editor screens below for every field, validation and the double confirm.'),
    ('Data editor: Configuration (Screen31)', 'Navigate(Screen31)', 'Add, edit, deactivate and remove facility settings, equipment, plans, required documents, topics, sensors, staff access and notices.'),
    ('Data editor: People and Money (Screen32)', 'Navigate(Screen32)', 'Every field of members, applicants, documents, compliance, hours, invoices, events and storage.'),
    ('Data editor: Operations and Logs (Screen33)', 'Navigate(Screen33)', 'Every field of reservations, check-ins, checklists, support, sensors and logs.'),
    ('KOS daily operations (Screen25)', 'Navigate(Screen25)', 'Start today\'s KOS run, answer by section, sign off.'),
    ('Food compliance (Screen26)', 'Navigate(Screen26)', 'Pre-operation food compliance run per operator, sign off.'),
    ('Member sessions (Screen27)', 'Navigate(Screen27)', 'Review member check-in and food-safety answers; critical findings first.'),
    ('Event checklists (Screen28)', 'Navigate(Screen28)', 'Review event arrival and departure checklists.'),
    ('Onboarding documents (Screen29)', 'Navigate(Screen29)', 'Required documents per member: verify or reject with a reason.'),
    ('HACCP answers (Screen30)', 'Navigate(Screen30)', 'Read the HACCP questionnaire answers members submitted.')
]
hub_cards = [c for c in hub_cards if on(HUB_MODULE[re.search(r'Screen\d+', c[1]).group()])]
hub_rows = []
for i, (title, target, desc) in enumerate(hub_cards):
    title = f"{i + 1}. " + re.sub(r' \(Screen\d+\)', '', title)  # staff see 1..N, never internal screen names
    hub_rows.append(box(f'morRow{i}', [box(f'morTx{i}', [txt(f'morTitle{i}', f'"{title}"', bold=True, onselect=target), txt(f'morDesc{i}', f'"{desc}"', pt=PT['small'], color=SUBTLE, onselect=target)], d='v', gap=2, fp=1),
                                       img(f'morGo{i}', 'chevron_right', 'teal', 20, onselect=target)], d='h', gap=12, pad=(14, 0, 14, 0)))
    hub_rows.append(rule(f'morLn{i}'))
half = (len(hub_rows) // 2 + 1) // 2 * 2
hub_l = box('morColL', hub_rows[:half], d='v', fp=1)
hub_r = box('morColR', hub_rows[half:], d='v', fp=1)
finish_v2('more.pa.yaml', 'more', 'zmor', 'Screen12', 'More', [rowcol('morCols', [hub_l, hub_r], row_if='App.Width >= 900', gap=32, items_row='Start')])


# ---------- Payments (Screen13): Invoices (Stripe mirror, test mode) | Expected (from plans and hours) ----------
PRICE_TBL = 'Table({K: "emerging-10", P: 800, F: false}, {K: "emerging-20", P: 1400, F: false}, {K: "emerging-40", P: 2400, F: false}, {K: "emerging-80", P: 4000, F: false}, {K: "mobile kitchen-10", P: 600, F: false}, {K: "mobile kitchen-20", P: 1100, F: false}, {K: "mobile kitchen-40", P: 1600, F: false}, {K: "mobile kitchen-80", P: 2400, F: false}, {K: "legacy-launch", P: 424, F: true}, {K: "legacy: emerging-10a", P: 742, F: true}, {K: "legacy: emerging-10b", P: 515, F: true}, {K: "legacy: emerging-10c", P: 530, F: true}, {K: "legacy: emerging-10d", P: 721, F: true}, {K: "legacy: emerging-10e", P: 550, F: true}, {K: "legacy-mobile kitchen -10a", P: 550, F: true}, {K: "legacy-mobile kitchen -10b", P: 636, F: true}, {K: "legacy-mobile kitchen -10c", P: 530, F: true}, {K: "legacy-mobile kitchen -10d", P: 515, F: true})'
PAY_ROWS = ('With({p: ' + EPERIOD + '}, ForAll(' + ACTIVE_M + ' As m, With({pl: LookUp(AvenuePlans, PlanId = m.PlanId), used: Coalesce(Sum(Filter(AvenueHoursLedger, MemberId = m.MemberId, Period = p), Hours), 0)}, '
            'With({pr: LookUp(' + PRICE_TBL + ', K = Lower(Trim(Coalesce(pl.Title, ""))))}, {Biz: Coalesce(m.BusinessName, m.MemberId), Plan: Coalesce(pl.Title, "no plan"), Day: m.CollectionDay, Priced: !IsBlank(pr), '
            'Monthly: If(IsBlank(pr), 0, pr.P * If(pr.F || m.PayMethod.Value = "Bank", 1, 1.03)), FeeIn: !IsBlank(pr) && pr.F, Used: used, Allow: Coalesce(pl.MonthlyHours, 0), Over: Max(0, used - Coalesce(pl.MonthlyHours, 0)), '
            'Rate: Coalesce(pl.ExtraHourRate, 0), Extra: Max(0, used - Coalesce(pl.MonthlyHours, 0)) * Coalesce(pl.ExtraHourRate, 0) * If(m.PayMethod.Value = "Bank", 1, 1.03)})))) ')
INV = 'Filter(AvenueInvoices, FacilityId = ' + FAC + ')'
OVERDUE = 'Status.Value = "open" && !IsBlank(DueDate) && DueDate < ' + E_TODAY
MONEY = lambda cents: '"$" & Text(' + cents + ' / 100, "#,##0.00")'
PI_VIS = 'Coalesce(varPayTab, "inv") = "inv"'
PE_VIS = 'Coalesce(varPayTab, "inv") = "exp"'
parts = nav('pay', 'Screen13', 'Payments')
_DY = cy('Screen13') - 60
parts.append(button('payBack', 'Back to More', 20, 60, 140, 34, 'Navigate(Screen12)'))
for i, (tid, cap, vis) in enumerate([('inv', 'Invoices (Stripe, test mode)', PI_VIS), ('exp', 'Expected this month', PE_VIS)]):
    parts.append(button(f'payTab{tid.capitalize()}', cap, 180 + i * 248, 60, 240, 34, f'Set(varPayTab, "{tid}")', Fill=f'If({vis}, {OLIVE}, {SURFACE})', Color=f'If({vis}, {CREAM}, {OLIVE})',
                        BorderColor=OLIVE, BorderThickness=1, HoverFill=f'If({vis}, {OLIVE}, {CREAM})', HoverColor=f'If({vis}, {CREAM}, {OLIVE})', PressedFill=INK2, Size=13))
def _tile(pfx, i, cap, val, sub, y=150):
    x = 24 + (i % 4) * 332      # four tiles per row
    parts.append(panel(f'{pfx}T{i}', x, y, 316, 96))
    parts.append(label(f'{pfx}Tc{i}', f'"{cap}"', x + 20, y + 10, 276, 22, Size=12, FontWeight='FontWeight.Bold', Color=SUBTLE))
    parts.append(label(f'{pfx}Tv{i}', val, x + 20, y + 32, 276, 40, Size=28, FontWeight='FontWeight.Bold', Color=INK))
    parts.append(label(f'{pfx}Ts{i}', f'"{sub}"', x + 20, y + 72, 276, 20, Size=11, Color=SUBTLE))
# ----- Tab 1: invoices mirrored from Stripe by the integration host -----
_VIS = PI_VIS
parts.append(label('piNote', '"Invoices on the Flavors Stripe account, copied here by the Avenue server (Stripe TEST MODE: no real money until the client approves, STR-06). Members pay from their own Billing page."', 20, 98, 1310, 40, Size=11, Color=SUBTLE))
_tile('pi', 0, 'Paid this month', MONEY('Sum(Filter(' + INV + ', Status.Value = "paid", DueDate >= ' + MS + ', DueDate < ' + NM + '), AmountPaidCents)'), 'invoices due this month, paid')
_tile('pi', 1, 'Open this month', MONEY('Sum(Filter(' + INV + ', Status.Value = "open", DueDate >= ' + MS + ', DueDate < ' + NM + '), AmountDueCents)'), 'due this month, not paid yet')
_tile('pi', 2, 'Overdue', MONEY('Sum(Filter(' + INV + ', ' + OVERDUE + '), AmountDueCents)'), 'open and past the due date (any month)')
_tile('pi', 3, 'Overdue invoices', 'Text(CountRows(Filter(' + INV + ', ' + OVERDUE + ')))', 'members are refused new reservations')
parts.append(label('piListHead', '"Invoices (newest first)"', 20, 262, 300, 30, FontWeight='FontWeight.Semibold'))
parts.append(ctl('piFilter', 'Classic/DropDown', {'Items': '["All", "Overdue", "Open", "Paid"]', 'Default': '"All"', 'X': 600, 'Y': 258, 'Width': 200, 'Height': 34}))
INV_ROWS = ('SortByColumns(Filter(' + INV + ', piFilter.Selected.Value = "All" || (piFilter.Selected.Value = "Overdue" && ' + OVERDUE + ') || '
            '(piFilter.Selected.Value = "Open" && Status.Value = "open") || (piFilter.Selected.Value = "Paid" && Status.Value = "paid")), "StripeCreated", SortOrder.Descending)')
INV_SHOWN = 'If(ThisItem.Status.Value = "open" && !IsBlank(ThisItem.DueDate) && ThisItem.DueDate < Today(), "Overdue", Switch(ThisItem.Status.Value, "paid", "Paid", "open", "Open", "void", "Void", "uncollectible", "Uncollectible", "Draft"))'
parts.append(gallery('piGal', INV_ROWS, 20, 296, 780, 430, 64, [
    child('piRowTitle', 'Coalesce(LookUp(AvenueMembers, MemberId = ThisItem.MemberId).BusinessName, ThisItem.MemberId) & " · " & Coalesce(ThisItem.Number, "draft")', 8, 4, 560, 28, FontWeight='FontWeight.Semibold'),
    child('piRowMeta', 'ThisItem.Kind.Value & " · due " & If(IsBlank(ThisItem.DueDate), "not set", Text(ThisItem.DueDate, "d mmm yyyy")) & " · " & ' + MONEY('If(ThisItem.Status.Value = "paid", ThisItem.AmountPaidCents, ThisItem.AmountDueCents)'), 8, 34, 560, 24, Size=12, Color=SUBTLE),
    pill('piRowPill', INV_SHOWN, f'Switch({INV_SHOWN}, "Paid", {OKTINT}, "Overdue", {BADTINT}, "Open", {WAITTINT}, {MUTEDTINT})', f'Switch({INV_SHOWN}, "Paid", {OKTEXT}, "Overdue", {BAD}, "Open", {WAIT}, {MUTED})', 640, 18, 120)]))
parts.append(label('piSel', 'If(IsBlank(piGal.Selected), "Select an invoice", "Invoice " & Coalesce(piGal.Selected.Number, "draft"))', 830, 262, 500, 30, FontWeight='FontWeight.Semibold'))
parts.append(label('piDetail', 'If(IsBlank(piGal.Selected), "", "Member: " & piGal.Selected.MemberId & Char(10) & "Amount due: " & ' + MONEY('piGal.Selected.AmountDueCents') + ' & " · paid: " & ' + MONEY('Coalesce(piGal.Selected.AmountPaidCents, 0)') + ' & IfError(Concat(Table(ParseJSON(piGal.Selected.Lines)), Char(10) & Text(ThisRecord.Value.description) & ": " & ' + MONEY('Value(ThisRecord.Value.amountCents)') + '), ""))', 830, 296, 500, 110, Size=12))
STRIPE_ON = 'Coalesce(' + S_FAC + '.StripeBillingOn, false)'   # contract switch (Settings); blank = off. Stripe actions are hidden while it is off.
parts.append(button('piOpen', 'Open in Stripe page', 830, 410, 200, 36, 'Launch(piGal.Selected.HostedUrl)', Visible='(' + PI_VIS + ') && ' + STRIPE_ON + ' && !IsBlank(piGal.Selected) && !IsBlank(piGal.Selected.HostedUrl)'))
parts.append(label('piStripeOff', '"Online payments are switched off (Settings > Stripe billing). Stripe actions are hidden; invoices already copied here stay readable."', 830, 410, 500, 44, Size=12, FontWeight=SEMI, Color=WAIT,
                   Visible='(' + PI_VIS + ') && !' + STRIPE_ON))
_VIS = '(' + PI_VIS + ') && ' + STRIPE_ON
# Facility Stripe account (STR-03): set up and explained only on Settings > Payments > Stripe account (one place); this links there.
parts.append(head('piAcctHead', '"Flavors Stripe account"', 830, 462, 500, 14, Visible=_VIS))
parts.append(label('piAcctState', STRIPE_ACCT_STATE, 830, 490, 340, 36, Size=12, Color=SUBTLE, Visible=_VIS))
parts.append(button2('piAcctGo', 'Open in Settings', 1180, 490, 150, 36, 'Navigate(Screen10)', Visible=_VIS))
# Private event invoice (sheet "Dining & Event Pricing"): $500 deposit now, package balance 30 days before the event.
HR_EVT = 'LookUp(AvenueHostRequests, RequestId = varEvtReq)'
parts.append(head('piEvtHead', '"Private event invoice"', 830, 580, 500, 14))
parts.append(ctl('piEvtWho', 'Classic/TextInput', {'Default': '""', 'HintText': '"Member e-mail"', 'X': 830, 'Y': 608, 'Width': 250, 'Height': 34}))
parts.append(ctl('piEvtPkg', 'Classic/DropDown', {'Items': '["Simplicity", "Opulence", "Elevation", "Platinum"]', 'Default': '"Simplicity"', 'X': 1090, 'Y': 608, 'Width': 140, 'Height': 34}))
parts.append(ctl('piEvtMem', 'Classic/Toggle', {'Default': 'true', 'TrueText': '"Member"', 'FalseText': '"Non-member"', 'X': 1240, 'Y': 608, 'Width': 150, 'Height': 34}))
parts.append(ctl('piEvtDate', 'Classic/DatePicker', {'DefaultDate': 'DateAdd(Today(), 45, TimeUnit.Days)', 'X': 830, 'Y': 650, 'Width': 250, 'Height': 34}))
parts.append(button('piEvtGo', 'Create event invoice', 1090, 650, 240, 34,
    'If(!IsMatch(Trim(piEvtWho.Text), Match.Email) || IsBlank(piEvtDate.SelectedDate) || piEvtDate.SelectedDate <= Today(), Notify("Enter the member e-mail and a future event date.", NotificationType.Warning), '
    'Set(varEvtReq, "event-" & Text(GUID())); IfError(Patch(AvenueHostRequests, Defaults(AvenueHostRequests), {Title: "EventInvoice", FacilityId: ' + FAC + ', RequestId: varEvtReq, Kind: {Value: "EventInvoice"}, '
    'Payload: "{""memberEmail"":""" & Lower(Trim(piEvtWho.Text)) & """,""packageName"":""" & piEvtPkg.Selected.Value & """,""eventDate"":""" & Text(piEvtDate.SelectedDate, "yyyy-mm-dd") & """,""member"":" & If(piEvtMem.Value, "true", "false") & "}"}); '
    'Notify("Sent to the server. The invoices appear in the list once Stripe confirms.", NotificationType.Information), Notify("Could not send the request.", NotificationType.Error)))'))
parts.append(label('piEvtOut', 'If(IsBlank(varEvtReq), "$500 refundable deposit due now; the package balance is due 30 days before the event (now if sooner). Refunds are done by the owner in Stripe.", Coalesce(' + HR_EVT + '.Outcome, "Waiting for the server... (press Check again)"))', 830, 690, 500, 40, Size=11, Color=SUBTLE))
_VIS = PI_VIS
# ----- Tab 2: expected from plans and hours (unchanged rules, 40 px lower) -----
_VIS = PE_VIS
_DY += 40
parts.append(label('payNote', '"From active members, plan prices and hours this month (facility time). Bank (ACH) pays the list price; card adds 3% (Q-M1 default); legacy plans already include the fee. Late fee $99 after the due date (Q-13: grace to the 5th is open)."', 20, 98, 1310, 44, Size=11, Color='RGBA(96,94,92,1)'))
_tile('pay', 0, 'Expected monthly membership', '"$" & Text(Round(Sum(payGal.AllItems, Monthly), 2), "#,##0.00")', 'plan price, plus 3% for card payers')
_tile('pay', 1, 'Extra hours so far (estimate)', '"$" & Text(Round(Sum(payGal.AllItems, Extra), 2), "#,##0.00")', 'billed with the next payment; none at reservation')
_tile('pay', 2, 'Members without a known price', 'Text(CountRows(Filter(payGal.AllItems, !Priced)))', 'plan not in the price table: confirm with Flavors')
_tile('pay', 3, 'Active members', 'Text(CountRows(payGal.AllItems))', 'with a collection day 1-15')
parts.append(label('payListHead', '"By member (this month)"', 20, 262, 640, 30, FontWeight='FontWeight.Semibold'))
parts.append(gallery('payGal', PAY_ROWS, 20, 296, 780, 430, 64, [
    child('payRowTitle', 'ThisItem.Biz & " · " & ThisItem.Plan', 8, 4, 520, 28, FontWeight='FontWeight.Semibold'),
    child('payRowMeta', 'If(ThisItem.Priced, "$" & Text(Round(ThisItem.Monthly, 2), "#,##0.00") & If(ThisItem.FeeIn, " (fee included)", ""), "price unknown") & " · due day " & Coalesce(Text(ThisItem.Day), "not set") & " · " & Text(Round(ThisItem.Used, 1)) & " of " & Text(ThisItem.Allow) & " h used"', 8, 34, 640, 24, Size=12, Color='If(ThisItem.Priced, RGBA(96,94,92,1), RGBA(164,38,44,1))'),
    child('payRowExtra', 'If(ThisItem.Over > 0, "+$" & Text(Round(ThisItem.Extra, 2), "#,##0.00") & " extra (" & Text(Round(ThisItem.Over, 1)) & " h)", "")', 560, 4, 200, 28, Size=12, Align='Align.Right', Color='RGBA(164,38,44,1)')]))
parts.append(label('paySel', 'If(IsBlank(payGal.Selected), "Select a member", payGal.Selected.Biz)', 830, 262, 500, 30, FontWeight='FontWeight.Semibold'))
parts.append(label('payDetail', 'If(IsBlank(payGal.Selected), "", "Plan " & payGal.Selected.Plan & Char(10) & "Monthly: " & If(payGal.Selected.Priced, "$" & Text(Round(payGal.Selected.Monthly, 2), "#,##0.00"), "price unknown") & Char(10) & "Additional hours: " & Text(Round(payGal.Selected.Over, 1)) & " h at $" & Text(payGal.Selected.Rate) & "/h = $" & Text(Round(payGal.Selected.Extra, 2), "#,##0.00") & Char(10) & "Collected on day " & Coalesce(Text(payGal.Selected.Day), "not set") & ". A $99 late fee applies after the due date.")', 830, 296, 500, 160, Size=13))
_VIS = None
write('payments.pa.yaml', parts)
_DY = 0


# ---------- Sensors (Screen14): Units | Excursions | Daily log | Settings (owner). docs/ENVIRONMENT_PLAN.md section 6. ----------
# Reads AvenueSensors / AvenueSensorLatest / AvenueSensorHourly / AvenueTempExcursions (written by the host through the bridge). Swift Sensors stays the alarm system (SEN-03).
# State is derived here from the reading and its age, so a stale reading is never shown as current: no reading or older than 2 h = Offline, older than 30 min = Stale, outside MinF..MaxF = Out of range.
OWNER_SN = 'Lower(User().Email) in ' + OWNER_EMAILS   # ponytail: UI gate only, same as the payment override (Q-15)
SN_TAB = lambda t: 'Coalesce(varSenTab, "units") = "' + t + '"'
SN_U, SN_X, SN_L, SN_S = SN_TAB('units'), SN_TAB('exc'), SN_TAB('log'), SN_TAB('set')
# One typed collection, rebuilt by the two timers below. AddColumns cannot read columns it adds in the same call, so three small steps; no ForAll/With-record shapes.
# With({sid: SensorId}, ...) copies the outer column so the LookUp condition does not read the inner table's own SensorId.
SEN_BUILD = ('ClearCollect(colSenA, AddColumns(Filter(AvenueSensors, FacilityId = ' + FAC + ', Active = true), '
             'ReadAtL, With({sid: SensorId}, LookUp(AvenueSensorLatest, SensorId = sid, ReadAt)), '
             'ValF, With({sid: SensorId}, LookUp(AvenueSensorLatest, SensorId = sid, ValueF)))); '
             'ClearCollect(colSenB, AddColumns(colSenA, '
             'AgeMin, If(IsBlank(ReadAtL), 99999, DateDiff(ReadAtL, Now(), TimeUnit.Minutes)), '
             'Idx, Mod(Len(UnitName), 6))); '   # stagger index for the fade-in only (text cannot be compared with < in Power Fx)
             'ClearCollect(colSen, AddColumns(colSenB, '
             'St, If(IsBlank(ValF) || AgeMin > 120, "Offline", If(AgeMin > 30, "Stale", If(ValF < MinF || ValF > MaxF, "Out of range", "Normal"))), '
             'Pos, If(IsBlank(ValF), 0, Max(0, Min(1, (ValF - MinF) / Max(0.1, MaxF - MinF))))))')
SEN_ROWS = 'colSen'
SN_COL = lambda a='1': 'Switch(ThisItem.St, "Normal", RGBA(23,114,58,' + a + '), "Out of range", RGBA(164,38,44,' + a + '), RGBA(91,99,112,' + a + '))'
SN_FILL = 'Switch(ThisItem.St, "Normal", RGBA(220,238,226,1), "Out of range", ' + BADTINT + ', ' + MUTEDTINT + ')'
SN_FADE = 'Min(1, Max(0, (tm_sensors.Value - ThisItem.Idx * 50) / 200))'   # screen timer (420 ms) drives a staggered fade-in per tile
SN_LAST = lambda: ('With({u: LookUp(AvenueSensors, SensorId = varSenUnit)}, Trim(u.Room) & " · safe " & Text(u.MinF) & "°F to " & Text(u.MaxF) & "°F · Swift id " & u.SensorId)')
SN_NAME = lambda sid: 'Coalesce(LookUp(AvenueSensors, SensorId = ' + sid + ').UnitName, ' + sid + ')'

def sen_tile(sfx):
    """Children of one unit tile (name, big temperature, range bar with marker, state pill, age). Every child selects the unit
    (pasted labels have no OnSelect, so a click on the tile did nothing); the name wraps on two lines instead of clipping."""
    mark_x = '8 + Round(ThisItem.Pos * 262, 0)'
    sel = {'OnSelect': 'Set(varSenUnit, ThisItem.SensorId)'}
    return [
        child('senTName' + sfx, 'ThisItem.UnitName', 8, 4, 220, 42, FontWeight='FontWeight.Semibold', Size=12, VerticalAlign='VerticalAlign.Top', Color='RGBA(31,31,31,' + SN_FADE + ')', **sel),
        child('senTTemp' + sfx, 'If(ThisItem.St = "Offline", "---", Text(ThisItem.ValF, "0.0") & "°F")', 232, 2, 140, 36, Size=20, FontWeight='FontWeight.Bold', Align='Align.Right', Color=SN_COL(SN_FADE), **sel),
        child('senTTrack' + sfx, '""', 8, 56, 270, 6, Fill=MUTEDTINT, **sel),
        child('senTMark' + sfx, '""', mark_x, 50, 8, 18, Fill=SN_COL(), Visible='ThisItem.St <> "Offline"', **sel),
        pill('senTPill' + sfx, 'ThisItem.St', SN_FILL, SN_COL(), 286, 48, 86, 22),
        child('senTMin' + sfx, 'Text(ThisItem.MinF) & "°"', 8, 68, 80, 18, Size=10, Color=SUBTLE, **sel),
        child('senTMax' + sfx, 'Text(ThisItem.MaxF) & "°"', 198, 68, 80, 18, Size=10, Color=SUBTLE, Align='Align.Right', **sel),
        child('senTAge' + sfx, 'If(IsBlank(ThisItem.ReadAtL), "No reading yet", ThisItem.St = "Offline", "Last reading " & Text(ThisItem.ReadAtL, "d mmm yyyy"), "Updated " & If(ThisItem.AgeMin < 1, "just now", Text(ThisItem.AgeMin) & " min ago"))', 8, 88, 364, 18, Size=10, Color=SUBTLE, **sel)]

def sen_gal(r):
    """Unit tile rows (name, temperature, range bar with marker, state, age): same data and colours as before, sized to the row width. Every part selects the unit."""
    TWV = 'Parent.TemplateWidth'; sel = {'OnSelect': 'Set(varSenUnit, ThisItem.SensorId)'}
    trk = f'({TWV} - 24 - 98)'
    def tx(name, text, x, y, w, pt=PT['small'], bold=False, color=SUBTLE, align=None, **kw):
        e = gtxt(name, text, x, y, w, pt=pt, bold=bold, color=color, align=align, **kw); e.props.update(sel); return e
    sfx = r.name[-1]
    els = [tx('senTName' + sfx, 'ThisItem.UnitName', 12, 8, f'{TWV} - 24 - 110', pt=PT['body'], bold=True, color='RGBA(31,31,31,' + SN_FADE + ')', Wrap='true', AutoHeight='true', Height=lh(PT['body'])),
           tx('senTTemp' + sfx, 'If(ThisItem.St = "Offline", "---", Text(ThisItem.ValF, "0.0") & "°F")', f'{TWV} - 12 - 100', 6, 100, pt=PT['title'], bold=True, color=SN_COL(SN_FADE), align='Right'),
           El('senTTrack' + sfx, 'Label', {'Text': '""', 'X': 12, 'Y': 56, 'Width': trk, 'Height': 6, 'Fill': MUTEDTINT, **sel}),
           El('senTMark' + sfx, 'Label', {'Text': '""', 'X': f'12 + Round(ThisItem.Pos * ({trk} - 8), 0)', 'Y': 50, 'Width': 8, 'Height': 18, 'Fill': SN_COL(), 'Visible': 'ThisItem.St <> "Offline"', **sel}),
           gpill('senTPill' + sfx, 'ThisItem.St', 'Switch(ThisItem.St, "Normal", "ok", "Out of range", "bad", "mute")', ['Normal', 'Out of range', 'Stale', 'Offline'], f'{TWV} - 12 - Self.Width', 48),
           tx('senTMin' + sfx, 'Text(ThisItem.MinF) & "°"', 12, 68, 80),
           tx('senTMax' + sfx, 'Text(ThisItem.MaxF) & "°"', f'12 + {trk} - 80', 68, 80, align='Right'),
           tx('senTAge' + sfx, 'If(IsBlank(ThisItem.ReadAtL), "No reading yet", ThisItem.St = "Offline", "Last reading " & Text(ThisItem.ReadAtL, "d mmm yyyy"), "Updated " & If(ThisItem.AgeMin < 1, "just now", Text(ThisItem.AgeMin) & " min ago"))', 12, 88, f'{TWV} - 24', Wrap='true', AutoHeight='true', Height=lh(PT['small']))]
    return _gal(r.name, r.props['Items'], 112, els, fill_sel=f'If(ThisItem.IsSelected, {TEALSEL}, {CLEAR})', onselect=r.props.get('OnSelect'))
_CONV['sensors.pa.yaml'] = {'galx': {'senGalA': sen_gal, 'senGalB': sen_gal}}
parts = nav('sen', 'Screen12', 'Sensors')
_DY = cy('Screen14') - 60
parts.append(button('senBack', 'Back to More', 20, 60, 140, 34, 'Navigate(Screen12)'))
for i, (tid, cap, vis) in enumerate([('units', 'Units', SN_U), ('exc', 'Excursions', SN_X), ('log', 'Daily log', SN_L), ('set', 'Settings (owner)', SN_S)]):
    extra = {'Visible': OWNER_SN} if tid == 'set' else {}
    parts.append(button(f'senTab{tid.capitalize()}', cap, 180 + i * 158, 60, 150, 34, f'Set(varSenTab, "{tid}")' + ('; ' + SEN_BUILD if tid == 'units' else ''), Fill=f'If({vis}, {OLIVE}, {SURFACE})', Color=f'If({vis}, {CREAM}, {OLIVE})',
                        BorderColor=OLIVE, BorderThickness=1, HoverFill=f'If({vis}, {OLIVE}, {CREAM})', HoverColor=f'If({vis}, {CREAM}, {OLIVE})', PressedFill=INK2, Size=13, **extra))
parts.append(ctl('senInit', 'Timer', {'Duration': 600, 'AutoStart': 'true', 'Repeat': 'false', 'Visible': 'false', 'OnTimerEnd': SEN_BUILD, 'X': 0, 'Y': 0, 'Width': 10, 'Height': 10}))
parts.append(ctl('senRefresh', 'Timer', {'Duration': 60000, 'AutoStart': 'true', 'Repeat': 'true', 'Visible': 'false', 'OnTimerEnd': 'Refresh(AvenueSensorLatest); ' + SEN_BUILD, 'X': 0, 'Y': 0, 'Width': 10, 'Height': 10}))
parts.append(label('senNote', '"Readings come from Swift Sensors through the Avenue server about every 10 minutes. Swift Sensors stays the alarm system: this screen shows status and keeps the record."', 20, 98, 1310, 36, Size=11, Color=SUBTLE))
_tile('sn', 0, 'Units reporting', 'Text(CountRows(Filter(colSen, St = "Normal" || St = "Out of range"))) & " of " & Text(CountRows(colSen))', 'fresh reading within 30 minutes', y=140)
_tile('sn', 1, 'Out of range now', 'Text(CountRows(Filter(colSen, St = "Out of range")))', 'outside the safe range of the unit', y=140)
_tile('sn', 2, 'Stale or offline', 'Text(CountRows(Filter(colSen, St = "Stale" || St = "Offline")))', 'no fresh reading: 30 minutes or 2 hours', y=140)
_tile('sn', 3, 'Open excursions', 'Text(CountRows(Filter(AvenueTempExcursions, State.Value = "Open")))', 'staff acknowledge them on the Excursions tab', y=140)

# ----- Tab 1: unit tiles by room, detail for the selected unit -----
_VIS = SN_U
parts.append(head('senRoomA', '"Sink Room"', 20, 284, 380, 14))
parts.append(head('senRoomB', '"Storage Room"', 410, 284, 380, 14))
parts.append(gallery('senGalA', 'SortByColumns(Filter(colSen, Trim(Room) = "Sink Room"), "UnitName", SortOrder.Ascending)', 20, 316, 380, 414, 112, sen_tile('A'), OnSelect='Set(varSenUnit, ThisItem.SensorId)'))
parts.append(gallery('senGalB', 'SortByColumns(Filter(colSen, Trim(Room) = "Storage Room"), "UnitName", SortOrder.Ascending)', 410, 316, 380, 414, 112, sen_tile('B'), OnSelect='Set(varSenUnit, ThisItem.SensorId)'))
parts.append(label('senEmpty', '"No sensors loaded yet. They are added from the client sheet by the sensor load script (Q-E1: confirm the two units that share one name)."', 20, 240, 770, 40, Size=12, Color=SUBTLE,
                   Visible='(' + SN_U + ') && CountRows(AvenueSensors) = 0'))
parts.append(head('senSel', 'If(IsBlank(varSenUnit), "Select a unit", ' + SN_NAME('varSenUnit') + ')', 810, 248, 520, 14))
parts.append(label('senDetail', 'If(IsBlank(varSenUnit), "Tap a tile to see the last 24 hours and its open excursions.", ' + SN_LAST() + ')', 810, 278, 520, 40, Size=11, Color=SUBTLE))
for i, (cap, x) in enumerate([('Hour', 818), ('Min', 980), ('Avg', 1060), ('Max', 1140), ('Out of range', 1220)]):
    parts.append(label(f'senHrCap{i}', f'"{cap}"', x, 324, 100 if i == 4 else 70, 20, Size=11, FontWeight='FontWeight.Bold', Color=SUBTLE, Visible='!IsBlank(varSenUnit) && (' + SN_U + ')'))
parts.append(gallery('senHrGal', 'SortByColumns(Filter(AvenueSensorHourly, SensorId = varSenUnit, HourUtc >= DateAdd(Now(), -24, TimeUnit.Hours)), "HourUtc", SortOrder.Descending)', 810, 346, 520, 196, 32, [
    child('senHrHour', f_local('ThisItem.HourUtc', 'ddd h AM/PM'), 8, 4, 160, 24),
    child('senHrMin', 'Text(ThisItem.MinF, "0.0")', 170, 4, 70, 24),
    child('senHrAvg', 'Text(ThisItem.AvgF, "0.0")', 250, 4, 70, 24),
    child('senHrMax', 'Text(ThisItem.MaxF, "0.0")', 330, 4, 70, 24),
    child('senHrOor', 'Text(Coalesce(ThisItem.OutOfRangeCount, 0))', 410, 4, 100, 24)]))
parts.append(head('senUxHead', '"Open excursions for this unit"', 810, 552, 520, 13, Visible='!IsBlank(varSenUnit) && (' + SN_U + ')'))
parts.append(gallery('senUxGal', 'Filter(AvenueTempExcursions, SensorId = varSenUnit, State.Value = "Open")', 810, 582, 520, 148, 48, [
    child('senUxTitle', '"Started " & ' + f_local('ThisItem.StartedAt', 'ddd h:mm AM/PM') + ' & " · peak " & Text(ThisItem.PeakF, "0.0") & "°F"', 8, 4, 500, 24, FontWeight='FontWeight.Semibold'),
    child('senUxMeta', 'If(IsBlank(ThisItem.EndedAt), "still out of range", Text(ThisItem.Minutes) & " min")', 8, 26, 500, 18, Size=11, Color=SUBTLE)]))

# ----- Tab 2: excursions; staff acknowledge with the corrective action (inspection record) -----
_VIS = SN_X
parts.append(head('senExHead', '"Temperature excursions (open first, then newest)"', 20, 248, 780, 14))
parts.append(gallery('senExGal', 'SortByColumns(AddColumns(AvenueTempExcursions, Rank, If(State.Value = "Open", 0, 1)), "Rank", SortOrder.Ascending, "StartedAt", SortOrder.Descending)', 20, 280, 780, 450, 64, [
    child('senExTitle', SN_NAME('ThisItem.SensorId') + ' & " · peak " & Text(ThisItem.PeakF, "0.0") & "°F"', 8, 4, 560, 28, FontWeight='FontWeight.Semibold'),
    child('senExMeta', f_local('ThisItem.StartedAt', 'ddd d mmm, h:mm AM/PM') + ' & " · " & If(IsBlank(ThisItem.EndedAt), "still out of range", Text(ThisItem.Minutes) & " min")', 8, 34, 600, 22, Size=11, Color=SUBTLE),
    pill('senExPill', 'ThisItem.State.Value', 'Switch(ThisItem.State.Value, "Open", ' + BADTINT + ', "Acknowledged", RGBA(220,238,226,1), ' + MUTEDTINT + ')',
         'Switch(ThisItem.State.Value, "Open", ' + BAD + ', "Acknowledged", RGBA(23,114,58,1), ' + MUTED + ')', 640, 18, 120)]))
parts.append(head('senExSel', 'If(IsBlank(senExGal.Selected), "Select an excursion", ' + SN_NAME('senExGal.Selected.SensorId') + ')', 830, 248, 500, 14))
parts.append(label('senExDetail', 'If(IsBlank(senExGal.Selected), "Choose one from the list to record what was done.", "Started " & ' + f_local('senExGal.Selected.StartedAt', 'ddd d mmm, h:mm AM/PM') + ' & " · peak " & Text(senExGal.Selected.PeakF, "0.0") & "°F" & Char(10) & '
                   'If(senExGal.Selected.State.Value = "Acknowledged", "Acknowledged by " & senExGal.Selected.AcknowledgedBy & Char(10) & "Action: " & senExGal.Selected.CorrectiveAction, "Not acknowledged yet"))', 830, 278, 500, 90, Size=12))
parts.append(ctl('senAckNote', 'Classic/TextInput', {'Default': '""', 'HintText': '"Corrective action taken (required), e.g. door left open, product checked at 39 F"', 'Mode': 'TextMode.MultiLine', 'X': 830, 'Y': 380, 'Width': 500, 'Height': 90}))
parts.append(button('senAck', 'Acknowledge', 830, 482, 200, 36,
    'IfError(Patch(AvenueTempExcursions, LookUp(AvenueTempExcursions, ExcursionId = senExGal.Selected.ExcursionId), {State: {Value: "Acknowledged"}, AcknowledgedBy: User().Email, AcknowledgedAt: Now(), CorrectiveAction: Trim(senAckNote.Text)}); Reset(senAckNote); '
    'Notify("Acknowledged and recorded.", NotificationType.Success), Notify("Could not save the acknowledgement.", NotificationType.Error))',
    DisplayMode='If(!IsBlank(senExGal.Selected) && senExGal.Selected.State.Value <> "Acknowledged" && !IsBlank(Trim(senAckNote.Text)), DisplayMode.Edit, DisplayMode.Disabled)'))
parts.append(hint('senAckHelp', '"The note is kept with the record for the health inspector. It cannot be left empty."', 830, 524, 500, 22))

# ----- Tab 3: daily log (hourly min / max per unit for one facility-time day) -----
_VIS = SN_L
DAY_A = f_day_start('senLogDate.SelectedDate')
DAY_B = f_day_start('DateAdd(Coalesce(senLogDate.SelectedDate, Today()), 1, TimeUnit.Days)')
parts.append(head('senLogHead', '"Daily log (' + TZ_WORD + ')"', 20, 248, 400, 14))
parts.append(ctl('senLogDate', 'Classic/DatePicker', {'DefaultDate': E_TODAY, 'X': 20, 'Y': 284, 'Width': 220, 'Height': 34}))
parts.append(hint('senLogHelp', '"Hourly minimum, average and maximum per unit. To give an inspector a file, open the list AvenueSensorHourly in SharePoint, use Export to Excel and filter this date. A one-click export button is not in this app yet."', 260, 282, 1070, 40))
for i, (cap, x, w) in enumerate([('Unit', 28, 300), ('Hour', 340, 120), ('Min', 480, 80), ('Avg', 570, 80), ('Max', 660, 80), ('Out of range', 750, 120)]):
    parts.append(label(f'senLgCap{i}', f'"{cap}"', x, 330, w, 20, Size=11, FontWeight='FontWeight.Bold', Color=SUBTLE))
parts.append(gallery('senLogGal', 'With({a: ' + DAY_A + ', b: ' + DAY_B + '}, SortByColumns(Filter(AvenueSensorHourly, HourUtc >= a, HourUtc < b), "SensorId", SortOrder.Ascending, "HourUtc", SortOrder.Ascending))', 20, 354, 880, 376, 32, [
    child('senLgUnit', SN_NAME('ThisItem.SensorId'), 8, 4, 300, 24, FontWeight='FontWeight.Semibold'),
    child('senLgHour', f_local('ThisItem.HourUtc', 'h AM'), 320, 4, 120, 24),
    child('senLgMin', 'Text(ThisItem.MinF, "0.0")', 460, 4, 80, 24),
    child('senLgAvg', 'Text(ThisItem.AvgF, "0.0")', 550, 4, 80, 24),
    child('senLgMax', 'Text(ThisItem.MaxF, "0.0")', 640, 4, 80, 24),
    child('senLgOor', 'Text(Coalesce(ThisItem.OutOfRangeCount, 0))', 730, 4, 120, 24)]))

# ----- Tab 4: settings (owner): unit name, safe range, active -----
_VIS = '(' + SN_S + ') && ' + OWNER_SN
SET_OK = '!IsBlank(senSetGal.Selected) && !IsBlank(Trim(senSetName.Text)) && IsNumeric(senSetMin.Text) && IsNumeric(senSetMax.Text) && Value(senSetMin.Text) < Value(senSetMax.Text)'
parts.append(head('senSetHead', '"Units (owner)"', 20, 248, 500, 14))
parts.append(gallery('senSetGal', 'SortByColumns(Filter(AvenueSensors, FacilityId = ' + FAC + '), "UnitName", SortOrder.Ascending)', 20, 280, 520, 450, 56, [
    child('senSetRowName', 'ThisItem.UnitName & If(ThisItem.Active, "", " (inactive)")', 8, 4, 500, 26, FontWeight='FontWeight.Semibold'),
    child('senSetRowMeta', 'Trim(ThisItem.Room) & " · safe " & Text(ThisItem.MinF) & "°F to " & Text(ThisItem.MaxF) & "°F · " & ThisItem.SensorId', 8, 30, 500, 22, Size=11, Color=SUBTLE)]))
parts.append(head('senSetSel', 'If(IsBlank(senSetGal.Selected), "Select a unit to edit", "Edit " & senSetGal.Selected.UnitName)', 570, 248, 760, 14))
parts.append(label('senSetNameCap', '"Unit name"', 570, 284, 300, 20, Size=11, FontWeight='FontWeight.Bold', Color=SUBTLE))
parts.append(ctl('senSetName', 'Classic/TextInput', {'Default': 'senSetGal.Selected.UnitName', 'X': 570, 'Y': 306, 'Width': 360, 'Height': 34}))
parts.append(label('senSetMinCap', '"Safe minimum (°F)"', 570, 352, 170, 20, Size=11, FontWeight='FontWeight.Bold', Color=SUBTLE))
parts.append(label('senSetMaxCap', '"Safe maximum (°F)"', 750, 352, 170, 20, Size=11, FontWeight='FontWeight.Bold', Color=SUBTLE))
parts.append(ctl('senSetMin', 'Classic/TextInput', {'Default': 'Text(senSetGal.Selected.MinF)', 'X': 570, 'Y': 374, 'Width': 170, 'Height': 34}))
parts.append(ctl('senSetMax', 'Classic/TextInput', {'Default': 'Text(senSetGal.Selected.MaxF)', 'X': 750, 'Y': 374, 'Width': 180, 'Height': 34}))
parts.append(ctl('senSetActive', 'Classic/Toggle', {'Default': 'senSetGal.Selected.Active', 'TrueText': '"Active"', 'FalseText': '"Inactive"', 'X': 570, 'Y': 424, 'Width': 160, 'Height': 34}))
parts.append(button('senSetSave', 'Save unit', 570, 474, 200, 36,
    'IfError(Patch(AvenueSensors, LookUp(AvenueSensors, SensorId = senSetGal.Selected.SensorId), {UnitName: Trim(senSetName.Text), MinF: Value(senSetMin.Text), MaxF: Value(senSetMax.Text), Active: senSetActive.Value}); '
    'Notify("Saved. The server reads the new range within the hour.", NotificationType.Success), Notify("Could not save the unit.", NotificationType.Error))',
    DisplayMode='If(' + SET_OK + ', DisplayMode.Edit, DisplayMode.Disabled)'))
parts.append(hint('senSetHelp', 'If(' + SET_OK + ', "", "Enter a name and numbers where the minimum is below the maximum.")', 570, 518, 760, 22, Color=BAD))
parts.append(hint('senSetNote', '"The range is the safe range from the client sheet (fridges 36 to 40, freezers minus 8 to 0). Excursion rule: two readings in a row outside it."', 570, 546, 760, 40))
_VIS = None
write('sensors.pa.yaml', parts)
_DY = 0


# ---------- Shared bits for the case-queue screens (Support, Events, Storage): status chips and a read-only 'who / what' header ----------
def case_chips(pfx, var, lst, items, y=104):
    """Status filter chips with live counts. items = [(key, caption)]; key 'All' shows every row."""
    for i, (key, cap) in enumerate(items):
        on_ = f'Coalesce({var}, "All") = "{key}"'
        n = 'CountRows(Filter(' + lst + ', FacilityId = ' + FAC + '))' if key == 'All' else 'CountRows(Filter(' + lst + ', FacilityId = ' + FAC + ', Status.Value = "' + key + '"))'
        parts.append(button(f'{pfx}Chip{key}', '', 20 + i * 136, y, 128, 30, f'Set({var}, "{key}")', Text='"' + cap + ' (" & Text(' + n + ') & ")"',
                            Fill=f'If({on_}, {OLIVE}, {SURFACE})', Color=f'If({on_}, {CREAM}, {OLIVE})', BorderColor=OLIVE, BorderThickness=1,
                            HoverFill=f'If({on_}, {OLIVE}, {CREAM})', HoverColor=f'If({on_}, {CREAM}, {OLIVE})', PressedFill=INK2, Size=12,
                            RadiusTopLeft=15, RadiusTopRight=15, RadiusBottomLeft=15, RadiusBottomRight=15))
def case_rows(lst, var, rank, then):
    """Filtered, ranked rows for a case gallery. Rank is a bare AddColumns name (Studio rule); `then` = extra SortByColumns arguments."""
    return ('With({st: Coalesce(' + var + ', "All")}, SortByColumns(AddColumns(If(st = "All", Filter(' + lst + ', FacilityId = ' + FAC + '), Filter(' + lst + ', FacilityId = ' + FAC + ', Status.Value = st)), Rank, ' + rank + '), "Rank", SortOrder.Ascending, ' + then + '))')
def status_pill(name, st, wait, ok, x=496, y=20, w=128):
    """Status pill: `wait` = statuses shown amber, `ok` = statuses shown teal, anything else neutral grey."""
    fill = 'Switch(' + st + ', ' + ', '.join(f'"{s}", {WAITTINT}' for s in wait) + ', ' + ', '.join(f'"{s}", {OKTINT}' for s in ok) + ', ' + MUTEDTINT + ')'
    col = 'Switch(' + st + ', ' + ', '.join(f'"{s}", {WAIT}' for s in wait) + ', ' + ', '.join(f'"{s}", {OKTEXT}' for s in ok) + ', ' + MUTED + ')'
    return pill(name, st, fill, col, x, y, w)


# ---------- Support (Screen15): conversations members start from "Messages with Flavors" ----------
# Reads AvenueSupportCases (private copy made by a flow from the member's own AvenueSupportMessages item). A reply here is written to the case; a second flow echoes it to the member (specified, not built).
parts = nav('sup', 'Screen12', 'Support')
_DY = cy('Screen15') - 60
SUP_SEL = 'supGal.Selected'
SUP_REAL = 'LookUp(AvenueSupportCases, CaseId = ' + SUP_SEL + '.CaseId)'
SUP_L = 'AvenueSupportCases, FacilityId = ' + FAC
SUP_WHO = 'User().Email & ", " & Text(Now(), "d mmm yyyy h:mm AM/PM")'
# Archive instead of delete (developer decision 23 Nov; Q-R5 open). "All" hides archived cases; the Archived chip shows them.
# Owner hard delete of a case and its member thread is a flow, specified in flows/expressions.md (not built, no button here).
parts.append(button('supBack', 'Back to More', 20, 60, 140, 34, 'Navigate(Screen12)'))
parts.append(head('supHead', '"Messages from members"', 180, 60, 400, 20))
parts.append(ctl('supCatFilter', 'Classic/DropDown', {'Items': 'Ungroup(Table({t: Table({Value: "All topics"})}, {t: Distinct(SortByColumns(Filter(AvenueSupportCategories, FacilityId = ' + FAC + '), "SortOrder", SortOrder.Ascending), Title)}), t)', 'Default': '"All topics"',
                                                       'X': 880, 'Y': 60, 'Width': 290, 'Height': 34}))
parts.append(button2('supRefresh', 'Refresh', 1190, 60, 140, 34, 'Refresh(AvenueSupportCases); Refresh(AvenueSupportMessages); Refresh(AvenueSupportFiles)'))
for i, (key, cap) in enumerate([('All', 'All'), ('Open', 'Open'), ('Answered', 'Answered'), ('Closed', 'Closed'), ('Archived', 'Archived')]):
    on_ = f'Coalesce(varSupStage, "All") = "{key}"'
    n = 'CountRows(Filter(' + SUP_L + ', Status.Value <> "Archived"))' if key == 'All' else 'CountRows(Filter(' + SUP_L + ', Status.Value = "' + key + '"))'
    parts.append(button(f'supChip{key}', '', 20 + i * 136, 104, 128, 30, f'Set(varSupStage, "{key}")', Text='"' + cap + ' (" & Text(' + n + ') & ")"',
                        Fill=f'If({on_}, {OLIVE}, {SURFACE})', Color=f'If({on_}, {CREAM}, {OLIVE})', BorderColor=OLIVE, BorderThickness=1,
                        HoverFill=f'If({on_}, {OLIVE}, {CREAM})', HoverColor=f'If({on_}, {CREAM}, {OLIVE})', PressedFill=INK2, Size=12,
                        RadiusTopLeft=15, RadiusTopRight=15, RadiusBottomLeft=15, RadiusBottomRight=15))
# No OR inside Filter (Studio delegation rule): one Filter per status/topic combination.
# "All topics" is a real first option: the player preselects the first item, so an empty default opened on one topic and hid the rest (22 Dec 2026).
SUP_ROWS = ('With({st: Coalesce(varSupStage, "All"), ct: If(supCatFilter.Selected.Value = "All topics", Blank(), supCatFilter.Selected.Value)}, SortByColumns(AddColumns('
            'If(st = "All", If(IsBlank(ct), Filter(' + SUP_L + ', Status.Value <> "Archived"), Filter(' + SUP_L + ', Status.Value <> "Archived", Category = ct)), '
            'If(IsBlank(ct), Filter(' + SUP_L + ', Status.Value = st), Filter(' + SUP_L + ', Status.Value = st, Category = ct))), '
            'Rank, Switch(Status.Value, "Open", 0, "Answered", 1, "Closed", 2, 3)), "Rank", SortOrder.Ascending, "CreatedAt", SortOrder.Descending))')
parts.append(gallery('supGal', SUP_ROWS, 20, 150, 640, 580, 66, [
    child('supItemTitle', 'Coalesce(ThisItem.Subject, "(no subject)")', 8, 4, 480, 28, FontWeight='FontWeight.Semibold'),
    child('supItemMeta', 'Coalesce(ThisItem.Category, "-") & " · " & ThisItem.MemberId', 8, 34, 480, 22, Size=11, Color=SUBTLE),
    status_pill('supItemPill', 'ThisItem.Status.Value', ['Open'], ['Answered'])]))
parts.append(label('supEmpty', '"No conversations in this view yet. Members start them from Messages with Flavors in the portal."', 28, 170, 620, 40, Size=12, Color=SUBTLE,
                   Visible='CountRows(supGal.AllItems) = 0'))
parts.append(label('supSelHead', 'If(IsBlank(' + SUP_SEL + '), "Select a conversation", ' + SUP_SEL + '.Subject)', 690, 150, 640, 30, FontWeight='FontWeight.Semibold'))
parts.append(label('supSelInfo', 'If(IsBlank(' + SUP_SEL + '), "", "From " & ' + SUP_SEL + '.MemberId & " · " & Coalesce(' + SUP_SEL + '.Category, "-") & " · " & ' + SUP_SEL + '.Status.Value & Char(10) & "Opened " & ' +
                   f_local(SUP_SEL + '.CreatedAt', 'ddd d mmm, h:mm AM/PM') + ' & If(IsBlank(' + SUP_SEL + '.RepliedAt), "", " · last reply by " & ' + SUP_SEL + '.RepliedBy & " " & ' + f_local(SUP_SEL + '.RepliedAt', 'd mmm, h:mm AM/PM') + ') & '
                   'If(IsBlank(' + SUP_SEL + '.ArchivedAt), "", Char(10) & "Archived by " & ' + SUP_SEL + '.ArchivedBy & " " & ' + f_local(SUP_SEL + '.ArchivedAt', 'd mmm yyyy') + '))', 690, 184, 640, 58, Size=12))
# Full thread: the member's own AvenueSupportMessages items with this ThreadId. UNKNOWN whether staff accounts can read members' own-items
# (item-level read) entries; if they cannot, the gallery is empty and the case's LastMessage is shown instead.
SUP_THREAD = 'If(IsBlank(' + SUP_SEL + '), Blank(), SortByColumns(Filter(AvenueSupportMessages, ThreadId = ' + SUP_SEL + '.ThreadId), "Created", SortOrder.Ascending))'
parts.append(label('supMsgCap', 'If(CountRows(supThread.AllItems) > 0, "Conversation (" & CountRows(supThread.AllItems) & " messages from the member)", "Member\'s last message (thread not readable here)")', 690, 246, 640, 20, Size=11, FontWeight='FontWeight.Bold', Color=SUBTLE))
parts.append(gallery('supThread', SUP_THREAD, 690, 268, 640, 190, 70, [
    child('supThWho', 'Coalesce(ThisItem.Author.DisplayName, "Member") & " · " & Text(ThisItem.Created, "ddd d mmm, h:mm AM/PM")', 8, 2, 600, 20, Size=10, Color=SUBTLE),
    child('supThBody', 'ThisItem.Body', 8, 22, 600, 44, Size=11)], Visible='CountRows(supThread.AllItems) > 0'))
parts.append(label('supMsg', 'If(IsBlank(' + SUP_SEL + '), "", Coalesce(' + SUP_SEL + '.LastMessage, ""))', 690, 268, 640, 110, Size=12, Visible='CountRows(supThread.AllItems) = 0'))
parts.append(label('supFilesCap', '"Attachments (private copies; click to open)"', 690, 464, 640, 20, Size=11, FontWeight='FontWeight.Bold', Color=SUBTLE))
parts.append(gallery('supFiles', 'If(IsBlank(' + SUP_SEL + '), Blank(), Filter(AvenueSupportFiles, CaseId = ' + SUP_SEL + '.CaseId))', 690, 486, 640, 64, 30, [
    child('supFileName', "ThisItem.'File name with extension'", 8, 2, 600, 26, Size=11, Color=OLIVE, OnSelect="Launch(ThisItem.'Link to item')")]))
parts.append(hint('supFilesNone', '"No attachments."', 698, 490, 600, 24, Visible='CountRows(supFiles.AllItems) = 0'))
parts.append(label('supPrevCap', '"Your last reply"', 690, 556, 300, 20, Size=11, FontWeight='FontWeight.Bold', Color=SUBTLE, Visible='!IsBlank(' + SUP_SEL + ') && !IsBlank(' + SUP_SEL + '.StaffReply)'))
parts.append(label('supPrev', 'If(IsBlank(' + SUP_SEL + '), "", Coalesce(' + SUP_SEL + '.StaffReply, ""))', 690, 576, 640, 40, Size=11, Color=SUBTLE, Visible='!IsBlank(' + SUP_SEL + ') && !IsBlank(' + SUP_SEL + '.StaffReply)'))
parts.append(ctl('supReplyIn', 'Classic/TextInput', {'Default': '""', 'HintText': '"Reply to the member (required)"', 'Mode': 'TextMode.MultiLine', 'X': 690, 'Y': 622, 'Width': 640, 'Height': 80}))
SUP_LIVE = '!IsBlank(' + SUP_SEL + ') && ' + SUP_SEL + '.Status.Value <> "Closed" && ' + SUP_SEL + '.Status.Value <> "Archived"'
parts.append(button('supSend', 'Send reply', 690, 712, 180, 38,
    'IfError(Patch(AvenueSupportCases, ' + SUP_REAL + ', {StaffReply: Trim(supReplyIn.Text), RepliedBy: User().Email, RepliedAt: Now(), Status: {Value: "Answered"}}); Reset(supReplyIn); '
    'Notify("Reply saved. The member sees it in the portal.", NotificationType.Success), Notify("Could not save the reply.", NotificationType.Error))',
    DisplayMode='If(' + SUP_LIVE + ' && !IsBlank(Trim(supReplyIn.Text)), DisplayMode.Edit, DisplayMode.Disabled)'))
parts.append(button2('supClose', 'Close', 880, 712, 120, 38,
    'IfError(Patch(AvenueSupportCases, ' + SUP_REAL + ', {Status: {Value: "Closed"}}); Notify("Closed.", NotificationType.Success), Notify("Could not close it.", NotificationType.Error))',
    DisplayMode='If(' + SUP_LIVE + ', DisplayMode.Edit, DisplayMode.Disabled)'))
parts.append(button2('supReopen', 'Reopen', 1010, 712, 120, 38,
    'IfError(Patch(AvenueSupportCases, ' + SUP_REAL + ', {Status: {Value: "Open"}, ArchivedBy: "", ArchivedAt: Blank()}); Notify("Reopened.", NotificationType.Success), Notify("Could not reopen it.", NotificationType.Error))',
    DisplayMode='If(!IsBlank(' + SUP_SEL + ') && (' + SUP_SEL + '.Status.Value = "Closed" || ' + SUP_SEL + '.Status.Value = "Archived"), DisplayMode.Edit, DisplayMode.Disabled)'))
parts.append(button2('supArchive', 'Archive', 1140, 712, 190, 38,
    'IfError(Patch(AvenueSupportCases, ' + SUP_REAL + ', {Status: {Value: "Archived"}, ArchivedBy: User().Email, ArchivedAt: Now()}); Notify("Archived: hidden from All, kept for the record. The member\'s own messages are not changed.", NotificationType.Success), Notify("Could not archive it.", NotificationType.Error))',
    DisplayMode='If(!IsBlank(' + SUP_SEL + ') && ' + SUP_SEL + '.Status.Value <> "Archived", DisplayMode.Edit, DisplayMode.Disabled)'))
parts.append(ctl('supCatEdit', 'Classic/DropDown', {'Items': 'ForAll(SortByColumns(Filter(AvenueSupportCategories, FacilityId = ' + FAC + ', Active = true), "SortOrder", SortOrder.Ascending), {Value: Title})',
                                                     'Default': 'Coalesce(' + SUP_SEL + '.Category, "")', 'AllowEmptySelection': 'true', 'X': 690, 'Y': 766, 'Width': 240, 'Height': 36}))
parts.append(ctl('supStEdit', 'Classic/DropDown', {'Items': '["Open", "Answered", "Closed", "Archived"]', 'Default': 'Coalesce(' + SUP_SEL + '.Status.Value, "Open")', 'X': 940, 'Y': 766, 'Width': 170, 'Height': 36}))
parts.append(button2('supSaveMeta', 'Save topic and status', 1120, 766, 210, 36,
    'IfError(Patch(AvenueSupportCases, ' + SUP_REAL + ', {Category: Coalesce(supCatEdit.Selected.Value, ' + SUP_SEL + '.Category), Status: {Value: supStEdit.Selected.Value}, '
    'ArchivedBy: If(supStEdit.Selected.Value = "Archived", User().Email, ""), ArchivedAt: If(supStEdit.Selected.Value = "Archived", Now(), Blank())}); Notify("Saved (" & ' + SUP_WHO + ' & ").", NotificationType.Success), Notify("Could not save.", NotificationType.Error))',
    DisplayMode='If(IsBlank(' + SUP_SEL + '), DisplayMode.Disabled, DisplayMode.Edit)'))
parts.append(hint('supHelp', '"Replies are shown to the member in the portal. Nobody is promised a reply time and no contact details are published (Q-13 and Q-P1 are open). Archive hides a case from All; nothing is deleted from this screen (Q-R5)."', 690, 810, 640, 44))
write('support.pa.yaml', parts)
_DY = 0


# ---------- Events (Screen21): private-event and dining requests from members (BKG-16/17) ----------
# Reads AvenueEventCases. Approve records the quote and asks the server for the deposit and balance invoices (host request kind EventInvoice, staff only); the server uses the sheet prices.
PKG_TBL = 'Table({K: "Simplicity", H: 4, P: 950}, {K: "Opulence", H: 6, P: 1200}, {K: "Elevation", H: 8, P: 1400}, {K: "Platinum", H: 12, P: 1850})'
EV_SEL = 'evGal.Selected'
EV_REAL = 'LookUp(AvenueEventCases, CaseId = ' + EV_SEL + '.CaseId)'
EV_HR = 'LookUp(AvenueHostRequests, RequestId = varEvReq)'
EV_DAY = lambda r: f_local(r + '.EventDate', 'ddd d mmm yyyy')
parts = nav('ev', 'Screen12', 'Events')
_DY = cy('Screen21') - 60
parts.append(button('evBack', 'Back to More', 20, 60, 140, 34, 'Navigate(Screen12)'))
parts.append(head('evHead', '"Event requests"', 180, 60, 400, 20))
parts.append(button2('evRefresh', 'Refresh', 1190, 60, 140, 34, 'Refresh(AvenueEventCases)'))
case_chips('ev', 'varEvStage', 'AvenueEventCases', [('All', 'All'), ('Requested', 'Requested'), ('Approved', 'Approved'), ('Invoiced', 'Invoiced'), ('Declined', 'Declined')])
parts.append(gallery('evGal', case_rows('AvenueEventCases', 'varEvStage', 'Switch(Status.Value, "Requested", 0, "Approved", 1, "Invoiced", 2, 3)', '"EventDate", SortOrder.Ascending'), 20, 150, 640, 580, 66, [
    child('evItemTitle', 'ThisItem.Package.Value & " · " & Coalesce(Text(ThisItem.Guests), "?") & " guests"', 8, 4, 480, 28, FontWeight='FontWeight.Semibold'),
    child('evItemMeta', EV_DAY('ThisItem') + ' & " · " & ThisItem.MemberId', 8, 34, 480, 22, Size=11, Color=SUBTLE),
    status_pill('evItemPill', 'ThisItem.Status.Value', ['Requested'], ['Approved', 'Invoiced'])]))
parts.append(label('evEmpty', '"No event requests yet. Members send them from Events in the portal."', 28, 170, 620, 40, Size=12, Color=SUBTLE, Visible='CountRows(AvenueEventCases) = 0'))
parts.append(label('evSelHead', 'If(IsBlank(' + EV_SEL + '), "Select a request", ' + EV_SEL + '.Package.Value & " · " & ' + EV_SEL + '.MemberId)', 690, 150, 640, 30, FontWeight='FontWeight.Semibold'))
parts.append(label('evSelInfo', 'If(IsBlank(' + EV_SEL + '), "", "Date: " & ' + EV_DAY(EV_SEL) + ' & " · " & Coalesce(Text(' + EV_SEL + '.Guests), "?") & " guests · " & ' + EV_SEL + '.Status.Value & Char(10) & '
                   'If(IsBlank(' + EV_SEL + '.Notes), "No notes from the member.", "Notes: " & ' + EV_SEL + '.Notes) & If(IsBlank(' + EV_SEL + '.DecidedBy), "", Char(10) & "Decided by " & ' + EV_SEL + '.DecidedBy & " · " & ' + f_local(EV_SEL + '.DecidedAt', 'd mmm yyyy') + '))', 690, 184, 640, 100, Size=12))
parts.append(label('evRule', '"Dining room only. A $500 refundable deposit is due now; the package balance is due 30 days before the event, or at once when reserved less than 30 days ahead. The deposit is lost if cancelled under 30 days (Q8 and Q9 are open: no refund is built, refunds are done by the owner in Stripe)."', 690, 290, 640, 60, Size=11, Color=SUBTLE))
parts.append(label('evQuoteCap', '"Quote in dollars (recorded with the request; the invoice uses the sheet price on the server)"', 690, 358, 640, 20, Size=11, FontWeight='FontWeight.Bold', Color=SUBTLE))
parts.append(ctl('evQuote', 'Classic/TextInput', {'Default': 'If(IsBlank(' + EV_SEL + '), "", Text(If(Coalesce(' + EV_SEL + '.QuoteCents, 0) > 0, ' + EV_SEL + '.QuoteCents / 100, Coalesce(LookUp(' + PKG_TBL + ', K = ' + EV_SEL + '.Package.Value).P, 0)), "0.00"))',
                                           'X': 690, 'Y': 380, 'Width': 200, 'Height': 34}))
parts.append(ctl('evReason', 'Classic/TextInput', {'Default': '""', 'HintText': '"Reason (needed to decline)"', 'Mode': 'TextMode.MultiLine', 'X': 690, 'Y': 424, 'Width': 640, 'Height': 60}))
EV_OPEN = '!IsBlank(' + EV_SEL + ') && ' + EV_SEL + '.Status.Value = "Requested"'
EV_OK = EV_OPEN + ' && IsNumeric(evQuote.Text) && Value(evQuote.Text) >= 0 && ' + EV_SEL + '.EventDate > Now()'
parts.append(button('evApprove', 'Approve and request invoices', 690, 496, 260, 40,
    'With({c: ' + EV_REAL + ', rid: "event-" & Text(GUID())}, IfError(Patch(AvenueEventCases, c, {Status: {Value: "Approved"}, QuoteCents: Round(Value(evQuote.Text) * 100, 0), DecidedBy: User().Email, DecidedAt: Now()}); '
    'Patch(AvenueHostRequests, Defaults(AvenueHostRequests), {Title: "EventInvoice", FacilityId: ' + FAC + ', RequestId: rid, Kind: {Value: "EventInvoice"}, '
    'Payload: "{""memberEmail"":""" & Lower(c.MemberId) & """,""packageName"":""" & c.Package.Value & """,""eventDate"":""" & ' + f_local('c.EventDate', 'yyyy-mm-dd') + ' & """,""member"":true}"}); '
    'Set(varEvReq, rid); Notify("Approved. The invoice request went to the server: press Check again for its result.", NotificationType.Success), Notify("Could not approve or send the invoice request.", NotificationType.Error)))',
    DisplayMode='If(' + EV_OK + ', DisplayMode.Edit, DisplayMode.Disabled)', Visible=EV_OPEN))
parts.append(button('evDecline', 'Decline', 960, 496, 140, 40,
    'IfError(Patch(AvenueEventCases, ' + EV_REAL + ', {Status: {Value: "Declined"}, Notes: Trim(Coalesce(' + EV_SEL + '.Notes, "") & Char(10) & "Declined: " & Trim(evReason.Text)), DecidedBy: User().Email, DecidedAt: Now()}); Reset(evReason); '
    'Notify("Declined.", NotificationType.Success), Notify("Could not save.", NotificationType.Error))',
    DisplayMode='If(' + EV_OPEN + ' && !IsBlank(Trim(evReason.Text)), DisplayMode.Edit, DisplayMode.Disabled)', Visible=EV_OPEN, **DANGER))
parts.append(button2('evInvoiced', 'Mark invoiced', 690, 496, 200, 40,
    'IfError(Patch(AvenueEventCases, ' + EV_REAL + ', {Status: {Value: "Invoiced"}}); Notify("Marked invoiced.", NotificationType.Success), Notify("Could not save.", NotificationType.Error))',
    Visible='!IsBlank(' + EV_SEL + ') && ' + EV_SEL + '.Status.Value = "Approved"'))
parts.append(button2('evCheck', 'Check again', 1110, 496, 220, 40, 'Refresh(AvenueHostRequests); Refresh(AvenueEventCases)'))
parts.append(label('evOut', 'If(IsBlank(varEvReq), "", Coalesce(' + EV_HR + '.Outcome, "Waiting for the server... (press Check again)") & If(IsBlank(' + EV_HR + '.Link), "", Char(10) & ' + EV_HR + '.Link))', 690, 546, 640, 64, Size=11, Color=SUBTLE))
parts.append(hint('evHelp', 'If(' + EV_SEL + '.EventDate <= Now(), "This event date has passed, so invoices cannot be requested.", "Approving needs a future event date. Payment stays in Stripe test mode until the client approves (STR-06).")', 690, 616, 640, 40,
                  Visible='!IsBlank(' + EV_SEL + ')'))
# Before Invoiced: correct the recorded quote, or re-open (back to Requested). Re-opening an APPROVED request does not void invoices the server
# already created: the owner voids them in Stripe (test mode). Every change is appended to Notes with who and when.
EV_FIX = '!IsBlank(' + EV_SEL + ') && (' + EV_SEL + '.Status.Value = "Approved" || ' + EV_SEL + '.Status.Value = "Declined")'
EV_WHO = '" by " & User().Email & ", " & Text(Now(), "d mmm yyyy h:mm AM/PM")'
parts.append(button2('evSaveQuote', 'Save quote', 690, 666, 200, 40,
    'IfError(Patch(AvenueEventCases, ' + EV_REAL + ', {QuoteCents: Round(Value(evQuote.Text) * 100, 0), Notes: Trim(Coalesce(' + EV_SEL + '.Notes, "") & Char(10) & "Quote changed to $" & Text(Value(evQuote.Text), "0.00") & ' + EV_WHO + ')}); Notify("Quote saved. Invoices already requested keep the sheet price.", NotificationType.Success), Notify("Could not save.", NotificationType.Error))',
    DisplayMode='If(IsNumeric(evQuote.Text) && Value(evQuote.Text) >= 0, DisplayMode.Edit, DisplayMode.Disabled)', Visible='!IsBlank(' + EV_SEL + ') && ' + EV_SEL + '.Status.Value = "Approved"'))
parts.append(button2('evReopen', 'Re-open (back to Requested)', 900, 666, 260, 40,
    'If(IsBlank(Trim(evReason.Text)), Notify("Write why in the reason box first.", NotificationType.Warning), IfError(Patch(AvenueEventCases, ' + EV_REAL + ', {Status: {Value: "Requested"}, Notes: Trim(Coalesce(' + EV_SEL + '.Notes, "") & Char(10) & "Re-opened: " & Trim(evReason.Text) & ' + EV_WHO + ')}); Reset(evReason); '
    'Notify(If(' + EV_SEL + '.Status.Value = "Approved", "Re-opened. If invoices were already created, the owner voids them in Stripe (test mode).", "Re-opened."), NotificationType.Success), Notify("Could not save.", NotificationType.Error)))',
    Visible=EV_FIX))
write('events.pa.yaml', parts)
_DY = 0


# ---------- Storage (Screen22): fridge, freezer and dry-storage requests (Q-25) ----------
# Reads AvenueStorageCases. Billing is by hand: nothing here creates an invoice or a Stripe object.
STO_SEL = 'stoGal.Selected'
STO_NEW = lambda r: ('If(IsBlank(' + r + '.RentalPeriod.Value) && IsBlank(' + r + '.Portion.Value) && IsBlank(' + r + '.ReservationRequestId), "", Char(10) & "Rental period: " & Coalesce(' + r + '.RentalPeriod.Value, "-") & " · Portion: " & Coalesce(' + r + '.Portion.Value, "-") & " · Reservation: " & Coalesce(' + r + '.ReservationRequestId, "-"))')   # new Part 2 fields (schema 2.30), read-only
STO_REAL = 'LookUp(AvenueStorageCases, CaseId = ' + STO_SEL + '.CaseId)'
parts = nav('sto', 'Screen12', 'Storage')
_DY = cy('Screen22') - 60
parts.append(button('stoBack', 'Back to More', 20, 60, 140, 34, 'Navigate(Screen12)'))
parts.append(head('stoHead', '"Storage requests"', 180, 60, 400, 20))
parts.append(button2('stoRefresh', 'Refresh', 1190, 60, 140, 34, 'Refresh(AvenueStorageCases)'))
case_chips('sto', 'varStoStage', 'AvenueStorageCases', [('All', 'All'), ('Requested', 'Requested'), ('Approved', 'Approved'), ('Declined', 'Declined')])
parts.append(gallery('stoGal', case_rows('AvenueStorageCases', 'varStoStage', 'Switch(Status.Value, "Requested", 0, "Approved", 1, 2)', '"DecidedAt", SortOrder.Descending'), 20, 150, 640, 580, 66, [
    child('stoItemTitle', 'ThisItem.Item.Value & " × " & Coalesce(Text(ThisItem.Quantity), "?")', 8, 4, 480, 28, FontWeight='FontWeight.Semibold'),
    child('stoItemMeta', 'ThisItem.MemberId & If(Coalesce(ThisItem.MonthlyCents, 0) > 0, " · $" & Text(ThisItem.MonthlyCents / 100, "#,##0.00") & " a month", "") & If(IsBlank(ThisItem.RentalPeriod.Value), "", " · " & ThisItem.RentalPeriod.Value) & If(IsBlank(ThisItem.Portion.Value), "", " · " & ThisItem.Portion.Value)', 8, 34, 480, 22, Size=11, Color=SUBTLE),
    status_pill('stoItemPill', 'ThisItem.Status.Value', ['Requested'], ['Approved'])]))
parts.append(label('stoEmpty', '"No storage requests yet. Members send them from Storage in the portal."', 28, 170, 620, 40, Size=12, Color=SUBTLE, Visible='CountRows(AvenueStorageCases) = 0'))
parts.append(label('stoSelHead', 'If(IsBlank(' + STO_SEL + '), "Select a request", ' + STO_SEL + '.Item.Value & " × " & Coalesce(Text(' + STO_SEL + '.Quantity), "?"))', 690, 150, 640, 30, FontWeight='FontWeight.Semibold'))
parts.append(label('stoSelInfo', 'If(IsBlank(' + STO_SEL + '), "", "From " & ' + STO_SEL + '.MemberId & " · " & ' + STO_SEL + '.Status.Value & Char(10) & If(IsBlank(' + STO_SEL + '.Notes), "No notes from the member.", "Notes: " & ' + STO_SEL + '.Notes) & '
                   'If(IsBlank(' + STO_SEL + '.DecidedBy), "", Char(10) & "Decided by " & ' + STO_SEL + '.DecidedBy & " · " & ' + f_local(STO_SEL + '.DecidedAt', 'd mmm yyyy') + ') & ' + STO_NEW(STO_SEL) + ')', 690, 184, 640, 110, Size=12))
parts.append(label('stoPrices', '"Sheet prices: half-door fridge or freezer $250 per door; full door $400 per door or $700 per unit; dry shelf $250 (single unit) or $135 a shelf, $450 and $235 for a double unit; daily dry $50 and daily cold $75 per shelf. The sheet is ambiguous in places: confirm the amount with Flavors before approving."', 690, 300, 640, 76, Size=11, Color=SUBTLE))
parts.append(label('stoAmtCap', '"Monthly amount in dollars"', 690, 384, 300, 20, Size=11, FontWeight='FontWeight.Bold', Color=SUBTLE))
parts.append(ctl('stoAmt', 'Classic/TextInput', {'Default': 'If(IsBlank(' + STO_SEL + ') || Coalesce(' + STO_SEL + '.MonthlyCents, 0) <= 0, "", Text(' + STO_SEL + '.MonthlyCents / 100, "0.00"))', 'HintText': '"e.g. 250.00"', 'X': 690, 'Y': 406, 'Width': 200, 'Height': 34}))
parts.append(ctl('stoReason', 'Classic/TextInput', {'Default': '""', 'HintText': '"Reason (needed to decline)"', 'Mode': 'TextMode.MultiLine', 'X': 690, 'Y': 450, 'Width': 640, 'Height': 60}))
STO_OPEN = '!IsBlank(' + STO_SEL + ') && ' + STO_SEL + '.Status.Value = "Requested"'
parts.append(button('stoApprove', 'Approve', 690, 522, 200, 40,
    'IfError(Patch(AvenueStorageCases, ' + STO_REAL + ', {Status: {Value: "Approved"}, MonthlyCents: Round(Value(stoAmt.Text) * 100, 0), DecidedBy: User().Email, DecidedAt: Now()}); Notify("Approved. Billing is done by hand.", NotificationType.Success), Notify("Could not save.", NotificationType.Error))',
    DisplayMode='If(' + STO_OPEN + ' && IsNumeric(stoAmt.Text) && Value(stoAmt.Text) > 0, DisplayMode.Edit, DisplayMode.Disabled)', Visible=STO_OPEN))
parts.append(button('stoDecline', 'Decline', 900, 522, 140, 40,
    'IfError(Patch(AvenueStorageCases, ' + STO_REAL + ', {Status: {Value: "Declined"}, Notes: Trim(Coalesce(' + STO_SEL + '.Notes, "") & Char(10) & "Declined: " & Trim(stoReason.Text)), DecidedBy: User().Email, DecidedAt: Now()}); Reset(stoReason); '
    'Notify("Declined.", NotificationType.Success), Notify("Could not save.", NotificationType.Error))',
    DisplayMode='If(' + STO_OPEN + ' && !IsBlank(Trim(stoReason.Text)), DisplayMode.Edit, DisplayMode.Disabled)', Visible=STO_OPEN, **DANGER))
parts.append(hint('stoHelp', '"Nothing is charged or invoiced from this screen: the owner bills storage by hand (Q-25: storage is not confirmed for Phase 1)."', 690, 572, 640, 40))
STO_WHO = '" by " & User().Email & ", " & Text(Now(), "d mmm yyyy h:mm AM/PM")'
parts.append(button2('stoSaveAmt', 'Save amount', 690, 620, 200, 40,
    'IfError(Patch(AvenueStorageCases, ' + STO_REAL + ', {MonthlyCents: Round(Value(stoAmt.Text) * 100, 0), Notes: Trim(Coalesce(' + STO_SEL + '.Notes, "") & Char(10) & "Amount changed to $" & Text(Value(stoAmt.Text), "0.00") & ' + STO_WHO + ')}); Notify("Amount saved.", NotificationType.Success), Notify("Could not save.", NotificationType.Error))',
    DisplayMode='If(IsNumeric(stoAmt.Text) && Value(stoAmt.Text) > 0, DisplayMode.Edit, DisplayMode.Disabled)', Visible='!IsBlank(' + STO_SEL + ') && ' + STO_SEL + '.Status.Value = "Approved"'))
parts.append(button2('stoReopen', 'Re-open (back to Requested)', 900, 620, 260, 40,
    'If(IsBlank(Trim(stoReason.Text)), Notify("Write why in the reason box first.", NotificationType.Warning), IfError(Patch(AvenueStorageCases, ' + STO_REAL + ', {Status: {Value: "Requested"}, Notes: Trim(Coalesce(' + STO_SEL + '.Notes, "") & Char(10) & "Re-opened: " & Trim(stoReason.Text) & ' + STO_WHO + ')}); Reset(stoReason); Notify("Re-opened.", NotificationType.Success), Notify("Could not save.", NotificationType.Error)))',
    Visible='!IsBlank(' + STO_SEL + ') && (' + STO_SEL + '.Status.Value = "Approved" || ' + STO_SEL + '.Status.Value = "Declined")'))
write('storage.pa.yaml', parts)
_DY = 0


# ---------- Applicants (Screen16): membership applications written by the integration host (portal Join or public join page) ----------
parts = nav('app', 'Screen16', 'Applicants')
_DY = cy('Screen16') - 60
APP_EXP = '(Stage.Value = "Expired" || (Stage.Value = "PaymentPending" && !IsBlank(ExpiresAt) && ExpiresAt < Now()))'
APP_SHOWN = lambda r: f'If({r}.Stage.Value = "PaymentPending" && !IsBlank({r}.ExpiresAt) && {r}.ExpiresAt < Now(), "Expired", {r}.Stage.Value)'
APP_LABEL = lambda s: f'Switch({s}, "PaymentPending", "Payment pending", "InviteNeeded", "Invite needed", {s})'
APP_ROWS = ('With({st: Coalesce(varAppStage, "All")}, SortByColumns(Filter(Filter(AvenueApplicants, FacilityId = ' + FAC + '), st = "All" || (st = "Expired" && ' + APP_EXP + ') || '
            '(st <> "Expired" && Stage.Value = st && !' + APP_EXP + ')), "Created", SortOrder.Descending))')
parts.append(button('appBack', 'Back to More', 20, 60, 140, 34, 'Navigate(Screen12)'))
parts.append(label('appHead', '"Membership applications"', 180, 60, 400, 34, FontWeight='FontWeight.Semibold'))
for i, (key, cap) in enumerate([('All', 'All'), ('PaymentPending', 'Payment pending'), ('InviteNeeded', 'Invite needed'), ('Onboarding', 'Onboarding'), ('Active', 'Active'), ('Rejected', 'Rejected'), ('Expired', 'Expired')]):
    on_ = f'Coalesce(varAppStage, "All") = "{key}"'
    parts.append(button(f'appChip{key}', cap, 20 + i * 136, 104, 128, 30, f'Set(varAppStage, "{key}")', Fill=f'If({on_}, {OLIVE}, {SURFACE})', Color=f'If({on_}, {CREAM}, {OLIVE})',
                        BorderColor=OLIVE, BorderThickness=1, HoverFill=f'If({on_}, {OLIVE}, {CREAM})', HoverColor=f'If({on_}, {CREAM}, {OLIVE})', PressedFill=INK2, Size=12,
                        RadiusTopLeft=15, RadiusTopRight=15, RadiusBottomLeft=15, RadiusBottomRight=15))
_sh = APP_SHOWN('ThisItem')
parts.append(gallery('appGal', APP_ROWS, 20, 150, 640, 580, 66, [
    child('appItemTitle', 'Coalesce(ThisItem.BusinessName, "(no business name)") & " · " & Coalesce(ThisItem.ContactName, ThisItem.Email)', 8, 4, 480, 28, FontWeight='FontWeight.Semibold'),
    child('appItemMeta', 'Coalesce(ThisItem.PlanId, "no plan") & " · day " & Coalesce(Text(ThisItem.CollectionDay), "-") & " · " & Coalesce(ThisItem.PayMethod.Value, "-") & If(IsBlank(ThisItem.PaidAt), " · not paid", " · paid " & Text(ThisItem.PaidAt, "d mmm yyyy"))', 8, 34, 480, 24, Size=12, Color=SUBTLE),
    pill('appItemPill', APP_LABEL(_sh), f'Switch({_sh}, "Active", {OKTINT}, "Onboarding", {OKTINT}, "InviteNeeded", {WAITTINT}, "Paid", {WAITTINT}, "PaymentPending", {MUTEDTINT}, {BADTINT})',
         f'Switch({_sh}, "Active", {OKTEXT}, "Onboarding", {OKTEXT}, "InviteNeeded", {WAIT}, "Paid", {WAIT}, "PaymentPending", {MUTED}, {BAD})', 496, 20, 128)]))
SEL = 'appGal.Selected'
SEL_SHOWN = APP_SHOWN(SEL)
parts.append(label('appSelHead', 'If(IsBlank(' + SEL + '), "Select an application", ' + SEL + '.BusinessName & " · " & ' + APP_LABEL(SEL_SHOWN) + ')', 690, 150, 640, 30, FontWeight='FontWeight.Semibold'))
parts.append(label('appSelInfo', 'If(IsBlank(' + SEL + '), "", "Contact: " & Coalesce(' + SEL + '.ContactName, "-") & " · " & ' + SEL + '.Email & " · " & Coalesce(' + SEL + '.Phone, "no phone") & Char(10) & '
    '"Plan: " & Coalesce(' + SEL + '.PlanId, "-") & " · collection day " & Coalesce(Text(' + SEL + '.CollectionDay), "-") & " · pays by " & Coalesce(' + SEL + '.PayMethod.Value, "-") & " · team of " & Coalesce(Text(' + SEL + '.TeamSize), "-") & Char(10) & '
    '"Came from: " & Coalesce(' + SEL + '.Source.Value, "-") & If(IsBlank(' + SEL + '.PaidAt), " · not paid yet", " · paid " & Text(' + SEL + '.PaidAt, "d mmm yyyy h:mm AM/PM")) & '
    'If(IsBlank(' + SEL + '.DecidedBy), "", Char(10) & "Decided by " & ' + SEL + '.DecidedBy & " on " & Text(' + SEL + '.DecidedAt, "d mmm yyyy")) & If(IsBlank(' + SEL + '.Note), "", Char(10) & "Note: " & ' + SEL + '.Note))', 690, 184, 640, 120, Size=12))
parts.append(ctl('appNoteIn', 'Classic/TextInput', {'Default': '""', 'HintText': '"Note (needed to reject; staff only)"', 'Mode': 'TextMode.MultiLine', 'X': 690, 'Y': 312, 'Width': 640, 'Height': 60}))
DECIDE = lambda stage: 'Patch(AvenueApplicants, ' + SEL + ', {Stage: {Value: "' + stage + '"}, DecidedBy: User().Email, DecidedAt: Now(), Note: If(IsBlank(Trim(appNoteIn.Text)), ' + SEL + '.Note, Trim(appNoteIn.Text))})'
APP_REAL = 'LookUp(AvenueApplicants, ApplicantId = ' + SEL + '.ApplicantId)'
APP_WHO = '" (" & User().Email & ", " & Text(Now(), "d mmm yyyy h:mm AM/PM") & ")"'
CANMEM = CAN('ManageMembers')
# Approve: an existing member row becomes Active. With no member row (staff-made or test-mode application), Approve creates one with
# status Onboarding (no reservation possible yet) and moves the application to Onboarding; approve again once documents are in.
parts.append(button('appApprove', 'Approve: make active', 690, 384, 210, 40,
    'With({mm: LookUp(AvenueMembers, MemberId = Lower(' + SEL + '.Email))}, If(IsBlank(mm), '
    'IfError(Patch(AvenueMembers, Defaults(AvenueMembers), {Title: Left(Coalesce(' + SEL + '.BusinessName, ' + SEL + '.Email), 255), FacilityId: ' + FAC + ', MemberId: Lower(' + SEL + '.Email), BusinessName: ' + SEL + '.BusinessName, PlanId: ' + SEL + '.PlanId, CollectionDay: ' + SEL + '.CollectionDay, '
    'Status: {Value: "Onboarding"}, PayMethod: If(IsBlank(' + SEL + '.PayMethod.Value), Blank(), {Value: ' + SEL + '.PayMethod.Value}), ChangeReason: "Created from application " & ' + SEL + '.ApplicantId & ' + APP_WHO + '}); ' + DECIDE('Onboarding') + '; Reset(appNoteIn); '
    'Notify("There was no member record, so one was created with status Onboarding (no reservations yet). Press Approve again when the documents are in.", NotificationType.Information), Notify("Could not create the member record.", NotificationType.Error)), '
    'IfError(Patch(AvenueMembers, mm, {Status: {Value: "Active"}, ChangeReason: "Approved from application " & ' + SEL + '.ApplicantId & ' + APP_WHO + '}); ' + DECIDE('Active') + '; Reset(appNoteIn); Notify("Approved. The member can reserve once their membership card updates (about a minute).", NotificationType.Success), Notify("Could not approve.", NotificationType.Error))))',
    Visible='!IsBlank(' + SEL + ') && (' + SEL_SHOWN + ' = "Onboarding" || ' + SEL_SHOWN + ' = "Paid") && ' + CANMEM))
parts.append(button('appInvited', 'Invite sent: to onboarding', 690, 384, 210, 40,
    'IfError(' + DECIDE('Onboarding') + '; Reset(appNoteIn); Notify("Moved to onboarding. They upload documents after signing in.", NotificationType.Success), Notify("Could not save.", NotificationType.Error))',
    Visible='!IsBlank(' + SEL + ') && ' + SEL_SHOWN + ' = "InviteNeeded" && ' + CANMEM))
parts.append(button('appReject', 'Reject', 910, 384, 140, 40,
    'If(IsBlank(Trim(appNoteIn.Text)), Notify("Write why in the note first.", NotificationType.Warning), IfError(' + DECIDE('Rejected') + '; Reset(appNoteIn); Notify("Rejected. Any refund is done by the owner in Stripe.", NotificationType.Success), Notify("Could not save.", NotificationType.Error)))',
    Visible='!IsBlank(' + SEL + ') && ' + SEL_SHOWN + ' <> "Active" && ' + SEL_SHOWN + ' <> "Rejected" && ' + CANMEM, **DANGER))
# Re-open a rejected or expired application: paid or staff-made ones go back to Invite needed, others to Payment pending for 14 days.
parts.append(button('appReopen', 'Re-open application', 690, 384, 210, 40,
    'If(IsBlank(Trim(appNoteIn.Text)), Notify("Write why in the note first.", NotificationType.Warning), With({paid: !IsBlank(' + SEL + '.PaidAt) || ' + SEL + '.Source.Value = "Staff"}, IfError(Patch(AvenueApplicants, ' + APP_REAL + ', {Stage: {Value: If(paid, "InviteNeeded", "PaymentPending")}, ExpiresAt: If(paid, ' + SEL + '.ExpiresAt, DateAdd(Now(), 14, TimeUnit.Days)), '
    'Note: Trim(Coalesce(' + SEL + '.Note, "") & Char(10) & "Re-opened: " & Trim(appNoteIn.Text) & ' + APP_WHO + ')}); Reset(appNoteIn); Notify("Re-opened.", NotificationType.Success), Notify("Could not re-open.", NotificationType.Error))))',
    Visible='!IsBlank(' + SEL + ') && (' + SEL_SHOWN + ' = "Rejected" || ' + SEL_SHOWN + ' = "Expired") && ' + CANMEM))
# Same counts as the Members screen (22 Dec 2026): document rows keep the sign-in's letter case, so an exact match found none, and "of 14" counted
# the mobile-kitchen types every member does not need.
def app_docs(m): return 'CountRows(Filter(' + req_types(m + '.PlanId') + ' As q, With({d: ' + doc_on_file(m + '.Email', 'q.DocType.Value') + '}, !IsBlank(d) && d.DocStatus.Value <> "Expired")))'
RD_APP = app_docs(SEL)
parts.append(label('appDocs', 'If(IsBlank(' + SEL + '), "", "Documents " & ' + RD_APP + ' & " of " & ' + RD_T(SEL) + ' & " required on file")', 1060, 384, 270, 40, Size=12, FontWeight='FontWeight.Bold', Color=OLIVE,
                   VerticalAlign='VerticalAlign.Middle'))
parts.append(label('appHelp', '"Invite needed: a SharePoint admin must send their guest invitation (automatic invites need tenant consent, Q-M3); record it in the checklist below. Rejecting does not refund: the owner refunds in Stripe. Approval does not yet require all documents (Q-05, Q-11)."', 690, 436, 640, 64, Size=11, Color=SUBTLE))

# ----- Edit the application (contact, plan, day, team size) while it is not Active or Rejected -----
APP_EDITABLE = '!IsBlank(' + SEL + ') && ' + SEL_SHOWN + ' <> "Active" && ' + SEL_SHOWN + ' <> "Rejected"'
PLAN_ITEMS = 'ForAll(SortByColumns(Filter(AvenuePlans, FacilityId = ' + FAC + ', Active = true), "PlanId", SortOrder.Ascending), {Value: PlanId})'
_VIS = APP_EDITABLE
parts.append(head('appEdHead', '"Edit application"', 690, 510, 640, 14))
parts.append(ctl('appEdContact', 'Classic/TextInput', {'Default': 'Coalesce(' + SEL + '.ContactName, "")', 'HintText': '"Contact name"', 'X': 690, 'Y': 540, 'Width': 310, 'Height': 36}))
parts.append(ctl('appEdPhone', 'Classic/TextInput', {'Default': 'Coalesce(' + SEL + '.Phone, "")', 'HintText': '"Phone"', 'X': 1010, 'Y': 540, 'Width': 320, 'Height': 36}))
parts.append(ctl('appEdPlan', 'Classic/DropDown', {'Items': PLAN_ITEMS, 'Default': 'Coalesce(' + SEL + '.PlanId, "")', 'AllowEmptySelection': 'true', 'X': 690, 'Y': 584, 'Width': 250, 'Height': 36}))
parts.append(ctl('appEdDay', 'Classic/TextInput', {'Default': 'If(IsBlank(' + SEL + '.CollectionDay), "", Text(' + SEL + '.CollectionDay))', 'HintText': '"Day 1-15"', 'Format': 'TextFormat.Number', 'X': 950, 'Y': 584, 'Width': 110, 'Height': 36}))
parts.append(ctl('appEdTeam', 'Classic/TextInput', {'Default': 'If(IsBlank(' + SEL + '.TeamSize), "", Text(' + SEL + '.TeamSize))', 'HintText': '"Team size"', 'Format': 'TextFormat.Number', 'X': 1070, 'Y': 584, 'Width': 110, 'Height': 36}))
DAY_OK = lambda n: '(IsBlank(Trim(' + n + '.Text)) || (Value(' + n + '.Text) >= 1 && Value(' + n + '.Text) <= 15 && Value(' + n + '.Text) = RoundDown(Value(' + n + '.Text), 0)))'
TEAM_OK = lambda n: '(IsBlank(Trim(' + n + '.Text)) || (Value(' + n + '.Text) >= 1 && Value(' + n + '.Text) <= 50 && Value(' + n + '.Text) = RoundDown(Value(' + n + '.Text), 0)))'
parts.append(button('appEdSave', 'Save changes', 1190, 584, 140, 36,
    'If(!(' + DAY_OK('appEdDay') + ' && ' + TEAM_OK('appEdTeam') + '), Notify("Collection day must be 1 to 15 and team size 1 to 50.", NotificationType.Warning), IfError(Patch(AvenueApplicants, ' + APP_REAL + ', {ContactName: Trim(appEdContact.Text), Phone: Trim(appEdPhone.Text), '
    'PlanId: Coalesce(appEdPlan.Selected.Value, ' + SEL + '.PlanId), CollectionDay: If(IsBlank(Trim(appEdDay.Text)), Blank(), Value(appEdDay.Text)), TeamSize: If(IsBlank(Trim(appEdTeam.Text)), Blank(), Value(appEdTeam.Text)), '
    'Note: Trim(Coalesce(' + SEL + '.Note, "") & Char(10) & "Edited" & ' + APP_WHO + ' & If(IsBlank(Trim(appNoteIn.Text)), "", ": " & Trim(appNoteIn.Text)))}); Reset(appNoteIn); Notify("Application saved. The e-mail cannot be changed (it becomes the sign-in): reject and create a new application instead.", NotificationType.Success), Notify("Could not save.", NotificationType.Error)))',
    Visible=APP_EDITABLE + ' && ' + CANMEM))

# ----- Invite checklist: recorded by staff (the invitation itself is a manual SharePoint admin step until Q-M3) -----
parts.append(head('appInvHead', '"Invite checklist (recorded by staff)"', 690, 634, 640, 14))
for i, (fld, cap) in enumerate([('InviteSent', 'Invite sent'), ('InviteAccepted', 'Invite accepted'), ('GroupAdded', 'In Members group')]):
    x = 690 + i * 214
    parts.append(label(f'app{fld}Lbl', f'"{cap}"', x, 664, 120, 32, Size=12, VerticalAlign='VerticalAlign.Middle'))
    parts.append(ctl(f'app{fld}', 'Classic/Toggle', {'Default': 'Coalesce(' + SEL + '.' + fld + ', false)', 'X': x + 120, 'Y': 666, 'Width': 84, 'Height': 30}))
parts.append(button2('appInvSave', 'Save checklist', 690, 706, 200, 36,
    'IfError(Patch(AvenueApplicants, ' + APP_REAL + ', {InviteSent: appInviteSent.Value, InviteAccepted: appInviteAccepted.Value, GroupAdded: appGroupAdded.Value, '
    'Note: Trim(Coalesce(' + SEL + '.Note, "") & Char(10) & "Checklist: sent " & If(appInviteSent.Value, "yes", "no") & ", accepted " & If(appInviteAccepted.Value, "yes", "no") & ", group " & If(appGroupAdded.Value, "yes", "no") & ' + APP_WHO + ')}); Notify("Checklist saved.", NotificationType.Success), Notify("Could not save.", NotificationType.Error))',
    Visible=APP_EDITABLE + ' && ' + CANMEM))
_VIS = None

# ----- New application made by staff (Source "Staff", no payment link; starts at Invite needed) -----
parts.append(panel('appNewPanel', 16, 750, 656, 200))
parts.append(head('appNewHead', '"New application (made by staff)"', 32, 760, 600, 14))
parts.append(ctl('appNewBiz', 'Classic/TextInput', {'Default': '""', 'HintText': '"Business name"', 'X': 32, 'Y': 792, 'Width': 300, 'Height': 36}))
parts.append(ctl('appNewContact', 'Classic/TextInput', {'Default': '""', 'HintText': '"Contact name"', 'X': 342, 'Y': 792, 'Width': 314, 'Height': 36}))
parts.append(ctl('appNewEmail', 'Classic/TextInput', {'Default': '""', 'HintText': '"Sign-in e-mail"', 'X': 32, 'Y': 836, 'Width': 300, 'Height': 36}))
parts.append(ctl('appNewPhone', 'Classic/TextInput', {'Default': '""', 'HintText': '"Phone (optional)"', 'X': 342, 'Y': 836, 'Width': 314, 'Height': 36}))
parts.append(ctl('appNewPlan', 'Classic/DropDown', {'Items': PLAN_ITEMS, 'AllowEmptySelection': 'true', 'Default': '""', 'X': 32, 'Y': 880, 'Width': 240, 'Height': 36}))
parts.append(ctl('appNewDay', 'Classic/TextInput', {'Default': '""', 'HintText': '"Day 1-15"', 'Format': 'TextFormat.Number', 'X': 282, 'Y': 880, 'Width': 100, 'Height': 36}))
parts.append(ctl('appNewTeam', 'Classic/TextInput', {'Default': '"1"', 'HintText': '"Team"', 'Format': 'TextFormat.Number', 'X': 392, 'Y': 880, 'Width': 80, 'Height': 36}))
APP_NEW_OK = '!IsBlank(Trim(appNewBiz.Text)) && !IsBlank(Trim(appNewContact.Text)) && IsMatch(Trim(appNewEmail.Text), Match.Email) && !IsBlank(appNewPlan.Selected.Value) && ' + DAY_OK('appNewDay') + ' && ' + TEAM_OK('appNewTeam')
parts.append(button('appNewAdd', 'Create application', 482, 880, 174, 36,
    'If(!IsBlank(LookUp(AvenueMembers, MemberId = Lower(Trim(appNewEmail.Text)))), Notify("This e-mail already has a member record: edit it in Member admin.", NotificationType.Warning), '
    'IfError(Patch(AvenueApplicants, Defaults(AvenueApplicants), {Title: Left(Trim(appNewBiz.Text), 255), FacilityId: ' + FAC + ', ApplicantId: "app-staff-" & Text(GUID()), Email: Lower(Trim(appNewEmail.Text)), BusinessName: Trim(appNewBiz.Text), ContactName: Trim(appNewContact.Text), Phone: Trim(appNewPhone.Text), '
    'PlanId: appNewPlan.Selected.Value, CollectionDay: If(IsBlank(Trim(appNewDay.Text)), Blank(), Value(appNewDay.Text)), TeamSize: If(IsBlank(Trim(appNewTeam.Text)), 1, Value(appNewTeam.Text)), Stage: {Value: "InviteNeeded"}, Source: {Value: "Staff"}, '
    'InviteSent: false, InviteAccepted: false, GroupAdded: false, Note: "Created by staff" & ' + APP_WHO + ' & ". No payment link was sent; payment is arranged outside Avenue until STR-06."}); '
    'Reset(appNewBiz); Reset(appNewContact); Reset(appNewEmail); Reset(appNewPhone); Reset(appNewPlan); Reset(appNewDay); Reset(appNewTeam); Notify("Application created at Invite needed.", NotificationType.Success), Notify("Could not create the application.", NotificationType.Error)))',
    DisplayMode='If(' + APP_NEW_OK + ', DisplayMode.Edit, DisplayMode.Disabled)', Visible=CANMEM))
parts.append(hint('appNewHelp', '"Plan, contact, e-mail and day are required. [PROPOSED] staff-made applications skip payment (Stripe stays in test mode, STR-06)."', 32, 920, 624, 24, Size=10))

# ----- Onboarding pipeline: every open application by stage (Applied -> Paid/Skipped -> Invited -> Documents -> Approved -> Active) -----
# Stage rules: Applied = payment pending (not expired); Paid/Skipped = paid or test-mode skip, invite not sent; Invited = invite sent, not yet
# accepted and in the Members group (portal applicants are already signed in, so they skip this); Documents = onboarding, N of M documents;
# Approved = application Active but the member row is not Active yet; Active = member row Active. Rejected and expired are left out.
INV_DONE = '(ap.Source.Value = "Portal" || (ap.InviteAccepted = true && ap.GroupAdded = true))'      # ap.: with "As ap" a bare column name does not bind and every stage stayed empty
PIPE = ('AddColumns(Filter(AvenueApplicants, FacilityId = ' + FAC + ') As ap, PipeDocs, ' + app_docs('ap') + ', PipeNeed, ' + RD_T('ap') + ', '
        'PipeStage, With({st: ap.Stage.Value, em: Lower(ap.Email)}, If(st = "PaymentPending" && (IsBlank(ap.ExpiresAt) || ap.ExpiresAt > Now()), "Applied", '
        'st = "Paid" || (st = "InviteNeeded" && ap.InviteSent <> true), "Paid", st = "InviteNeeded" || (st = "Onboarding" && !' + INV_DONE + '), "Invited", '
        'st = "Onboarding", "Documents", st = "Active", If(LookUp(AvenueMembers, MemberId = em).Status.Value = "Active", "Active", "Approved"), "Closed")))')
parts.append(head('appPipeHead', '"Onboarding pipeline"', 24, 970, 800, 18))
parts.append(hint('appPipeHelp', '"Every open application by stage. Select it in the list above to act on it. Documents counts only the required types (Setup)."', 24, 1000, 640, 22))
for i, (key, cap) in enumerate([('Applied', 'Applied'), ('Paid', 'Paid / Skipped'), ('Invited', 'Invited'), ('Documents', 'Documents'), ('Approved', 'Approved'), ('Active', 'Active')]):
    x, y = 20, 1030 + i * 400      # stages one under the other in the list column (side by side they spilled into the selected application's card)
    parts.append(panel(f'appPipe{key}Panel', x, y, 214, 340))
    parts.append(label(f'appPipe{key}Cap', f'"{cap} (" & CountRows(appPipe{key}Gal.AllItems) & ")"', x + 12, y + 8, 190, 26, Size=12, FontWeight='FontWeight.Bold', Color=OLIVE))
    parts.append(gallery(f'appPipe{key}Gal', f'Filter({PIPE}, PipeStage = "{key}")', x + 4, y + 38, 206, 296, 52, [
        child(f'appPipe{key}Name', 'Coalesce(ThisItem.BusinessName, ThisItem.Email)', 6, 2, 190, 24, Size=11, FontWeight='FontWeight.Semibold'),
        child(f'appPipe{key}Meta', 'Coalesce(ThisItem.Source.Value, "-") & " · docs " & ThisItem.PipeDocs & " of " & ThisItem.PipeNeed', 6, 26, 190, 20, Size=9, Color=SUBTLE)]))
write('applicants.pa.yaml', parts)
_RUNN[0] -= 2      # keeps the generated names of the later screens as pasted
_DY = 0


PREV_EPERIOD = ('With({curP: ' + EPERIOD + '}, With({y: Value(Left(curP, 4)), m: Value(Right(curP, 2))}, '
                'If(m = 1, Text(y - 1) & "-12", Text(y) & "-" & If(m - 1 < 10, "0", "") & Text(m - 1))))')

# ---------- Permissions (Screen17): owner edits which staff may use which screens (ADM-02, Q-15) ----------
# [PROPOSED] capability set. This hides buttons only: SharePoint still lets staff edit lists, so real enforcement needs checks in the flows or list permissions (Q-15).
CAPS = [('ApproveBookings', 'Approve Reservations'), ('ManageDocuments', 'Review Documents'), ('ViewPayments', 'See Payments'), ('ManageMembers', 'Manage Members'),
        ('PostNotices', 'Post Notices'), ('ManageEquipment', 'Edit Equipment'), ('ViewEnvironment', 'See Sensors')]
PER_SEL = 'perGal.Selected'
PER_REAL = 'LookUp(AvenueStaffCapabilities, StaffEmail = perGal.Selected.StaffEmail)'
parts = nav('per', 'Screen12', 'Permissions')
_DY = cy('Screen17') - 60
parts.append(button('perBack', 'Back to More', 20, 60, 140, 34, 'Navigate(Screen12)'))
parts.append(head('perHead', '"Staff permissions"', 180, 60, 400, 20))
parts.append(label('perNote', '"These switches hide buttons for each staff member; they do not stop a staff account from changing data directly in SharePoint. Real enforcement is a flow and list-permission task, and the list of capabilities is not decided (Q-15)."', 20, 100, 1310, 40, Size=11, Color=SUBTLE))
parts.append(label('perDenied', '"Only the Flavors owner accounts (" & Concat(' + OWNER_EMAILS + ', Value, ", ") & ") can change permissions. You are signed in as " & Lower(User().Email) & "."', 20, 150, 700, 30, Size=13, FontWeight='FontWeight.Semibold', Visible='!(' + OWNER_SN + ')'))
_VIS = OWNER_SN
parts.append(gallery('perGal', 'SortByColumns(Filter(AvenueStaffCapabilities, FacilityId = ' + FAC + '), "StaffEmail", SortOrder.Ascending)', 20, 150, 640, 420, 56, [
    child('perRowEmail', 'ThisItem.StaffEmail', 8, 4, 600, 26, FontWeight='FontWeight.Semibold'),
    child('perRowMeta', 'Text(' + ' + '.join('If(ThisItem.' + k + ', 1, 0)' for k, _ in CAPS) + ') & " of 7 allowed" & If(IsBlank(ThisItem.Note), "", " · " & ThisItem.Note)', 8, 30, 600, 22, Size=11, Color=SUBTLE)]))
parts.append(label('perEmpty', '"No staff rows yet. Add a staff e-mail below to start."', 28, 170, 620, 30, Size=12, Color=SUBTLE, Visible='CountRows(AvenueStaffCapabilities) = 0 && ' + OWNER_SN))
parts.append(ctl('perNew', 'Classic/TextInput', {'Default': '""', 'HintText': '"Staff e-mail to add"', 'X': 20, 'Y': 586, 'Width': 380, 'Height': 34}))
PER_NEW_OK = 'IsMatch(Trim(perNew.Text), Match.Email) && IsBlank(LookUp(AvenueStaffCapabilities, StaffEmail = Lower(Trim(perNew.Text))))'
parts.append(button('perAdd', 'Add staff member', 410, 586, 200, 34,
    'IfError(Patch(AvenueStaffCapabilities, Defaults(AvenueStaffCapabilities), {Title: Lower(Trim(perNew.Text)), FacilityId: ' + FAC + ', StaffEmail: Lower(Trim(perNew.Text)), ' + ', '.join(k + ': false' for k, _ in CAPS) + '}); '
    'Reset(perNew); Notify("Added with every capability off. Switch on what they may do and Save.", NotificationType.Success), Notify("Could not add the row.", NotificationType.Error))',
    DisplayMode='If(' + PER_NEW_OK + ', DisplayMode.Edit, DisplayMode.Disabled)'))
parts.append(hint('perAddHelp', 'If(IsBlank(Trim(perNew.Text)), "", If(!IsMatch(Trim(perNew.Text), Match.Email), "Enter a valid e-mail.", If(IsBlank(LookUp(AvenueStaffCapabilities, StaffEmail = Lower(Trim(perNew.Text)))), "", "This person is already in the list.")))', 20, 624, 590, 22, Color=BAD))
parts.append(head('perSelHead', 'If(IsBlank(' + PER_SEL + '), "Select a staff member", ' + PER_SEL + '.StaffEmail)', 690, 150, 640, 30))
for i, (k, cap) in enumerate(CAPS):
    y = 196 + i * 40
    parts.append(label(f'perCap{i}', f'"{cap}"', 690, y, 300, 34, Size=13, VerticalAlign='VerticalAlign.Middle'))
    parts.append(ctl(f'perTg{i}', 'Classic/Toggle', {'Default': 'If(IsBlank(' + PER_SEL + '), false, ' + PER_SEL + '.' + k + ')', 'TrueText': '"Allowed"', 'FalseText': '"Blocked"', 'X': 1000, 'Y': y, 'Width': 160, 'Height': 34}))
parts.append(button('perSave', 'Save', 690, 488, 200, 38,
    'IfError(Patch(AvenueStaffCapabilities, ' + PER_REAL + ', {' + ', '.join(f'{k}: perTg{i}.Value' for i, (k, _) in enumerate(CAPS)) + '}); Notify("Saved.", NotificationType.Success), Notify("Could not save.", NotificationType.Error))',
    DisplayMode='If(!IsBlank(' + PER_SEL + '), DisplayMode.Edit, DisplayMode.Disabled)'))
parts.append(button2('perOff', 'Deactivate (all off)', 900, 488, 220, 38,
    'IfError(Patch(AvenueStaffCapabilities, ' + PER_REAL + ', {' + ', '.join(k + ': false' for k, _ in CAPS) + ', Note: "Deactivated by " & User().Email & " on " & Text(Today(), "d mmm yyyy")}); Notify("Deactivated: every capability is off. The row is kept.", NotificationType.Success), Notify("Could not save.", NotificationType.Error))',
    DisplayMode='If(!IsBlank(' + PER_SEL + '), DisplayMode.Edit, DisplayMode.Disabled)'))
parts.append(hint('perHelp', '"Rows are never deleted. Deactivate turns every capability off and keeps the history."', 690, 534, 640, 24))
_VIS = None
write('permissions.pa.yaml', parts)
_DY = 0


# ---------- Reports (Screen18): read-only summaries from the live lists (RPT-01/04). Measure definitions are not final (Q-16). ----------
REP_BUILD = ('ClearCollect(colRepB, AddColumns(Filter(AvenueBookings, FacilityId = ' + FAC + ', Status.Value = "Approved", StartUtc >= DateAdd(Now(), -190, TimeUnit.Days)), '
             'Mon, Text(StartUtc, "yyyy-mm"), Hrs, DateDiff(StartUtc, EndUtc, TimeUnit.Minutes) / 60)); '
             'ClearCollect(colRepM, AddColumns(GroupBy(colRepB, Mon, Rows), N, CountRows(Rows), H, Sum(Rows, Hrs)))')
REP_NOW = 'With({p: ' + EPERIOD + '}, '
parts = nav('rpt', 'Screen12', 'Reports')
_DY = cy('Screen18') - 60
parts.append(button('rptBack', 'Back to More', 20, 60, 140, 34, 'Navigate(Screen12)'))
parts.append(head('rptHead', '"Reports"', 180, 60, 300, 20))
parts.append(button2('rptRefresh', 'Refresh', 1190, 60, 140, 34, 'Refresh(AvenueBookings); Refresh(AvenueInvoices); Refresh(AvenueMemberDocuments); ' + REP_BUILD))
parts.append(ctl('rptInit', 'Timer', {'Duration': 600, 'AutoStart': 'true', 'Repeat': 'false', 'Visible': 'false', 'OnTimerEnd': REP_BUILD, 'X': 0, 'Y': 0, 'Width': 10, 'Height': 10}))
parts.append(label('rptNote', '"Reserved hours are the hours on approved reservations, not hours attended. Reservation months use ' + TZ_WORD + '; hours-ledger months are facility (Eastern) months. What each report should measure is not final (Q-16)."', 20, 98, 1310, 40, Size=11, Color=SUBTLE))
_tile('rpt', 0, 'Documents current', 'Text(CountRows(Filter(AvenueMemberDocuments, DocStatus.Value = "Current", IsBlank(SupersededBy))))', 'newest upload per type, in date', y=140)
_tile('rpt', 1, 'Documents expiring', 'Text(CountRows(Filter(AvenueMemberDocuments, DocStatus.Value = "Expiring", IsBlank(SupersededBy))))', 'inside the 30-day warning window', y=140)
_tile('rpt', 2, 'Documents expired', 'Text(CountRows(Filter(AvenueMemberDocuments, DocStatus.Value = "Expired", IsBlank(SupersededBy))))', 'not renewed: reservations are blocked', y=140)
_tile('rpt', 3, 'Invoices overdue', MONEY('Sum(Filter(' + INV + ', ' + OVERDUE + '), AmountDueCents)'), 'open and past the due date (Stripe test mode)', y=140)
_tile('rpt', 4, 'Invoices paid this month', MONEY('Sum(Filter(' + INV + ', Status.Value = "paid", DueDate >= ' + MS + ', DueDate < ' + NM + '), AmountPaidCents)'), 'invoices due this month', y=244)
_tile('rpt', 5, 'Invoices open this month', MONEY('Sum(Filter(' + INV + ', Status.Value = "open", DueDate >= ' + MS + ', DueDate < ' + NM + '), AmountDueCents)'), 'due this month, not paid yet', y=244)
_tile('rpt', 6, 'Approved reservations this month', REP_NOW + 'Text(Coalesce(LookUp(colRepM, Mon = p).N, 0)))', 'from the table below', y=244)
_tile('rpt', 7, 'Reserved hours this month', REP_NOW + 'Text(Round(Coalesce(LookUp(colRepM, Mon = p).H, 0), 1)) & " h")', 'approved reservations, not attendance', y=244)
parts.append(head('rptMonHead', '"Reservations and reserved hours per month (last 6 months)"', 20, 366, 640, 14))
parts.append(gallery('rptMonCaps', 'Table({Value: 1})', 20, 390, 640, 26, 26, [      # a one-row table: same columns as the list below at every width
    child(f'rptMonCap{i}', f'"{cap}"', x, 2, w, 20, Size=11, Color=SUBTLE) for i, (cap, x, w) in enumerate([('Month', 8, 120), ('Reservations', 150, 110), ('Reserved Hours', 280, 130), ('Hours per Reservation', 430, 190)])]))
parts.append(gallery('rptMonGal', 'SortByColumns(colRepM, "Mon", SortOrder.Descending)', 20, 418, 640, 200, 32, [
    child('rptMonMon', 'ThisItem.Mon', 8, 4, 120, 24, FontWeight='FontWeight.Semibold'),
    child('rptMonN', 'Text(ThisItem.N)', 150, 4, 110, 24),
    child('rptMonH', 'Text(Round(ThisItem.H, 1)) & " h"', 280, 4, 130, 24),
    child('rptMonAvg', 'If(ThisItem.N = 0, "–", Text(Round(ThisItem.H / Max(1, ThisItem.N), 1)) & " h")', 430, 4, 190, 24)]))
parts.append(head('rptH1Head', '"Hours used this month by member (facility month)"', 690, 366, 640, 14))
parts.append(gallery('rptH1Gal', 'With({p: ' + EPERIOD + '}, SortByColumns(AddColumns(GroupBy(AddColumns(Filter(AvenueHoursLedger, Period = p), Mid, Lower(MemberId)), Mid, Rows), Total, Sum(Rows, Hours)), "Total", SortOrder.Descending))', 690, 396, 640, 222, 32, [
    child('rptH1Member', 'ThisItem.Mid', 8, 4, 440, 24),
    child('rptH1Total', 'Text(Round(ThisItem.Total, 1)) & " h"', 460, 4, 160, 24, Align='Align.Right')]))
parts.append(head('rptEqHead', '"Equipment reserved hours this month (approved reservations)"', 20, 640, 640, 14))
parts.append(gallery('rptEqGal', 'With({ms: ' + E_MS + ', nm: ' + E_NM + '}, ForAll(Filter(AvenueEquipment, FacilityId = ' + FAC + ', Active = true) As q, {Name: q.Title, Hours: Sum(Filter(Filter(AvenueBookings, Status.Value = "Approved", StartUtc >= ms, StartUtc < nm), q.EquipmentId in EquipmentIds), DateDiff(StartUtc, EndUtc, TimeUnit.Minutes) / 60)}))', 20, 670, 640, 300, 32, [
    child('rptEqName', 'ThisItem.Name', 8, 4, 440, 24),
    child('rptEqHours', 'Text(Round(ThisItem.Hours, 1)) & " h"', 460, 4, 160, 24, Align='Align.Right')]))
parts.append(head('rptH2Head', '"Hours used last month by member (facility month)"', 690, 640, 640, 14))
parts.append(gallery('rptH2Gal', 'With({p: ' + PREV_EPERIOD + '}, SortByColumns(AddColumns(GroupBy(AddColumns(Filter(AvenueHoursLedger, Period = p), Mid, Lower(MemberId)), Mid, Rows), Total, Sum(Rows, Hours)), "Total", SortOrder.Descending))', 690, 670, 640, 300, 32, [
    child('rptH2Member', 'ThisItem.Mid', 8, 4, 440, 24),
    child('rptH2Total', 'Text(Round(ThisItem.Total, 1)) & " h"', 460, 4, 160, 24, Align='Align.Right')]))
write('reports.pa.yaml', parts)
_RUNN[0] += 1


# ---------- Member admin (Screen23): member list left; Profile | Hours ledger | Documents | Team for the selected member right ----------
# New screen so the frozen Members/Compliance/Payments screens stay byte-identical. Members are never deleted: Deactivate (same logic as Screen8).
# Capability toggles (CAN) only hide buttons; SharePoint permissions and the flows are the real boundary (Q-15).
parts = nav('ma', 'Screen12', 'Member admin')
_DY = cy('Screen23') - 60
MA_SEL = 'maGal.Selected'
MA_REAL = 'LookUp(AvenueMembers, MemberId = ' + MA_SEL + '.MemberId)'
MA_WHO = '" (" & User().Email & ", " & Text(Now(), "d mmm yyyy h:mm AM/PM") & ")"'
CANM, CAND = CAN('ManageMembers'), CAN('ManageDocuments')
parts.append(button('maBack', 'Back to More', 20, 60, 140, 34, 'Navigate(Screen12)'))
parts.append(head('maHead', '"Member admin"', 180, 60, 400, 20))
parts.append(button2('maRefresh', 'Refresh', 1190, 60, 140, 34, 'Refresh(AvenueMembers); Refresh(AvenueHoursLedger); Refresh(AvenueMemberDocuments); Refresh(AvenueDocumentSubmissions)'))
# Search: text with "@" searches the sign-in e-mail, otherwise the start of the business name (StartsWith is delegable; no OR inside Filter).
parts.append(ctl('maSearch', 'Classic/TextInput', {'Default': '""', 'HintText': '"Search: business name start, or e-mail"', 'X': 20, 'Y': 104, 'Width': 640, 'Height': 36}))
MA_ROWS = ('With({s: Trim(maSearch.Text)}, SortByColumns(If(IsBlank(s), Filter(AvenueMembers, FacilityId = ' + FAC + '), IsMatch(s, "@", MatchOptions.Contains), '
           'Filter(AvenueMembers, FacilityId = ' + FAC + ', StartsWith(MemberId, Lower(s))), Filter(AvenueMembers, FacilityId = ' + FAC + ', StartsWith(BusinessName, s))), "BusinessName", SortOrder.Ascending))')
parts.append(gallery('maGal', MA_ROWS, 20, 150, 640, 500, 60, [
    child('maItemTitle', 'Coalesce(ThisItem.BusinessName, "(no business name)") & " · " & ThisItem.MemberId', 8, 4, 600, 26, FontWeight='FontWeight.Semibold'),
    child('maItemMeta', 'ThisItem.Status.Value & " · plan " & Coalesce(ThisItem.PlanId, "not set") & If(IsBlank(ThisItem.CollectionDay), "", " · day " & ThisItem.CollectionDay)', 8, 32, 600, 22, Size=12,
          Color='If(ThisItem.Status.Value = "Inactive", ' + BAD + ', ' + SUBTLE + ')')]))
# New member: starts at Onboarding (cannot reserve until made Active here or approved in Applicants). Site access is a SharePoint admin step.
parts.append(head('maNewHead', '"Add a member (starts as Onboarding)"', 20, 664, 640, 14))
parts.append(ctl('maNewBiz', 'Classic/TextInput', {'Default': '""', 'HintText': '"Business name"', 'X': 20, 'Y': 694, 'Width': 300, 'Height': 36}))
parts.append(ctl('maNewEmail', 'Classic/TextInput', {'Default': '""', 'HintText': '"Member sign-in e-mail"', 'X': 330, 'Y': 694, 'Width': 330, 'Height': 36}))
parts.append(button('maAdd', 'Add member', 20, 740, 180, 38,
    'If(!IsBlank(LookUp(AvenueMembers, MemberId = Lower(Trim(maNewEmail.Text)))), Notify("This e-mail is already a member.", NotificationType.Warning), IfError(Patch(AvenueMembers, Defaults(AvenueMembers), {Title: Left(Trim(maNewBiz.Text), 255), FacilityId: ' + FAC + ', '
    'MemberId: Lower(Trim(maNewEmail.Text)), BusinessName: Trim(maNewBiz.Text), Status: {Value: "Onboarding"}, ChangeReason: "Added by staff" & ' + MA_WHO + '}); Reset(maNewBiz); Reset(maNewEmail); '
    'Notify("Member added as Onboarding. Set the plan and day, then make them Active when ready. A SharePoint admin grants site access.", NotificationType.Success), Notify("Could not add the member.", NotificationType.Error)))',
    DisplayMode='If(!IsBlank(Trim(maNewBiz.Text)) && IsMatch(Trim(maNewEmail.Text), Match.Email), DisplayMode.Edit, DisplayMode.Disabled)', Visible=CANM))

# Tabs for the selected member
# Reset (testing): needs the staff-only list AvenueResetRequests and the flow that recycles the rows (flows agent, R3). OFF until both exist on the staging site; OFF keeps the old demo reset block.
RESET_MEMBER_ON = True
TABS = [('profile', 'Profile'), ('ledger', 'Hours ledger'), ('docs', 'Documents'), ('team', 'Team'), ('reset', 'Reset (testing)')]
MV = {k: f'Coalesce(varMaTab, "profile") = "{k}"' for k, _ in TABS}
TEST_ON = 'Coalesce(' + S_FAC + '.TestToolsOn, false)'       # contract setting TestToolsOn (Settings screen); blank = off, fail closed
for i, (k, cap) in enumerate([t for t in TABS if t[0] != 'reset' or RESET_MEMBER_ON]):
    parts.append(button(f'maTab{k.capitalize()}', cap, 690 + i * 130, 104, 124, 36, f'Set(varMaTab, "{k}")', Fill=f'If({MV[k]}, {OLIVE}, {SURFACE})', Color=f'If({MV[k]}, {CREAM}, {OLIVE})',
                        BorderColor=OLIVE, BorderThickness=1, HoverFill=f'If({MV[k]}, {OLIVE}, {CREAM})', HoverColor=f'If({MV[k]}, {CREAM}, {OLIVE})', PressedFill=INK2, Size=12,
                        **({'Visible': TEST_ON + ' && ' + CANM} if k == 'reset' else {})))  # tab skipped while RESET_MEMBER_ON is False
parts.append(label('maSelHead', 'If(IsBlank(' + MA_SEL + '), "Select a member on the left", ' + MA_SEL + '.BusinessName & " · " & ' + MA_SEL + '.Status.Value)', 690, 150, 640, 30, FontWeight='FontWeight.Semibold'))

# ----- Profile -----
_VIS = MV['profile']
parts.append(label('maInfo', 'If(IsBlank(' + MA_SEL + '), "", "Sign-in " & ' + MA_SEL + '.MemberId & Char(10) & "Pays by " & Coalesce(' + MA_SEL + '.PayMethod.Value, "-") & " · payment status " & Coalesce(' + MA_SEL + '.PaymentStatus.Value, "-") & Char(10) & '
                   '"Stripe customer " & Coalesce(' + MA_SEL + '.StripeCustomerId, "-") & " · subscription " & Coalesce(' + MA_SEL + '.SubscriptionId, "-") & " (read only: Stripe owns these)")', 690, 184, 640, 64, Size=11, Color=SUBTLE))
parts.append(label('maBizLbl', '"Business name"', 690, 254, 300, 20, Size=11, FontWeight='FontWeight.Bold', Color=SUBTLE))
parts.append(ctl('maBiz', 'Classic/TextInput', {'Default': 'Coalesce(' + MA_SEL + '.BusinessName, "")', 'X': 690, 'Y': 276, 'Width': 640, 'Height': 36}))
parts.append(label('maPlanLbl', '"Plan (active plans; empty keeps the current one)"', 690, 320, 300, 20, Size=11, FontWeight='FontWeight.Bold', Color=SUBTLE))
parts.append(ctl('maPlan', 'Classic/DropDown', {'Items': 'ForAll(SortByColumns(Filter(AvenuePlans, FacilityId = ' + FAC + ', Active = true), "PlanId", SortOrder.Ascending), {Value: PlanId})', 'Default': 'Coalesce(' + MA_SEL + '.PlanId, "")',
                                                 'AllowEmptySelection': 'true', 'X': 690, 'Y': 342, 'Width': 300, 'Height': 36}))
parts.append(ctl('maDay', 'Classic/TextInput', {'Default': 'If(IsBlank(' + MA_SEL + '.CollectionDay), "", Text(' + MA_SEL + '.CollectionDay))', 'HintText': '"Day 1-15"', 'Format': 'TextFormat.Number', 'X': 1000, 'Y': 342, 'Width': 120, 'Height': 36}))
parts.append(ctl('maStatus', 'Classic/DropDown', {'Items': 'If(' + MA_SEL + '.Status.Value = "Inactive", ["Inactive", "Invited", "Paid", "Onboarding", "Active"], ["Invited", "Paid", "Onboarding", "Active"])',
                                                   'Default': 'Coalesce(' + MA_SEL + '.Status.Value, "Onboarding")', 'X': 1130, 'Y': 342, 'Width': 200, 'Height': 36}))
parts.append(ctl('maReason', 'Classic/TextInput', {'Default': '""', 'HintText': '"Reason (required for any status change and to deactivate)"', 'X': 690, 'Y': 390, 'Width': 640, 'Height': 36}))
MA_CHANGED = 'maStatus.Selected.Value <> ' + MA_SEL + '.Status.Value'
MA_DAY_OK = '(IsBlank(Trim(maDay.Text)) || (Value(maDay.Text) >= 1 && Value(maDay.Text) <= 15 && Value(maDay.Text) = RoundDown(Value(maDay.Text), 0)))'
parts.append(button('maSave', 'Save', 690, 438, 160, 40,
    'If(!' + MA_DAY_OK + ', Notify("Collection day must be a whole number from 1 to 15.", NotificationType.Warning), IfError(Patch(AvenueMembers, ' + MA_REAL + ', {Title: Left(Trim(maBiz.Text), 255), BusinessName: Trim(maBiz.Text), '
    'PlanId: Coalesce(maPlan.Selected.Value, ' + MA_SEL + '.PlanId), CollectionDay: If(IsBlank(Trim(maDay.Text)), Blank(), Value(maDay.Text)), Status: {Value: maStatus.Selected.Value}, '
    'ChangeReason: If(IsBlank(Trim(maReason.Text)), ' + MA_SEL + '.ChangeReason, Trim(maReason.Text) & ' + MA_WHO + ')}); Reset(maReason); Notify("Member saved. Their membership card updates within a minute.", NotificationType.Success), Notify("Could not save the member.", NotificationType.Error)))',
    DisplayMode='If(IsBlank(' + MA_SEL + ') || IsBlank(Trim(maBiz.Text)) || (' + MA_CHANGED + ' && IsBlank(Trim(maReason.Text))), DisplayMode.Disabled, DisplayMode.Edit)', Visible=MV['profile'] + ' && ' + CANM))
parts.append(button('maDeactivate', 'Deactivate and cancel reservations', 860, 438, 360, 40, DEACT('maGal.Selected', 'maReason'),
    DisplayMode='If(IsBlank(' + MA_SEL + ') || ' + MA_SEL + '.Status.Value = "Inactive" || IsBlank(Trim(maReason.Text)), DisplayMode.Disabled, DisplayMode.Edit)', Fill=BAD, Color=SURFACE, Visible=MV['profile'] + ' && ' + CANM))
parts.append(hint('maHelp', '"Members are never deleted. Deactivate keeps all history and ends the Stripe subscription at the end of the paid period; removing site access is a SharePoint admin step. Plan changes here do not change Stripe (STR-06, Q-R2)."', 690, 488, 640, 48))

if RESET_MEMBER_ON:
    # ----- Reset member (testing): writes ONE request row; a flow recycles the member's rows and echoes Outcome. The UI refuses staff/owner targets but the flow re-checks (UI is not the boundary). -----
    _VIS = MV['reset'] + ' && ' + TEST_ON + ' && ' + CANM
    RK = 'Lower(' + MA_SEL + '.MemberId)'
    RST_STAFF = '(' + RK + ' in ' + OWNER_EMAILS + ' || !IsBlank(LookUp(AvenueStaffCapabilities, StaffEmail = ' + RK + ')) || ' + RK + ' = Lower(User().Email))'
    parts.append(head('maRstHead', '"Reset member (testing)"', 690, 184, 640, 16))
    parts.append(hint('maRstHelp', '"Starts this member again from onboarding: a flow recycles their rows (site recycle bin, restorable) and reports the result below. Owner and staff accounts are refused. The Entra guest and the SharePoint site user are not removed. Test mode only."', 690, 210, 640, 60))
    parts.append(label('maRstWho', 'If(IsBlank(' + MA_SEL + '), "Select a member on the left", If(' + RST_STAFF + ', "Refused: this is a staff or owner account.", "Target: " & ' + RK + '))', 690, 276, 640, 24, Size=12, FontWeight='FontWeight.Bold', Color='If(!IsBlank(' + MA_SEL + ') && ' + RST_STAFF + ', ' + BAD + ', ' + OLIVE + ')'))
    parts.append(ctl('maRstConfirm', 'Classic/TextInput', {'Default': '""', 'HintText': '"Type the member\'s e-mail to confirm"', 'X': 690, 'Y': 308, 'Width': 440, 'Height': 36}))
    parts.append(button('maRstGo', 'Request reset', 1140, 308, 190, 36,
        'IfError(Set(varRstReq, Patch(AvenueResetRequests, Defaults(AvenueResetRequests), {Title: "reset-" & Text(GUID()), MemberId: ' + RK + ', FacilityId: ' + FAC + '})); Reset(maRstConfirm); Notify("Reset requested. The flow reports the result below.", NotificationType.Success), Notify("Could not write the request.", NotificationType.Error))',
        DisplayMode='If(!IsBlank(' + MA_SEL + ') && !' + RST_STAFF + ' && Lower(Trim(maRstConfirm.Text)) = ' + RK + ', DisplayMode.Edit, DisplayMode.Disabled)', Fill=BAD, Color=SURFACE))
    parts.append(button2('maRstRefresh', 'Refresh result', 690, 354, 160, 36, 'Refresh(AvenueResetRequests)'))
    parts.append(head('maRstOutHead', '"Requests for this member (newest first)"', 690, 402, 640, 14))
    parts.append(gallery('maRstGal', 'If(IsBlank(' + MA_SEL + '), Blank(), SortByColumns(Filter(AvenueResetRequests, MemberId = ' + RK + '), "Created", SortOrder.Descending))', 690, 430, 640, 220, 70, [
        child('maRstLine', 'Coalesce(ThisItem.Status, "Requested") & " · " & Text(ThisItem.Created, "d mmm yyyy h:mm AM/PM") & " · by " & Coalesce(ThisItem.\'Created By\'.Email, "-")', 8, 4, 600, 24, Size=12, FontWeight=SEMI),
        child('maRstOut', 'Coalesce(ThisItem.Outcome, "waiting for the flow (Refresh)")', 8, 30, 600, 36, Size=11, Color=SUBTLE)]))
    _VIS = None
if not RESET_MEMBER_ON:
    # DEMO ONLY - REMOVE BEFORE GO-LIVE (developer decision 23 Nov 2026, docs/DECISIONS_AND_OPEN_QUESTIONS.md): wipes one member's rows so a demo member can start
    # again from Join. Typed e-mail must match the selected member. Rows are deleted by the Power Apps connector (permanent: NOT in the recycle bin; verified 24 Nov 2026). It does not delete the Entra guest or the site user.
    parts.append(head('maWipeHead', '"Demo reset (temporary, removed before go-live)"', 690, 556, 640, 14, Visible=MV['profile'] + ' && ' + CANM))
    parts.append(ctl('maWipeConfirm', 'Classic/TextInput', {'Default': '""', 'HintText': '"Type the member\'s e-mail to confirm"', 'X': 690, 'Y': 584, 'Width': 440, 'Height': 36, 'Visible': MV['profile'] + ' && ' + CANM}))
    _WK = 'Lower(maGal.Selected.MemberId)'
    parts.append(button('maWipe', 'Delete this member and all their data', 1140, 584, 190, 36,
        'With({k: ' + _WK + '}, IfError(RemoveIf(AvenueBookings, MemberId = k); RemoveIf(AvenueHoursLedger, MemberId = k); RemoveIf(AvenueMemberDocuments, MemberId = k); RemoveIf(AvenueCheckIns, MemberId = k); '
        'RemoveIf(AvenueInvoices, MemberId = k); RemoveIf(AvenueSupportCases, MemberId = k); RemoveIf(AvenueEventCases, MemberId = k); RemoveIf(AvenueStorageCases, MemberId = k); RemoveIf(AvenueComplianceCases, MemberId = k); '
        'RemoveIf(AvenueApplicants, Email = k); RemoveIf(AvenueBookingRequests, Lower(Author.Email) = k); RemoveIf(AvenueSupportMessages, Lower(Author.Email) = k); '
        'RemoveIf(AvenueDocumentSubmissions, Lower(Author.Email) = k || Lower(OnBehalfOf) = k); RemoveIf(AvenueMembers, MemberId = k); Reset(maWipeConfirm); Refresh(AvenueMembers); '
        'Notify("Member and data deleted for good (the Power Apps delete skips the recycle bin). Remove the Entra guest separately if you no longer need it.", NotificationType.Success), '
        'Notify("Some rows could not be removed (a list may not be connected or you lack permission). Check and press Refresh.", NotificationType.Error)))',
        DisplayMode='If(!IsBlank(' + MA_SEL + ') && Lower(Trim(maWipeConfirm.Text)) = ' + _WK + ', DisplayMode.Edit, DisplayMode.Disabled)', Fill=BAD, Color=SURFACE, Visible=MV['profile'] + ' && ' + CANM))

# ----- Hours ledger: read only; a wrong row is corrected by a counter-adjustment, never edited or deleted -----
_VIS = MV['ledger']
parts.append(label('maLgSum', 'If(IsBlank(' + MA_SEL + '), "", With({p: ' + EPERIOD + '}, "This month (" & p & "): " & Text(Coalesce(Sum(Filter(AvenueHoursLedger, MemberId = ' + MA_SEL + '.MemberId, Period = p), Hours), 0)) & " h used (ledger)"))', 690, 184, 640, 28, Size=12, FontWeight='FontWeight.Bold', Color=OLIVE))
parts.append(gallery('maLgGal', 'If(IsBlank(' + MA_SEL + '), Blank(), SortByColumns(Filter(AvenueHoursLedger, MemberId = ' + MA_SEL + '.MemberId), "Created", SortOrder.Descending))', 690, 216, 640, 300, 52, [
    child('maLgLine', 'ThisItem.Period & " · " & Coalesce(ThisItem.Reason.Value, "-") & " · " & Text(ThisItem.Hours) & " h" & If(IsBlank(ThisItem.BookingId), "", " · " & ThisItem.BookingId)', 8, 2, 600, 24, Size=12),
    child('maLgNote', 'Coalesce(ThisItem.Note, "") & " · " & ThisItem.EntryId', 8, 26, 600, 22, Size=10, Color=SUBTLE)]))
parts.append(ctl('maLgWhy', 'Classic/TextInput', {'Default': '""', 'HintText': '"Reason for the counter-adjustment (required)"', 'X': 690, 'Y': 526, 'Width': 440, 'Height': 36}))
parts.append(button('maLgReverse', 'Counter-adjust selected', 1140, 526, 190, 36,
    'With({r: maLgGal.Selected, id: "adj-" & Text(GUID())}, IfError(Patch(AvenueHoursLedger, Defaults(AvenueHoursLedger), {Title: "Adjustment", FacilityId: ' + FAC + ', EntryId: id, ChargeKey: id, MemberId: Lower(r.MemberId), BookingId: "", Period: r.Period, Hours: -r.Hours, '
    'Reason: {Value: "Adjustment"}, Note: "Reverses " & r.EntryId & ": " & Trim(maLgWhy.Text) & " (by " & User().Email & ")"}); Reset(maLgWhy); Notify("Counter-adjustment recorded in the same month.", NotificationType.Success), Notify("Could not record it.", NotificationType.Error)))',
    DisplayMode='If(IsBlank(maLgGal.Selected) || IsBlank(Trim(maLgWhy.Text)) || Coalesce(maLgGal.Selected.Hours, 0) = 0, DisplayMode.Disabled, DisplayMode.Edit)', Visible=MV['ledger'] + ' && ' + CANM))
parts.append(hint('maLgHelp', '"Select a row, give a reason and press Counter-adjust: a new Adjustment row with the opposite hours is added to the same month. Rows are never edited or deleted. Other adjustments: Setup > Plans, documents, hours."', 690, 570, 640, 40))

# ----- Documents: verify / unverify registered documents; upload on the member's behalf -----
_VIS = MV['docs']
parts.append(gallery('maDocGal', 'If(IsBlank(' + MA_SEL + '), Blank(), SortByColumns(Filter(AvenueMemberDocuments, MemberId = ' + MA_SEL + '.MemberId), "ExpiryDate", SortOrder.Descending))', 690, 184, 640, 220, 56, [
    child('maDocLine', 'ThisItem.DocType.Value & " · " & Text(ThisItem.IssueDate, "d mmm yyyy") & " – " & Text(ThisItem.ExpiryDate, "d mmm yyyy")', 8, 2, 500, 24, Size=12, FontWeight='FontWeight.Semibold'),
    child('maDocMeta', 'Coalesce(ThisItem.DocStatus.Value, "-") & " · " & If(ThisItem.Verified, "verified", "not verified") & If(IsBlank(ThisItem.SupersededBy), "", " · superseded") & " · by " & Coalesce(ThisItem.UploadedBy, "-")', 8, 28, 500, 22, Size=10, Color=SUBTLE),
    ('maDocVerify', 'Classic/Button', {'Text': 'If(ThisItem.Verified, "Unverify", "Verify")', 'X': 516, 'Y': 10, 'Width': 104, 'Height': 34, 'Size': 11, **_RAD, 'Visible': CAND,
        'OnSelect': 'IfError(Patch(AvenueMemberDocuments, LookUp(AvenueMemberDocuments, ID = ThisItem.ID), {Verified: !ThisItem.Verified}); Notify(If(ThisItem.Verified, "Marked not verified.", "Verified."), NotificationType.Success), Notify("Could not save.", NotificationType.Error))'})]))
# Upload on behalf, the same three steps as the portal: 1) create the submission with Outcome "Uploading" (the document flow ignores it),
# 2) attach the file(s) through the edit form, 3) clear Outcome in OnSuccess, which starts the flow with the file present.
# The flow accepts OnBehalfOf only from staff (IsStaff) and records the member from it. Attachments: images and PDF, at most 5 x 10 MB (set on the card).
parts.append(head('maUpHead', '"Upload a document for this member"', 690, 414, 640, 14))
parts.append(ctl('maDocType', 'Classic/DropDown', {'Items': DOC_TYPES, 'X': 690, 'Y': 442, 'Width': 250, 'Height': 36}))
parts.append(ctl('maIssue', 'Classic/DatePicker', {'DefaultDate': 'Blank()', 'InputTextPlaceholder': '"Issue date"', 'X': 950, 'Y': 442, 'Width': 180, 'Height': 36}))
parts.append(ctl('maExpiry', 'Classic/DatePicker', {'DefaultDate': 'Blank()', 'InputTextPlaceholder': '"Expiry date"', 'X': 1140, 'Y': 442, 'Width': 190, 'Height': 36}))
MA_DOC_OK = '!IsBlank(' + MA_SEL + ') && !IsBlank(maDocType.Selected.Value) && !IsBlank(maExpiry.SelectedDate) && (IsBlank(maIssue.SelectedDate) || maExpiry.SelectedDate > maIssue.SelectedDate)'
parts.append(button('maDocStart', '1. Start upload', 690, 488, 200, 38,
    'With({sid: "staff-doc-" & Text(GUID())}, IfError(Set(varMaDoc, Patch(AvenueDocumentSubmissions, Defaults(AvenueDocumentSubmissions), {Title: sid, FacilityId: ' + FAC + ', SubmissionId: sid, DocType: {Value: maDocType.Selected.Value}, '
    'IssueDate: maIssue.SelectedDate, ExpiryDate: maExpiry.SelectedDate, OnBehalfOf: Lower(' + MA_SEL + '.MemberId), Outcome: "Uploading"})); EditForm(maDocForm); Notify("Now attach the file(s) below and press 2. Upload and send.", NotificationType.Information), '
    'Notify("Could not start the upload.", NotificationType.Error)))',
    DisplayMode='If(' + MA_DOC_OK + ' && IsBlank(varMaDoc), DisplayMode.Edit, DisplayMode.Disabled)', Visible=MV['docs'] + ' && ' + CAND))
# maDocForm is generated (Form with Layout Vertical pastes); its Attachments card is still added in Studio (STAFF_CRUD_GUIDE step 6).
parts.append(ctl('maDocForm', 'Form@2.4.4', {'DataSource': 'AvenueDocumentSubmissions', 'Item': 'varMaDoc', 'DefaultMode': 'FormMode.Edit', 'X': 690, 'Y': 534, 'Width': 640, 'Height': 130,
    'OnSuccess': 'IfError(Patch(AvenueDocumentSubmissions, LookUp(AvenueDocumentSubmissions, SubmissionId = varMaDoc.SubmissionId), {Outcome: Blank()}); Set(varMaLastDoc, varMaDoc.SubmissionId); Set(varMaDoc, Blank()); Reset(maIssue); Reset(maExpiry); '
                 'Notify("Sent. The document flow registers it for the member (not verified yet).", NotificationType.Success), Notify("The file is attached but the submission was not released: press 2. Upload and send again.", NotificationType.Error))',
    'OnFailure': 'Notify("Could not attach the file. Check the type (image or PDF) and size (10 MB each, 5 at most).", NotificationType.Error)',
    'Visible': MV['docs'] + ' && !IsBlank(varMaDoc)'}))
parts.append(button('maDocSend', '2. Upload and send', 690, 672, 200, 38, 'SubmitForm(maDocForm)', Visible=MV['docs'] + ' && !IsBlank(varMaDoc)'))
parts.append(button2('maDocCancel', 'Cancel upload', 900, 672, 160, 38,
    'IfError(Patch(AvenueDocumentSubmissions, LookUp(AvenueDocumentSubmissions, SubmissionId = varMaDoc.SubmissionId), {Outcome: "Cancelled by staff"}); Set(varMaDoc, Blank()); ResetForm(maDocForm), Notify("Could not cancel.", NotificationType.Error))',
    Visible=MV['docs'] + ' && !IsBlank(varMaDoc)'))
parts.append(label('maDocOut', 'If(IsBlank(varMaLastDoc), "", "Last upload: " & Coalesce(LookUp(AvenueDocumentSubmissions, SubmissionId = varMaLastDoc).Outcome, "waiting for the document flow... (Refresh)"))', 690, 716, 640, 40, Size=11, Color=SUBTLE))

# ----- Team: read only. The roster is the member's own-items list; UNKNOWN whether staff accounts can read those items. -----
_VIS = MV['team']
parts.append(gallery('maTeamGal', 'If(IsBlank(' + MA_SEL + '), Blank(), Filter(AvenueTeamMembers, Lower(Author.Email) = Lower(' + MA_SEL + '.MemberId)))', 690, 184, 640, 360, 44, [
    child('maTeamLine', 'ThisItem.PersonName & " · " & Coalesce(ThisItem.Role.Value, "-") & If(ThisItem.Active = false, " · inactive", "")', 8, 6, 600, 30, Size=12)]))
parts.append(hint('maTeamNone', '"No team rows visible. Either the member has not added a team, or staff accounts cannot read members\' own-items lists (UNKNOWN until tested). Read only."', 690, 554, 640, 40,
                  Visible=MV['team'] + ' && CountRows(maTeamGal.AllItems) = 0'))
_DY, _VIS = 0, None
write('memberadmin.pa.yaml', parts)
_DY = 0

# ---------- Data admin (Screen24): read / create / update / delete for every workflow list (one data set at a time) ----------
# Delete rules: ONE selected record per action, typed "delete" confirm, never a filter delete.
#   hard = (none since 8 Dec 2026: config rows are critical data, so they are deactivated here and permanently deleted only when gaptest-/demo-; the Data Editor screens 31-33 add the double confirm).
#   test = money/audit/history rows (reservations, ledger, check-ins, invoices, documents, cases...): delete ONLY gaptest-/demo- rows;
#          real rows are cancelled/archived/counter-adjusted on their own screens. none = read only here (members: Member admin deactivates).
# Forms: one EditForm per editable data set; its fields are added in Studio (Edit fields > Add field, select all) after pasting.
# Capability toggles (CAN) only hide buttons; SharePoint permissions and the flows are the real boundary (Q-15).
DA = [  # (label, list, key text field, line-2 formula, delete mode, form?, Active column?, capability)
    ('Applicants', 'AvenueApplicants', 'ApplicantId', 'Coalesce(ThisItem.BusinessName, "-") & " · " & ThisItem.Stage.Value & " · " & Coalesce(ThisItem.Email, "")', 'test', True, False, 'ManageMembers'),
    ('Members', 'AvenueMembers', 'MemberId', 'Coalesce(ThisItem.BusinessName, "-") & " · " & ThisItem.Status.Value & " · plan " & Coalesce(ThisItem.PlanId, "-")', 'none', False, False, 'ManageMembers'),
    ('Plans', 'AvenuePlans', 'PlanId', 'Text(Coalesce(ThisItem.MonthlyHours, 0)) & " h · $" & Text(Coalesce(ThisItem.PriceCents, 0) / 100, "0.00") & If(ThisItem.Active, "", " · inactive")', 'test', True, True, 'ManageMembers'),
    ('Equipment', 'AvenueEquipment', 'EquipmentId', 'Coalesce(ThisItem.Title, "-") & " · " & ThisItem.Category.Value & If(ThisItem.Active, "", " · inactive")', 'test', True, True, 'ManageEquipment'),
    ('Dining tables', 'AvenueDiningTables', 'TableId', 'Text(Coalesce(ThisItem.Seats, 0)) & " seats" & If(ThisItem.Active, "", " · inactive")', 'test', True, True, 'ManageEquipment'),
    ('Required documents', 'AvenueRequiredDocTypes', 'Title', 'ThisItem.DocType.Value & If(ThisItem.Active, "", " · inactive")', 'test', True, True, 'ManageDocuments'),
    ('Checklist questions', 'AvenueChecklistQuestions', 'Title', 'ThisItem.Kind.Value & " · " & Text(Coalesce(ThisItem.SortOrder, 0)) & " · " & Left(Coalesce(ThisItem.Question, ""), 60)', 'test', True, True, 'ManageDocuments'),
    ('Support topics', 'AvenueSupportCategories', 'Title', '"Order " & Text(Coalesce(ThisItem.SortOrder, 0)) & If(ThisItem.Active, "", " · inactive")', 'test', True, True, 'ManageMembers'),
    ('Sensors', 'AvenueSensors', 'SensorId', 'Coalesce(ThisItem.UnitName, "-") & " · " & ThisItem.UnitType.Value & If(ThisItem.Active, "", " · inactive")', 'test', True, True, 'ViewEnvironment'),
    ('Reservations', 'AvenueBookings', 'BookingId', 'ThisItem.MemberId & " · " & ThisItem.Status.Value & " · " & Text(ThisItem.StartUtc, "d mmm yyyy h:mm AM/PM")', 'test', False, False, 'ApproveBookings'),
    ('Reservation requests', 'AvenueBookingRequests', 'RequestId', 'Coalesce(ThisItem.Outcome, "waiting for the flow") & " · " & Coalesce(ThisItem.OnBehalfOf, "")', 'test', False, False, 'ApproveBookings'),
    ('Hours ledger', 'AvenueHoursLedger', 'EntryId', 'ThisItem.MemberId & " · " & ThisItem.Period & " · " & Text(Coalesce(ThisItem.Hours, 0)) & " h · " & ThisItem.Reason.Value', 'test', False, False, 'ManageMembers'),
    ('Check-ins', 'AvenueCheckIns', 'SubmissionId', 'ThisItem.MemberId & " · " & ThisItem.Kind.Value & If(ThisItem.AllPassed, " · passed", " · failed")', 'test', False, False, 'ManageMembers'),
    ('Invoices', 'AvenueInvoices', 'InvoiceId', 'ThisItem.MemberId & " · " & ThisItem.Status.Value & " · $" & Text(Coalesce(ThisItem.AmountDueCents, 0) / 100, "0.00")', 'test', False, False, 'ViewPayments'),
    ('Member documents', 'AvenueMemberDocuments', 'Title', 'ThisItem.MemberId & " · " & ThisItem.DocType.Value & " · expires " & Text(ThisItem.ExpiryDate, "d mmm yyyy")', 'test', True, False, 'ManageDocuments'),
    ('Document submissions', 'AvenueDocumentSubmissions', 'SubmissionId', 'Coalesce(ThisItem.OnBehalfOf, "") & " · " & Coalesce(ThisItem.Outcome, "waiting for the flow")', 'test', False, False, 'ManageDocuments'),
    ('Compliance cases', 'AvenueComplianceCases', 'Title', 'ThisItem.MemberId', 'test', False, False, 'ManageDocuments'),
    ('Compliance overrides', 'AvenueComplianceOverrides', 'Title', 'ThisItem.MemberId', 'test', False, False, 'ManageDocuments'),
    ('Support cases', 'AvenueSupportCases', 'CaseId', 'ThisItem.MemberId & " · " & ThisItem.Status.Value & " · " & Coalesce(ThisItem.Subject, "")', 'test', False, False, 'ManageMembers'),
    ('Event cases', 'AvenueEventCases', 'CaseId', 'ThisItem.MemberId & " · " & ThisItem.Status.Value & " · " & ThisItem.Package.Value', 'test', True, False, 'ManageMembers'),
    ('Storage cases', 'AvenueStorageCases', 'CaseId', 'ThisItem.MemberId & " · " & ThisItem.Status.Value & " · " & ThisItem.Item.Value', 'test', True, False, 'ManageMembers'),
    ('Notices', 'AvenueNotices', 'Title', 'Text(ThisItem.Created, "d mmm yyyy")', 'test', True, False, 'PostNotices'),
    ('Staff access', 'AvenueStaffCapabilities', 'StaffEmail', 'Coalesce(ThisItem.Note, "")', 'test', True, False, None),
    ('Staff checklist runs', 'AvenueStaffChecklistRuns', 'RunId', 'ThisItem.ChecklistKey.Value & " · " & ThisItem.RunDay & " · " & ThisItem.Status.Value', 'test', False, False, 'ManageDocuments'),
    ('Staff checklist answers', 'AvenueStaffChecklistAnswers', 'RunId', 'ThisItem.ItemKey & " · " & Coalesce(ThisItem.Answer, "")', 'test', False, False, 'ManageDocuments'),
    ('Event checklists', 'AvenueEventChecklists', 'CaseId', 'ThisItem.Phase.Value & " · " & ThisItem.MemberId', 'test', False, False, 'ManageDocuments'),
    ('HACCP answers', 'AvenueHaccpAnswers', 'MemberId', 'Coalesce(ThisItem.ReviewStatus.Value, "Submitted")', 'test', False, False, 'ManageDocuments'),
    ('Calendar (read only)', 'AvenueCalendar', 'BookingId', 'Coalesce(ThisItem.MemberDisplayName, "") & " · " & Text(ThisItem.StartUtc, "d mmm yyyy h:mm AM/PM")', 'none', False, False, 'ApproveBookings'),
    ('Host requests (read only)', 'AvenueHostRequests', 'RequestId', 'ThisItem.Kind.Value & " · " & Coalesce(ThisItem.Outcome, "waiting for the host")', 'none', False, False, 'ViewPayments'),
]
def _da_n(lbl): return re.sub('[^A-Za-z]', '', lbl).replace('Reservation', 'Booking')
# UI v2 (2 Dec 2026), flat: list picker + search on top; rows left, the selected row's form or details right with its actions under it; one delete strip
# (typed "delete") under the details. Below 900 wide the list and the details are two views (back link), like Requests. Every functional formula
# is the old screen's; added only view state (varDaDetail) and a header line.
# Forms: the data cards are the hand-made Studio cards, kept verbatim in dataadmin_cards.yaml (field set, order, required flags, card controls);
# a repaste no longer loses them.
DA_SET = 'Coalesce(daSet.Selected.Value, "Applicants")'
DA_CAN = lambda cap: OWNER_SN_EARLY if cap is None else CAN(cap)
DA_ONE = 'App.Width < 900'                   # list and details are two views below this width
DA_LIST_ON = f'!({DA_ONE}) || !varDaDetail'
DA_DET_ON = f'!({DA_ONE}) || varDaDetail'
# Option A refined (10 Dec 2026): no hand-made form cards any more. The field set, order and required flags of each edit form are read from
# dataadmin_cards.yaml (the Studio cards copied 2 Dec 2026), typed from schema/lists.v2.json, labelled and grouped by the OA_* table (gen_optiona.py)
# and edited in the shared record editor (collection colDaF). Save = one Patch of the edited fields (it replaces SubmitForm): same required check,
# FacilityId filled in when blank (as the old OnSuccess did), varDaNew cleared, the list refreshed, "Saved." / "Not saved: check the required fields."
DA_FIELDS = {}
for _blk in open(os.path.join(os.path.dirname(os.path.abspath(__file__)), 'dataadmin_cards.yaml'), encoding='utf-8').read().split('\n## ')[1:]:
    _nm, _body = _blk.split('\n', 1)
    DA_FIELDS[_nm.strip()] = [(m.group(1), m.group(2) == 'true') for m in re.finditer(r'DataField: ="(\w+)"(?:\n(?!- )[^\n]*)*?\n\s+Required: =(\w+)', _body)]
DA_FORM_LISTS = [d[0] for d in DA if d[5]]
DA_IS_FORM = DA_SET + ' in [' + ', '.join(f'"{x}"' for x in DA_FORM_LISTS) + ']'
DA_STAT = {'Applicants': 'ThisItem.Stage.Value', 'Members': 'ThisItem.Status.Value', 'Reservations': 'ThisItem.Status.Value', 'Invoices': 'ThisItem.Status.Value',
           'Support cases': 'ThisItem.Status.Value', 'Event cases': 'ThisItem.Status.Value', 'Storage cases': 'ThisItem.Status.Value', 'Staff checklist runs': 'ThisItem.Status.Value',
           'Member documents': 'ThisItem.DocStatus.Value', 'Check-ins': 'If(ThisItem.AllPassed, "Passed", "Failed")'}
da_gals, da_news, da_saves, da_saves_f, da_saves_p, da_cancels, da_acts, da_dels, da_rules, da_info, da_links, da_heads = [], [], [], [], [], [], [], [], [], [], [], []
da_lists = []
for lbl, L, key, line2, mode, form, act, cap in DA:
    n, on_ = _da_n(lbl), f'{DA_SET} = "{lbl}"'
    g = f'daGal{n}'
    SEL = f'{g}.Selected'
    REAL = f'LookUp({L}, ID = {SEL}.ID)'
    items = (f'With({{s: Trim(daSearch.Text)}}, SortByColumns(If(IsBlank(s), Filter({L}, FacilityId = {FAC}), '
             f'Filter({L}, FacilityId = {FAC}, StartsWith({key}, s))), "ID", SortOrder.Descending))')
    keyx = f'Coalesce(ThisItem.{key}, ThisItem.Title, "(no id)")'
    nm = OA_NAME.get(L)
    namex = f'Coalesce(ThisItem.{nm}, {keyx})' if nm and nm != key else keyx
    stat = DA_STAT.get(lbl, 'If(ThisItem.Active, "Active", "Inactive")' if act else None)
    sch = [oa_field(L, f['name']) for f in OA_SCHEMA.get(L, {}).get('fields', []) if f['name'] != 'FacilityId']
    if form:
        f = f'daForm{n}'
        fields = [oa_field(L, fn, rq) for fn, rq in DA_FIELDS[f]]
        da_lists.append((L, key, fields))
        load = (f'Set(varDaNew, false); Set(varDaTry, false); Set(varDaOpen, true); Set(varDaName, {namex}); Set(varDaKey, {keyx}); Set(varDaState, {stat or _lit("")}); '
                + oa_load(L, key, fields, 'ThisItem', 'colDaF', 'colDaS', 'colDaK'))
    else:
        fields = None
        load = (f'Set(varDaNew, false); Set(varDaOpen, true); Set(varDaName, {namex}); Set(varDaKey, {keyx}); Set(varDaState, {stat or _lit("")}); '
                + oa_facts_load(L, key, sch, 'ThisItem', 'colDaK'))
    da_gals.append(oa_rows(g, items, namex, nb(line2) if 'AM/PM' in line2 else line2, f'If({namex} = {keyx}, "", {keyx})', badge=stat, tone=word_tone(stat) if stat else None,
                           words=STATUS_WORDS, onselect='Set(varDaDetail, true); ' + load, one=DA_ONE, vis=on_))
    head_t = (f'If(varDaNew, "New Row", IsBlank({SEL}), "Select a row" & If({DA_CAN(cap)}, ", or New to add one", ""), Coalesce(varDaName, {SEL}.{key}, {SEL}.Title, "(no id)"))' if form
              else f'If(IsBlank({SEL}), "Select a row", Coalesce(varDaName, {SEL}.{key}, {SEL}.Title, "(no id)"))')
    da_heads.append(txt(f'daSelT{n}', head_t, pt=PT['title'], bold=True, color=INK, vis=on_))
    if form:
        fac_in = any(x[0] == 'FacilityId' for x in fields)
        rec = ', '.join(([] if fac_in else [f'FacilityId: If(varDaNew, {FAC}, Coalesce({SEL}.FacilityId, {FAC}))']) +
                        [(f'FacilityId: Coalesce({oa_value("colDaF", x)}, {FAC})' if x[0] == 'FacilityId' else f'{x[0]}: {oa_value("colDaF", x)}') for x in fields])
        savef = (f'If({oa_err_count("colDaF")} > 0, Set(varDaTry, true); Notify("Not saved: check the required fields.", NotificationType.Error), '
                 f'IfError(Patch({L}, If(varDaNew, Defaults({L}), {REAL}), {{{rec}}}); Set(varDaNew, false); Set(varDaOpen, false); Set(varDaTry, false); Refresh({L}); Notify("Saved.", NotificationType.Success), '
                 'Notify("Not saved: check the required fields.", NotificationType.Error)))')
        sdm = {'DisplayMode': f'If(varDaNew || !IsBlank({SEL}), DisplayMode.Edit, DisplayMode.Disabled)'}
        da_saves.append(pbtn(f'daSave{n}', 'Save Changes', savef, kind='teal', vis=f'{on_} && {DA_CAN(cap)}', style=sdm))
        da_saves_f.append(pbtn(f'daSave{n}F', 'Save Changes', savef, kind='teal', vis=f'{on_} && {DA_CAN(cap)}', style=sdm))
        da_saves_p.append(pbtn(f'daSave{n}P', 'Save Changes', savef, kind='teal', vis=f'{on_} && {DA_CAN(cap)}', style=sdm))
        da_cancels.append(pbtn(f'daCancel{n}', 'Cancel', 'Set(varDaNew, false); Set(varDaOpen, false); Set(varDaTry, false)', kind='out', vis=on_))
        da_news.append(pbtn(f'daNew{n}', 'New', f'Set(varDaNew, true); Set(varDaTry, false); Set(varDaOpen, true); Set(varDaDetail, true); Set(varDaName, ""); Set(varDaKey, ""); Set(varDaState, "New"); '
                            + oa_load(L, key, fields, None, 'colDaF', 'colDaS', 'colDaK'), vis=f'{on_} && {DA_CAN(cap)}'))
    else:
        da_info.append(txt(f'daInfo{n}', nb(f'If(IsBlank({SEL}), "Select a row", Coalesce({SEL}.{key}, {SEL}.Title) & Char(10) & With({{r: {SEL}}}, "Created " & Text(r.Created, "d mmm yyyy h:mm AM/PM") & ", changed " & Text(r.Modified, "d mmm yyyy h:mm AM/PM")))'),
                           pt=PT['label'], color=SUBTLE, vis=on_))
        da_info.append(txt(f'daWhere{n}', '"' + {'Members': 'Edit and deactivate members on Member Admin; members are never deleted.',
            'Reservations': 'Approve, decline, cancel and extend on Requests and Approved (keeps the calendar and hours correct).',
            'Hours ledger': 'Real rows are corrected by a counter-adjustment on Member Admin, Hours Ledger.',
            'Invoices': 'Invoices mirror Stripe (test mode); void or refund them in Stripe, never here.',
            'Support cases': 'Reply, close and archive on Support.'}.get(lbl, 'Edit it on its own screen; here you can read it and delete test rows.') + '"', vis=on_))
    if lbl == 'Members':
        da_links.append(pbtn(f'daOpen{n}', 'Open Member Admin', 'Navigate(Screen23)', kind='out', vis=on_))
    if act:
        b = pbtn(f'daAct{n}', 'Reactivate', f'IfError(Patch({L}, {REAL}, {{Active: !{SEL}.Active}}); Notify(If({SEL}.Active, "Deactivated.", "Reactivated."), NotificationType.Success), Notify("Could not change Active.", NotificationType.Error))',
                 kind='out', vis=f'{on_} && {DA_CAN(cap)}', style={'DisplayMode': f'If(IsBlank({SEL}) || varDaNew, DisplayMode.Disabled, DisplayMode.Edit)'})
        b.props['Text'] = f'If({SEL}.Active, "Deactivate", "Reactivate")'
        da_acts.append(b)
    if mode != 'none':
        test_row = f'(StartsWith(Lower(Coalesce({SEL}.{key}, "")), "gaptest-") || StartsWith(Lower(Coalesce({SEL}.{key}, "")), "demo-") || StartsWith(Lower(Coalesce({SEL}.Title, "")), "gaptest-") || StartsWith(Lower(Coalesce({SEL}.Title, "")), "demo-"))'
        ok_row = 'true' if mode == 'hard' else (f'({test_row} || {SEL}.Active = false)' if act else test_row)  # inactive real rows too (developer, 11 Dec 2026)
        da_dels.append(pbtn(f'daDel{n}', 'Delete Selected',
            f'If(Lower(Trim(daConfirm.Text)) <> "delete", Notify("Type delete to confirm.", NotificationType.Warning), '
            f'IfError(Remove({L}, {REAL}); Reset(daConfirm); Notify("Deleted (site recycle bin).", NotificationType.Success), Notify("Could not delete: permission or the row is in use.", NotificationType.Error)))',
            kind='bad', vis=f'{on_} && {DA_CAN(cap)}',
            style={'DisplayMode': f'If(!IsBlank({SEL}) && !varDaNew && {ok_row} && Lower(Trim(daConfirm.Text)) = "delete", DisplayMode.Edit, DisplayMode.Disabled)'}))
        da_rules.append(txt(f'daDelRule{n}', '"' + ('Deletes this one row. Prefer Deactivate if it was ever used.' if mode == 'hard'
            else 'Only gaptest-, demo- and inactive rows can be deleted. Deactivate a real row first.' if act
            else 'Only gaptest- and demo- rows can be deleted; real rows are cancelled or archived on their own screen.') + '"', pt=PT['label'], color=SUBTLE, vis=on_))
DA_DEL_ON = DA_SET + ' in [' + ', '.join(f'"{d[0]}"' for d in DA if d[4] != 'none') + ']'
DA_ACT_ON = DA_SET + ' in [' + ', '.join(f'"{d[0]}"' for d in DA if d[6]) + ']'
DA_EMPTY = 'Switch(' + DA_SET + ', ' + ', '.join(f'"{d[0]}", CountRows(daGal{_da_n(d[0])}.AllItems)' for d in DA) + ', 0) = 0'
DA_CLOSE = 'Set(varDaNew, false); Set(varDaOpen, false); Set(varDaTry, false)'
# ---- list card: list picker, search, rows ----
da_tools = [fieldbox('daFSet', 'List', pick('daSet', 'Classic/DropDown', {'Items': '[' + ', '.join(f'"{d[0]}"' for d in DA) + ']', 'Default': '"Applicants"',
                                                                         'OnChange': 'Set(varDaNew, false); Set(varDaOpen, false); Reset(daConfirm); Reset(daSearch)'})),
            field('daSearch', '"Search: start of the id or title"')]
lst = list_card('daList', da_tools, ('Record', 'Status'), [*da_gals, box('daEmptyB', [txt('daEmpty', '"Nothing to show. Clear the search or pick another list."', pt=PT['small'], color=SUBTLE)], d='v', pad=16, vis=DA_EMPTY)],
                vis=DA_LIST_ON, one=DA_ONE)
# ---- record card ----
da_head = rowcol('daRecHead', [
    box('daRecHeadL', [box('daRecTT', [box('daRecT', da_heads, d='v', fp=1), spill('daRecSt', 'varDaState', word_tone('varDaState'), STATUS_WORDS + ['New'], vis='varDaOpen && varDaState <> ""')], d='h', gap=10, items='Center'),
                       txt('daRecId', 'If(varDaNew || !varDaOpen, ' + DA_SET + ', ' + DA_SET + ' & ", " & varDaKey)', pt=PT['small'], color=SUBTLE)], d='v', gap=4, fp='If(daRecHead.Width >= 600, 1, 0)'),
    box('daRecA', [variants('daCancelV', da_cancels), variants('daSaveV', da_saves)], d='h', gap=8, justify='End', items='Center',
        w=da_cancels[0].props['Width'] + 8 + da_saves[0].props['Width'], vis=f'{NOTPHONE} && {DA_IS_FORM} && varDaOpen')],
    min_w=600, gap=16, pad=(f'If({PHONE}, 0, 20)', f'If({PHONE}, 0, 24)', f'If({PHONE}, 4, 20)', f'If({PHONE}, 0, 24)'), items_row='Start')
da_facts = oa_facts_strip('daFx', 'colDaK', vis='varDaOpen && !varDaNew')
da_nslots = oa_nslots(da_lists)
da_secs = oa_editor('daE', 'colDaF', 'colDaS', da_nslots, 'varDaTry', vis=f'{DA_IS_FORM} && varDaOpen')
da_ro = sec('daRo', 'About This Row', 'This list is read only here.', [*da_info, *da_links], vis=f'!({DA_IS_FORM})')
da_del = sec('daDelS', 'Delete This Row', 'One selected row at a time. Type delete to confirm.',
             [*da_rules, rowcol('daDelR', [field('daConfirm', '"Type delete to confirm"', fp=1, minw=200), variants('daDelV', da_dels)], row_if=NOTPHONE, gap=12)],
             vis=f'{DA_DEL_ON} && !varDaNew')
da_foot = rec_foot('daFoot', '"Facility: " & ' + FAC, left=[variants('daActV', da_acts)],
                   right=[pbtn('daCancelF', 'Cancel', DA_CLOSE, kind='out', vis=DA_IS_FORM), variants('daSaveFV', da_saves_f)], vis='varDaOpen || !varDaNew')
da_back = back_link('daBackL', DA_SET, 'Set(varDaDetail, false)', vis=DA_ONE)
det = record_card('daDetail', [da_back, da_head, da_facts, *da_secs, da_ro, da_del, da_foot], vis=DA_DET_ON)
main = two_col('daMain', lst, det)
da_pin = pinned_bar('daPin', [pbtn('daCancelP', 'Cancel', DA_CLOSE, kind='out', fp=1), box('daSavePV', da_saves_p, d='v', fp=1)], vis=f'{PHONE} && varDaOpen && varDaDetail && {DA_IS_FORM}')
ON_SHOW['dataadmin'] = 'Set(varDaOpen, false); Set(varDaNew, false); Set(varDaDetail, false)'
finish_v2('dataadmin.pa.yaml', 'dataadmin', 'zda', 'Screen24', 'Data Admin', [main],
          actions=[pbtn('daBack', 'Back to More', 'Navigate(Screen12)', kind='out'), variants('daNewV', da_news)], head_vis=f'!({DA_ONE}) || !varDaDetail', pinned=da_pin)
exec(open(os.path.join(os.path.dirname(os.path.abspath(__file__)), 'gen_modules.py'), encoding='utf-8').read())
exec(open(os.path.join(os.path.dirname(os.path.abspath(__file__)), 'gen_crud.py'), encoding='utf-8').read())

for _w in responsive.WARN: print('NOTE', _w)
print('ok')
