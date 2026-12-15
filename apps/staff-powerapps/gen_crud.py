# Staff console CRUD (developer, 8 Dec 2026: "make everything configurable, CRUD for everything").
# exec()'d by gen.py after Data admin (shares its globals: box, txt, pbtn, field, pick, tog, gal, gtxt, rowcol, finish_v2 ...).
# Writes: screens/checklist.pa.yaml (Screen7, checklist editor) and screens/crud1|crud2|crud3.pa.yaml (Screen31..33, schema-generated editors).
# Layout (developer, 8 Dec 2026): title top left; toolbar (picker, search, primary action at the right); list left (2 parts), form right (3 parts),
# 24 px gutters; label above every field; message under the field; Delete (danger) bottom left, Cancel + Save bottom right.
import json as _json

CE_GUTTER = 24                      # gap between list and form, and between blocks
CE_LIST_FP, CE_FORM_FP = 2, 3       # list about 40 %, form about 60 %
CE_ROW_H = 96                       # one row height in every list (title up to 2 lines + one meta line)
CE_FIELD_H = 40                     # input height inside the generated forms
CE_ONE = 'App.Width < 900'          # below this the list and the form are two views (back link)
CE_FA_H, CE_FB_H = 84, 124          # template heights of the single-line and the multi-line field galleries
# BADW / WAITW / word_color / ce_err live in gen_optiona.py (shared with Data Admin).


def fld(n, lbl, inp, req=False, err=None, hint=None, **place):
    """Form field: label above (required marked *), the input, the validation message under it, an optional hint."""
    kids = [txt(n + 'L', '"' + lbl + (' *' if req else '') + '"', pt=PT['small'], bold=True), inp]
    if err: kids.append(txt(n + 'E', err, pt=PT['small'], color=BAD, vis=f'Len({err}) > 0'))
    if hint: kids.append(txt(n + 'H', hint, pt=PT['small'], color=SUBTLE))
    return box(n + 'F', kids, d='v', gap=4, **place)


def danger(name, text, onselect, **place):
    return pbtn(name, text, onselect, kind='bad', **place)


def strip_box(p, kids, vis):
    """Confirm block: warning-tinted, one level (no card inside a card)."""
    return box(p + 'Strip', kids, d='v', gap=12, pad=16, fill=WAITTINT, r=12, vis=vis)


# =====================================================================================================================================
# 1. Checklist editor (Screen7): AvenueChecklistQuestions. Writes the pipe encoding of apps/member-spfx/src/avenue/checklistModel.ts:
#    PART|Section|type|c or -|text   with type yn | pf | tf | ack, "+unit" (a reading) or "@32,36" (ack covers).
# =====================================================================================================================================
Q_KINDS = ['Entry', 'Exit', 'Wellness', 'Arrival', 'Departure', 'Preop', 'Shift']
Q_TYPES = ['Yes / No', 'Pass / Fail / N/A', 'Pass / Fail', 'Acknowledge']
QRE = r'^(?<part>[^|]{1,40})\|(?<sec>[^|]{1,80})\|(?<type>yn|pf|tf|ack)(?:\+(?<unit>[^|@]{1,6})|@(?<cov>[0-9A-Za-z,]{1,40}))?\|(?<crit>c|-)\|(?<text>[\s\S]+)$'
QL = 'AvenueChecklistQuestions'
QSEL = 'qGal.Selected'
LOADQ = ('ClearCollect(colQ, AddColumns(Filter(' + QL + ', FacilityId = ' + FAC + ', Kind.Value = qKind.Selected.Value), m, Match(Question, "' + QRE + '")))')
Q_INPUTS = ['qeKind', 'qeOrder', 'qePart', 'qeSection', 'qeType', 'qeUnit', 'qeCover', 'qeText', 'qeCrit', 'qConfirm']
Q_RESET = '; '.join('Reset(' + n + ')' for n in Q_INPUTS)
Q_OPEN = 'Set(varQTry, false); Set(varQStep, 0); Set(varQAct, ""); Set(varQSec, Blank()); Set(varQOpen, true); Set(varQDetail, true); '
Q_CODE = 'Switch(qeType.Selected.Value, "Yes / No", "yn", "Pass / Fail / N/A", "pf", "Pass / Fail", "tf", "ack")'
Q_SUF = ('If(' + Q_CODE + ' = "ack", If(IsBlank(Trim(qeCover.Text)), "", "@" & Upper(Substitute(Trim(qeCover.Text), " ", ""))), '
         'If(IsBlank(Trim(qeUnit.Text)), "", "+" & Trim(qeUnit.Text)))')
Q_ENC = 'Trim(qePart.Text) & "|" & Trim(qeSection.Text) & "|" & ' + Q_CODE + ' & ' + Q_SUF + ' & "|" & If(qeCrit.Value, "c", "-") & "|" & Trim(qeText.Text)'
Q_ACK = 'qeType.Selected.Value = "Acknowledge"'
Q_BAD = {
    'part': 'IsBlank(Trim(qePart.Text)) || Len(Trim(qePart.Text)) > 40 || "|" in qePart.Text',
    'sec': 'IsBlank(Trim(qeSection.Text)) || Len(Trim(qeSection.Text)) > 80 || "|" in qeSection.Text',
    'text': 'IsBlank(Trim(qeText.Text))',
    'order': '!IsNumeric(qeOrder.Text) || (IsNumeric(qeOrder.Text) && (Value(qeOrder.Text) < 0 || Value(qeOrder.Text) <> RoundDown(Value(qeOrder.Text), 0)))',
    'unit': '!(' + Q_ACK + ') && !IsBlank(Trim(qeUnit.Text)) && (Len(Trim(qeUnit.Text)) > 6 || "|" in qeUnit.Text || "@" in qeUnit.Text)',
    'cov': Q_ACK + ' && !IsBlank(Trim(qeCover.Text)) && !IsMatch(Substitute(Trim(qeCover.Text), " ", ""), "^[0-9A-Za-z,]{1,40}$")'}
Q_ANY = ' || '.join('(' + v + ')' for v in Q_BAD.values())
Q_TEST = ('(StartsWith(Lower(Coalesce(' + QSEL + '.m.text, ' + QSEL + '.Question, "")), "gaptest-") || StartsWith(Lower(Coalesce(' + QSEL + '.m.sec, "")), "gaptest-") || '
          'StartsWith(Lower(Coalesce(' + QSEL + '.QuestionKey, "")), "gaptest-") || StartsWith(Lower(Coalesce(' + QSEL + '.m.text, "")), "demo-"))')
Q_CAN = CAN('ManageDocuments')
Q_ITEMNO = 'If(Value(qeOrder.Text) >= 10 && Mod(Value(qeOrder.Text), 10) = 0, Text(Value(qeOrder.Text) / 10), If(Value(qeOrder.Text) > 10 && Mod(Value(qeOrder.Text), 10) = 5, Text((Value(qeOrder.Text) - 5) / 10) & "A", ""))'
Q_VALUES = ('Title: Left(Trim(qeText.Text), 255), FacilityId: ' + FAC + ', Kind: {Value: qeKind.Selected.Value}, Question: ' + Q_ENC + ', SortOrder: Value(qeOrder.Text), Part: Trim(qePart.Text), Section: Trim(qeSection.Text), '
            'Critical: qeCrit.Value, AnswerType: {Value: Switch(' + Q_CODE + ', "yn", "YesNo", "pf", "PassFailNA", "tf", If(IsBlank(Trim(qeUnit.Text)), "PassFailNA", "Temperature"), "Acknowledge")}, '
            'ChecklistId: {Value: Switch(qeKind.Selected.Value, "Arrival", "event", "Departure", "event", "Preop", "food-compliance", "Shift", "kos-daily", "member-session")}, '
            'Audience: {Value: If(qeKind.Selected.Value in ["Preop", "Shift"], "Staff", "Member")}, ItemNo: ' + Q_ITEMNO + ', '
            'Active: If(varQNew, true, ' + QSEL + '.Active), QuestionKey: If(varQNew, "ce-" & Left(Substitute(GUID(), "-", ""), 10), ' + QSEL + '.QuestionKey)')
