# Client modules of 29 Nov 2026 (docs/STAFF_MODULES_29NOV.md). exec()'d at the end of gen.py, so it shares gen.py's helpers and globals.
# Lists marked [PROPOSED] are defined in schema/staff-checklists.proposed.json. Nothing here was pasted into Studio or run.
CAP = CAN('ManageDocuments')          # usability gate only (Q-15); real enforcement is the staff-only list permission
RUN_LISTS = 'AvenueStaffChecklistRuns'
BADV = '["no", "fail", "nc", "false"]'  # answers that count as a finding (member and staff checklists)

def _hdr(p, scr, title, refresh):
    return [button('%sBack' % p, 'Back to More', 20, 60, 140, 34, 'Navigate(Screen12)'),
            head('%sHead' % p, '"%s"' % title, 180, 60, 600, 20),
            button2('%sRefresh' % p, 'Refresh', 1190, 60, 140, 34, refresh)]

def _opt(p, i, text, x, ans_expr, sel_fill, enabled):
    """One answer button inside an item row. Text empty = hidden."""
    return ('%sO%d' % (p, i), 'Classic/Button', {'Text': text, 'Visible': '!IsBlank(Self.Text)', 'X': x, 'Y': 52, 'Width': 78, 'Height': 32, 'Size': 11, **_RAD,
        'Fill': 'If(%s = Self.Text, %s, %s)' % (ans_expr, sel_fill, SURFACE), 'Color': TEXT, 'BorderColor': BORDER, 'BorderThickness': 1,
        'HoverFill': CREAM, 'DisabledFill': BORDER, 'DisplayMode': enabled, 'OnSelect': 'SAVE(Self.Text)'})

