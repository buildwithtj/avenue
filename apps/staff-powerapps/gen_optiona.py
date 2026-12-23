# Option A refined (approved by the user 10 Dec 2026, "Yes, build it": docs/proposals/staff-ui-next/option-a2.html and its a2-*.png).
# exec()'d by gen.py right after v2conv.py, so every screen can use it. Shared parts, built the same way on every screen:
#   page_head()   breadcrumb, page title, one plain sentence, actions on the right, hairline (added by shell_v2 to every screen)
#   list_card()   tools, column head, rows on three lines (oa_rows), selected row tinted with a 3 px teal bar
#   rec_card()    header (title, badge, id, actions), facts strip, sections laid out like a settings page, footer repeating the actions
#   sec()/grid()  section: title and hint left (240 px), fields right on a 6-column grid (short 2, medium 3, long 6)
#   oa_editor()   schema-driven record editor (Data Admin, Data Editor screens): fields from one label/section table (OA_*), steps with progress
# Nothing here changes a data formula: builders take the screen's own formulas and only place them.

OA_ONE = 'App.Width < 900'          # list and record are two views below this width (two columns from 900: list 380 px, record the rest)
LIST_W = 380
GAPX = f'If({PHONE}, 16, 24)'
NOTPHONE = f'!({PHONE})'

# ---------------------------------------------------------------------------------------------------------------------------------
# Page head: one plain sentence per screen (what it is for, what to do). Derived from each screen's existing purpose and wording.
# ---------------------------------------------------------------------------------------------------------------------------------
PAGE_INFO = {   # file key -> (page title, sentence)
    'dashboard': ('Dashboard', 'What needs attention today, recent requests and hours used this month. Select a figure or a row to open its list.'),
    'insights': ('Insights', 'Figures for the facility month: reservations, hours, members and equipment use.'),
    'requests': ('Requests', 'Reservations members have asked for, oldest first. Check each one, then approve or decline it.'),
    'approved': ('Approved', 'Approved reservations, soonest first. Select one to cancel it, credit a no-show, correct a departure or add time.'),
    'schedule': ('Schedule', 'Approved reservations by day: one unit at a time, the next seven days, or the month calendar.'),
    'book': ('Reserve for a Member', 'Make a reservation for a member. It goes through the same checks as a member\'s own request.'),
    'members': ('Members', 'Every member business. Select one to change its status, plan or collection day, or add a member.'),
    'compliance': ('Compliance', 'Member documents, compliance cases and owner overrides. Expired documents come first.'),
    'checkins': ('Check-ins', 'Checklists members send at Check-In and Check-Out, and the missed or overdue ones to follow up.'),
    'checklist': ('Checklist Questions', 'The questions members and staff answer. Add, edit, reorder, remove or restore them.'),
    'notices': ('Notices', 'Write notices for members: save drafts, publish them in the portal and withdraw them.'),
    'settings': ('Settings', 'Facility switches and settings that Avenue\'s automations read. Choose a section to see its settings.'),
    'setup': ('Setup', 'Equipment, facility rules, plans, required documents, dining tables and support topics.'),
    'more': ('More', 'Every other feature and admin screen. Pick one to open it.'),
    'payments': ('Payments', 'Invoices copied from Stripe (test mode) and what each member is expected to pay from plans and hours.'),
    'sensors': ('Sensors', 'Temperature units by room, excursions to acknowledge, the daily log and unit settings.'),
    'support': ('Support', 'Conversations members start from Messages with Flavors. Select one to read it, reply, close or archive it.'),
    'events': ('Events', 'Private-event and dining requests from members. Select one to decide it.'),
    'storage': ('Storage', 'Fridge, freezer and dry-storage requests from members. Select one to decide it.'),
    'applicants': ('Applicants', 'Membership applications from the portal, the join page or staff. Select one to edit it and record its invite steps.'),
    'permissions': ('Permissions', 'Which staff members may use which screens. Only the owner accounts can change them.'),
    'reports': ('Reports', 'Read-only summaries from the live lists: reservations, hours and members by month.'),
    'memberadmin': ('Member Admin', 'One member at a time: profile, hours ledger, documents and team.'),
    'dataadmin': ('Data Admin', 'Look up and correct any record directly. Pick a list, choose a record, change its fields and save. Use the regular screens for day-to-day work.'),
    'kosrun': ('KOS Daily Operations', 'Today\'s KOS operations checklist. Start the run, answer each item, save and sign off with your account.'),
    'foodrun': ('Food Compliance', 'The food compliance checklist for a member\'s shift. Start the run, answer each item, save and sign off.'),
    'sessions': ('Member Sessions', 'Checklists from each member session, failed ones first. Log the follow-up to resolve a failed one.'),
    'eventchecks': ('Event Checklists', 'Event arrival and departure checklists members send. Select one to read it and mark it reviewed.'),
    'onboarding': ('Onboarding Documents', 'Required documents for each member: what is on file and what is verified. Verify or reject each one.'),
    'haccp': ('HACCP Answers', 'HACCP questionnaires members have sent. Select one to read it, then accept it or return it with a note.'),
    'crud1': ('Data Editor: Configuration', 'Every configuration list: facility settings, equipment, plans, documents, topics, sensors and staff access. Critical rows ask twice before removal.'),
    'crud2': ('Data Editor: People and Money', 'Members, applicants, documents, compliance, hours, invoices, events and storage. Critical rows ask twice before removal.'),
    'crud3': ('Data Editor: Operations and Logs', 'Reservations, requests, the calendar, checklists, support and sensor logs. Critical rows ask twice before removal.'),
}
# Old in-page headings the page head replaces (hidden, not removed: container heights read them by name).
HEAD_DUP = {'appHead', 'evHead', 'ecHead', 'fcHead', 'hcHead', 'kosHead', 'maHead', 'mcHead', 'obHead', 'perHead', 'rptHead'}


def _hide_dups(els):
    for e in els:
        if not isinstance(e, El): continue
        if e.name in HEAD_DUP: e.props['Visible'] = 'false'
        _hide_dups(e.kids)


def acts_w(btns, gap=8):
    """Width of a row of buttons (a variants box counts once, at its widest)."""
    return sum(b.props['Width'] for b in btns) + gap * max(0, len(btns) - 1)


def variants(name, btns):
    """Buttons that replace each other (one per list, only one visible): stacked in a column of the widest one's width, so hidden ones take no space."""
    return box(name, btns, d='v', w=max(b.props['Width'] for b in btns))