Q_SAVE = ('If(' + Q_ANY + ', Set(varQTry, true); Notify("Fix the fields marked in red.", NotificationType.Warning), '
          'IfError(Patch(' + QL + ', If(varQNew, Defaults(' + QL + '), LookUp(' + QL + ', ID = ' + QSEL + '.ID)), {' + Q_VALUES + '}); ' + LOADQ + '; Set(varQOpen, false); Set(varQNew, false); Set(varQTry, false); '
          'Notify("Question saved.", NotificationType.Success), Notify("Could not save the question: " & FirstError.Message, NotificationType.Error)))')
Q_ROWSAME = 'Active, Coalesce(m.part, "") = Coalesce(ThisItem.m.part, ""), Coalesce(m.sec, "") = Coalesce(ThisItem.m.sec, "")'
Q_BEFORE = '(SortOrder < ThisItem.SortOrder || (SortOrder = ThisItem.SortOrder && ID < ThisItem.ID))'
Q_AFTER = '(SortOrder > ThisItem.SortOrder || (SortOrder = ThisItem.SortOrder && ID > ThisItem.ID))'
def q_move(up):
    nb = ('Last(SortByColumns(Filter(colQ, ' + Q_ROWSAME + ', ' + Q_BEFORE + '), "SortOrder", SortOrder.Ascending, "ID", SortOrder.Ascending))' if up else
          'First(SortByColumns(Filter(colQ, ' + Q_ROWSAME + ', ' + Q_AFTER + '), "SortOrder", SortOrder.Ascending, "ID", SortOrder.Ascending))')
    tie = 'ThisItem.SortOrder - 1' if up else 'ThisItem.SortOrder + 1'
    return ('With({nb: ' + nb + '}, If(IsBlank(nb), Notify("It is already at the ' + ('start' if up else 'end') + ' of its section.", NotificationType.Information), IfError('
            'If(nb.SortOrder = ThisItem.SortOrder, Patch(' + QL + ', LookUp(' + QL + ', ID = ThisItem.ID), {SortOrder: ' + tie + '}), '
            'Patch(' + QL + ', LookUp(' + QL + ', ID = ThisItem.ID), {SortOrder: nb.SortOrder}); Patch(' + QL + ', LookUp(' + QL + ', ID = nb.ID), {SortOrder: ThisItem.SortOrder})); '
            + LOADQ + '; Set(varQOpen, false); Notify("Order changed.", NotificationType.Success), Notify("Could not change the order: " & FirstError.Message, NotificationType.Error))))')
Q_TYPE_LBL = 'Switch(ThisItem.m.type, "yn", "Yes / No", "pf", "Pass / Fail / N/A", "tf", "Pass / Fail", "ack", "Acknowledge", "Plain Yes / No (no section)") & If(!IsBlank(ThisItem.m.unit), " (" & ThisItem.m.unit & ")", "")'
Q_STATE = 'If(!ThisItem.Active, "Removed", ThisItem.m.crit = "c", "Critical", "")'
Q_GAL_ITEMS = ('SortByColumns(Filter(colQ, (qSec.Selected.Value = "All sections" || Coalesce(m.sec, "(No section)") = qSec.Selected.Value) && (qRemoved.Value || Active) && '
               '(IsBlank(Trim(qSearch.Text)) || Trim(qSearch.Text) in Coalesce(m.text, Question))), "SortOrder", SortOrder.Ascending, "ID", SortOrder.Ascending)')
Q_SECS = ('Ungroup(Table({t: Table({Value: "All sections"})}, {t: Distinct(AddColumns(SortByColumns(colQ, "SortOrder", SortOrder.Ascending), s, Coalesce(m.sec, "(No section)")), s)}), t)')
Q_KIND_NOTE = ('Switch(qKind.Selected.Value, "Entry", "Asked at Check-In. Sections Check-In Questions, Reminders and Sign Here feed the Check-In steps.", "Exit", "Asked at Check-Out.", '
               '"Wellness", "Team wellness questions.", "Arrival", "Event arrival checklist. The member portal does not read these rows yet.", "Departure", "Event departure checklist. The member portal does not read these rows yet.", '
               '"Preop", "Staff pre-operation checklist. The member portal does not read these rows.", "Shift", "Staff shift checklist. The member portal does not read these rows.", "")')

q_tw = 'Parent.TemplateWidth'
q_rowkids = [
    El('qGalBar', 'Label', {'Text': '""', 'X': 0, 'Y': 0, 'Width': 4, 'Height': 'Parent.TemplateHeight', 'Fill': INK, 'Visible': f'ThisItem.IsSelected && !({CE_ONE})'}),
    gtxt('qGalMeta', 'Text(ThisItem.SortOrder) & " · " & Coalesce(ThisItem.m.sec, "No section") & " · " & ' + Q_TYPE_LBL, 16, 10, f'{q_tw} - 32 - 96', pt=PT['small'], color=SUBTLE, Wrap='true', AutoHeight='true'),
    gtxt('qGalText', 'Coalesce(ThisItem.m.text, ThisItem.Question)', 16, 'qGalMeta.Y + qGalMeta.Height + 4', f'{q_tw} - 32 - 96', color=f'If(ThisItem.Active, {TEXT}, {SUBTLE})', Wrap='true', AutoHeight='true'),
    gtxt('qGalState', Q_STATE, f'{q_tw} - 16 - 72', 10, 72, pt=PT['small'], bold=True, color=word_color('Self.Text'), align='Right'),
    El('qUp', 'Classic/Button', {'Text': '"▲"', 'X': f'{q_tw} - 16 - 72', 'Y': 40, 'Width': 32, 'Height': 32, 'Size': PT['small'], 'Font': V2_FONT, 'Fill': SURFACE, 'Color': INK, 'BorderColor': _c('D5DCE0'), 'BorderThickness': 1,
        'HoverFill': PAGE, 'PressedFill': MUTEDTINT, 'DisabledFill': PAGE, 'DisabledColor': MUTED, 'RadiusTopLeft': 16, 'RadiusTopRight': 16, 'RadiusBottomLeft': 16, 'RadiusBottomRight': 16, 'PaddingLeft': 0, 'PaddingRight': 0,
        'Visible': Q_CAN, 'OnSelect': q_move(True),
        'DisplayMode': 'If(ThisItem.Active && CountRows(Filter(colQ, ' + Q_ROWSAME + ', ' + Q_BEFORE + ')) > 0, DisplayMode.Edit, DisplayMode.Disabled)'}),
    El('qDown', 'Classic/Button', {'Text': '"▼"', 'X': f'{q_tw} - 16 - 32', 'Y': 40, 'Width': 32, 'Height': 32, 'Size': PT['small'], 'Font': V2_FONT, 'Fill': SURFACE, 'Color': INK, 'BorderColor': _c('D5DCE0'), 'BorderThickness': 1,
        'HoverFill': PAGE, 'PressedFill': MUTEDTINT, 'DisabledFill': PAGE, 'DisabledColor': MUTED, 'RadiusTopLeft': 16, 'RadiusTopRight': 16, 'RadiusBottomLeft': 16, 'RadiusBottomRight': 16, 'PaddingLeft': 0, 'PaddingRight': 0,
        'Visible': Q_CAN, 'OnSelect': q_move(False),
        'DisplayMode': 'If(ThisItem.Active && CountRows(Filter(colQ, ' + Q_ROWSAME + ', ' + Q_AFTER + ')) > 0, DisplayMode.Edit, DisplayMode.Disabled)'})]