# ---------- KOS daily operations (Screen25) and Food compliance (Screen26): one generator, two checklists ----------
def run_screen(p, scr, key, title, fname, operator):
    parts = nav(p, 'Screen12', title)
    global _DY
    _DY = cy(scr) - 60
    TODAY = f_local('Now()', 'yyyy-mm-dd')
    RUN = f'{p}Runs.Selected'
    OPEN = f'(!IsBlank({RUN}) && {RUN}.Status.Value = "Open")'
    EN = f'If({OPEN} && {CAP}, DisplayMode.Edit, DisplayMode.Disabled)'
    ITEMS = f'Filter(AvenueStaffChecklistItems, FacilityId = {FAC}, ChecklistKey.Value = "{key}", Active = true)'
    ANS_ALL = f'Filter(AvenueStaffChecklistAnswers, RunId = {RUN}.RunId)'
    BAD = 'Answer = "No" || Answer = "Fail" || Answer = "NC"'
    A = f'LookUp(AvenueStaffChecklistAnswers, RunId = {RUN}.RunId && ItemKey = ThisItem.ItemKey)'
    parts += _hdr(p, scr, title, f'Refresh({RUN_LISTS}); Refresh(AvenueStaffChecklistAnswers); Refresh(AvenueStaffChecklistItems)')
    # --- start panel ---
    parts.append(panel(f'{p}StartPanel', 20, 104, 1310, 92))
    parts.append(label(f'{p}Who', '"Signed in as " & User().Email & ". Runs are written to staff-only lists."', 36, 110, 700, 20, Size=11, Color=SUBTLE))
    if operator:
        parts.append(ctl(f'{p}Op', 'Classic/DropDown', {'Items': f'SortByColumns(Filter(AvenueMembers, FacilityId = {FAC}, Status.Value = "Active"), "BusinessName", SortOrder.Ascending)',
                                                       'X': 36, 'Y': 138, 'Width': 380, 'Height': 36}))
        parts.append(hint(f'{p}OpHint', '"Operator / business for this shift (pick the member)"', 426, 144, 420))
        mine = f'!IsBlank(LookUp({RUN_LISTS}, FacilityId = {FAC} && ChecklistKey.Value = "{key}" && RunDay = {TODAY} && OperatorMemberId = {p}Op.Selected.MemberId && Status.Value = "Open"))'
        ok_start = f'!IsBlank({p}Op.Selected) && !{mine}'
        extra = f'OperatorMemberId: {p}Op.Selected.MemberId, OperatorName: {p}Op.Selected.BusinessName'
    else:
        parts.append(ctl(f'{p}Fs', 'Classic/DropDown', {'Items': '["Normal Operations", "Restricted", "Maintenance Mode"]', 'X': 36, 'Y': 138, 'Width': 200, 'Height': 36}))
        parts.append(ctl(f'{p}On', 'Classic/TextInput', {'Default': '""', 'HintText': '"Active members on site at shift start"', 'X': 246, 'Y': 138, 'Width': 300, 'Height': 36}))
        parts.append(label(f'{p}PriorCap', '"Open issues from prior shift"', 556, 130, 150, 14, Size=10, Color=SUBTLE))
        parts.append(ctl(f'{p}Prior', 'Classic/Toggle', {'Default': 'false', 'X': 556, 'Y': 146, 'Width': 100, 'Height': 28}))
        parts.append(label(f'{p}IncCap', '"Incident log reviewed"', 666, 130, 150, 14, Size=10, Color=SUBTLE))
        parts.append(ctl(f'{p}Inc', 'Classic/Toggle', {'Default': 'false', 'X': 666, 'Y': 146, 'Width': 100, 'Height': 28}))
        mine = f'!IsBlank(LookUp({RUN_LISTS}, FacilityId = {FAC} && ChecklistKey.Value = "{key}" && RunDay = {TODAY} && Status.Value = "Open"))'
        ok_start = f'!{mine}'
        extra = f'FacilityStatus: {p}Fs.Selected.Value, MembersOnSite: Trim({p}On.Text), PriorOpenIssues: {p}Prior.Value, IncidentLogReviewed: {p}Inc.Value'
    parts.append(button(f'{p}Start', "Start today's run", 1060, 138, 250, 38,
        f'With({{rid: "{p}-" & Text(GUID())}}, IfError(Set(var{p}Sel, Patch({RUN_LISTS}, Defaults({RUN_LISTS}), {{Title: rid, FacilityId: {FAC}, RunId: rid, ChecklistKey: {{Value: "{key}"}}, RunDay: {TODAY}, '
        f'StaffEmail: User().Email, Status: {{Value: "Open"}}, {extra}}})); Refresh({RUN_LISTS}); Notify("Run started. Pick it in the list and answer by section.", NotificationType.Success), Notify("Could not start the run.", NotificationType.Error)))',
        DisplayMode=f'If({ok_start} && {CAP}, DisplayMode.Edit, DisplayMode.Disabled)'))
    # --- history ---
    parts.append(head(f'{p}HistHead', '"Runs (newest first)"', 20, 206, 400, 16))
    parts.append(gallery(f'{p}Runs', f'SortByColumns(Filter({RUN_LISTS}, FacilityId = {FAC}, ChecklistKey.Value = "{key}"), "RunDay", SortOrder.Descending, "Created", SortOrder.Descending)', 20, 240, 640, 500, 72, [
        child(f'{p}RunT', 'ThisItem.RunDay & " · " & ' + ('Coalesce(ThisItem.OperatorName, "operator not set")' if operator else 'Coalesce(ThisItem.StaffEmail, "-")'), 8, 4, 480, 28, FontWeight=SEMI),
        child(f'{p}RunM', f'"By " & ThisItem.StaffEmail & " · " & Text(CountRows(Filter(AvenueStaffChecklistAnswers, RunId = ThisItem.RunId))) & " of " & Text(CountRows({ITEMS})) & " answered · " & '
                          'Text(CountRows(Filter(AvenueStaffChecklistAnswers, RunId = ThisItem.RunId, Answer = "No" || Answer = "Fail" || Answer = "NC"))) & " finding(s)"', 8, 34, 620, 22, Size=11, Color=SUBTLE),
        status_pill(f'{p}RunP', 'ThisItem.Status.Value', ['Open'], ['Signed off'], 496, 4, 128)]))
    parts.append(hint(f'{p}NoRuns', '"No runs yet. Start one above."', 28, 250, 600, Visible=f'CountRows(Filter({RUN_LISTS}, FacilityId = {FAC}, ChecklistKey.Value = "{key}")) = 0'))
    # --- selected run ---
    parts.append(label(f'{p}SelHead', f'If(IsBlank({RUN}), "Select a run", {RUN}.RunDay & " · " & {RUN}.StaffEmail & " · " & {RUN}.Status.Value & If(IsBlank({RUN}.OperatorName), "", " · " & {RUN}.OperatorName))', 690, 206, 640, 28, FontWeight=SEMI))
    if not operator:
        parts.append(hint(f'{p}ShiftInfo', f'If(IsBlank({RUN}), "", "Facility status: " & Coalesce({RUN}.FacilityStatus, "-") & " · members on site: " & Coalesce({RUN}.MembersOnSite, "-") & " · prior open issues: " & If({RUN}.PriorOpenIssues, "yes", "no") & " · incident log reviewed: " & If({RUN}.IncidentLogReviewed, "yes", "no"))', 690, 234, 640, 20))
    parts.append(ctl(f'{p}Sec', 'Classic/DropDown', {'Items': f'Distinct(SortByColumns({ITEMS}, "SortOrder", SortOrder.Ascending), Section)', 'X': 690, 'Y': 258, 'Width': 430, 'Height': 34, 'Visible': f'!IsBlank({RUN})'}))
    SECF = f'{ITEMS}'
    parts.append(label(f'{p}SecProg', f'If(IsBlank({RUN}), "", Text(CountRows(Filter({ANS_ALL}, Section = {p}Sec.Selected.Value))) & " of " & Text(CountRows(Filter({ITEMS}, Section = {p}Sec.Selected.Value))) & " answered here")', 1130, 262, 200, 26, Size=11, Color=SUBTLE))
    SAVE = (f'With({{r: {RUN}, ex: {A}}}, IfError(Patch(AvenueStaffChecklistAnswers, If(IsBlank(ex), Defaults(AvenueStaffChecklistAnswers), ex), {{Title: r.RunId & "|" & ThisItem.ItemKey, FacilityId: {FAC}, RunId: r.RunId, ItemKey: ThisItem.ItemKey, '
            f'Section: ThisItem.Section, Critical: ThisItem.Critical, Answer: ANSX, Value: Trim({p}IVal.Text), AnsweredBy: User().Email, AnsweredAt: Now()}}); true, Notify("Could not save this answer.", NotificationType.Error)))')
    R = 'ThisItem.Response.Value'
    ans = f'Coalesce({A}.Answer, "")'
    kids = [child(f'{p}IQ', 'If(ThisItem.Critical, "● CRITICAL  ", "") & ThisItem.ItemNo & "  " & ThisItem.Prompt', 8, 4, 620, 44, Size=11, FontWeight='If(ThisItem.Critical, FontWeight.Bold, FontWeight.Normal)',
                  Color=f'If(ThisItem.Critical, {BAD_C}, {TEXT})')]
    opts = [('1', f'Switch({R}, "CNC", "C", "PassFail", "Pass", "Temp", "Pass", "YesNo", "Yes", "")', 8, OKTINT),
            ('2', f'Switch({R}, "CNC", "NC", "PassFail", "Fail", "Temp", "Fail", "YesNo", "No", "")', 92, BADTINT),
            ('3', f'If({R} = "Text", "", If({R} = "CNC", "COS", "N/A"))', 176, WAITTINT),
            ('4', f'If({R} = "CNC", "NA", "")', 260, MUTEDTINT)]
    for i, text, x, fill in opts:
        o = _opt(f'{p}', int(i), text, x, ans, fill, EN)
        o[2]['OnSelect'] = SAVE.replace('ANSX', 'Self.Text')
        kids.append(o)
    kids.append((f'{p}IVal', 'Classic/TextInput', {'Default': f'Coalesce({A}.Value, "")', 'HintText': 'If(' + R + ' = "Temp", "Temperature °F", "Note")', 'X': 350, 'Y': 52, 'Width': 220, 'Height': 32, 'Size': 11, 'DisplayMode': EN}))
    kids.append((f'{p}ISave', 'Classic/Button', {'Text': '"Save"', 'X': 578, 'Y': 52, 'Width': 58, 'Height': 32, 'Size': 11, **_RAD,
                 'DisplayMode': f'If({OPEN} && {CAP} && (!IsBlank({ans}) || {R} = "Text"), DisplayMode.Edit, DisplayMode.Disabled)',
                 'OnSelect': SAVE.replace('ANSX', f'Coalesce({A}.Answer, "Done")')}))
    parts.append(gallery(f'{p}Items', f'If(IsBlank({RUN}), Blank(), SortByColumns(Filter({ITEMS}, Section = {p}Sec.Selected.Value), "SortOrder", SortOrder.Ascending))', 690, 298, 640, 320, 96, kids))
    # --- sign-off ---
    T = f'CountRows({ITEMS})'
    N = f'CountRows({ANS_ALL})'
    ISS = f'CountRows(Filter({ANS_ALL}, {BAD}))'
    CRIT = f'CountRows(Filter({ANS_ALL}, Critical = true, Answer = "NC" || Answer = "No" || Answer = "Fail"))'
    parts.append(label(f'{p}Prog', f'If(IsBlank({RUN}), "", Text({N}) & " of " & Text({T}) & " answered · " & Text({ISS}) & " finding(s), " & Text({CRIT}) & " critical")', 690, 626, 640, 24, Size=12, FontWeight=SEMI,
                       Color=f'If(IsBlank({RUN}), {TEXT}, If({CRIT} > 0, {BAD_C}, {TEXT}))'))
    parts.append(ctl(f'{p}Notes', 'Classic/TextInput', {'Default': f'Coalesce({RUN}.Notes, "")', 'HintText': '"Notes' + ('' if operator else ' and handoff to the members on site') + ' (needed when there are findings)"',
                                                       'Mode': 'TextMode.MultiLine', 'X': 690, 'Y': 654, 'Width': 640, 'Height': 52, 'DisplayMode': EN}))
    res_ok = 'true'
    if operator:
        parts.append(ctl(f'{p}Res', 'Classic/DropDown', {'Items': '["Cleared to operate", "Cleared with conditions", "Not cleared - do not operate"]', 'X': 690, 'Y': 712, 'Width': 300, 'Height': 34, 'DisplayMode': EN}))
        res_ok = f'({CRIT} = 0 || {p}Res.Selected.Value <> "Cleared to operate") && ({ISS} = 0 || {p}Res.Selected.Value <> "Cleared to operate" || !IsBlank(Trim({p}Notes.Text)))'
        res_set = f'Result: {{Value: {p}Res.Selected.Value}}, '
        parts.append(hint(f'{p}ResHint', '"A critical finding cannot be Cleared to operate."', 1000, 718, 330))
    else:
        res_set = ''
    ok = f'{OPEN} && {N} = {T} && {T} > 0 && ({ISS} = 0 || !IsBlank(Trim({p}Notes.Text))) && {res_ok}'
    parts.append(button(f'{p}Sign', 'Sign off with my account', 1000 if not operator else 1000, 712 if operator else 712, 330, 38,
        f'IfError(Patch({RUN_LISTS}, LookUp({RUN_LISTS}, RunId = {RUN}.RunId), {{Status: {{Value: "Signed off"}}, {res_set}Notes: Trim({p}Notes.Text), IssueCount: {ISS}, CriticalCount: {CRIT}, SignedOffBy: User().Email, SignedOffAt: Now()}}); '
        f'Refresh({RUN_LISTS}); Notify("Signed off as " & User().Email & ".", NotificationType.Success), Notify("Could not sign off.", NotificationType.Error))',
        DisplayMode=f'If({ok} && {CAP}, DisplayMode.Edit, DisplayMode.Disabled)') if operator else
        button(f'{p}Sign', 'Sign off with my account', 690, 712, 330, 38,
        f'IfError(Patch({RUN_LISTS}, LookUp({RUN_LISTS}, RunId = {RUN}.RunId), {{Status: {{Value: "Signed off"}}, Notes: Trim({p}Notes.Text), IssueCount: {ISS}, CriticalCount: {CRIT}, SignedOffBy: User().Email, SignedOffAt: Now()}}); '
        f'Refresh({RUN_LISTS}); Notify("Signed off as " & User().Email & ".", NotificationType.Success), Notify("Could not sign off.", NotificationType.Error))',
        DisplayMode=f'If({ok} && {CAP}, DisplayMode.Edit, DisplayMode.Disabled)'))
    parts.append(label(f'{p}Signed', f'If(IsBlank({RUN}) || {RUN}.Status.Value <> "Signed off", "Sign-off needs every item answered' + (', and notes when there are findings."' if True else '"') + f', "Signed off by " & {RUN}.SignedOffBy & " on " & ' + f_local(f'{RUN}.SignedOffAt', 'd mmm yyyy h:mm AM/PM') + ')',
                       690 if not operator else 690, 756, 640, 24, Size=11, Color=SUBTLE))
    write(fname, parts)
    _DY = 0