def page_head(px, key, screen, title, actions=(), vis=None, aw=None):
    """Breadcrumb (group / page), page title 24/32 semibold, one plain sentence, actions right-aligned, hairline under it."""
    t, s = PAGE_INFO.get(key, (title, ''))
    g = group_of(screen)[0] or 'More'
    crumb = [txt(px + 'PhG', f'"{g} /"', pt=PT['label'], color=SUBTLE, one_line=True, w=tpx(g + ' /', PT['label']) + 6, vis=f'"{g}" <> "{t}"'),
             txt(px + 'PhN', f'"{tc(t)}"', pt=PT['label'], bold=True, color=TEXT, one_line=True, w=tpx(t, PT['label'], True) + 8)]
    tb = box(px + 'PhT', [box(px + 'PhC', crumb, d='h', gap=4),
                          txt(px + 'PhH', f'"{tc(t)}"', pt=PT['page'], bold=True, color=INK),
                          txt(px + 'PhS', '"' + s.replace('"', '""') + '"', pt=PT['body'], color=SUBTLE)], d='v', gap=4, fp=f'If({NOTPHONE}, 1, 0)')
    kids = [tb]
    if actions:
        kids.append(box(px + 'PhA', list(actions), d='h', gap=8, justify='End', items='Center', w=aw or acts_w(actions)))
    row = rowcol(px + 'Ph', kids, row_if=NOTPHONE, gap=16, items_row='End', vis=vis)
    return [row, rule(px + 'PhL', vis=vis)]


# ---------------------------------------------------------------------------------------------------------------------------------
# Badges, checks, back link
# ---------------------------------------------------------------------------------------------------------------------------------
BADW = '["Inactive", "Declined", "Cancelled", "Expired", "Rejected", "Failed", "Unpaid", "PastDue", "void", "uncollectible", "Removed", "OutOfRange", "Offline", "Stale", "Returned"]'
WAITW = '["Pending", "Open", "Requested", "Draft", "Onboarding", "Invited", "PaymentPending", "Expiring", "More information", "Hold", "Withdrawn", "Uploading", "Critical", "New"]'
def word_color(w): return f'If({w} in {BADW}, {BAD}, {w} in {WAITW}, {WAIT}, {OK2})'
def word_tone(w): return f'If(IsBlank({w}) || {w} = "", "mute", {w} in {BADW}, "bad", {w} in {WAITW}, "wait", "ok")'
STATUS_WORDS = ['Active', 'Inactive', 'Onboarding', 'Payment Pending', 'More information', 'Uploading', 'Cancelled']


def checkline(name, ok, ok_text, bad_text, vis=None):
    """A check as a green or red box with a short sentence."""
    return box(name, [txt(name + 'I', f'If({ok}, "✓", "✕")', pt=PT['body'], bold=True, color=f'If({ok}, {OK2}, {BAD})', one_line=True, w=16),
                      txt(name + 'T', f'If({ok}, {ok_text}, {bad_text})', pt=PT['body'], color=f'If({ok}, {OK2}, {BAD})', fp=1)],
               d='h', gap=10, pad=(12, 14, 12, 14), fill=f'If({ok}, {TINT["ok"]}, {BADTINT})', r=10, items='Start', vis=vis)


def back_link(name, text, onselect, vis):
    """'‹ <list name>' at the top of the record on a phone (list and record are two views)."""
    return box(name, [txt(name + 'T', f'"‹ " & {text}', bold=True, color=INK, one_line=True, w=260, onselect=onselect)], d='h', vis=vis)


# ---------------------------------------------------------------------------------------------------------------------------------
# List card and its rows
# ---------------------------------------------------------------------------------------------------------------------------------
def list_card(n, tools, colhead, kids, vis=None, one=OA_ONE):
    """White card (radius 12, hairline): tools on top, a small column-head row, then the rows. 380 px beside the record; full width when alone."""
    parts = []
    if tools: parts += [box(n + 'Tools', tools, d='v', gap=12, pad=16), rule(n + 'ToolsL')]
    if colhead:
        a, b = colhead
        parts += [box(n + 'CH', [txt(n + 'CHa', f'"{a}"', pt=PT['small'], bold=True, color=SUBTLE, fp=1),
                                 txt(n + 'CHb', f'"{b}"', pt=PT['small'], bold=True, color=SUBTLE, one_line=True, w=tpx(b, PT['small'], True) + 8, align='Right')],
                      d='h', gap=12, pad=(10, 16, 10, 16), fill=HEADFILL),
                  rule(n + 'CHL')]
    c = box(n, parts + list(kids), d='v', fill=SURFACE, r=12, border=True, vis=vis)
    c.props['FillPortions'] = f'If({one}, 1, 0)'
    c.props['Width'] = LIST_W
    return c


def oa_rows(g, items, name, line2, line3, badge=None, tone=None, words=None, onselect=None, one=OA_ONE, vis=None, sel_bar=True):
    """Gallery rows on three aligned lines: name with the status badge on the right; contact or time; muted meta. Selected: teal tint and a 3 px teal bar."""
    TW = 'Parent.TemplateWidth'
    bw = (max(tpx(w, PT['pill'], True) for w in words) + 24) if badge else 0
    kids = [El(g + 'Bar', 'Label', {'Text': '""', 'X': 0, 'Y': 0, 'Width': 3, 'Height': 'Parent.TemplateHeight', 'Fill': INK, 'Visible': f'ThisItem.IsSelected && !({one})'}) if sel_bar else None,
            gtxt(g + 'Key', name, 16, 14, f'{TW} - 32' + (f' - {bw} - 12' if badge else ''), bold=True, Wrap='true', AutoHeight='true')]
    if badge:
        p = gpill(g + 'St', badge, tone, words, f'{TW} - 16 - {bw}', 12)
        p.props['Visible'] = f'!IsBlank({badge}) && {badge} <> ""'
        kids.append(p)
    kids += [gtxt(g + 'Meta', line2, 16, f'{g}Key.Y + {g}Key.Height + 2', f'{TW} - 32', pt=PT['label'], color=SUBTLE, Wrap='true', AutoHeight='true'),
             gtxt(g + 'Id', line3, 16, f'{g}Meta.Y + {g}Meta.Height + 2', f'{TW} - 32', pt=PT['small'], color=SUBTLE)]
    return gal(g, items, f'If({PHONE}, 96, 88)', kids, fill_sel=f'If(ThisItem.IsSelected && !({one}), {TEALSEL}, {CLEAR})', onselect=onselect, vis=vis)


def two_col(name, left, right):
    """List card left, record card right (24 gap); below the list/record breakpoint only one of them is visible and it fills the row."""
    return box(name, [left, right], d='h', gap=24, items='Start', h=f'Max(If({left.name}.Visible, {left.name}.Height, 0), If({right.name}.Visible, {right.name}.Height, 0))')


# ---------------------------------------------------------------------------------------------------------------------------------
# Record card: header, facts strip, sections, footer
# ---------------------------------------------------------------------------------------------------------------------------------
def rec_head(n, title, badge=None, sub=None, actions=(), aw=None, vis=None):
    """Record title 20/28 with its status badge, a small grey line (id, time) under it; actions right (desktop and tablet; the phone has the pinned bar)."""
    tt = [txt(n + 'Tt', title, pt=PT['title'], bold=True, color=INK, fp=1)] + ([badge] if badge else [])
    left = box(n + 'L', [box(n + 'TT', tt, d='h', gap=10, items='Center'), txt(n + 'Ts', sub, pt=PT['small'], color=SUBTLE, vis=f'Len({sub}) > 0') if sub else None],
               d='v', gap=4, fp=f'If({n}.Width >= 600, 1, 0)')
    kids = [left]
    if actions: kids.append(box(n + 'A', list(actions), d='h', gap=8, justify='End', items='Center', w=aw or acts_w(actions), vis=NOTPHONE))
    return rowcol(n, kids, min_w=600, gap=16, pad=(f'If({PHONE}, 0, 20)', f'If({PHONE}, 0, 24)', f'If({PHONE}, 4, 20)', f'If({PHONE}, 0, 24)'), items_row='Start', vis=vis)