q_gal = gal('qGal', Q_GAL_ITEMS, CE_ROW_H, q_rowkids, fill_sel=f'If(ThisItem.IsSelected && !({CE_ONE}), {TEALSEL}, {CLEAR})',
            onselect='Set(varQNew, false); ' + Q_OPEN + Q_RESET)
q_newf = 'Set(varQNew, true); ' + Q_OPEN + Q_RESET
q_toolbar = rowcol('qBar', [
    pick('qKind', 'Classic/DropDown', {'Items': '[' + ', '.join(f'"{k}"' for k in Q_KINDS) + ']', 'Default': '"Entry"', 'AccessibleLabel': '"Checklist"',
          'OnChange': 'Set(varQOpen, false); Set(varQNew, false); Reset(qSec); ' + LOADQ}, h=HH, fp=1, minw=140),
    pick('qSec', 'Classic/DropDown', {'Items': Q_SECS, 'Default': '"All sections"', 'AccessibleLabel': '"Section"', 'OnChange': 'Set(varQOpen, false)'}, h=HH, fp=2, minw=220),
    field('qSearch', '"Search the question text"', h=HH, fp=2, minw=180),
    box('qRemBox', [txt('qRemLbl', '"Show Removed"', pt=PT['small'], bold=True, one_line=True, w=96),
                    tog('qRemoved', 'false', 'Set(varQOpen, false)', 'DisplayMode.Edit', w=80)], d='h', gap=8, h=40, w=184),
    pbtn('qAdd', 'New Question', q_newf, vis=Q_CAN)], row_if='App.Width >= 1000', gap=12)

q_empty = box('qEmpty', [txt('qEmptyT', '"No questions yet"', bold=True), txt('qEmptyH', '"Nothing matches this checklist, section or search. Add the first question."', pt=PT['small'], color=SUBTLE),
                         pbtn('qEmptyAdd', 'Add Question', 'Select(qAdd)', ain='Start', vis=Q_CAN)], d='v', gap=8, pad=(24, 0, 24, 0), vis='CountRows(qGal.AllItems) = 0')
q_list = box('qList', [
    box('qListH', [txt('qListT', 'CountRows(qGal.AllItems) & If(CountRows(qGal.AllItems) = 1, " question", " questions")', pt=PT['h3'], bold=True, fp=1)], d='h', gap=12, pad=(0, 0, 12, 0)),
    rule('qListL'), q_gal, q_empty], d='v', gap=0, vis=f'!({CE_ONE}) || !varQDetail', fp=CE_LIST_FP, ain='Start')
q_list.props['FillPortions'] = f'If({CE_ONE}, 0, {CE_LIST_FP})'
q_list.props['AlignInContainer'] = f'If({CE_ONE}, AlignInContainer.Stretch, AlignInContainer.Start)'


def q_input(name, **p):
    return field(name, '""', **p)

q_state = 'If(varQNew, "New", !' + QSEL + '.Active, "Removed", ' + QSEL + '.m.crit = "c", "Critical", "Active")'
q_head = box('qDetHead', [txt('qDetT', 'If(varQNew, "New Question", "Edit Question")', pt=PT['title'], bold=True, fp=1),
                          txt('qDetState', q_state, pt=PT['small'], bold=True, color=word_color('Self.Text'), one_line=True, w=80, align='Right')], d='h', gap=12)
q_legacy = txt('qLegacy', '"This row is in the old plain form (no part or section). Give it a part and a section, then Save, to put it in the checklist structure."', pt=PT['small'], color=WAIT,
               vis='!varQNew && IsBlank(' + QSEL + '.m.FullMatch)')
q_f1 = rowcol('qR1', [
    fld('qfKind', 'Checklist', pick('qeKind', 'Classic/DropDown', {'Items': '[' + ', '.join(f'"{k}"' for k in Q_KINDS) + ']', 'Default': 'If(varQNew, qKind.Selected.Value, ' + QSEL + '.Kind.Value)'}, h=HH, fp=0), req=True,
        hint=Q_KIND_NOTE, fp=1, minw=200),
    fld('qfOrder', 'Order', field('qeOrder', '"10"', default='If(varQNew, Text(Coalesce(Max(Filter(colQ, Kind.Value = qKind.Selected.Value), SortOrder), 0) + 10), Text(' + QSEL + '.SortOrder))', h=HH, Format='TextFormat.Number'),
        req=True, err='If(' + Q_BAD['order'] + ' && (varQTry || !IsBlank(qeOrder.Text)), "Enter a whole number, 0 or more.", "")', hint='"Items are asked in this order. Order / 10 is the item number."', fp=1, minw=200)],
    row_if='App.Width >= 1100', gap=CE_GUTTER, items_row='Start')
q_f2 = rowcol('qR2', [
    fld('qfPart', 'Part', field('qePart', '"Part 1"', default='If(varQNew, Coalesce(Last(SortByColumns(colQ, "SortOrder", SortOrder.Ascending)).m.part, ""), Coalesce(' + QSEL + '.m.part, ""))', h=HH, MaxLength=40), req=True,
        err='If((varQTry || !IsBlank(qePart.Text)) && (' + Q_BAD['part'] + '), "Required, up to 40 characters, no | character.", "")', fp=1, minw=200),
    fld('qfSection', 'Section', field('qeSection', '"1A Sign-in and Avenue check-in"', default='Coalesce(varQSec, If(varQNew, If(qSec.Selected.Value in ["All sections", "(No section)"], "", qSec.Selected.Value), Coalesce(' + QSEL + '.m.sec, "")))', h=HH, MaxLength=80), req=True,
        err='If((varQTry || !IsBlank(qeSection.Text)) && (' + Q_BAD['sec'] + '), "Required, up to 80 characters, no | character.", "")', fp=1, minw=200)],
    row_if='App.Width >= 1100', gap=CE_GUTTER, items_row='Start')
q_secpick = pick('qSecPick', 'Classic/DropDown', {'Items': 'Distinct(AddColumns(SortByColumns(colQ, "SortOrder", SortOrder.Ascending), s, Coalesce(m.sec, "")), s)', 'AccessibleLabel': '"Use an existing section"',
                 'OnChange': 'If(!IsBlank(Self.Selected.Value), Set(varQSec, Self.Selected.Value); Reset(qeSection))'}, h=HH, fp=1)