BAD_C = BAD
run_screen('kos', 'Screen25', 'KOS', 'KOS daily operations', 'kosrun.pa.yaml', False)
run_screen('fc', 'Screen26', 'FoodCompliance', 'Food compliance checklist', 'foodrun.pa.yaml', True)

# ---------- Shared answers panel for member session and event checklists (answers stored as JSON [{q, a, n?, t?, c?}]) ----------
def answers_panel(p, sel_answers, x, y, w, h):
    rows = ('SortByColumns(ForAll(Table(ParseJSON(' + sel_answers + ')), With({q: Text(ThisRecord.Value.q), a: Text(ThisRecord.Value.a), n: Text(ThisRecord.Value.n), t: Text(ThisRecord.Value.t), c: Text(ThisRecord.Value.c)}, '
            'With({crit: c = "true" || "CRITICAL" in q, bad: Lower(a) in ' + BADV + ' || IsBlank(a)}, {Q: q, A: a, N: n, T: t, Crit: crit, Bad: bad, Rank: If(bad && crit, 0, If(bad, 1, 2))}))), "Rank", SortOrder.Ascending)')
    return gallery(p + 'Ans', 'If(IsBlank(' + sel_answers + '), Blank(), IfError(' + rows + ', Blank()))', x, y, w, h, 64, [
        child(p + 'AQ', 'If(ThisItem.Crit, "● ", "") & ThisItem.Q', 8, 4, w - 130, 40, Size=11, Color=f'If(ThisItem.Bad, {BAD_C}, {TEXT})', FontWeight='If(ThisItem.Bad && ThisItem.Crit, FontWeight.Bold, FontWeight.Normal)'),
        child(p + 'AA', 'Coalesce(ThisItem.A, "-")', w - 112, 4, 100, 26, Align='Align.Right', FontWeight=SEMI, Color=f'If(ThisItem.Bad, {BAD_C}, {OKTEXT})'),
        child(p + 'AN', 'If(IsBlank(ThisItem.T), "", "Temp " & ThisItem.T & " · ") & If(IsBlank(ThisItem.N), "", "Note: " & ThisItem.N)', 8, 44, w - 20, 18, Size=10, Color=SUBTLE)])