def facts_strip(n, cells, vis=None):
    """Up to four label-over-value cells: one row with hairlines between them; a 2 x 2 box on a phone."""
    cs = []
    for i, c in enumerate(cells):
        lbl, val = c[0], c[1]
        cs.append(box(f'{n}{i}', [txt(f'{n}{i}L', lbl if lbl.startswith(('If(', 'Switch(', 'LookUp(', 'Coalesce(')) else f'"{lbl}"', pt=PT['small'], bold=True, color=SUBTLE),
                                  txt(f'{n}{i}V', val, pt=PT['body'], bold=True, color=INK)],
                      d='v', gap=2, pad=(f'If({PHONE}, 12, 14)', f'If({PHONE}, 16, 24)', f'If({PHONE}, 12, 14)', f'If({PHONE}, 16, 24)'), fp=1, vis=c[2] if len(c) > 2 else None))
    while len(cs) < 4: cs.append(None)
    def pair(k, a, b):
        div = El(f'{n}D{k}', 'Label', _place({'Text': '""', 'Fill': LINE2}, w=1, h=f'Max({a.name}.Height, {b.name}.Height)', vis=f'{a.name}.Visible && {b.name}.Visible')) if a and b else None
        return box(f'{n}P{k}', [a, div, b], d='h', items='Start', fp=f'If({NOTPHONE}, 1, 0)') if a else None
    pa, pb = pair('a', cs[0], cs[1]), pair('b', cs[2], cs[3])
    mid = El(f'{n}Dm', 'Label', _place({'Text': '""', 'Fill': LINE2}, w=f'If({NOTPHONE}, 1, 0)', h=f'If({NOTPHONE}, {pa.name}.Height, 1)', vis=f'{pb.name}.Visible')) if pb else None
    r = rowcol(n, [pa, mid, pb], row_if=NOTPHONE, gap=0, items_row='Start', vis=vis)
    r.props['Fill'] = SURFACE
    r.props['BorderColor'] = LINE
    r.props['BorderThickness'] = f'If({PHONE}, 1, 0)'
    for k in ('RadiusTopLeft', 'RadiusTopRight', 'RadiusBottomLeft', 'RadiusBottomRight'): r.props[k] = f'If({PHONE}, 12, 0)'
    return r


def sec(n, title, hint, kids, vis=None, first=False):
    """Settings-page section: title 15/22 and a one-line hint on the left (240 px), the fields on the right. Stacks when narrow; a card of its own on a phone."""
    left = box(n + 'H', [txt(n + 'T', title if title.startswith(('If(', 'LookUp(', 'Coalesce(', 'Switch(')) else f'"{title}"', pt=PT['h3'], bold=True, color=INK),
                         txt(n + 'D', hint if hint.startswith(('If(', 'LookUp(', 'Coalesce(', 'Switch(')) else '"' + hint + '"', pt=PT['label'], color=SUBTLE)], d='v', gap=4, w=240)
    right = box(n + 'F', [k for k in kids if k], d='v', gap=16, fp=f'If({n}R.Width >= 720, 1, 0)')
    row = rowcol(n + 'R', [left, right], min_w=720, gap=24, items_row='Start', pad=GAPX)
    row.props['Fill'] = SURFACE
    row.props['BorderColor'] = LINE
    row.props['BorderThickness'] = f'If({PHONE}, 1, 0)'
    for k in ('RadiusTopLeft', 'RadiusTopRight', 'RadiusBottomLeft', 'RadiusBottomRight'): row.props[k] = 12
    return box(n, [None if first else rule(n + 'Ln', vis=NOTPHONE), row], d='v', vis=vis)


def fieldbox(n, lbl, inp, req=False, help=None, err=None, **place):
    """Label 13/20 semibold muted above the input, then the validation message or the help line (12.5/18)."""
    kids = [txt(n + 'L', '"' + lbl + (' *' if req else '') + '"', pt=PT['label'], bold=True, color=SUBTLE), inp]
    if err: kids.append(txt(n + 'E', err, pt=PT['small'], color=BAD, vis=f'Len({err}) > 0'))
    if help: kids.append(txt(n + 'Hp', help if help.startswith(('If(', 'Switch(')) else '"' + help + '"', pt=PT['small'], color=SUBTLE))
    return box(n + 'F', kids, d='v', gap=4, **place)


def grid(n, items, min_w=480):
    """Fields on a 6-column grid: items = [(element, span)], packed into rows of 6; one column below min_w."""
    rows, cur, tot = [], [], 0
    for el, sp in items:
        if cur and tot + sp > 6: rows.append(cur); cur, tot = [], 0
        cur.append((el, sp)); tot += sp
    if cur: rows.append(cur)
    out = []
    for i, r in enumerate(rows):
        rn = f'{n}{i}'
        kids = []
        for el, sp in r:
            el.props['FillPortions'] = f'If({rn}.Width >= {min_w}, {sp}, 0)'
            kids.append(el)
        rest = 6 - sum(sp for _, sp in r)
        if rest: kids.append(El(rn + 'Pad', 'Label', _place({'Text': '""'}, h=1, fp=f'If({rn}.Width >= {min_w}, {rest}, 0)', vis=f'{rn}.Width >= {min_w}')))
        out.append(rowcol(rn, kids, min_w=min_w, gap=16, items_row='Start'))
    return out


def rec_foot(n, note, left=(), right=(), lw=None, rw=None, vis=None):
    """Footer band repeating the record's actions: a note on the left, destructive actions (outlined red) left of Cancel, the primary action last."""
    kids = [txt(n + 'N', note, pt=PT['label'], color=SUBTLE, fp=1)]
    if left: kids.append(box(n + 'A', list(left), d='h', gap=8, items='Center', w=lw or acts_w(left)))
    if right: kids.append(box(n + 'B', list(right), d='h', gap=8, justify='End', items='Center', w=rw or acts_w(right)))
    f = rowcol(n, kids, min_w=640, gap=12, pad=(14, 24, 14, 24), items_row='Center', vis=vis)
    f.props['Fill'] = HEADFILL
    for k in ('RadiusBottomLeft', 'RadiusBottomRight'): f.props[k] = 12
    return box(n + 'W', [rule(n + 'Ln'), f], d='v', vis=f'{NOTPHONE}' + (f' && ({vis})' if vis else ''))


def record_card(n, kids, vis=None):
    """Record card: one white card (radius 12, hairline) on desktop and tablet; on a phone its sections are cards of their own on the page."""
    c = box(n, [k for k in kids if k], d='v', fill=f'If({PHONE}, {CLEAR}, {SURFACE})', r=12, border=True, gap=f'If({PHONE}, 12, 0)', fp=1, vis=vis)
    c.props['BorderThickness'] = f'If({PHONE}, 0, 1)'
    return c