q_f3 = rowcol('qR3', [
    fld('qfType', 'Answer Type', pick('qeType', 'Classic/DropDown', {'Items': '[' + ', '.join(f'"{t}"' for t in Q_TYPES) + ']',
        'Default': 'Switch(If(varQNew, "yn", Coalesce(' + QSEL + '.m.type, "yn")), "yn", "Yes / No", "pf", "Pass / Fail / N/A", "tf", "Pass / Fail", "Acknowledge")'}, h=HH), req=True, fp=1, minw=200),
    fld('qfUnit', 'Reading Unit', field('qeUnit', '"°F or ppm; empty = no reading"', default='If(varQNew, "", Coalesce(' + QSEL + '.m.unit, ""))', h=HH, MaxLength=6, vis='!(' + Q_ACK + ')'),
        err='If(' + Q_BAD['unit'] + ', "Up to 6 characters, for example °F or ppm.", "")', fp=1, minw=200, vis='!(' + Q_ACK + ')'),
    fld('qfCover', 'Also Answers Items', field('qeCover', '"32,36"', default='If(varQNew, "", Coalesce(' + QSEL + '.m.cov, ""))', h=HH, MaxLength=40, vis=Q_ACK),
        err='If(' + Q_BAD['cov'] + ', "Item numbers separated by commas, for example 32,36.", "")', hint='"Document item numbers (Order / 10) this acknowledgement also answers Yes."', fp=1, minw=200, vis=Q_ACK)],
    row_if='App.Width >= 1100', gap=CE_GUTTER, items_row='Start')
q_text = fld('qfText', 'Question', field('qeText', '"Type the question as members will read it"', default='If(varQNew, "", Coalesce(' + QSEL + '.m.text, ' + QSEL + '.Question))', h=96, Mode='TextMode.MultiLine'), req=True,
             err='If(varQTry && ' + Q_BAD['text'] + ', "Enter the question text.", "")')
q_crit = box('qCritRow', [tog('qeCrit', 'If(varQNew, false, ' + QSEL + '.m.crit = "c")', 'false', 'DisplayMode.Edit', w=96),
                          txt('qCritT', '"Critical item: a No or Fail must be explained and tells the member to stop."', pt=PT['small'], color=SUBTLE, fp=1)], d='h', gap=12)

q_strip = strip_box('q', [
    txt('qStepTx', 'If(varQStep = 1, "Are you sure you want to " & If(varQAct = "del", "delete", "remove") & " this question?", "Last check: " & If(varQAct = "del", "permanently delete", "remove") & " ""' + 
        '" & Left(Coalesce(' + QSEL + '.m.text, ' + QSEL + '.Question), 70) & """ (" & ' + QSEL + '.Kind.Value & ", " & Coalesce(' + QSEL + '.m.sec, "no section") & ")? " & If(varQAct = "del", "It is gone for good (only the site recycle bin keeps it). ", "Members stop seeing it on the " & ' + QSEL + '.Kind.Value & " checklist; answers already sent are kept. ") & "Type " & If(varQAct = "del", "DELETE", "REMOVE") & " to confirm.")',
        pt=PT['small'], bold=True, color=WAIT),
    field('qConfirm', '"Type REMOVE or DELETE"', h=HH, vis='varQStep = 2'),
    rowcol('qStripBtn', [pbtn('qStripNo', 'Cancel', 'Set(varQStep, 0); Set(varQAct, ""); Reset(qConfirm)', kind='out'),
                         pbtn('qStripNext', 'Continue', 'Set(varQStep, 2)', vis='varQStep = 1'),
                         pbtn('qGoRemove', 'Yes, Remove', 'IfError(Patch(' + QL + ', LookUp(' + QL + ', ID = ' + QSEL + '.ID), {Active: false}); ' + LOADQ + '; Set(varQOpen, false); Set(varQStep, 0); Reset(qConfirm); Notify("Question removed (kept as inactive, with Restore).", NotificationType.Information), Notify("Could not remove it: " & FirstError.Message, NotificationType.Error))',
                              vis='varQStep = 2 && varQAct = "remove"', style={'DisplayMode': 'If(Upper(Trim(qConfirm.Text)) = "REMOVE", DisplayMode.Edit, DisplayMode.Disabled)'}),
                         pbtn('qGoDelete', 'Yes, Delete', 'IfError(Remove(' + QL + ', LookUp(' + QL + ', ID = ' + QSEL + '.ID)); ' + LOADQ + '; Set(varQOpen, false); Set(varQStep, 0); Reset(qConfirm); Notify("Deleted (site recycle bin).", NotificationType.Success), Notify("Could not delete it: " & FirstError.Message, NotificationType.Error))',
                              kind='bad', vis='varQStep = 2 && varQAct = "del"', style={'DisplayMode': 'If(Upper(Trim(qConfirm.Text)) = "DELETE" && ' + Q_TEST + ', DisplayMode.Edit, DisplayMode.Disabled)'})],
           row_if='true', gap=12)], vis='varQStep > 0')
q_why = txt('qWhy', 'If(' + Q_TEST + ', "", "Permanent delete is only for gaptest- and demo- rows. Real questions are removed (kept as inactive) and can be restored.")', pt=PT['small'], color=SUBTLE, vis='!varQNew')
q_actions = rowcol('qActs', [
    box('qActsL', [danger('qRemove', 'Remove', 'Set(varQAct, "remove"); Set(varQStep, 1); Reset(qConfirm)', vis='!varQNew && ' + QSEL + '.Active && ' + Q_CAN),
                   pbtn('qRestore', 'Restore', 'IfError(Patch(' + QL + ', LookUp(' + QL + ', ID = ' + QSEL + '.ID), {Active: true}); ' + LOADQ + '; Set(varQOpen, false); Notify("Question restored.", NotificationType.Success), Notify("Could not restore it: " & FirstError.Message, NotificationType.Error))',
                        kind='out', vis='!varQNew && !' + QSEL + '.Active && ' + Q_CAN),
                   danger('qDelete', 'Delete Test Row', 'Set(varQAct, "del"); Set(varQStep, 1); Reset(qConfirm)', vis='!varQNew && ' + Q_TEST + ' && ' + Q_CAN)], d='h', gap=12, fp=1, items='Center'),
    box('qActsR', [pbtn('qCancel', 'Cancel', 'Set(varQOpen, false); Set(varQNew, false); Set(varQTry, false); Set(varQStep, 0)', kind='out'),
                   pbtn('qSave', 'Save', Q_SAVE, vis=Q_CAN)], d='h', gap=12, justify='End', w=tpx('Cancel', PT['btn'], True) + tpx('Save', PT['btn'], True) + 92)], row_if='App.Width >= 600', gap=12, items_row='Center')
q_form = box('qForm', [q_head, q_legacy, q_f1, q_f2, fld('qfPick', 'Or Use An Existing Section', q_secpick), q_f3, q_text, q_crit, q_strip, q_why, rule('qActL'), q_actions],
             d='v', gap=16, vis='varQOpen')
q_hint = box('qNone', [txt('qNoneT', '"Select a question"', pt=PT['title'], bold=True),
                       txt('qNoneH', '"Choose a question on the left to edit it, or press New Question. Use the arrows on a row to change its order inside its section."', pt=PT['small'], color=SUBTLE)],
             d='v', gap=8, vis='!varQOpen')
q_back = box('qBackL', [img('qBackI', 'chevron_left', 'teal', 20, onselect='Set(varQDetail, false)'),
                        txt('qBackT', '"All Questions"', bold=True, color=INK, one_line=True, w=130, onselect='Set(varQDetail, false)')], d='h', gap=8, vis=CE_ONE)
q_det = box('qDetail', [q_back, q_hint, q_form], d='v', gap=24, vis=f'!({CE_ONE}) || varQDetail')
q_det.props['FillPortions'] = f'If({CE_ONE}, 0, {CE_FORM_FP})'
q_det.props['AlignInContainer'] = f'If({CE_ONE}, AlignInContainer.Stretch, AlignInContainer.Start)'
q_main = rowcol('qMain', [q_list, q_det], row_if=f'!({CE_ONE})', gap=CE_GUTTER, items_row='Start')
ON_SHOW['checklist'] = LOADQ + '; Set(varQOpen, false); Set(varQDetail, false); Set(varQNew, false)'
finish_v2('checklist.pa.yaml', 'checklist', 'zq', 'Screen7', 'Checklist Questions', [q_toolbar, q_main])