def ans_summary(p, y, x=690, w=640):
    g = p + 'Ans'
    return label(p + 'Sum', 'Text(CountRows(Filter(%s.AllItems, Bad && Crit))) & " critical finding(s), " & Text(CountRows(Filter(%s.AllItems, Bad && !Crit))) & " other, " & Text(CountRows(%s.AllItems)) & " answers. Critical findings are listed first."' % (g, g, g),
                 x, y, w, 24, Size=12, FontWeight=SEMI, Color=f'If(CountRows(Filter({g}.AllItems, Bad && Crit)) > 0, {BAD_C}, {TEXT})')

# ---------- Member session checklists (Screen27): the member check-in / food-safety answers per session ----------
parts = nav('mc', 'Screen12', 'Member session checklists')
_DY = cy('Screen27') - 60
parts += _hdr('mc', 'Screen27', 'Member session checklists', 'Refresh(AvenueCheckIns); Refresh(AvenueMembers)')
parts.append(ctl('mcShow', 'Classic/DropDown', {'Items': '["All sessions", "Needs follow-up", "Failed (all)"]', 'X': 20, 'Y': 104, 'Width': 240, 'Height': 34}))
parts.append(hint('mcShowHint', '"Failed sessions first, then newest."', 270, 110, 380))
MC = 'mcList.Selected'
parts.append(gallery('mcList', 'With({f: Coalesce(mcShow.Selected.Value, "All sessions")}, SortByColumns(Filter(AvenueCheckIns, FacilityId = ' + FAC + ', If(f = "All sessions", true, f = "Needs follow-up", AllPassed = false && IsBlank(ResolvedAt), AllPassed = false)), "AllPassed", SortOrder.Ascending, "SubmittedAt", SortOrder.Descending))',
    20, 146, 640, 590, 66, [
    child('mcT', 'Coalesce(LookUp(AvenueMembers, MemberId = ThisItem.MemberId).BusinessName, ThisItem.MemberId) & " · " & ThisItem.Kind.Value', 8, 4, 480, 28, FontWeight=SEMI, Color=f'If(ThisItem.AllPassed, {TEXT}, {BAD_C})'),
    child('mcM', f_local('ThisItem.SubmittedAt', 'ddd d mmm, h:mm AM/PM') + ' & " · booking " & ThisItem.BookingId', 8, 34, 480, 22, Size=11, Color=SUBTLE),
    pill('mcP', 'If(ThisItem.AllPassed, "All clear", If(IsBlank(ThisItem.ResolvedAt), "Failed - open", "Failed - resolved"))', 'If(ThisItem.AllPassed, ' + OKTINT + ', If(IsBlank(ThisItem.ResolvedAt), ' + BADTINT + ', ' + MUTEDTINT + '))',
         'If(ThisItem.AllPassed, ' + OKTEXT + ', If(IsBlank(ThisItem.ResolvedAt), ' + BAD + ', ' + MUTED + '))', 496, 20, 128)]))