def pinned_bar(n, btns, vis):
    """Phone: the record's actions in a bar pinned above the bottom navigation (outside the scrolling page)."""
    return box(n, [rule(n + 'Ln'), box(n + 'R', btns, d='h', gap=12, pad=(10, 16, 10, 16), items='Center', h=64)], d='v', fill=SURFACE, vis=vis)


# ---------------------------------------------------------------------------------------------------------------------------------
# Plain-English labels and sections: ONE table for every schema-driven editor (Data Admin, Data Editor screens).
# Fields not listed fall back to CamelCase split into Title Case words (Booking -> Reservation, Utc dropped, Id -> ID, Url -> Link).
# ---------------------------------------------------------------------------------------------------------------------------------
OA_LABEL = {
    'Title': 'Title', 'Email': 'E-mail', 'StaffEmail': 'Staff E-mail', 'StaffAlertEmail': 'Staff Alert E-mail', 'ReplyToEmail': 'Reply-to E-mail', 'FromName': 'Sender Name',
    'MemberId': 'Member', 'FacilityId': 'Facility', 'PlanId': 'Plan', 'BusinessName': 'Business Name', 'ContactName': 'Contact Name', 'CompanyType': 'Company Type',
    'BookingId': 'Reservation ID', 'BookedBy': 'Reserved By', 'BookableByMembers': 'Members Can Reserve', 'ApproveBookings': 'Approve Reservations',
    'MinBookingMinutes': 'Shortest Reservation (Minutes)', 'MaxBookingMinutes': 'Longest Reservation (Minutes)', 'BookingStepMinutes': 'Reservation Step (Minutes)',
    'CancelBookingId': 'Reservation to Cancel', 'ExtendBookingId': 'Reservation to Extend', 'EquipmentIds': 'Equipment', 'EquipmentId': 'Equipment ID',
    'StartUtc': 'Start', 'EndUtc': 'End', 'ActualEndUtc': 'Actual End', 'HourUtc': 'Hour', 'PhotoUrl': 'Photo Link', 'FileUrl': 'File Link', 'PdfUrl': 'PDF Link', 'HostedUrl': 'Invoice Page Link',
    'MinF': 'Lowest Safe (°F)', 'MaxF': 'Highest Safe (°F)', 'AvgF': 'Average (°F)', 'PeakF': 'Peak (°F)', 'ValueF': 'Reading (°F)', 'RawP1': 'Raw Value 1', 'RawP2': 'Raw Value 2', 'RawP3': 'Raw Value 3',
    'PriceCents': 'Price (Cents)', 'CardPriceCents': 'Card Price (Cents)', 'MonthlyCents': 'Monthly Charge (Cents)', 'QuoteCents': 'Quote (Cents)',
    'AmountDueCents': 'Amount Due (Cents)', 'AmountPaidCents': 'Amount Paid (Cents)', 'ExtraHourRate': 'Additional Hour Rate', 'ExtraHours': 'Additional Hours', 'MonthlyHours': 'Hours Each Month',
    'InviteSent': 'Invite Sent', 'InviteAccepted': 'Invite Accepted', 'GroupAdded': 'Added to Members Group', 'IsFSM': 'Food Safety Manager', 'TeamSize': 'Team Size',
    'PayMethod': 'Payment Method', 'PaymentStatus': 'Payment Status', 'CollectionDay': 'Collection Day', 'PlanGroup': 'Plan Group', 'OpenToNew': 'Open to New Members', 'Mobile': 'Mobile Kitchen',
    'DocType': 'Document Type', 'DocStatus': 'Document Status', 'DocNumber': 'Document Number', 'DocKey': 'Document Key', 'RenewalReminderAt': 'Renewal Reminder Sent', 'RenewalReminderStage': 'Renewal Reminder Stage',
    'SupersededBy': 'Replaced By', 'SourceSubmissionId': 'From Submission', 'GroupId': 'Group', 'SortOrder': 'Order', 'UnitName': 'Unit Name', 'UnitType': 'Unit Type',
    'RequestedAt': 'Requested', 'DecidedAt': 'Decided', 'CancelRequestedAt': 'Cancel Asked', 'OnBehalfOf': 'On Behalf Of', 'PeopleCount': 'People', 'ReservationType': 'Reservation Type',
    'ExtensionDecision': 'Additional Hours Decision', 'ExtensionTo': 'Additional Hours Until', 'ExtensionRequestedAt': 'Additional Hours Asked', 'ExtensionConflict': 'Additional Hours Overlap',
    'ExtensionRequestId': 'Additional Hours Request ID', 'ExtendedAt': 'Additional Hours Decided', 'ExtendedBy': 'Additional Hours Decided By',
    'CheckInRemindedAt': 'Check-In Reminder Sent', 'CheckInReminderCount': 'Check-In Reminders', 'MissedCheckInAt': 'Missed Check-In Flagged', 'OutreachAt': 'Check-In Outreach', 'OutreachBy': 'Check-In Outreach By', 'OutreachNote': 'Check-In Outreach Note',
    'ExitFlaggedAt': 'Missed Check-Out Flagged', 'ExitOutreachAt': 'Check-Out Outreach', 'ExitOutreachBy': 'Check-Out Outreach By', 'ExitOutreachNote': 'Check-Out Outreach Note',
    'EntryGraceMinutes': 'Check-In Grace (Minutes)', 'ExitGraceMinutes': 'Check-Out Grace (Minutes)', 'EarlyEntryMinutes': 'Early Entry (Minutes)', 'CleanupMinutes': 'Clean-up (Minutes)',
    'CheckoutAlertMinutes': 'Check-Out Alert (Minutes)', 'MaxCompaniesInKitchen': 'Most Companies in the Kitchen', 'MinPrepTables': 'Fewest Prep Tables', 'TimeZone': 'Time Zone',
    'OverlapNote': 'Decision Note', 'OverlapNotified': 'Overlap Notice Sent', 'DecisionNotified': 'Decision E-mail Sent', 'RemindersSent': 'Reminders Sent', 'EndAlertSentAt': 'End Alert Sent',
    'StripeCustomerId': 'Stripe Customer ID', 'SubscriptionId': 'Stripe Subscription ID', 'StripeAccountId': 'Stripe Account ID', 'StripeStatusAt': 'Stripe Last Checked', 'StripeStatusNote': 'Stripe Status Note',
    'StripeChargesEnabled': 'Stripe Charges Enabled', 'StripePayoutsEnabled': 'Stripe Payouts Enabled', 'StripeDetailsSubmitted': 'Stripe Details Submitted', 'StripeCreated': 'Stripe Created',
    'PaymentsRequired': 'Payments Required', 'StripeBillingOn': 'Stripe Billing', 'DiscountCouponOn': 'Discount Coupon', 'OverageBillingOn': 'Bill Additional Hours', 'MemberEmailsOn': 'Member E-mails',
    'RenewalRemindersOn': 'Renewal Reminders', 'StripeEmailsOn': 'Stripe E-mails', 'SensorsOn': 'Sensors', 'TestToolsOn': 'Test Tools', 'ReservationAlertsOn': 'Reservation Alerts',
    'AutoApproveWhenFree': 'Approve Automatically When Free', 'TrashRoomCode': 'Trash Room Code', 'AllPassed': 'All Passed', 'CriticalFail': 'Critical Failure', 'CriticalCount': 'Critical Items',
    'PriorOpenIssues': 'Open Issues From Prior Shift', 'IncidentLogReviewed': 'Incident Log Reviewed', 'OperatorMemberId': 'Operator (Member)', 'OperatorName': 'Operator Name',
    'TargetMemberId': 'Target Member', 'TargetBusiness': 'Target Business', 'MemberDisplayName': 'Member Name', 'MembersOnSite': 'Members on Site', 'ItemNo': 'Item Number',
    'ChecklistId': 'Checklist', 'ChecklistKey': 'Checklist', 'ItemKey': 'Item Key', 'QuestionKey': 'Question Key', 'RunId': 'Run ID', 'RunDay': 'Run Day', 'HourKey': 'Hour Key', 'HoursKey': 'Hours Key',
    'ThreadId': 'Thread ID', 'ChargeKey': 'Charge Key', 'AudienceValue': 'Audience Detail', 'NoticeId': 'Notice', 'ResourceId': 'Resource', 'FlagSubmissionId': 'Flag Submission',
    'ReservationRequestId': 'Reservation Request ID', 'ViewEnvironment': 'View Sensors', 'ViewPayments': 'View Payments', 'ManageDocuments': 'Manage Documents', 'ManageEquipment': 'Manage Equipment',
    'ManageMembers': 'Manage Members', 'PostNotices': 'Post Notices', 'CertNumber': 'Certificate Number', 'InputKind': 'Answer Kind', 'AppliesTo': 'Applies To', 'AppliesWhen': 'Applies When',
}
OA_LABEL_LIST = {('AvenueApplicants', 'Email'): 'Sign-in E-mail', ('AvenueMembers', 'MemberId'): 'Sign-in E-mail', ('AvenueEquipment', 'Title'): 'Name', ('AvenuePlans', 'PlanId'): 'Plan ID',
                 ('AvenueNotices', 'Title'): 'Heading', ('AvenueNoticeDrafts', 'Title'): 'Heading'}