# =====================================================================================================================================
# 2. Schema-generated list editors (Screen31 Configuration, Screen32 People and Money, Screen33 Operations and Logs)
# =====================================================================================================================================
_SCHEMA = {l['title']: l for l in _json.load(open(os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', '..', 'schema', 'lists.v2.json'), encoding='utf-8'))['lists']}
ACT = 'If(ThisItem.Active, "Active", "Inactive")'
def S(x): return f'Coalesce(ThisItem.{x}.Value, "")'       # choice value, blank-safe
def C(x): return f'Coalesce(ThisItem.{x}, "")'              # text, blank-safe
def Q(t): return '"' + t + '"'
def J(*p): return ' & '.join(p)
def D(x): return f'Text(ThisItem.{x}, "d mmm yyyy")'
def DT(x): return f'Text(ThisItem.{x}, "d mmm yyyy h:mm AM/PM")'
def N0(x): return f'Text(Coalesce(ThisItem.{x}, 0))'
# (screen label, list, key, line 2, status word, critical, what a delete/deactivate affects, capability (None = owner), where else, extra required fields)
CE_SPEC = {
 'crud1': ('Configuration', 'Screen31', 'zce1', [
  ('Facility Settings', 'AvenueFacilities', 'FacilityId', J(Q('Time zone '), C('TimeZone'), Q(', reservation '), N0('MinBookingMinutes'), Q(' to '), N0('MaxBookingMinutes'), Q(' min')), None, True, 'every reservation rule, switch, alert and payment setting (the whole app reads this row)', None, 'Settings, Setup', []),
  ('Equipment', 'AvenueEquipment', 'EquipmentId', J(C('Title'), Q(', '), S('Category')), ACT, True, 'its reservations, the schedule and member availability', 'ManageEquipment', 'Setup', []),
  ('Dining Tables', 'AvenueDiningTables', 'TableId', J(N0('Seats'), Q(' seats')), ACT, True, 'dining availability and the seat count members see', 'ManageEquipment', 'Setup', []),
  ('Plans', 'AvenuePlans', 'PlanId', J(N0('MonthlyHours'), Q(' h, $'), 'Text(Coalesce(ThisItem.PriceCents, 0) / 100, "0.00")', Q(', '), S('PlanGroup')), ACT, True, 'members on this plan, billing, the hours allowance and what new members can join', 'ManageMembers', 'Setup', []),
  ('Required Documents', 'AvenueRequiredDocTypes', 'Title', J(S('DocType'), Q(', '), S('AppliesTo')), ACT, True, 'which documents members must upload, compliance status and onboarding', 'ManageDocuments', 'Setup', []),
  ('Support Topics', 'AvenueSupportCategories', 'Title', J(Q('Order '), N0('SortOrder')), ACT, True, 'the topics members can choose, and the support flow that accepts only these', 'ManageMembers', 'Setup', []),
  ('Sensors', 'AvenueSensors', 'SensorId', J(C('UnitName'), Q(', '), S('UnitType'), Q(', '), C('Room')), ACT, True, 'temperature monitoring, alerts and the excursion log for this unit', 'ViewEnvironment', 'Sensors', []),
  ('Staff Access', 'AvenueStaffCapabilities', 'StaffEmail', C('Note'), None, True, 'what this person can do in the staff app (no row means everything is allowed)', None, 'Permissions', []),
  ('Staff Checklist Items', 'AvenueStaffChecklistItems', 'ItemKey', J(S('ChecklistKey'), Q(', '), C('Section'), Q(', '), 'Left(' + C('Prompt') + ', 50)'), ACT, True, 'the KOS and Food Compliance staff runs that ask this item', 'ManageDocuments', 'KOS, Food compliance', []),
  ('Notices', 'AvenueNotices', 'Title', J(S('Category'), Q(', '), D('PublishedAt')), ACT, True, 'what members read on the portal and the notice e-mail flow', 'PostNotices', 'Notices', []),
  ('Notice Drafts', 'AvenueNoticeDrafts', 'Title', J(S('State'), Q(', '), S('Category')), None, False, 'only this draft or withdrawn record', 'PostNotices', 'Notices', []),
 ]),
 'crud2': ('People And Money', 'Screen32', 'zce2', [
  ('Members', 'AvenueMembers', 'MemberId', J(C('BusinessName'), Q(', plan '), C('PlanId')), S('Status'), True, 'their reservations, documents, hours, invoices and portal access (members are deactivated, never deleted)', 'ManageMembers', 'Member admin', []),
  ('Applicants', 'AvenueApplicants', 'ApplicantId', J(C('BusinessName'), Q(', '), C('Email')), S('Stage'), True, 'the application, its payment and invite progress', 'ManageMembers', 'Applicants', []),
  ('Team Members', 'AvenueTeamMembers', 'TeamMemberId', J(C('PersonName'), Q(', '), S('Role')), ACT, False, 'only this person on the member\'s wellness roster', 'ManageMembers', 'Member admin', []),
  ('Member Documents', 'AvenueMemberDocuments', 'Title', J(C('MemberId'), Q(', '), S('DocType'), Q(', expires '), D('ExpiryDate')), S('DocStatus'), True, 'the member\'s compliance status and whether they can reserve', 'ManageDocuments', 'Compliance, Member admin', []),
  ('Document Files', 'AvenueDocumentFiles', 'Title', J(C('MemberId'), Q(', '), S('DocType')), None, True, 'the stored file for that document', 'ManageDocuments', 'Compliance', []),
  ('Compliance Overrides', 'AvenueComplianceOverrides', 'Title', C('MemberId'), ACT, True, 'whether this member can still reserve with a document gap', None, 'Compliance', []),
  ('Compliance Cases', 'AvenueComplianceCases', 'Title', J(C('MemberId'), Q(', '), S('DocType')), S('Status'), True, 'the hold on the member and the message they see', 'ManageDocuments', 'Compliance', []),
  ('Compliance Flags', 'AvenueComplianceFlags', 'SubmissionId', J(C('Title'), Q(', '), S('Reason')), None, True, 'the member\'s flag on a document and the case flow that reads it', 'ManageDocuments', 'Compliance', []),
  ('Document Submissions', 'AvenueDocumentSubmissions', 'SubmissionId', J(S('DocType'), Q(', '), 'Coalesce(ThisItem.Outcome, "waiting for the flow")'), None, True, 'the member\'s upload and the document flow that reads it', 'ManageDocuments', 'Compliance', []),
  ('Hours Ledger', 'AvenueHoursLedger', 'EntryId', J(C('MemberId'), Q(', '), C('Period'), Q(', '), N0('Hours'), Q(' h, '), S('Reason')), None, True, 'the member\'s used hours, overage and the monthly invoice', 'ManageMembers', 'Member admin', []),
  ('Invoices', 'AvenueInvoices', 'InvoiceId', J(C('MemberId'), Q(', $'), 'Text(Coalesce(ThisItem.AmountDueCents, 0) / 100, "0.00")'), S('Status'), True, 'the money record mirrored from Stripe (void or refund in Stripe, not here)', 'ViewPayments', 'Payments', []),
  ('Host Requests', 'AvenueHostRequests', 'RequestId', J(S('Kind'), Q(', '), 'Coalesce(ThisItem.Outcome, "waiting for the host")'), None, True, 'the Stripe host request and the flow that answers it', 'ViewPayments', 'Payments, Settings', []),
  ('Event Cases', 'AvenueEventCases', 'CaseId', J(C('MemberId'), Q(', '), S('Package')), S('Status'), True, 'the event decision, quote and invoice link', 'ManageMembers', 'Events', []),
  ('Event Requests', 'AvenueEventRequests', 'RequestId', J(S('Package'), Q(', '), C('Outcome')), None, True, 'the member\'s event request and the flow that copies it to a case', 'ManageMembers', 'Events', []),
  ('Storage Cases', 'AvenueStorageCases', 'CaseId', J(C('MemberId'), Q(', '), S('Item')), S('Status'), True, 'the storage decision and its monthly charge', 'ManageMembers', 'Storage', []),
  ('Storage Requests', 'AvenueStorageRequests', 'RequestId', J(S('Item'), Q(', '), C('Outcome')), None, True, 'the member\'s storage request and the flow that copies it to a case', 'ManageMembers', 'Storage', []),
 ]),
 'crud3': ('Operations And Logs', 'Screen33', 'zce3', [
  ('Reservations', 'AvenueBookings', 'BookingId', J(C('MemberId'), Q(', '), DT('StartUtc')), S('Status'), True, 'the member\'s hours, the calendar entry, alerts and e-mails (cancel or decline on Requests or Approved so these stay right)', 'ApproveBookings', 'Requests, Approved', []),
  ('Reservation Requests', 'AvenueBookingRequests', 'RequestId', J('Coalesce(ThisItem.Outcome, "waiting for the flow")', Q(', '), C('OnBehalfOf')), None, True, 'the member\'s request and the reservation flow that reads it', 'ApproveBookings', 'Requests', []),
  ('Calendar', 'AvenueCalendar', 'BookingId', J(C('MemberDisplayName'), Q(', '), DT('StartUtc')), None, True, 'what every member sees on the shared calendar (the publish flow writes it)', 'ApproveBookings', 'Schedule', []),
  ('Check-Ins', 'AvenueCheckIns', 'SubmissionId', J(C('MemberId'), Q(', '), S('Kind')), 'If(ThisItem.AllPassed, "Passed", "Failed")', True, 'the audit record of the member\'s checklist and its follow-up', 'ManageMembers', 'Check-ins, Member sessions', []),
  ('Check-In Submissions', 'AvenueCheckInSubmissions', 'SubmissionId', J(S('Kind'), Q(', '), C('Outcome')), None, True, 'the member\'s checklist submission and the flow that records it', 'ManageMembers', 'Check-ins', []),
  ('Event Checklists', 'AvenueEventChecklists', 'SubmissionId', J(S('Phase'), Q(', '), C('MemberId')), None, True, 'the event arrival or departure record', 'ManageDocuments', 'Event checklists', []),
  ('HACCP Answers', 'AvenueHaccpAnswers', 'SubmissionId', C('MemberId'), S('ReviewStatus'), True, 'the member\'s HACCP questionnaire and its review', 'ManageDocuments', 'HACCP answers', []),
  ('Staff Checklist Runs', 'AvenueStaffChecklistRuns', 'RunId', J(S('ChecklistKey'), Q(', '), C('RunDay')), S('Status'), True, 'the signed-off KOS or Food Compliance record', 'ManageDocuments', 'KOS, Food compliance', []),
  ('Staff Checklist Answers', 'AvenueStaffChecklistAnswers', 'RunId', J(C('ItemKey'), Q(', '), C('Answer')), None, True, 'one answer inside a staff run record', 'ManageDocuments', 'KOS, Food compliance', []),
  ('Support Cases', 'AvenueSupportCases', 'CaseId', J(C('MemberId'), Q(', '), C('Subject')), S('Status'), True, 'the conversation and the member\'s Messages page', 'ManageMembers', 'Support', []),
  ('Support Messages', 'AvenueSupportMessages', 'MessageId', J(C('Subject'), Q(', '), C('Outcome')), None, True, 'the member\'s message and the support flow that reads it', 'ManageMembers', 'Support', []),
  ('Support Files', 'AvenueSupportFiles', 'CaseId', J(C('MemberId'), Q(', '), C('MessageId')), None, False, 'only this stored file record', 'ManageMembers', 'Support', []),
  ('Sensor Latest', 'AvenueSensorLatest', 'SensorId', J(N0('ValueF'), Q(' F')), S('State'), False, 'only this latest reading (the sensor flow rewrites it)', 'ViewEnvironment', 'Sensors', []),
  ('Sensor Hourly', 'AvenueSensorHourly', 'HourKey', DT('HourUtc'), None, False, 'only this hourly summary row', 'ViewEnvironment', 'Sensors', []),
  ('Temperature Excursions', 'AvenueTempExcursions', 'ExcursionId', DT('StartedAt'), S('State'), True, 'the temperature excursion log kept for food safety', 'ViewEnvironment', 'Sensors', []),
  ('Notice Reads', 'AvenueNoticeReads', 'Title', J(Q('Notice '), N0('NoticeId')), None, False, 'only this read marker', 'PostNotices', 'Notices', []),
 ])}
CE_LISTS_ALL = [(sc, row) for sc, (_, _, _, rows) in CE_SPEC.items() for row in rows]
CE_COVERED = {row[1] for _, row in CE_LISTS_ALL} | {QL}


def _fields(L, key):
    """[(name, label, T, required, options, default)] for the form: key first, Title, then the schema columns. FacilityId is set automatically."""
    sch = _SCHEMA[L]
    out, seen = [], set()
    def add(n, lbl, T, req, opts, dflt):
        if n in seen: return
        seen.add(n); out.append((n, lbl, T, req, opts, dflt))
    kf = next((f for f in sch['fields'] if f['name'] == key), None)
    if key != 'Title' and kf: add(key, oa_label(L, key), 't', True, '', '')
    add('Title', oa_label(L, 'Title') if key == 'Title' else 'Title (Defaults to the ID)', 't', key == 'Title', '', '')
    for f in sch['fields']:
        n, ty = f['name'], f['type']
        if n == 'FacilityId': continue
        req = bool(f.get('unique'))
        if ty == 'Text': add(n, oa_label(L, n), 't', req, '', '')
        elif ty == 'Note': add(n, oa_label(L, n), 'x', False, '', '')
        elif ty == 'Number': add(n, oa_label(L, n), 'n', False, '', '' if f.get('default') is None else str(f['default']))
        elif ty == 'Boolean': add(n, oa_label(L, n), 'b', False, '', 'true' if f.get('default') else 'false')
        elif ty == 'DateTime': add(n, oa_label(L, n), 'dd' if f.get('dateOnly') else 'dt', False, '', '')
        elif ty == 'Choice': add(n, oa_label(L, n), 'c', False, '|'.join(f['choices']), '')
        else: raise SystemExit('unknown field type ' + ty + ' in ' + L)
    return out



def build_crud(fname, key, px, screen, title, rows):
    """Data Editor (Option A refined, 10 Dec 2026): list card left (list picker, search, rows on three lines), record card right (header with Cancel and Save,
    facts strip, the list's fields in titled sections from the OA_* table, confirm strip, footer repeating the actions). Every formula is the 8 Dec editor's;
    only the field records gained a section, a width class and a help line, and the row load also fills the section titles and the facts."""
    p = key                                           # control-name prefix, unique per screen
    labels = [r[0] for r in rows]
    crit_labels = [r[0] for r in rows if r[5]]
    SETSEL = f'{p}Set.Selected.Value'
    gals, news, saves, saves_f, saves_p, deacts, dels, gos, links = [], [], [], [], [], [], [], [], []
    impact = 'Switch(' + SETSEL + ', ' + ', '.join(f'{_lit(r[0])}, {_lit(r[6])}' for r in rows if r[5]) + ', "this record")'
    nslots = oa_nslots([(r[1], r[2], _fields(r[1], r[2])) for r in rows])
    for (lbl, L, k, line2, status, crit, imp, cap, where, _req) in rows:
        n = re.sub('[^A-Za-z]', '', lbl)
        on_ = f'{SETSEL} = {_lit(lbl)}'
        can = OWNER_SN_EARLY if cap is None else CAN(cap)
        fields = _fields(L, k)
        has_active = any(f[0] == 'Active' and f[2] == 'b' for f in fields)
        g = f'{p}G{n}'
        sel = f'{g}.Selected'
        keyx = f'Coalesce(ThisItem.{k}, ThisItem.Title, "")'
        nm = OA_NAME.get(L)
        namex = f'Coalesce(ThisItem.{nm}, {keyx})' if nm and any(f[0] == nm for f in fields) else keyx
        test = ('(StartsWith(Lower(Coalesce(ThisItem.' + k + ', "")), "gaptest-") || StartsWith(Lower(Coalesce(ThisItem.' + k + ', "")), "demo-") || '
                'StartsWith(Lower(Coalesce(ThisItem.Title, "")), "gaptest-") || StartsWith(Lower(Coalesce(ThisItem.Title, "")), "demo-"))')
        # --- list
        items = (f'With({{s: Trim({p}Search.Text)}}, SortByColumns(If(IsBlank(s), Filter({L}, FacilityId = {FAC}), Filter({L}, FacilityId = {FAC}, StartsWith({k}, s))), "ID", SortOrder.Descending))')
        stat = status or ('If(ThisItem.Active, "Active", "Inactive")' if has_active else '""')
        load = (f'Set(varCeNew, false); Set(varCeTry, false); Set(varCeStep, 0); Set(varCeAct, ""); Set(varCeOpen, true); Set(varCeDetail, true); Set(varCeKey, {keyx}); Set(varCeName, {namex}); '
                f'Set(varCeState, {stat if has_active else _lit("")}); Set(varCeTest, {test}); Reset({p}Confirm); ' + oa_load(L, k, fields, 'ThisItem', 'colF', 'colFS', 'colFF'))
        gals.append(oa_rows(g, items, namex, nb(line2) if 'AM/PM' in line2 else line2, f'If({namex} = {keyx}, "", {keyx})', badge=stat if stat != '""' else None,
                            tone=word_tone(stat), words=STATUS_WORDS, onselect=load, one=CE_ONE, vis=on_))
        # --- New
        newf = (f'Set(varCeNew, true); Set(varCeTry, false); Set(varCeStep, 0); Set(varCeAct, ""); Set(varCeOpen, true); Set(varCeDetail, true); Set(varCeKey, ""); Set(varCeName, ""); Set(varCeState, "New"); Set(varCeTest, false); Reset({p}Confirm); '
                + oa_load(L, k, fields, None, 'colF', 'colFS', 'colFF'))
        news.append(pbtn(f'{p}New{n}', 'New', newf, vis=f'{on_} && {can}'))
        # --- Save: validation, unique key, Patch, then close the form
        keyv = 'LookUp(colF, N = ' + _lit(k) + ').V'
        uniq = f'!IsBlank(LookUp({L}, {k} = {keyv} && (varCeNew || ID <> {sel}.ID)))' if any(f[0] == k and f[2] == 't' for f in fields) and k != 'Title' else 'false'
        rec = ', '.join(([] if any(f[0] == 'FacilityId' for f in fields) else [f'FacilityId: {FAC}']) + ([] if k == 'Title' else ['Title: Left(Coalesce(Trim(LookUp(colF, N = "Title").V), Trim(' + keyv + ')), 255)']) +
                        [f'{f[0]}: {oa_value("colF", f)}' for f in fields if f[0] != 'Title' or k == 'Title'])
        savef = (f'If({oa_err_count("colF")} > 0, Set(varCeTry, true); Notify("Fix the fields marked in red.", NotificationType.Warning), '
                 f'If({uniq}, Notify("A row with that id already exists.", NotificationType.Warning), '
                 f'IfError(Patch({L}, If(varCeNew, Defaults({L}), LookUp({L}, ID = {sel}.ID)), {{{rec}}}); Refresh({L}); Set(varCeOpen, false); Set(varCeNew, false); Set(varCeTry, false); '
                 f'Notify("Saved.", NotificationType.Success), Notify("Could not save: " & FirstError.Message, NotificationType.Error))))')
        saves.append(pbtn(f'{p}Save{n}', 'Save Changes', savef, kind='teal', vis=f'{on_} && {can}'))
        saves_f.append(pbtn(f'{p}Save{n}F', 'Save Changes', savef, kind='teal', vis=f'{on_} && {can}'))
        saves_p.append(pbtn(f'{p}Save{n}P', 'Save Changes', savef, kind='teal', vis=f'{on_} && {can}'))
        real = f'LookUp({L}, ID = {sel}.ID)'
        # --- Deactivate / Restore (lists with an Active column)
        if has_active:
            b = pbtn(f'{p}Act{n}', 'Deactivate', f'If({sel}.Active, Set(varCeAct, "deact"); Set(varCeStep, 1); Reset({p}Confirm), IfError(Patch({L}, {real}, {{Active: true}}); Refresh({L}); Set(varCeOpen, false); Notify("Restored.", NotificationType.Success), Notify("Could not restore: " & FirstError.Message, NotificationType.Error)))',
                     kind='out', label='Deactivate', vis=f'{on_} && !varCeNew && {can}')
            b.props['Text'] = f'If({sel}.Active, "Deactivate", "Restore")'
            deacts.append(b)
        # --- permanent delete: critical lists only for gaptest-/demo- rows
        dd = pbtn(f'{p}Del{n}', 'Delete Test Row' if crit else 'Delete', f'Set(varCeAct, "del"); Set(varCeStep, 1); Reset({p}Confirm)', kind='bad', label='Delete Test Row',
                  vis=f'{on_} && !varCeNew && {can}' + (' && varCeTest' if crit else ''))
        dels.append(dd)
        # --- final buttons (inside the confirm strip)
        deact_do = f'Patch({L}, {real}, {{Active: false}}); Notify("Deactivated (kept, with Restore).", NotificationType.Information)' if has_active else 'Notify("This list has no Active column.", NotificationType.Warning)'
        go = (f'If(varCeAct = "del" && !varCeTest && {str(crit).lower()}, Notify("Only gaptest- or demo- rows can be deleted from this list.", NotificationType.Warning), '
              f'IfError(If(varCeAct = "del", Remove({L}, {real}); Notify("Deleted (site recycle bin).", NotificationType.Success), {deact_do}); Refresh({L}); Set(varCeOpen, false); Set(varCeStep, 0); Set(varCeAct, ""); Reset({p}Confirm), '
              'Notify("Could not do that: " & FirstError.Message, NotificationType.Error)))')
        okc = f'Lower(Trim({p}Confirm.Text)) = Lower(varCeKey)'
        needs = f'((varCeStep = 1 && {str(not crit).lower()}) || varCeStep = 2)'
        gb = pbtn(f'{p}Go{n}', 'Yes, Delete', go, kind='bad', label='Yes, Deactivate', vis=f'{on_} && {needs}',
                  style={'DisplayMode': f'If(varCeStep = 2 && !({okc}), DisplayMode.Disabled, DisplayMode.Edit)'})
        gb.props['Text'] = 'If(varCeAct = "del", "Yes, Delete", "Yes, Deactivate")'
        gos.append(gb)
        if lbl == 'Members': links.append(pbtn(f'{p}LinkMembers', 'Open Member Admin', 'Navigate(Screen23)', kind='out', vis=on_))
    crit_in = f'{SETSEL} in [' + ', '.join(_lit(c) for c in crit_labels) + ']'
    where = 'Switch(' + SETSEL + ', ' + ', '.join(f'{_lit(r[0])}, {_lit("Also managed on: " + r[8] + ".")}' for r in rows) + ', "")'
    # Select(Switch(...)) is not valid Power Fx: the empty-state button uses one If chain on the list name.
    any_new = ' '.join(f'If({SETSEL} = {_lit(r[0])}, Select({p}New{re.sub("[^A-Za-z]", "", r[0])}), ' for r in rows) + 'false' + ')' * len(rows)
    count = '(' + ' + '.join(f'If({SETSEL} = {_lit(r[0])}, CountRows({p}G{re.sub("[^A-Za-z]", "", r[0])}.AllItems), 0)' for r in rows) + ')'
    # list card: list picker and search, column head, rows
    picker = pick(f'{p}Set', 'Classic/DropDown', {'Items': '[' + ', '.join(_lit(x) for x in labels) + ']', 'Default': _lit(labels[0]), 'AccessibleLabel': '"List"',
                   'OnChange': f'Set(varCeOpen, false); Set(varCeNew, false); Set(varCeDetail, false); Set(varCeStep, 0); Reset({p}Search); Reset({p}Confirm)'})
    tools = [fieldbox(f'{p}fSet', 'List', picker), field(f'{p}Search', '"Search: start of the id"')]
    empty = box(f'{p}Empty', [txt(f'{p}EmptyT', '"Nothing here yet"', bold=True), txt(f'{p}EmptyH', '"No rows match. Clear the search, or add the first row."', pt=PT['small'], color=SUBTLE),
                              pbtn(f'{p}EmptyAdd', 'Add Row', any_new, ain='Start')], d='v', gap=8, pad=(24, 16, 24, 16), vis=f'{count} = 0')
    lst = list_card(f'{p}List', tools, ('Record', 'Status'), gals + [empty, box(f'{p}ListF', [txt(f'{p}ListT', SETSEL + ' & ", " & ' + count + ' & " shown"', pt=PT['small'], color=SUBTLE)], d='v', pad=(12, 16, 14, 16))],
                    vis=f'!({CE_ONE}) || !varCeDetail', one=CE_ONE)
    # record card
    head = rec_head(f'{p}DetHead', 'If(varCeNew, "New Row", Coalesce(varCeName, varCeKey))', spill(f'{p}DetState', 'varCeState', word_tone('varCeState'), STATUS_WORDS + ['New'], vis='varCeState <> ""'),
                    'If(varCeNew, ' + SETSEL + ', ' + SETSEL + ' & ", " & varCeKey)',
                    [pbtn(f'{p}Cancel', 'Cancel', 'Set(varCeOpen, false); Set(varCeNew, false); Set(varCeTry, false); Set(varCeStep, 0)', kind='out'), variants(f'{p}SaveV', saves)])
    fs = oa_facts_strip(f'{p}Fx', 'colFF', vis='!varCeNew')
    secs = oa_editor(p, 'colF', 'colFS', nslots, 'varCeTry')
    strip = strip_box(p, [
        txt(f'{p}StepTx', 'If(varCeStep = 1, "Are you sure you want to " & If(varCeAct = "del", "delete", "deactivate") & " this row?" & If(' + crit_in + ', " This is critical data: you will be asked once more.", ""), '
            '"Last check: " & If(varCeAct = "del", "permanently delete ", "deactivate ") & varCeKey & "? It affects " & ' + impact + ' & ". Type " & varCeKey & " to confirm.")', pt=PT['small'], bold=True, color=WAIT),
        field(f'{p}Confirm', '"Type the id to confirm"', vis='varCeStep = 2'),
        rowcol(f'{p}StripBtn', [pbtn(f'{p}StripNo', 'Cancel', f'Set(varCeStep, 0); Set(varCeAct, ""); Reset({p}Confirm)', kind='out'),
                                pbtn(f'{p}StripNext', 'Continue', 'Set(varCeStep, 2)', vis=f'varCeStep = 1 && {crit_in}'), *gos], row_if='true', gap=12)], vis='varCeStep > 0')
    why = txt(f'{p}Why', '"Permanent delete is only for gaptest- and demo- rows on critical lists. Real rows are deactivated (with Restore) or changed on their own screen."', pt=PT['small'], color=SUBTLE,
              vis=f'!varCeNew && {crit_in} && !varCeTest')
    extra = box(f'{p}Xtra', [*links, strip, why], d='v', gap=12, pad=GAPX, vis=f'varCeStep > 0 || ({SETSEL} = "Members") || (!varCeNew && {crit_in} && !varCeTest)')
    foot = rec_foot(f'{p}Foot', where, left=[variants(f'{p}ActV', deacts), variants(f'{p}DelV', dels)] if deacts else [variants(f'{p}DelV', dels)],
                    right=[pbtn(f'{p}CancelF', 'Cancel', 'Set(varCeOpen, false); Set(varCeNew, false); Set(varCeTry, false); Set(varCeStep, 0)', kind='out'), variants(f'{p}SaveFV', saves_f)])
    none = box(f'{p}None', [txt(f'{p}NoneT', '"Select a row"', pt=PT['title'], bold=True, color=INK),
                            txt(f'{p}NoneH', '"Choose a row on the left to edit it, or press New. Every field of the list is editable here; each message appears under its field."', pt=PT['small'], color=SUBTLE)],
               d='v', gap=8, pad=24, vis='!varCeOpen')
    back = back_link(f'{p}BackL', SETSEL, 'Set(varCeDetail, false)', vis=CE_ONE)
    body = box(f'{p}DetBody', [head, fs, *secs, extra, foot], d='v', gap=f'If({PHONE}, 12, 0)', vis='varCeOpen')
    det = record_card(f'{p}Detail', [back, none, body], vis=f'!({CE_ONE}) || varCeDetail')
    main = two_col(f'{p}Main', lst, det)
    pinned = pinned_bar(f'{p}Pin', [pbtn(f'{p}CancelP', 'Cancel', 'Set(varCeOpen, false); Set(varCeNew, false); Set(varCeTry, false); Set(varCeStep, 0)', kind='out', fp=1), box(f'{p}SavePV', saves_p, d='v', fp=1)],
                        vis=f'{PHONE} && varCeOpen && varCeDetail')
    ON_SHOW[key] = 'Set(varCeOpen, false); Set(varCeDetail, false); Set(varCeNew, false); Set(varCeStep, 0)'
    finish_v2(fname, key, px, screen, title, [main], actions=[variants(f'{p}NewV', news)], head_vis=f'!({CE_ONE}) || !varCeDetail', pinned=pinned)


for _k, (_title, _scr, _px, _rows) in CE_SPEC.items():
    build_crud(_k + '.pa.yaml', _k, _px, _scr, _title, _rows)