parts.append(label('mcSelHead', f'If(IsBlank({MC}), "Select a session", Coalesce(LookUp(AvenueMembers, MemberId = {MC}.MemberId).BusinessName, {MC}.MemberId) & " · " & {MC}.Kind.Value & " · " & Coalesce({MC}.PersonName, "-"))', 690, 104, 640, 28, FontWeight=SEMI))
parts.append(ans_summary('mc', 136))
parts.append(answers_panel('mc', f'{MC}.Answers', 690, 164, 640, 380))
FO = f'!IsBlank({MC}) && !{MC}.AllPassed && IsBlank({MC}.ResolvedAt)'
parts.append(ctl('mcNote', 'Classic/TextInput', {'Default': '""', 'HintText': '"Follow-up on this session (what was done)"', 'Mode': 'TextMode.MultiLine', 'X': 690, 'Y': 556, 'Width': 640, 'Height': 56, 'Visible': FO}))
parts.append(button('mcResolve', 'Log follow-up and resolve', 690, 620, 260, 36,
    f'IfError(Patch(AvenueCheckIns, LookUp(AvenueCheckIns, ID = {MC}.ID), {{ResolvedAt: Now(), ResolvedBy: User().Email, ResolutionNote: Trim(mcNote.Text)}}); Reset(mcNote); Notify("Follow-up logged.", NotificationType.Success), Notify("Could not save.", NotificationType.Error))',
    DisplayMode=f'If(IsBlank(Trim(mcNote.Text)) || !{CAP}, DisplayMode.Disabled, DisplayMode.Edit)', Visible=FO))
parts.append(label('mcDone', f'If(!IsBlank({MC}) && !{MC}.AllPassed && !IsBlank({MC}.ResolvedAt), "Resolved by " & {MC}.ResolvedBy & ": " & {MC}.ResolutionNote, "")', 690, 556, 640, 60, Size=11, Color=SUBTLE))
write('sessions.pa.yaml', parts)
_DY = 0

# ---------- Event arrival / departure checklists (Screen28) ----------
parts = nav('ec', 'Screen12', 'Event checklists')
_DY = cy('Screen28') - 60
parts += _hdr('ec', 'Screen28', 'Event arrival and departure checklists', 'Refresh(AvenueEventChecklists); Refresh(AvenueEventCases)')
parts.append(ctl('ecShow', 'Classic/DropDown', {'Items': '["All", "Arrival", "Departure", "Not reviewed"]', 'X': 20, 'Y': 104, 'Width': 240, 'Height': 34}))
EC = 'ecList.Selected'
parts.append(gallery('ecList', 'With({f: Coalesce(ecShow.Selected.Value, "All")}, SortByColumns(Filter(AvenueEventChecklists, FacilityId = ' + FAC + ', If(f = "All", true, f = "Not reviewed", IsBlank(ReviewedAt), Phase.Value = f)), "SubmittedAt", SortOrder.Descending))',
    20, 146, 640, 590, 66, [
    child('ecT', 'ThisItem.Phase.Value & " · " & Coalesce(LookUp(AvenueMembers, MemberId = ThisItem.MemberId).BusinessName, ThisItem.MemberId)', 8, 4, 480, 28, FontWeight=SEMI),
    child('ecM', f_local('ThisItem.SubmittedAt', 'ddd d mmm, h:mm AM/PM') + ' & " · " & Coalesce(ThisItem.PersonName, "-")', 8, 34, 480, 22, Size=11, Color=SUBTLE),
    pill('ecP', 'If(IsBlank(ThisItem.ReviewedAt), "To review", "Reviewed")', 'If(IsBlank(ThisItem.ReviewedAt), ' + WAITTINT + ', ' + OKTINT + ')', 'If(IsBlank(ThisItem.ReviewedAt), ' + WAIT + ', ' + OKTEXT + ')', 496, 20, 128)]))