# One sentence beside each on/off switch (what turning it on means). Steps (OA_STEPS) use the same sentence.
OA_HELP = {
    'Active': 'Off hides it from new use; the row is kept and can be turned on again.',
    'InviteSent': 'The site invitation e-mail has been sent.', 'InviteAccepted': 'The member accepted the invitation.', 'GroupAdded': 'The member is in the members group and can open the portal.',
    'OpenToNew': 'New members can choose this plan.', 'BookableByMembers': 'Members can reserve this unit in the portal.', 'Pinned': 'Shown at the top of the notices list.',
    'Verified': 'Staff checked this document.', 'Mobile': 'A mobile kitchen: the vehicle documents apply.', 'Critical': 'A No or Fail must be explained.', 'CriticalFail': 'A critical item failed.',
    'AllPassed': 'Every answer passed.', 'IsFSM': 'This person holds a food safety manager certificate.', 'IncidentLogReviewed': 'The incident log was reviewed on this run.',
    'PriorOpenIssues': 'Issues were still open from the shift before.',
    'ApproveBookings': 'Shows the buttons to approve and decline reservations.', 'ManageDocuments': 'Shows the buttons to verify documents and edit checklists.',
    'ManageEquipment': 'Shows the buttons to edit equipment and dining tables.', 'ManageMembers': 'Shows the buttons to edit members, plans and switches.',
    'PostNotices': 'Shows the buttons to write and publish notices.', 'ViewPayments': 'Shows the payment screens.', 'ViewEnvironment': 'Shows the sensor screens.',
    'PaymentsRequired': 'Members must pay before they can reserve.', 'StripeBillingOn': 'Invoices and card payments go through Stripe (test mode).',
    'DiscountCouponOn': 'The 100% discount coupon applies to plan prices.', 'OverageBillingOn': 'Hours over the plan are billed.', 'MemberEmailsOn': 'Avenue e-mails members about their reservations and documents.',
    'RenewalRemindersOn': 'Members get reminders before a document expires.', 'StripeEmailsOn': 'Stripe sends its own receipts and invoice e-mails.', 'SensorsOn': 'Sensor readings are shown and alerts run.',
    'TestToolsOn': 'Shows the test tools, such as resetting a test member.', 'ReservationAlertsOn': 'Staff get alerts about reservations.',
    'AutoApproveWhenFree': 'Requests are approved at once when everything is free. Needs client confirmation.',
    'StripeChargesEnabled': 'Stripe reports the account can take payments.', 'StripePayoutsEnabled': 'Stripe reports the account can receive payouts.', 'StripeDetailsSubmitted': 'The account details were sent to Stripe.',
}
OA_STEPS = {'AvenueApplicants': ['InviteSent', 'InviteAccepted', 'GroupAdded']}
# Curated sections (list -> [(title, hint, fields)]); the remaining fields go to the generic sections below, in schema order.
OA_SECTIONS = {
    'AvenueApplicants': [('Business and Contact', 'Who applied and how to reach them.', ['BusinessName', 'ContactName', 'Email', 'Phone', 'TeamSize']),
                         ('Plan and Billing', 'What the member will pay and when.', ['PlanId', 'PayMethod', 'CollectionDay']),
                         ('Onboarding', 'Where the application stands. Turn each step on when it is done.', ['Stage', 'Source', 'InviteSent', 'InviteAccepted', 'GroupAdded']),
                         ('Note', 'Anything staff should know about this application.', ['Note'])],
    'AvenueMembers': [('Business', 'The member business and its plan.', ['BusinessName', 'MemberId', 'CompanyType', 'PlanId', 'Mobile']),
                      ('Status', 'Whether the member can use the portal, and why it changed.', ['Status', 'ChangeReason']),
                      ('Billing', 'How the member pays.', ['PayMethod', 'PaymentStatus', 'CollectionDay', 'StripeCustomerId', 'SubscriptionId'])],
    'AvenuePlans': [('Plan', 'Its name, group and who can join it.', ['PlanId', 'Title', 'PlanGroup', 'OpenToNew', 'Active']),
                    ('Hours and Price', 'What the plan includes and costs.', ['MonthlyHours', 'ExtraHourRate', 'PriceCents', 'CardPriceCents'])],
    'AvenueEquipment': [('Unit', 'What it is and where it is.', ['Title', 'EquipmentId', 'Kind', 'Category', 'Location', 'GroupId', 'SortOrder']),
                        ('What Members See', 'The photo and description in the portal.', ['PhotoUrl', 'Description']),
                        ('Availability', 'Whether members can reserve it.', ['Active', 'BookableByMembers'])],
    'AvenueBookings': [('Reservation', 'Who reserved what, and when.', ['MemberId', 'Space', 'EquipmentIds', 'PeopleCount', 'ReservationType', 'StartUtc', 'EndUtc', 'ActualEndUtc']),
                       ('Decision', 'Its status and how it was decided.', ['Status', 'RequestedAt', 'DecidedBy', 'DecidedAt', 'CancelRequestedAt', 'OverlapNote', 'BookedBy']),
                       ('Additional Hours', 'A request for more time and its decision.', ['ExtensionTo', 'ExtensionRequestedAt', 'ExtensionRequestId', 'ExtensionConflict', 'ExtensionDecision', 'ExtendedBy', 'ExtendedAt'])],
    'AvenueStaffCapabilities': [('Person', 'Who this row is for.', ['StaffEmail', 'Title', 'Note']),
                                ('What They Can Do', 'Each switch shows or hides buttons for this person.', ['ApproveBookings', 'ManageDocuments', 'ManageEquipment', 'ManageMembers', 'PostNotices', 'ViewPayments', 'ViewEnvironment'])],
    'AvenueMemberDocuments': [('Document', 'Whose document it is and its dates.', ['MemberId', 'DocType', 'DocNumber', 'IssueDate', 'ExpiryDate']),
                              ('Review', 'Whether staff accepted it.', ['DocStatus', 'Verified', 'VerifiedBy', 'VerifiedAt', 'RejectedAt', 'RejectedBy', 'RejectedReason'])],
    'AvenueNotices': [('Notice', 'What members read.', ['Title', 'Body', 'Category', 'Pinned']),
                      ('Publishing', 'When it shows and who sees it.', ['PublishAt', 'PublishedAt', 'ExpiresAt', 'Audience', 'AudienceValue', 'Active'])],
    'AvenueFacilities': [('Reservation Rules', 'Limits and time windows every reservation follows.', ['MinBookingMinutes', 'MaxBookingMinutes', 'BookingStepMinutes', 'EarlyEntryMinutes', 'CleanupMinutes',
                         'CheckoutAlertMinutes', 'EntryGraceMinutes', 'ExitGraceMinutes', 'MaxCompaniesInKitchen', 'MinPrepTables', 'TimeZone'])],
    'AvenueSensors': [('Unit', 'Which unit the sensor watches.', ['UnitName', 'UnitType', 'Room', 'EquipmentId', 'Model']), ('Safe Range', 'Readings outside it are excursions.', ['MinF', 'MaxF'])],
}
OA_GENERIC = [('Details', 'The main facts of this row.'), ('Dates and Times', 'When things happened or are due, in your time zone.'), ('Switches', 'Turn each one on or off.'),
              ('Notes', 'Longer text.'), ('Record and Links', 'This row\'s id and the ids that tie it to other lists. Change them only to fix a mistake.')]
OA_NAME = {'AvenueApplicants': 'BusinessName', 'AvenueMembers': 'BusinessName', 'AvenueSensors': 'UnitName', 'AvenueTeamMembers': 'PersonName', 'AvenueEquipment': 'Title',
           'AvenueNotices': 'Title', 'AvenueNoticeDrafts': 'Title', 'AvenueSupportCases': 'Subject', 'AvenueStaffCapabilities': 'StaffEmail', 'AvenueDiningTables': 'Title'}
OA_FACTS = {'AvenueApplicants': ['PlanId', 'PayMethod', 'CollectionDay', 'TeamSize'], 'AvenueMembers': ['Status', 'PlanId', 'PayMethod', 'CollectionDay'],
            'AvenueBookings': ['StartUtc', 'EndUtc', 'Space', 'Status'], 'AvenuePlans': ['MonthlyHours', 'PriceCents', 'PlanGroup', 'Active'],
            'AvenueEquipment': ['Category', 'Location', 'Active', 'BookableByMembers'], 'AvenueMemberDocuments': ['DocType', 'ExpiryDate', 'DocStatus', 'Verified']}


def oa_label(L, n):
    if (L, n) in OA_LABEL_LIST: return OA_LABEL_LIST[(L, n)]
    if n in OA_LABEL: return OA_LABEL[n]
    w = re.sub(r'(?<=[a-z0-9])(?=[A-Z])|(?<=[A-Z])(?=[A-Z][a-z])', ' ', n)
    w = re.sub(r'\s*Utc$', '', w).replace('Booking', 'Reservation').replace('Booked', 'Reserved')
    w = re.sub(r'\bId\b', 'ID', w); w = re.sub(r'\bIds\b', 'IDs', w); w = re.sub(r'\bUrl\b', 'Link', w); w = re.sub(r'\bCents\b', '(Cents)', w)
    return tc(w)


def _is_link(n, key):
    return n == key or n == 'FacilityId' or (n.endswith(('Id', 'Key')) and n not in OA_NAME.values())


def oa_layout(L, key, fields):
    """fields = [(name, T)]  ->  ([(name, section index, width class)], [(title, hint, steps?)]). Width: s = span 2, m = span 3, l = span 6, p = step row."""
    names = [n for n, _ in fields]
    T = dict(fields)
    secs, place, used = [], [], set()
    steps = set(OA_STEPS.get(L, []))
    def W(n):
        if n in steps: return 'p'
        return {'x': 'l', 't': 'm', 'b': 'm'}.get(T[n], 's')
    for title, hint, fl in OA_SECTIONS.get(L, []):
        got = [n for n in fl if n in T and n not in used]
        if not got: continue
        secs.append((title, hint, any(n in steps for n in got)))
        for n in got: place.append((n, len(secs), W(n))); used.add(n)
    rest = [n for n in names if n not in used]
    buckets = [[n for n in rest if T[n] in ('t', 'c', 'n') and not _is_link(n, key)], [n for n in rest if T[n] in ('dd', 'dt')], [n for n in rest if T[n] == 'b'],
               [n for n in rest if T[n] == 'x'], [n for n in rest if T[n] in ('t', 'c', 'n') and _is_link(n, key)]]
    for (title, hint), b in zip(OA_GENERIC, buckets):
        if not b: continue
        if any(s[0] == title for s in secs): title = 'More ' + title      # a curated section already has this name
        secs.append((title, hint, False))
        for n in b: place.append((n, len(secs), W(n)))
    return place, secs


def oa_facts(L, key, fields):
    """Up to four key facts of a list: curated, else the first short fields (choice, number, date, switch)."""
    T = dict(fields)
    f = [n for n in OA_FACTS.get(L, []) if n in T]
    if not f: f = [n for n, t in fields if t in ('c', 'n', 'dd', 'b') and not _is_link(n, key)][:4]
    return f[:4]


def oa_fact_val(src, n, t):
    """A field shown as words in the facts strip (a snapshot of the saved row)."""
    v = f'{src}.{n}'
    return {'t': f'Coalesce({v}, "")', 'x': f'Coalesce({v}, "")', 'n': f'Coalesce(Text({v}), "")', 'b': f'If(Coalesce({v}, false), "Yes", "No")',
            'dd': f'Coalesce(Text({v}, "mmm d, yyyy"), "")', 'dt': f'Coalesce(Text({v}, "mmm d, yyyy h:mm AM/PM"), "")', 'c': f'Coalesce({v}.Value, "")'}[t]


def _lit(s): return '"' + s.replace('"', '""') + '"'