parts.append(label('ecSelHead', f'If(IsBlank({EC}), "Select a checklist", {EC}.Phase.Value & " · " & Coalesce(LookUp(AvenueMembers, MemberId = {EC}.MemberId).BusinessName, {EC}.MemberId) & " · attendant/renter: " & Coalesce({EC}.PersonName, "-"))', 690, 104, 640, 28, FontWeight=SEMI))
parts.append(ans_summary('ec', 136))
parts.append(answers_panel('ec', f'{EC}.Answers', 690, 164, 640, 380))
EO = f'!IsBlank({EC}) && IsBlank({EC}.ReviewedAt)'
parts.append(ctl('ecNote', 'Classic/TextInput', {'Default': '""', 'HintText': '"Review note (damage, missing items, deposit)"', 'Mode': 'TextMode.MultiLine', 'X': 690, 'Y': 556, 'Width': 640, 'Height': 56, 'Visible': EO}))
parts.append(button('ecReview', 'Mark reviewed', 690, 620, 220, 36,
    f'IfError(Patch(AvenueEventChecklists, LookUp(AvenueEventChecklists, ID = {EC}.ID), {{ReviewedAt: Now(), ReviewedBy: User().Email, ReviewNote: Trim(ecNote.Text)}}); Reset(ecNote); Notify("Marked reviewed.", NotificationType.Success), Notify("Could not save.", NotificationType.Error))',
    DisplayMode=f'If({CAP}, DisplayMode.Edit, DisplayMode.Disabled)', Visible=EO))
parts.append(label('ecDone', f'If(!IsBlank({EC}) && !IsBlank({EC}.ReviewedAt), "Reviewed by " & {EC}.ReviewedBy & ": " & Coalesce({EC}.ReviewNote, "no note"), "")', 690, 556, 640, 60, Size=11, Color=SUBTLE))
write('eventchecks.pa.yaml', parts)
_DY = 0

# ---------- Onboarding documents per member (Screen29): client's required list, verify / reject with reason ----------
# Section A = all members, Section B = mobile members only (plan group "Mobile Kitchen"). No CIVICS item (client 29 Nov). DT = AvenueMemberDocuments.DocType value ([PROPOSED] ones marked in the doc).
OB_TBL = ('Table({Sec: "A", DT: "Government photo ID", Lbl: "A1 Government photo ID (driver licence front and back)", Hint: "Both sides are required."}, '
          '{Sec: "A", DT: "Workers comp or waiver", Lbl: "A2 Workers compensation: exclusion certificate OR certificate of compliance", Hint: "One of the two options."}, '
          '{Sec: "A", DT: "Food safety manager", Lbl: "A3 Food Service Manager certificate", Hint: "Certificate and card are two separate uploads."}, '
          '{Sec: "A", DT: "Food manager card", Lbl: "A3 Food Service Manager card", Hint: "Issued by the local health department."}, '
          '{Sec: "A", DT: "MD good standing", Lbl: "A4 Good standing screenshot (MD Business Express)", Hint: "Business name, entity ID and Good Standing visible."}, '
          '{Sec: "A", DT: "Liability insurance", Lbl: "A5 Certificate of insurance, Flavors LLC additional insured", Hint: "Minimums: $2M occurrence, personal and advertising, aggregate, products; $300k fire; $10k medical."}, '
          '{Sec: "A", DT: "HACCP questionnaire", Lbl: "A6 Completed HACCP intake questionnaire", Hint: "Answers are on the HACCP screen."}, '
          '{Sec: "A", DT: "Business logo", Lbl: "A7 Business logo", Hint: ""}, '
          '{Sec: "A", DT: "Menu", Lbl: "A8 Copy of menu", Hint: ""}, '
          '{Sec: "B", DT: "Vehicle registration", Lbl: "M-1 Food truck or trailer vehicle registration", Hint: "Current and matching the vehicle."}, '
          '{Sec: "B", DT: "License plate number", Lbl: "M-2 License plate number", Hint: "Typed on the profile or inside the registration document."}, '
          '{Sec: "B", DT: "Floor plan", Lbl: "M-3 Labeled floor plan of the truck or trailer", Hint: "Equipment, workstations and storage labelled."})')
def OB_ROWS(mid):
    mob = f'(LookUp(AvenuePlans, PlanId = LookUp(AvenueMembers, MemberId = {mid}).PlanId).PlanGroup.Value = "Mobile Kitchen")'
    st = 'If(IsBlank(Doc), "Missing", If(Doc.Verified, "Verified", If(!IsBlank(Doc.RejectedAt), "Rejected", If(Doc.DocStatus.Value = "Expired", "Expired", "To verify"))))'
    return (f'With({{mob: {mob}}}, AddColumns(AddColumns(Filter({OB_TBL}, Sec = "A" || mob), Doc, LookUp(AvenueMemberDocuments, MemberId = {mid} && DocType.Value = DT && IsBlank(SupersededBy))), St, {st}))')