# ---------------------------------------------------------------------------------------------------------------------------------
# Schema-driven record editor: the fields live in a collection (one record per field: N name, L label, T type, R required, O choices,
# V value as text, S section slot, W width class, H help). Section titles in a second collection (K slot, T title, H hint).
# Section slots are shared by every list on the screen; a slot shows only when the open list has that section.
# ---------------------------------------------------------------------------------------------------------------------------------
def ce_err(r, tried):
    return (f'If(!IsBlank({r}.V) && {r}.T = "n" && !IsNumeric({r}.V), "Enter a number.", '
            f'!IsBlank({r}.V) && {r}.T = "dd" && !IsMatch({r}.V, "^\\d{{4}}-\\d{{2}}-\\d{{2}}$"), "Use the format yyyy-mm-dd.", '
            f'!IsBlank({r}.V) && {r}.T = "dt" && !IsMatch({r}.V, "^\\d{{4}}-\\d{{2}}-\\d{{2}} ([01]\\d|2[0-3]):[0-5]\\d$"), "Use the format yyyy-mm-dd hh:mm.", '
            f'{r}.T = "t" && Len({r}.V) > 255, "At most 255 characters.", '
            f'{r}.T = "c" && !IsBlank({r}.V) && !({r}.V in Split({r}.O, "|")), "Choose one of the listed values.", '
            f'{tried} && {r}.R && IsBlank(Trim({r}.V)), "Required.", "")')


def oa_rec(L, f, src, slot, wcls):
    """One field record. src = the row (ThisItem) or None for a new row (V = the default)."""
    n, lbl, T, req, opts, dflt = f
    if src is None: v = _lit(dflt)
    else:
        v = {'t': f'Coalesce({src}.{n}, "")', 'x': f'Coalesce({src}.{n}, "")', 'n': f'Coalesce(Text({src}.{n}), "")', 'b': f'Text(Coalesce({src}.{n}, false))',
             'dd': f'Coalesce(Text({src}.{n}, "yyyy-mm-dd"), "")', 'dt': f'Coalesce(Text({src}.{n}, "yyyy-mm-dd hh:mm"), "")', 'c': f'Coalesce({src}.{n}.Value, "")'}[T]
    return ('{N:' + _lit(n) + ',L:' + _lit(lbl) + ',T:"' + T + '",R:' + ('true' if req else 'false') + ',O:' + _lit(opts) + ',V:' + v +
            ',S:' + str(slot) + ',W:"' + wcls + '",H:' + _lit(OA_HELP.get(n, '')) + '}')


def oa_facts_load(L, key, fields, src, fcoll):
    """ClearCollect of the facts snapshot (up to four label/value records) of one row."""
    fd = {f[0]: f for f in fields}
    fk = oa_facts(L, key, [(f[0], f[2]) for f in fields])
    frecs = ['{I:' + str(i + 1) + ',L:' + _lit(fd[n][1]) + ',V:' + (oa_fact_val(src, n, fd[n][2]) if src else '""') + '}' for i, n in enumerate(fk)]
    return f'ClearCollect({fcoll}, ' + ', '.join(frecs or ['{I:0,L:"",V:""}']) + ')'


def oa_load(L, key, fields, src, coll, scoll, fcoll):
    """ClearCollect of the field records, the section titles and the facts snapshot for one list."""
    place, secs = oa_layout(L, key, [(f[0], f[2]) for f in fields])
    fd = {f[0]: f for f in fields}
    recs = [oa_rec(L, fd[n], src, s, w) for n, s, w in place]
    srecs = ['{K:' + str(i + 1) + ',T:' + _lit(t) + ',H:' + _lit(h) + '}' for i, (t, h, _) in enumerate(secs)]
    return (f'ClearCollect({coll}, ' + ', '.join(recs) + f'); ClearCollect({scoll}, ' + ', '.join(srecs) + '); ' + oa_facts_load(L, key, fields, src, fcoll))