parts = nav('ob', 'Screen12', 'Onboarding documents')
_DY = cy('Screen29') - 60
parts += _hdr('ob', 'Screen29', 'Onboarding documents per member', 'Refresh(AvenueMemberDocuments); Refresh(AvenueMembers); Refresh(AvenuePlans)')
OBM = 'obMem.Selected'
parts.append(gallery('obMem', f'SortByColumns(Filter(AvenueMembers, FacilityId = {FAC}, Status.Value <> "Inactive"), "BusinessName", SortOrder.Ascending)', 20, 104, 400, 640, 60, [
    child('obMemT', 'ThisItem.BusinessName', 8, 4, 380, 26, FontWeight=SEMI),
    child('obMemM', 'ThisItem.Status.Value & " · " & Coalesce(LookUp(AvenuePlans, PlanId = ThisItem.PlanId).PlanGroup.Value, "plan not set")', 8, 30, 380, 22, Size=11, Color=SUBTLE)]))
OBR = OB_ROWS(f'{OBM}.MemberId')
parts.append(label('obSelHead', f'If(IsBlank({OBM}), "Select a member", {OBM}.BusinessName & " · " & {OBM}.MemberId)', 440, 104, 890, 28, FontWeight=SEMI))
parts.append(label('obSum', f'If(IsBlank({OBM}), "", Text(CountRows(Filter(obRows.AllItems, St = "Verified"))) & " of " & Text(CountRows(obRows.AllItems)) & " required documents verified. " & If(CountRows(Filter(obRows.AllItems, St <> "Verified")) = 0, "Document list complete (activation is decided on Applicants).", "Not complete."))', 440, 134, 890, 24, Size=12, FontWeight=SEMI))
parts.append(hint('obMob', f'If(IsBlank({OBM}), "", If(LookUp(AvenuePlans, PlanId = {OBM}.PlanId).PlanGroup.Value = "Mobile Kitchen", "Mobile kitchen member: Section B (M-1 to M-3) applies.", "Section B (mobile kitchen only) does not apply to this member."))', 440, 158, 890, 20))
parts.append(gallery('obRows', f'If(IsBlank({OBM}), Blank(), {OBR})', 440, 184, 890, 430, 70, [
    child('obRL', 'ThisItem.Lbl', 8, 4, 560, 24, Size=12, FontWeight=SEMI),
    child('obRH', 'If(ThisItem.St = "Rejected", "Rejected: " & Coalesce(ThisItem.Doc.RejectedReason, "") , If(IsBlank(ThisItem.Doc), ThisItem.Hint, "Uploaded by " & Coalesce(ThisItem.Doc.UploadedBy, "-") & If(IsBlank(ThisItem.Doc.ExpiryDate), "", " · expires " & Text(ThisItem.Doc.ExpiryDate, "d mmm yyyy"))))', 8, 30, 560, 36, Size=10, Color=SUBTLE),
    pill('obRS', 'ThisItem.St', 'Switch(ThisItem.St, "Verified", ' + OKTINT + ', "To verify", ' + WAITTINT + ', "Missing", ' + MUTEDTINT + ', ' + BADTINT + ')',
         'Switch(ThisItem.St, "Verified", ' + OKTEXT + ', "To verify", ' + WAIT + ', "Missing", ' + MUTED + ', ' + BAD + ')', 580, 22, 96),
    ('obRV', 'Classic/Button', {'Text': '"Verify"', 'X': 690, 'Y': 18, 'Width': 90, 'Height': 34, 'Size': 11, **_RAD, 'DisplayMode': f'If(!IsBlank(ThisItem.Doc) && ThisItem.St <> "Verified" && {CAP}, DisplayMode.Edit, DisplayMode.Disabled)',
        'OnSelect': 'IfError(Patch(AvenueMemberDocuments, LookUp(AvenueMemberDocuments, ID = ThisItem.Doc.ID), {Verified: true, VerifiedBy: User().Email, VerifiedAt: Now(), RejectedAt: Blank(), RejectedBy: "", RejectedReason: ""}); Notify("Verified.", NotificationType.Success), Notify("Could not save.", NotificationType.Error))'}),
    ('obRR', 'Classic/Button', {'Text': '"Reject"', 'X': 788, 'Y': 18, 'Width': 90, 'Height': 34, 'Size': 11, **_RAD, 'Fill': SURFACE, 'Color': BAD, 'BorderColor': BAD, 'BorderThickness': 1,
        'DisplayMode': f'If(!IsBlank(ThisItem.Doc) && ThisItem.St <> "Rejected" && !IsBlank(Trim(obReason.Text)) && {CAP}, DisplayMode.Edit, DisplayMode.Disabled)',
        'OnSelect': 'IfError(Patch(AvenueMemberDocuments, LookUp(AvenueMemberDocuments, ID = ThisItem.Doc.ID), {Verified: false, RejectedAt: Now(), RejectedBy: User().Email, RejectedReason: Trim(obReason.Text)}); Reset(obReason); Notify("Rejected with your reason.", NotificationType.Success), Notify("Could not save.", NotificationType.Error))'})]))