OA_SCHEMA = {l['title']: l for l in json.load(open(os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', '..', 'schema', 'lists.v2.json'), encoding='utf-8'))['lists']}


def oa_field(L, n, req=False):
    """(name, label, T, required, choices, default) of one column, typed from schema/lists.v2.json (Title and unknown columns are text)."""
    f = next((x for x in OA_SCHEMA.get(L, {}).get('fields', []) if x['name'] == n), None)
    ty = f['type'] if f else 'Text'
    T = {'Text': 't', 'Note': 'x', 'Number': 'n', 'Boolean': 'b', 'Choice': 'c'}.get(ty) or ('dd' if f.get('dateOnly') else 'dt')
    opts = '|'.join(f['choices']) if ty == 'Choice' else ''
    dflt = ('true' if f.get('default') else 'false') if ty == 'Boolean' else ('' if not f or f.get('default') is None or ty != 'Number' else str(f['default']))
    return (n, oa_label(L, n), T, req, opts, dflt)


def oa_nslots(lists):
    """Section slots a screen needs: the most sections any of its lists has."""
    return max(len(oa_layout(L, k, [(f[0], f[2]) for f in fs])[1]) for L, k, fs in lists)


def _fgal(g, coll, slot, wcls, wrap, tried, can):
    TW = 'Parent.TemplateWidth'
    W = f'({TW} - 16)'
    upd = f'UpdateIf({coll}, N = ThisItem.N, {{V: Self.Text}})'
    dm = f'If({can}, DisplayMode.Edit, DisplayMode.View)'
    if wcls == 'p':      # step rows: switch, step name and sentence, Done / To Do
        kids = [El(g + 'Tg', 'Classic/Toggle', {**TOG_STYLE, 'Default': 'ThisItem.V = "true"', 'X': 12, 'Y': 16, 'Width': 96, 'Height': 32, 'Size': PT['body'], 'Font': V2_FONT,
                                                'TrueText': '"On"', 'FalseText': '"Off"', 'DisplayMode': dm, 'OnChange': f'UpdateIf({coll}, N = ThisItem.N, {{V: If(Self.Value, "true", "false")}})'}),
                gtxt(g + 'T', 'ThisItem.L', 120, 12, f'{TW} - 120 - 100', bold=True),
                gtxt(g + 'H', 'ThisItem.H', 120, 34, f'{TW} - 120 - 100', pt=PT['label'], color=SUBTLE),
                gpill(g + 'B', 'If(ThisItem.V = "true", "Done", "To Do")', 'If(ThisItem.V = "true", "ok", "mute")', ['Done', 'To Do'], f'{TW} - 12 - {tpx("To Do", PT["pill"], True) + 24}', 20)]
        ts = 64
        e = gal(g, f'Filter({coll}, S = {slot}, W = "p")', ts, kids)
        return e
    multi = wcls == 'l'
    ih = 72 if multi else HH
    my = f'24 + {ih} + 4' if multi else f'24 + If({PHONE}, 44, 36) + 4'
    lab = El(g + 'L', 'Label', {'Text': 'ThisItem.L & If(ThisItem.R, " *", "")', 'X': 0, 'Y': 0, 'Width': W, 'Height': 20, 'Size': PT['label'], 'Font': V2_FONT, 'Color': SUBTLE,
                                'FontWeight': 'FontWeight.Semibold', 'Wrap': 'false', 'PaddingTop': 0, 'PaddingBottom': 0, 'PaddingLeft': 0, 'PaddingRight': 0, 'VerticalAlign': 'VerticalAlign.Middle'})
    inp = {'Default': 'ThisItem.V', 'HintText': 'Switch(ThisItem.T, "dd", "yyyy-mm-dd", "dt", "yyyy-mm-dd hh:mm", "n", "Number", "")', 'X': 0, 'Y': 24, 'Width': W, 'Height': ih,
           'Size': PT['body'], 'Font': V2_FONT, 'BorderColor': INPUTLINE, 'BorderThickness': 1, 'Color': TEXT, 'Fill': SURFACE, 'HoverBorderColor': INK, 'FocusedBorderColor': INK, 'FocusedBorderThickness': 2,
           'HoverFill': SURFACE, 'PressedFill': SURFACE, 'RadiusTopLeft': 8, 'RadiusTopRight': 8, 'RadiusBottomLeft': 8, 'RadiusBottomRight': 8, 'PaddingLeft': 12,
           'OnChange': upd, 'Mode': 'TextMode.MultiLine' if multi else 'TextMode.SingleLine', 'DisplayMode': dm}
    if not multi: inp['Visible'] = 'ThisItem.T <> "c" && ThisItem.T <> "b"'
    kids = [lab, El(g + 'T', 'Classic/TextInput', inp)]
    if not multi:
        kids.append(El(g + 'C', 'Classic/DropDown', {**DD_STYLE, 'Items': 'Split(If(ThisItem.R, "", "|") & ThisItem.O, "|")', 'Default': 'ThisItem.V', 'X': 0, 'Y': 24, 'Width': W, 'Height': HH,
                                                     'Size': PT['body'], 'Font': V2_FONT, 'PaddingRight': f'If({PHONE}, 44, 36) + 8', 'Visible': 'ThisItem.T = "c"', 'DisplayMode': dm,
                                                     'OnChange': f'UpdateIf({coll}, N = ThisItem.N, {{V: Self.Selected.Value}})'}))
        kids.append(El(g + 'B', 'Classic/Toggle', {**TOG_STYLE, 'Default': 'ThisItem.V = "true"', 'X': 0, 'Y': 26, 'Width': 96, 'Height': 32, 'Size': PT['body'], 'Font': V2_FONT, 'TrueText': '"On"',
                                                   'FalseText': '"Off"', 'Visible': 'ThisItem.T = "b"', 'DisplayMode': dm, 'OnChange': f'UpdateIf({coll}, N = ThisItem.N, {{V: If(Self.Value, "true", "false")}})'}))
        kids.append(El(g + 'Bd', 'Label', {'Text': 'ThisItem.H', 'X': 108, 'Y': 24, 'Width': f'{W} - 108', 'Height': 40, 'Size': PT['small'], 'Font': V2_FONT, 'Color': SUBTLE, 'Wrap': 'true', 'AutoHeight': 'true',
                                           'PaddingTop': 0, 'PaddingBottom': 0, 'PaddingLeft': 0, 'PaddingRight': 0, 'VerticalAlign': 'VerticalAlign.Top', 'Visible': 'ThisItem.T = "b"'}))
    err = ce_err('ThisItem', tried)
    kids.append(El(g + 'E', 'Label', {'Text': f'If({err} <> "", {err}, ThisItem.T = "b", "", ThisItem.H)', 'X': 0, 'Y': my, 'Width': W, 'Height': 18, 'Size': PT['small'], 'Font': V2_FONT,
                                      'Color': f'If({err} <> "", {BAD}, {SUBTLE})', 'Wrap': 'false', 'PaddingTop': 0, 'PaddingBottom': 0, 'PaddingLeft': 0, 'PaddingRight': 0,
                                      'VerticalAlign': 'VerticalAlign.Middle'}))
    ts = 124 if multi else f'If({PHONE}, 100, 92)'
    wc = f'If({PHONE}, 1, {wrap})'
    e = gal(g, f'Filter({coll}, S = {slot}, W = "{wcls}")', ts, kids, sep=False)
    e.props['WrapCount'] = wc
    e.props['Height'] = f'RoundUp(CountRows(Self.AllItems) / {wc}, 0) * ({ts})'
    return e


def oa_editor(p, coll, scoll, nslots, tried, can='true', vis=None):
    """Section slots of the record editor (see above). Returns the section elements for rec_card()."""
    out = []
    for k in range(1, nslots + 1):
        S = f'LookUp({scoll}, K = {k})'
        n_p = f'CountRows(Filter({coll}, S = {k}, W = "p"))'
        n_d = f'CountRows(Filter({coll}, S = {k}, W = "p", V = "true"))'
        prog = box(f'{p}S{k}Pg', [txt(f'{p}S{k}PgT', f'{n_d} & " of " & {n_p} & " steps done"', pt=PT['label'], color=SUBTLE, one_line=True, w=130),
                                  box(f'{p}S{k}Tr', [El(f'{p}S{k}TrF', 'Label', _place({'Text': '""', 'Fill': INK}, w=f'Parent.Width * {n_d} / Max(1, {n_p})', h=6, ain='Start'))],
                                      d='h', fill=_c('E8ECEF'), r=3, h=6, fp=1)], d='h', gap=12, items='Center', vis=f'{n_p} > 0')
        steps = box(f'{p}S{k}Sp', [_fgal(f'{p}g{k}p', coll, k, 'p', 1, tried, can)], d='v', r=10, border=True, vis=f'{n_p} > 0')
        kids = [prog, steps]
        for w, wrap in (('s', 3), ('m', 2), ('l', 1)):
            g = _fgal(f'{p}g{k}{w}', coll, k, w, wrap, tried, can)
            g.props['Visible'] = f'CountRows(Filter({coll}, S = {k}, W = "{w}")) > 0'
            kids.append(g)
        out.append(sec(f'{p}S{k}', f'Coalesce({S}.T, "")', f'Coalesce({S}.H, "")', kids, vis=f'!IsBlank({S})' + (f' && ({vis})' if vis else ''), first=(k == 1)))
    return out


def oa_facts_strip(n, fcoll, vis):
    return facts_strip(n, [(f'Coalesce(LookUp({fcoll}, I = {i}).L, "")', f'Coalesce(LookUp({fcoll}, I = {i}).V, "") & If(IsBlank(LookUp({fcoll}, I = {i}).V) || LookUp({fcoll}, I = {i}).V = "", "Not Set", "")',
                      f'!IsBlank(LookUp({fcoll}, I = {i}))') for i in range(1, 5)], vis=vis)


def oa_value(coll, f):
    """A field's typed value from the editor collection, for Patch."""
    n, lbl, T, req, opts, dflt = f
    v = f'LookUp({coll}, N = ' + _lit(n) + ').V'
    return {'t': f'Left(Trim({v}), 255)', 'x': f'Trim({v})', 'n': f'If(IsBlank({v}), Blank(), Value({v}))', 'b': f'{v} = "true"', 'dd': f'If(IsBlank({v}), Blank(), DateValue({v}))',
            'dt': f'If(IsBlank({v}), Blank(), DateTimeValue({v}))', 'c': f'If(IsBlank({v}), Blank(), {{Value: {v}}})'}[T]


def oa_err_count(coll, tried='true'):
    return f'CountRows(Filter({coll}, ' + ce_err('ThisRecord', tried) + ' <> ""))'