parts.append(ctl('obReason', 'Classic/TextInput', {'Default': '""', 'HintText': '"Reason for rejecting (required, then press Reject on the document row)"', 'Mode': 'TextMode.MultiLine', 'X': 440, 'Y': 626, 'Width': 890, 'Height': 52}))
parts.append(hint('obNote', '"A missing row means the member has not uploaded it yet. Files open from Member admin > Documents. Rejecting does not e-mail the member (no mail is sent from this screen)."', 440, 686, 890, 36))
write('onboarding.pa.yaml', parts)
_DY = 0

# ---------- HACCP questionnaire answers (Screen30) ----------
parts = nav('hc', 'Screen12', 'HACCP answers')
_DY = cy('Screen30') - 60
parts += _hdr('hc', 'Screen30', 'HACCP questionnaire answers', 'Refresh(AvenueHaccpAnswers); Refresh(AvenueMembers)')
HC = 'hcList.Selected'
parts.append(gallery('hcList', f'SortByColumns(Filter(AvenueHaccpAnswers, FacilityId = {FAC}), "SubmittedAt", SortOrder.Descending)', 20, 104, 400, 640, 62, [
    child('hcT', 'Coalesce(LookUp(AvenueMembers, MemberId = ThisItem.MemberId).BusinessName, ThisItem.MemberId)', 8, 4, 380, 26, FontWeight=SEMI),
    child('hcM', f_local('ThisItem.SubmittedAt', 'd mmm yyyy') + ' & " · " & Coalesce(ThisItem.ReviewStatus.Value, "Submitted")', 8, 32, 380, 22, Size=11, Color=SUBTLE)]))
parts.append(label('hcNone', '"No HACCP questionnaires submitted yet."', 28, 114, 380, 24, Size=12, Color=SUBTLE, Visible=f'CountRows(Filter(AvenueHaccpAnswers, FacilityId = {FAC})) = 0'))
parts.append(label('hcSelHead', f'If(IsBlank({HC}), "Select a questionnaire", Coalesce(LookUp(AvenueMembers, MemberId = {HC}.MemberId).BusinessName, {HC}.MemberId) & " · " & Coalesce({HC}.ReviewStatus.Value, "Submitted"))', 440, 104, 890, 28, FontWeight=SEMI))
QA = [('1. Full menu (copy)', 'MenuText'), ('1a. Process 1: no-cook items and their raw ingredients', 'RawP1'), ('1a. Process 2: cook and serve items and their raw ingredients', 'RawP2'),
      ('1a. Process 3: cook, cool and reheat items and their raw ingredients', 'RawP3'), ('2. Packaging materials and where they are bought', 'Packaging'),
      ('3. Shelf life of finished products', 'ShelfLife'), ('4. Storage of raw and finished items (chilled, frozen, room temperature)', 'Storage')]
for i, (cap, col) in enumerate(QA):
    y = 140 + i * 66
    parts.append(label(f'hcQ{i}', f'"{cap}"', 440, y, 890, 20, Size=11, FontWeight='FontWeight.Bold', Color=SUBTLE))
    parts.append(label(f'hcA{i}', f'If(IsBlank({HC}), "", Coalesce({HC}.{col}, "(no answer)"))', 440, y + 20, 890, 44, Size=12, Fill=SURFACE, VerticalAlign='VerticalAlign.Top'))
parts.append(ctl('hcNote', 'Classic/TextInput', {'Default': '""', 'HintText': '"Review note (what is missing, if returning it)"', 'Mode': 'TextMode.MultiLine', 'X': 440, 'Y': 608, 'Width': 890, 'Height': 52}))
HO = f'!IsBlank({HC})'
parts.append(button('hcAccept', 'Accept', 440, 668, 160, 38,
    f'IfError(Patch(AvenueHaccpAnswers, LookUp(AvenueHaccpAnswers, ID = {HC}.ID), {{ReviewStatus: {{Value: "Accepted"}}, ReviewedBy: User().Email, ReviewedAt: Now(), ReviewNote: Trim(hcNote.Text)}}); Notify("Accepted.", NotificationType.Success), Notify("Could not save.", NotificationType.Error))',
    DisplayMode=f'If({HO} && {CAP}, DisplayMode.Edit, DisplayMode.Disabled)'))
parts.append(button2('hcReturn', 'Return (needs a note)', 610, 668, 220, 38,
    f'IfError(Patch(AvenueHaccpAnswers, LookUp(AvenueHaccpAnswers, ID = {HC}.ID), {{ReviewStatus: {{Value: "Returned"}}, ReviewedBy: User().Email, ReviewedAt: Now(), ReviewNote: Trim(hcNote.Text)}}); Notify("Marked returned. The member is not e-mailed from here.", NotificationType.Success), Notify("Could not save.", NotificationType.Error))',
    DisplayMode=f'If({HO} && !IsBlank(Trim(hcNote.Text)) && {CAP}, DisplayMode.Edit, DisplayMode.Disabled)'))
parts.append(hint('hcRev', f'If({HO} && !IsBlank({HC}.ReviewedAt), "Last review by " & {HC}.ReviewedBy & ": " & Coalesce({HC}.ReviewNote, "no note"), "")', 840, 676, 490, 24))
write('haccp.pa.yaml', parts)
_DY = 0
