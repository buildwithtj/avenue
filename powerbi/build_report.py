#!/usr/bin/env python3
"""Generate the PBIR pages of "Avenue — B Street overview" (v8) from one style/grid block.

  python3 powerbi/build_report.py            -> powerbi/report/definition/pages/** (full set)
  python3 powerbi/build_report.py --bundle   -> powerbi/report_bundle.full.json (every OPTION on)
                                                powerbi/report_bundle.safe.json (every OPTION off)

A bundle maps part path -> file text: definition/pages/** (page.json, visual.json, mobile.json) plus the
report's registered theme part. definition.pbir, report.json, version.json, .platform and the base theme stay
as the service returned them. Schemas: pagesMetadata 1.1.0, page 2.1.0, visualContainer 2.13.0,
visualContainerMobileState 2.4.0; object names checked against reportThemeSchema-2.160.

v14 KPI design (3 Dec 2026, powerbi/KPI_SPEC.md): Welcome + seven section pages (Overview, Revenue, Members,
Utilisation, Bookings, Compliance, Scorecard). Every section page = navigator and help, page title + one-line purpose,
Data shown / Chart dates / Membership plan slicers, two captioned groups of two KPI cards (label, value with unit,
coloured "vs a month ago" line, one-line description), one primary chart and two supporting visuals, a data note
footer (how much test data is shown) and the refresh time. KPI labels and the Scorecard rows come from measures.KPIS.
"""
import json, pathlib, shutil, sys

ROOT = pathlib.Path(__file__).parent
OUT = ROOT / 'report'
THEME_TEXT = (ROOT / 'avenue.theme.json').read_text(encoding='utf-8')
THEME = json.loads(THEME_TEXT)
THEME_PART = 'StaticResources/RegisteredResources/Avenue_B_Street8476456635355166.json'
SCHEMA = 'https://developer.microsoft.com/json-schemas/fabric/item/report/definition'
VER = dict(pages='pagesMetadata/1.1.0', page='page/2.1.0', visual='visualContainer/2.13.0',
           mobile='visualContainerMobileState/2.4.0')

# Features not yet seen working in the service. The full bundle has them on, the safe bundle off.
OPTIONS = dict(
    mobile=True,          # phone layout (mobile.json per visual)
)

# ---- one place for style and layout ---------------------------------------------------
FONT = "'Segoe UI', wf_segoe-ui_normal, helvetica, arial, sans-serif"
FONT_SB = "'Segoe UI Semibold', wf_segoe-ui_semibold, helvetica, arial, sans-serif"
STYLE = dict(
    blue='#2563EB', blue_soft='#EFF4FF', amber='#F59E0B', green='#10B981', violet='#8B5CF6', red='#EF4444',
    cyan='#06B6D4', slate='#64748B', page='#F3F5F9', card='#FFFFFF', text='#0F172A', muted='#64748B',
    grid='#E5E7EB', line='#CBD5E1',
    title_pt=20, sub_pt=11, visual_title_pt=12, visual_sub_pt=10, label_pt=10, kpi_label_pt=11, callout_pt=28,
    radius=12,
)
STATUS = {'Approved': 'green', 'Pending': 'amber', 'Declined': 'red', 'Cancelled': 'red', 'Cancelled (hours kept)': 'red',
          'No-show credited': 'red'}
W, H, M, G = 1280, 720, 24, 16
INNER = W - 2 * M                                    # 1232
GRID = dict(nav_y=10, nav_h=30, help_w=30, title_y=46, slicer_y=44, slicer_h=84,
            kpi_y=136, kpi_h=152, body_y=300, foot_h=20)   # date inputs need ~40 px under the slicer title
GRID['foot_y'] = H - M - GRID['foot_h']             # 676
GRID['body_h'] = GRID['foot_y'] - 8 - GRID['body_y']  # 368
PRIMARY_W = (INNER - G) * 2 // 3                     # 810
SECOND_W = INNER - G - PRIMARY_W                     # 406
PHONE_W = 320                                        # phone layout canvas width

def split(total, n, gap):
    base, rem = divmod(total - gap * (n - 1), n)
    return [base + (1 if i < rem else 0) for i in range(n)]

# ---- tiny PBIR helpers ----------------------------------------------------------------
class Int(int):
    """Integer literal ('40L'); some properties are typed integer in the schema."""

def lit(v):
    if isinstance(v, bool): s = 'true' if v else 'false'
    elif isinstance(v, Int): s = f'{int(v)}L'
    elif isinstance(v, (int, float)): s = f'{v}D'
    else: s = "'" + str(v).replace("'", "''") + "'"
    return {'expr': {'Literal': {'Value': s}}}

def color(c):
    return {'solid': {'color': lit(STYLE.get(c, c))}}

def props(selector=None, **kw):
    item = {'properties': {k: (v if isinstance(v, dict) else lit(v)) for k, v in kw.items()}}
    if selector: item['selector'] = selector
    return [item]

def fcol(table, name):
    return {'Column': {'Expression': {'SourceRef': {'Entity': table}}, 'Property': name}}

def fmea(name, table='Measures'):
    return {'Measure': {'Expression': {'SourceRef': {'Entity': table}}, 'Property': name}}

def col(table, name, label=None):
    p = {'field': fcol(table, name), 'queryRef': f'{table}.{name}', 'nativeQueryRef': name}
    if label: p['displayName'] = label
    return p

def mea(name, table='Measures', label=None):
    p = {'field': fmea(name, table), 'queryRef': f'{table}.{name}', 'nativeQueryRef': name}
    if label: p['displayName'] = label
    return p

DEFAULT = {'id': 'default'}
META = lambda ref: {'metadata': ref}

def text_px(text, pt, bold=False):
    """Conservative width estimate for Segoe UI: average glyph ~0.56 em (0.60 em semibold); 1 pt = 4/3 px."""
    return len(text) * pt * 4 / 3 * (0.60 if bold else 0.56)

TEXT_CHECKS = []   # (name, text, pt, semibold, available px)

def container(title=None, subtitle=None, help_text=None, card=True, pad=16):
    o = {'title': props(show=True, text=title, fontFamily=FONT_SB, fontSize=STYLE['visual_title_pt'],
                        fontColor=color('text'), alignment='left', titleWrap=False) if title else props(show=False)}
    o['subTitle'] = (props(show=True, text=subtitle, fontFamily=FONT, fontSize=STYLE['visual_sub_pt'], fontColor=color('muted'),
                           alignment='left', titleWrap=False) if subtitle else props(show=False))
    if help_text:   # visual header shows only the "?" help icon; hovering it explains the visual
        o['visualHeader'] = props(show=True, showVisualInformationButton=False, showVisualWarningButton=False,
                                  showVisualErrorButton=True, showDrillRoleSelector=False, showDrillUpButton=False,
                                  showDrillToggleButton=False, showDrillDownLevelButton=False, showDrillDownExpandButton=False,
                                  showPinButton=False, showFilterRestatementButton=False, showFocusModeButton=True,
                                  showCopyVisualImageButton=False, showSeeDataLayoutToggleButton=False, showOptionsMenu=False,
                                  showCommentButton=False, showTooltipButton=True, showPersonalizeVisualButton=False,
                                  showSmartNarrativeButton=False, showSetAlertButton=False, showFollowVisualButton=False,
                                  showCopilotSummaryButton=False)
        o['visualHeaderTooltip'] = props(type='Default', text=help_text, fontFamily=FONT, fontSize=STYLE['label_pt'])
    else:
        o['visualHeader'] = props(show=False)
    if card:
        o['background'] = props(show=True, color=color('card'), transparency=0)
        o['border'] = props(show=False, radius=STYLE['radius'])
        o['dropShadow'] = props(show=True, preset='Custom', position='Outer', color=color('text'),
                                transparency=92, shadowBlur=12, shadowDistance=2, angle=90)
        o['padding'] = props(top=pad, bottom=pad, left=pad + 4, right=pad + 4)
    else:
        o['background'] = props(show=False)
        o['dropShadow'] = props(show=False)
        o['padding'] = props(top=0, bottom=0, left=0, right=0)
    return o

class Page:
    def __init__(self, pid, name, question, help_text=''):
        self.pid, self.name, self.question, self.help, self.visuals, self.z = pid, name, question, help_text, [], 0
        self.extra = {}            # page.json additions (tooltip page)
        self.kpi_kinds = {}        # KPI band visual name -> value kinds (phone value check)
        self.size = (W, H)

    def add(self, vid, vtype, box, query=None, objects=None, title=None, subtitle=None, help_text=None, card=True,
            sort=None, filters=None, sync=None, show_all=False, tooltip_page=None, link=None, phone=None, slicer_title=None,
            pad=16):
        x, y, w, h = box
        self.z += 1000
        name = f'{self.pid}_{vid}'
        vis = {'visualType': vtype}
        if query:
            vis['query'] = {'queryState': {role: dict({'projections': p}, **({'showAll': True} if show_all else {}))
                                           for role, p in query.items()}}
            if sort:
                vis['query']['sortDefinition'] = {'sort': [{'field': f, 'direction': d} for f, d in sort], 'isDefaultSort': False}
        if objects: vis['objects'] = objects
        vco = container(title, subtitle, help_text, card, pad)
        if slicer_title:   # the Between date slicer does not draw its own header (v8/v9); use the visual title, styled like a header
            vco['title'] = props(show=True, text=slicer_title, fontFamily=FONT_SB, fontSize=STYLE['label_pt'],
                                 fontColor=color('muted'), alignment='left', titleWrap=False)
        if tooltip_page:
            vco['visualTooltip'] = props(show=True, type='ReportPage', section=tooltip_page)
        if link:
            vco['visualLink'] = props(**link)
        vis['visualContainerObjects'] = vco
        vis['drillFilterOtherVisuals'] = True
        if sync: vis['syncGroup'] = {'groupName': sync, 'fieldChanges': True, 'filterChanges': True}
        v = {'$schema': f"{SCHEMA}/{VER['visual']}/schema.json", 'name': name,
             'position': {'x': x, 'y': y, 'z': self.z, 'width': w, 'height': h, 'tabOrder': self.z}, 'visual': vis}
        if filters: v['filterConfig'] = {'filters': filters}
        v['_phone'] = phone          # (order, height) in the phone layout; None = not on the phone layout
        self.visuals.append(v)
        if title: TEXT_CHECKS.append((name + ' title', title, STYLE['visual_title_pt'], True, w - 2 * (16 + 4) - 28))
        if subtitle: TEXT_CHECKS.append((name + ' subtitle', subtitle, STYLE['visual_sub_pt'], False, w - 2 * (16 + 4)))
        return v

def textbox(page, vid, box, lines, card=False, align=None, phone=None):
    paras = [{'textRuns': [{'value': t, 'textStyle': {'fontFamily': f, 'fontSize': f'{s}pt', 'color': STYLE[c]}}
                           for t, f, s, c in line]} for line in lines]
    if align:
        for para in paras: para['horizontalTextAlignment'] = align
    for line in lines:
        TEXT_CHECKS.append((f'{page.pid}_{vid} text', ''.join(t for t, *_ in line),
                            max(s for _, _, s, _ in line), any(f == FONT_SB for _, f, _, _ in line), box[2] - 8))
    return page.add(vid, 'textbox', box, objects={'general': [{'properties': {'paragraphs': paras}}]}, card=card, phone=phone)

# ---- KPI cards ---------------------------------------------------------------------------
# A KPI card = plain label, the value with its unit (format string in the model), a coloured "▲/▼ n vs a month ago"
# line and a one-line description. Cards show this month so far (point-in-time KPIs: today); charts follow the dates.
# Groups of two cards answer one business question and carry a small caption. No icons or accent bars (UI rule 4).
SAMPLE = {'count': '1,234', 'hours': '1,234.5 h', 'pct': '100.0%', 'money': '$12,345', 'min': '123.4 min', 'text': 'Wed 12 PM'}
KPI_PAD = dict(top=12, bottom=60, left=18, right=18)

def kpi_band(page, groups, box=None, phone=(4, 0)):
    """groups: [(caption, [(measure, label, kind, desc, compare), ...]), ...]. One cardVisual per group."""
    box = box or (M, GRID['kpi_y'], INNER, GRID['kpi_h'])
    n = sum(len(items) for _, items in groups)
    cw = (box[2] - G * (n - 1)) / n
    i = 0
    for g, (caption, items) in enumerate(groups):
        x0 = box[0] + round(i * (cw + G)); x1 = box[0] + round((i + len(items)) * (cw + G) - G)
        textbox(page, f'cap{g}', (x0, box[1], x1 - x0, 20), [[(caption, FONT_SB, STYLE['label_pt'], 'muted')]])
        y, h = box[1] + 24, box[3] - 24
        kpi_chunk(page, f'kpis{g}', [(f'{m} now' if cmp else m, label, kind) for m, label, kind, desc, cmp in items],
                  (x0, y, x1 - x0, h), None if phone is None else (phone[0] + g / 100, 0))
        for k, (m, label, kind, desc, cmp) in enumerate(items):
            cx = box[0] + round((i + k) * (cw + G)); inner = int(cw) - 2 * KPI_PAD['left']
            TEXT_CHECKS.append((f'{page.pid} kpi {m} label', label, STYLE['kpi_label_pt'], False, inner))
            TEXT_CHECKS.append((f'{page.pid} kpi {m} value', SAMPLE[kind], STYLE['callout_pt'], True, inner))
            if cmp:
                page.add(f'trend{i + k}', 'cardVisual', (cx + KPI_PAD['left'], y + h - 54, inner, 20),
                         query={'Data': [mea(f'{m} vs a month ago')]}, card=False, phone=None,
                         objects=text_card(STYLE['label_pt'], FONT_SB, {'expr': fmea(f'{m} vs a month ago colour')}))
                TEXT_CHECKS.append((f'{page.pid} trend {m}', '▼ ' + SAMPLE[kind] + ' vs a month ago', STYLE['label_pt'], True, inner))
            textbox(page, f'desc{i + k}', (cx + KPI_PAD['left'] - 4, y + h - 32, inner + 8, 24), [[(desc, FONT, STYLE['label_pt'], 'muted')]])
        i += len(items)

def text_card(pt, font, colour, align='left'):
    """Objects for a borderless new-card visual that shows one text measure (trend lines, the data note)."""
    return {'value': props(DEFAULT, fontFamily=font, fontSize=pt, horizontalAlignment=align, showBlankAs=' ',
                           fontColor={'solid': {'color': colour}}),
            'label': props(DEFAULT, show=False), 'outline': props(DEFAULT, show=False), 'fillCustom': props(DEFAULT, show=False),
            'padding': props(DEFAULT, paddingSelection='Custom', paddingIndividual=True, topMargin=0, bottomMargin=0, leftMargin=0, rightMargin=0)}

def kpi_chunk(page, vid, items, box, phone, title=None, rows=1, pad=None, value_pt=None):
    """One new-card visual: label above value, white rounded tiles. items: (measure, label, kind)."""
    pad = pad or KPI_PAD
    n = len(items); cols = -(-n // rows)
    objects = {
        'layout': props(DEFAULT, style='Cards', orientation=Int(2 if rows == 1 else 0), columnCount=Int(cols), rowCount=Int(rows),
                        maxTiles=Int(n), alignment='left', columnPadding=G, rowPadding=8 if rows > 1 else 0, backgroundShow=False),
        'value': props(DEFAULT, fontFamily=FONT_SB, fontSize=value_pt or STYLE['callout_pt'], fontColor=color('text'), horizontalAlignment='left'),
        'label': props(DEFAULT, show=True, position='aboveValue', fontFamily=FONT, fontSize=STYLE['kpi_label_pt'],
                       fontColor=color('muted'), horizontalAlignment='left'),
        'fillCustom': props(DEFAULT, show=True, fillColor=color('card'), transparency=0),
        'outline': props(DEFAULT, show=False),
        'shapeCustomRectangle': props(DEFAULT, tileShape='rectangleRounded', rectangleRoundedCurve=STYLE['radius']),
        'padding': props(DEFAULT, paddingSelection='Custom', paddingIndividual=True, topMargin=pad['top'], bottomMargin=pad['bottom'],
                         leftMargin=pad['left'], rightMargin=pad['right'])}
    blank = {'count': '0', 'hours': '0.0 h', 'money': '$0', 'pct': 'n/a', 'min': 'n/a', 'text': 'No bookings'}
    objects['value'] += [p for m, _, kind in items for p in props(META(f'Measures.{m}'), showBlankAs=blank[kind])]
    page.add(vid, 'cardVisual', box, query={'Data': [mea(m, label=label) for m, label, _ in items]}, objects=objects,
             card=bool(title), title=title, phone=phone)
    page.kpi_kinds[f'{page.pid}_{vid}'] = [kind for *_, kind in items]

def mini_cards(page, vid, box, items, title, subtitle=None, phone=None):
    """Four supporting figures in a 2 x 2 grid inside one white tile (no tiles inside the tile)."""
    v = kpi_chunk(page, vid, items, box, phone, title=title, rows=2, pad=dict(top=4, bottom=4, left=0, right=0), value_pt=20)
    vis = page.visuals[-1]['visual']
    vis['objects']['fillCustom'] = props(DEFAULT, show=False)
    if subtitle:
        vis['visualContainerObjects']['subTitle'] = props(show=True, text=subtitle, fontFamily=FONT, fontSize=STYLE['visual_sub_pt'],
                                                          fontColor=color('muted'), alignment='left', titleWrap=False)
        TEXT_CHECKS.append((f'{page.pid}_{vid} subtitle', subtitle, STYLE['visual_sub_pt'], False, box[2] - 40))
    TEXT_CHECKS.append((f'{page.pid}_{vid} title', title, STYLE['visual_title_pt'], True, box[2] - 40))
    for m, label, kind in items:
        TEXT_CHECKS.append((f'{page.pid}_{vid} {m}', label, STYLE['kpi_label_pt'], False, (box[2] - 40 - G) / 2))
        TEXT_CHECKS.append((f'{page.pid}_{vid} {m} value', SAMPLE[kind], 20, True, (box[2] - 40 - G) / 2))

# ---- charts and tables -----------------------------------------------------------------
def axes(start_zero=True, sec_zero=False, pad=40):
    va = dict(showAxisTitle=False, fontSize=STYLE['label_pt'], fontFamily=FONT, labelColor=color('muted'),
              gridlineShow=True, gridlineColor=color('grid'))
    if start_zero: va['start'] = 0
    if sec_zero: va.update(secStart=0, secShowAxisTitle=False)
    ca = dict(showAxisTitle=False, fontSize=STYLE['label_pt'], fontFamily=FONT, labelColor=color('muted'),
              axisType='Categorical', innerPadding=Int(pad))
    return {'categoryAxis': props(**ca), 'valueAxis': props(**va)}

def chart(labels=True, legend=True, **axis_kw):
    o = axes(**axis_kw)
    o['legend'] = props(show=legend, position='Top', fontSize=STYLE['label_pt'], fontFamily=FONT, labelColor=color('muted'))
    o['labels'] = props(show=labels, fontSize=STYLE['label_pt'], fontFamily=FONT, color=color('text'), enableBackground=False)
    return o

def series(obj, pairs):
    obj['dataPoint'] = [{'properties': {'fill': color(c)}, 'selector': {'metadata': f'Measures.{m}'}} for m, c in pairs]
    return obj

def status_points(obj, table='AvenueBookings'):
    obj['dataPoint'] = [{'properties': {'fill': color(c)}, 'selector': {'data': [{'scopeId': {'Comparison': {
        'ComparisonKind': 0, 'Left': fcol(table, 'Status'), 'Right': {'Literal': {'Value': f"'{s}'"}}}}}]}}
        for s, c in STATUS.items()]
    return obj

def target_line(obj, measure, name):
    obj['y1AxisReferenceLine'] = [{'properties': {
        'show': lit(True), 'value': {'expr': fmea(measure)}, 'displayName': lit(name), 'lineColor': color('slate'),
        'style': lit('dashed'), 'width': lit(2), 'position': lit('front'), 'dataLabelShow': lit(True),
        'dataLabelText': lit('ValueAndName'), 'dataLabelColor': color('slate'),
        'dataLabelHorizontalPosition': lit('right'), 'dataLabelVerticalPosition': lit('above')},
        'selector': {'id': '1'}}]
    return obj

def status_font(obj, measure):
    obj['values'] = obj['values'] + [{'properties': {'fontColor': {'solid': {'color': {'expr': fmea(f'{measure} colour')}}}},
                                      'selector': {'data': [{'dataViewWildcard': {'matchingOption': 1}}], 'metadata': f'Measures.{measure}'}}]
    return obj

def table(page, vid, box, fields, title, subtitle, help_text, bars=(), sort=None, show_all=False, status=None,
          min_w=None, totals=True, phone=None, tooltips=None, first_w=None):
    """Columns 2..n as wide as their header (or min_w); column 1 takes the rest (>= ~12 characters)."""
    min_w = min_w or {}
    usable = int((box[2] - 40 - 16) * 0.95)
    rest = []
    for f in fields[1:]:
        head = f.get('displayName') or f['nativeQueryRef']
        rest.append((f['queryRef'], max(int(text_px(head, STYLE['label_pt'], True)) + 16, min_w.get(f['queryRef'], 0), 52)))
    first = usable - sum(w for _, w in rest)
    TEXT_CHECKS.append((f'{page.pid}_{vid} first column', 'M' * 12, STYLE['label_pt'], False, first))
    o = {'columnHeaders': props(fontFamily=FONT_SB, fontSize=STYLE['label_pt'], fontColor=color('text'), wordWrap=False),
         'values': props(fontFamily=FONT, fontSize=STYLE['label_pt'], wordWrap=True),
         'grid': props(gridVertical=False, gridHorizontal=True, gridHorizontalColor=color('grid'), rowPadding=6),
         'columnWidth': [{'properties': {'value': lit(w)}, 'selector': {'metadata': r}}
                         for r, w in [(fields[0]['queryRef'], first)] + rest]}
    if bars:
        o['columnFormatting'] = [{'properties': {'dataBars': {'positiveColor': color('blue'), 'negativeColor': color('red'),
                                  'axisColor': color('grid'), 'reverseDirection': lit(False), 'hideText': lit(False)}},
                                  'selector': {'metadata': r}} for r in bars]
    if status: status_font(o, status)
    if not totals: o['total'] = props(totals=False)
    q = {'Values': fields}
    if tooltips: q['Tooltips'] = tooltips
    page.add(vid, 'tableEx', box, query=q, title=title, subtitle=subtitle, help_text=help_text, objects=o,
             sort=sort, show_all=show_all, phone=phone)
    page.visuals[-1]['_min_w'] = min_w

# ---- page skeleton ---------------------------------------------------------------------
SECTIONS = ['overview', 'revenue', 'members', 'utilisation', 'approvals', 'compliance', 'scorecard']
SLICER_W = dict(data=180, date=300, plan=220)
LEFT_W = INNER - sum(SLICER_W.values()) - 3 * G     # title and purpose column (484)

def header(page, dates=True):
    """Row 1: navigator tabs across the width and the help button. Row 2: page title and one-line purpose (left),
    Data shown / Dates / Membership plan slicers (right). Footer: data note (left), refresh time (right)."""
    nav_w = W - 2 * M - GRID['help_w'] - 8
    page.add('nav', 'pageNavigator', (M, GRID['nav_y'], nav_w, GRID['nav_h']), card=False, phone=(2, 0), objects={
        'text': props(DEFAULT, fontSize=STYLE['label_pt'], fontFamily=FONT_SB, fontColor=color('muted'))
                + props({'id': 'selected'}, fontColor=color('card'))
                + props({'id': 'hover'}, fontColor=color('blue')),
        'fill': props(DEFAULT, show=True, fillColor=color('card'), transparency=0)
                + props({'id': 'selected'}, show=True, fillColor=color('blue'), transparency=0)
                + props({'id': 'hover'}, show=True, fillColor=color('blue_soft'), transparency=0),
        'outline': props(DEFAULT, show=False) + props({'id': 'selected'}, show=False),
        'shape': props(tileShape='pill'),
        'layout': props(cellPadding=6),
        'pages': props(showHiddenPages=False, showTooltipPages=False)})
    TEXT_CHECKS.append((f'{page.pid} nav tab', 'Utilisation', STYLE['label_pt'], True, nav_w / 8 - 6 - 24))
    page.add('help', 'actionButton', (W - M - GRID['help_w'], GRID['nav_y'], GRID['help_w'], GRID['nav_h']), card=False, phone=None,
             objects={'icon': props(DEFAULT, show=True, shapeType='information', lineColor=color('blue'), lineWeight=2),
                      'fill': props(DEFAULT, show=True, fillColor=color('blue_soft'), transparency=0),
                      'outline': props(DEFAULT, show=False), 'shape': props(tileShape='oval'),
                      'text': props(DEFAULT, show=False)},
             link=dict(show=True, type='PageNavigation', navigationSection=page.pid, tooltip=page.help,
                       enabledTooltip=page.help, disabledTooltip=page.help))
    textbox(page, 'title', (M, GRID['title_y'], LEFT_W, 34), [[(page.name, FONT_SB, STYLE['title_pt'], 'text')]], phone=(0, 40))
    textbox(page, 'purpose', (M, GRID['title_y'] + 36, LEFT_W, 40), [[(page.question, FONT, STYLE['sub_pt'], 'muted')]], phone=(1, 0))
    y, h = GRID['slicer_y'], GRID['slicer_h']
    st = lambda: {'header': props(show=True, fontFamily=FONT_SB, textSize=STYLE['label_pt'], fontColor=color('muted')),
                  'items': props(fontFamily=FONT, textSize=STYLE['label_pt']),
                  'date': props(fontFamily=FONT, textSize=STYLE['label_pt'])}
    x = W - M
    x -= SLICER_W['plan']
    page.add('plan', 'slicer', (x, y, SLICER_W['plan'], h), query={'Values': [col('AvenuePlans', 'PlanName', 'Membership plan')]},
             objects=dict(st(), data=props(mode='Dropdown')), sync='avenue_plan', phone=(31, 0), pad=6)
    x -= G + SLICER_W['date']
    if dates:
        page.add('date', 'slicer', (x, y, SLICER_W['date'], h), query={'Values': [col('Date', 'Date', 'Chart dates')]},
                 # v10/v11: with the title and the slider the Between slicer had no room and drew only its funnel icon
                 objects=dict(st(), header=props(show=False), data=props(mode='Between'), slider=props(show=False)),
                 sync='avenue_date', phone=(30, 0), slicer_title='Chart dates', pad=6)
    x -= G + SLICER_W['data']
    page.add('data', 'slicer', (x, y, SLICER_W['data'], h), query={'Values': [col('Data source', 'Kind', 'Data shown')]},
             objects=dict(st(), data=props(mode='Dropdown'), selection=props(singleSelect=True)), sync='avenue_data', phone=(29, 0), pad=6)
    TEXT_CHECKS.append((f'{page.pid} title', page.name, STYLE['title_pt'], True, LEFT_W - 8))
    TEXT_CHECKS.append((f'{page.pid} purpose', page.question, STYLE['sub_pt'], False, LEFT_W - 8))
    footer(page)

def footer(page, refreshed_phone=3):
    rw = 300
    page.add('note', 'cardVisual', (M, GRID['foot_y'], INNER - rw - G, GRID['foot_h']), query={'Data': [mea('Data note')]},
             card=False, phone=None, objects=text_card(STYLE['label_pt'], FONT, lit(STYLE['muted'])))
    TEXT_CHECKS.append((f'{page.pid} data note', 'Live and test data: 1,234 of 1,234 bookings and 1,234 of 1,234 members are test data. '
                        'Pick Live data to hide them.', STYLE['label_pt'], False, INNER - rw - G))
    page.add('refreshed', 'card', (W - M - rw, GRID['foot_y'] - 2, rw, 24),
             query={'Values': [mea('Last refreshed', 'Refresh info')]}, card=False, phone=(refreshed_phone, 0), objects={
                 'labels': props(fontFamily=FONT, fontSize=STYLE['label_pt'], color=color('muted')),
                 'categoryLabels': props(show=False)})
    TEXT_CHECKS.append((f'{page.pid} refreshed', 'Data refreshed 31 Dec 2026, 12:59 PM ET', STYLE['label_pt'], False, rw))

def body():
    """Primary chart (left, full body height) + two stacked supporting boxes (right)."""
    x2 = M + PRIMARY_W + G
    hh = (GRID['body_h'] - G) // 2
    return ((M, GRID['body_y'], PRIMARY_W, GRID['body_h']),
            (x2, GRID['body_y'], SECOND_W, hh),
            (x2, GRID['body_y'] + hh + G, SECOND_W, GRID['body_h'] - hh - G))

DESC = lambda m: [(fmea(m), 'Descending')]
NAME = lambda label='Member': col('AvenueMembers', 'MemberName', label)
DOC_MEMBER = lambda: col('AvenueMemberDocuments', 'MemberKey', 'Member')
D = lambda n, l=None: col('Date', n, l)
PLAN_NAMED = [{'name': 'plan_named', 'field': fcol('AvenuePlans', 'PlanName'), 'type': 'Advanced', 'filter': {
    'Version': 2, 'From': [{'Name': 't', 'Entity': 'AvenuePlans', 'Type': 0}],
    'Where': [{'Condition': {'Not': {'Expression': {'Comparison': {'ComparisonKind': 0,
        'Left': {'Column': {'Expression': {'SourceRef': {'Source': 't'}}, 'Property': 'PlanName'}},
        'Right': {'Literal': {'Value': 'null'}}}}}}}]}}]

# KPI card definitions: (measure, card label, kind, one-line description, compare with a month ago)
K = dict(
    mrr=('Monthly recurring revenue', 'Recurring revenue a month', 'money', 'Plan prices of active members', True),
    active=('Active members', 'Active members', 'count', 'Members able to book today', True),
    hours=('Booked hours', 'Hours booked this month', 'hours', 'Approved bookings, this month', True),
    occupancy=('Kitchen occupancy', 'Kitchen occupancy', 'pct', 'Hours booked of 2 x 24 h a day', True),
    extra=('Extra-hour revenue', 'Extra-hour revenue', 'money', 'Hours above plan, at plan rate', True),
    collected=('Paid amount', 'Collected this month', 'money', 'Invoice payments received', True),
    outstanding=('Outstanding amount', 'Still to collect', 'money', 'Open invoices not yet paid', True),
    new=('New members', 'New members this month', 'count', 'Members added this month', True),
    pipeline=('Applicants in pipeline', 'Applicants in pipeline', 'count', 'Applications not yet active', False),
    adoption=('Adoption %', 'Members who booked', 'pct', 'Active members with a booking', True),
    planused=('Plan hours used %', 'Plan hours used', 'pct', 'Hours used of hours in plans', True),
    busiest=('Busiest time', 'Busiest time', 'text', 'Most hours booked, last 90 days', False),
    requests=('Booking requests', 'Booking requests', 'count', 'Requests for this month', True),
    approval=('Approval rate', 'Approval rate', 'pct', 'Decided requests not declined', True),
    missed=('Missed check-in rate', 'Missed check-ins', 'pct', 'Started bookings with no check-in', True),
    completion=('Check-in completion', 'Check-in completion', 'pct', 'Started bookings checked in', True),
    blocked=('Members blocked', 'Members blocked', 'count', 'Active, expired document', True),
    compliant=('Compliant members %', 'Fully compliant', 'pct', 'Active members, nothing expired', True),
    expired=('Documents expired', 'Documents expired', 'count', 'Past expiry, still on file', True),
    expiring=('Documents expiring in 30 days', 'Expiring in 30 days', 'count', 'Renewals to chase now', True),
)

# ---- pages -------------------------------------------------------------------------------
def build():
    TEXT_CHECKS.clear()
    wel = Page('welcome', 'Welcome', 'Avenue at a glance')
    P = [Page('overview', 'Overview', 'Is Flavors growing, and is the kitchen being used?',
              'Overview. Cards show this month so far against the same days last month (green is good, red is bad). '
              'Charts follow Chart dates. Data shown hides or shows test data.'),
         Page('revenue', 'Revenue', 'Is recurring revenue growing, and is it collected?',
              'Revenue. Recurring revenue is the plan price of every active member. Invoices and payments come from Stripe, '
              'which is in test mode for now, so they are not real payments.'),
         Page('members', 'Members', 'Are we gaining members, and do they use their plans?',
              'Members. Active members are measured on each date; new members by the date they were added. '
              'Plan hours are the hours included in each member’s plan for the months shown.'),
         Page('utilisation', 'Utilisation', 'How full is the kitchen, and when is it busy?',
              'Utilisation. Occupancy compares hours booked with two companies x 24 hours a day. '
              'Darker squares in the grid mean more hours booked at that weekday and start hour.'),
         Page('approvals', 'Bookings', 'Is demand handled quickly, and do members show up?',
              'Bookings. Requests are booking requests by the date they start. A missed check-in is an approved booking '
              'with no entry check-in in time; completion is the share of started bookings that checked in.'),
         Page('compliance', 'Compliance', 'Can every member legally use the kitchen?',
              'Compliance. A member with an expired document cannot book. Expiring means within the next 30 days.'),
         Page('scorecard', 'Scorecard', 'Every KPI, this month against the same days last month.',
              'Scorecard. One row per KPI. Green change is good for the business, red is bad, grey is neutral. '
              'Point-in-time KPIs compare today with the same day last month.')]

    # Welcome: wordmark, one line, seven section tiles, how-to strip, footnote
    wel.add('wordmark', 'tableEx', (W // 2 - 460, 56, 920, 210), card=False, phone=(0, 120),
            query={'Values': [mea('Avenue wordmark', label=' ')]}, objects={
                'grid': props(imageHeight=Int(176), imageWidth=Int(774), gridHorizontal=False, gridVertical=False,
                              outlineWeight=Int(0), rowPadding=0),
                'columnHeaders': props(fontColor=color('page'), backColor=color('page'), outlineStyle=Int(0)),
                'values': props(backColorPrimary=color('page'), backColorSecondary=color('page'), outlineStyle=Int(0)),
                'total': props(totals=False)})
    textbox(wel, 'tagline', (W // 2 - 500, 272, 1000, 32), [[('Revenue, members, bookings and compliance for Flavors Culinary Hub, in one place.',
                                                                FONT, 14, 'muted')]], align='center', phone=(1, 56))
    tiles = [('overview', 'Overview', 'Growth at a glance'), ('revenue', 'Revenue', 'Recurring, extra, collected'),
             ('members', 'Members', 'Growth and plan use'), ('utilisation', 'Utilisation', 'How full, and when'),
             ('approvals', 'Bookings', 'Demand and check-ins'), ('compliance', 'Compliance', 'Who can book'),
             ('scorecard', 'Scorecard', 'Every KPI, month on month')]
    tw = split(INNER - 2 * 64, 4, G)
    for i, (pid, label, desc) in enumerate(tiles):
        r, c = divmod(i, 4)
        x = M + 64 + sum(tw[:c]) + G * c + (0 if r == 0 else (tw[0] + G) // 2); y = 336 + r * (88 + G)
        # v8/v9: button text never rendered, so the words are a text box card and the button on top is transparent
        textbox(wel, f'tile_{pid}', (x, y, tw[c], 88), [[(label, FONT_SB, 15, 'text')], [(desc, FONT, 11, 'muted')]],
                card=True, phone=(3 + i, 0))
        wel.add(f'go_{pid}', 'actionButton', (x, y, tw[c], 88), card=False, phone=None,
                objects={'text': props(DEFAULT, show=False),
                         'icon': props(DEFAULT, show=True, shapeType='rightArrow', lineColor=color('blue'), lineWeight=2,
                                       horizontalAlignment='right', rightMargin=20),
                         'fill': props(DEFAULT, show=True, fillColor=color('card'), transparency=100)
                                 + props({'id': 'hover'}, show=True, fillColor=color('blue'), transparency=92),
                         'outline': props(DEFAULT, show=False) + props({'id': 'hover'}, show=True, lineColor=color('blue'), weight=1),
                         'shape': props(tileShape='rectangleRounded', rectangleRoundedCurve=STYLE['radius'])},
                link=dict(show=True, type='PageNavigation', navigationSection=pid, tooltip=f'Open {label}: {desc}'))
        wel.visuals[-1]['_pair'] = f'welcome_tile_{pid}'
    textbox(wel, 'howto', (M + 120, 560, INNER - 240, 96), [
        [('How to read this report  ', FONT_SB, 11, 'text'),
         ('Cards show this month so far, with the change from the same days last month: green is good for the business, red is bad. '
          'Charts follow Chart dates. Data shown hides or shows test data. Hover any chart for exact values.', FONT, 10, 'muted')]],
        align='center', phone=(10, 120))
    TEXT_CHECKS.pop()  # the how-to line wraps to several lines by design
    footer(wel, refreshed_phone=97)

    for p in P: header(p, dates=p.pid != 'scorecard')
    ov, rv, me, ut, ap, co, sc = P

    # Overview
    kpi_band(ov, [('Is revenue growing?', [K['mrr'], K['active']]), ('Is the kitchen used?', [K['hours'], K['occupancy']])])
    a, b, c = body()
    ov.add('growth', 'lineClusteredColumnComboChart', a, phone=(20, 260),
           query={'Category': [D('MonthLabel', 'Month')], 'Y': [mea('Monthly recurring revenue', label='Recurring revenue a month')],
                  'Y2': [mea('Active members', label='Active members')], 'Tooltips': [mea('New members', label='New members')]},
           objects=series(chart(labels=True, sec_zero=True, pad=60), (('Monthly recurring revenue', 'blue'), ('Active members', 'slate'))),
           title='Recurring revenue and members, month by month',
           subtitle='Bars: revenue a month at month end (left). Line: active members (right).',
           help_text='Plan price of every active member at the end of each month (today for this month). Stripe is in test mode.')
    ov.add('week', 'clusteredColumnChart', b, phone=(21, 220),
           query={'Category': [D('WeekLabel', 'Week starting')], 'Y': [mea('Booked hours', label='Hours booked')],
                  'Tooltips': [mea('Approved bookings', label='Approved bookings'), mea('Booking requests', label='All requests')]},
           objects=series(chart(labels=False, legend=False, pad=60), (('Booked hours', 'blue'),)),
           title='Hours booked per week',
           help_text='Approved bookings by the Monday of the week they start. Booked hours, not attended hours.')
    ov.add('status', 'clusteredBarChart', c, phone=(22, 220),
           query={'Category': [col('AvenueBookings', 'Status', 'Outcome')], 'Y': [mea('Booking requests', label='Requests')],
                  'Tooltips': [mea('Booked hours', label='Hours booked (approved only)')]},
           objects=status_points(chart(legend=False, pad=40)), sort=DESC('Booking requests'),
           title='What happened to booking requests?', subtitle='Green went ahead, amber waiting, red did not.',
           help_text='Every booking request in the chart dates, by its current outcome.')

    # Revenue
    kpi_band(rv, [('What are we earning?', [K['mrr'], K['extra']]), ('Is it being collected?', [K['collected'], K['outstanding']])])
    a, b, c = body()
    rv.add('bymonth', 'clusteredColumnChart', a, phone=(20, 260),
           query={'Category': [D('MonthLabel', 'Month')], 'Y': [mea('Invoiced amount', label='Invoiced'), mea('Paid amount', label='Collected')],
                  'Tooltips': [mea('Outstanding amount', label='Still to collect'), mea('Collection rate', label='Collection rate')]},
           objects=series(chart(pad=50), (('Invoiced amount', 'blue'), ('Paid amount', 'green'))),
           title='Invoiced and collected each month', subtitle='Stripe invoices by invoice month (test mode).',
           help_text='Invoices not draft or void. Collected = amount paid on them. Stripe is in test mode until B Street approves going live.')
    rv.add('byplan', 'clusteredBarChart', b, phone=(21, 220),
           query={'Category': [col('AvenuePlans', 'PlanName', 'Plan')], 'Y': [mea('Monthly recurring revenue', label='Recurring revenue a month')],
                  'Tooltips': [mea('Active members', label='Active members')]},
           objects=series(chart(legend=False, pad=50), (('Monthly recurring revenue', 'blue'),)), sort=DESC('Monthly recurring revenue'),
           filters=PLAN_NAMED, title='Which plans bring the revenue?',
           help_text='Recurring revenue a month by plan, at the end of the chart dates (today if the dates run to today).')
    mini_cards(rv, 'other', c, [('Joining fees due', 'Joining fees due', 'money'), ('Collection rate', 'Collection rate', 'pct'),
                                ('Storage income a month', 'Storage a month', 'money'), ('Event quotes open', 'Event quotes open', 'money')],
               'Other income and pipeline', 'Fees and collection follow the dates.', phone=(22, 0))

    # Members
    kpi_band(me, [('Are we growing?', [K['active'], K['new']]), ('Who is coming and using it?', [K['pipeline'], K['adoption']])])
    a, b, c = body()
    table(me, 'table', a, [NAME(), col('AvenuePlans', 'PlanName', 'Plan'), mea('Hours used', label='Hours used'),
          mea('Plan hours', label='Plan hours'), mea('Plan hours used %', label='Plan used'), mea('Extra-hour revenue', label='Extra $')],
          'How much of their plan does each member use?', 'Over 100% = above plan (extra hours); low use = at risk of leaving.',
          'Hours used from the hours ledger; plan hours = the plan’s monthly hours for each month since joining. Extra $ = hours above plan x plan rate.',
          bars=('Measures.Hours used',), sort=DESC('Hours used'), min_w={'AvenuePlans.PlanName': 150}, phone=(20, 300))
    me.add('byplan', 'clusteredBarChart', b, phone=(21, 220),
           query={'Category': [col('AvenuePlans', 'PlanName', 'Plan')], 'Y': [mea('Active members', label='Active members')],
                  'Tooltips': [mea('Monthly recurring revenue', label='Recurring revenue a month')]},
           objects=series(chart(legend=False, pad=50), (('Active members', 'green'),)), sort=DESC('Active members'),
           filters=PLAN_NAMED, title='Which plans are members on?',
           help_text='Members whose status is Active, by their membership plan.')
    me.add('trend', 'clusteredColumnChart', c, phone=(22, 220),
           query={'Category': [D('MonthLabel', 'Month')], 'Y': [mea('Active members', label='Active members')],
                  'Tooltips': [mea('New members', label='New members'), mea('Net member growth', label='Net growth')]},
           objects=series(chart(legend=False, pad=50), (('Active members', 'green'),)),
           title='Active members at each month end',
           help_text='Active members at the end of each month (today for this month). Members who left have no date, so they are not shown.')

    # Utilisation
    kpi_band(ut, [('How full is the kitchen?', [K['hours'], K['occupancy']]), ('Do members use their plans?', [K['planused'], K['busiest']])])
    a, b, c = body()
    heat = {'columnHeaders': props(fontFamily=FONT_SB, fontSize=STYLE['label_pt']),
            'rowHeaders': props(fontFamily=FONT, fontSize=STYLE['label_pt']),
            'values': [{'properties': {'fontFamily': lit(FONT), 'fontSize': lit(STYLE['label_pt']),
                                       'backColor': {'solid': {'color': {'expr': {'FillRule': {'Input': fmea('Booked hours'),
                'FillRule': {'linearGradient2': {'min': {'color': {'Literal': {'Value': f"'{THEME['minimum']}'"}}},
                                                 'max': {'color': {'Literal': {'Value': f"'{THEME['maximum']}'"}}},
                                                 'nullColoringStrategy': {'strategy': {'Literal': {'Value': "'asZero'"}}}}}}}}}}},
                'selector': {'data': [{'dataViewWildcard': {'matchingOption': 1}}], 'metadata': 'Measures.Booked hours'}}]}
    ut.add('heat', 'pivotTable', a, phone=(20, 260),
           query={'Rows': [col('Date', 'Weekday', 'Day')], 'Columns': [col('AvenueBookings', 'StartHour', 'Start hour (0-23)')],
                  'Values': [mea('Booked hours', label='Hours booked')]}, objects=heat, show_all=True,
           title='At what days and hours is the kitchen booked?', subtitle='Darker = more hours booked at that weekday and start hour.',
           help_text='Approved bookings only, by the weekday and hour (Eastern time) the booking starts.')
    table(ut, 'eqtable', (b[0], b[1], b[2], b[3] + G + c[3]), [col('AvenueEquipment', 'EquipmentName', 'Equipment'),
          mea('Equipment hours', label='Hours'), mea('Equipment in use %', label='In use')],
          'Which equipment is booked?', 'Blank means not booked in these dates.',
          'Hours from approved bookings that list the item. In use = hours / (days so far x 24 h).',
          bars=('Measures.Equipment hours',), sort=[(fcol('AvenueEquipment', 'EquipmentName'), 'Ascending')], show_all=True,
          phone=(21, 300), tooltips=[col('AvenueEquipment', 'Category', 'Category')])

    # Bookings (page id kept from v13)
    kpi_band(ap, [('Is demand handled well?', [K['requests'], K['approval']]), ('Do members show up?', [K['missed'], K['completion']])])
    a, b, c = body()
    ap.add('status', 'columnChart', a, phone=(20, 260),
           query={'Category': [D('MonthLabel', 'Month')], 'Y': [mea('Booking requests', label='Requests')],
                  'Series': [col('AvenueBookings', 'Status', 'Outcome')],
                  'Tooltips': [mea('Approval rate', label='Approval rate'), mea('Cancellation rate', label='Cancellation rate')]},
           objects=status_points(chart(pad=50)),
           title='How were booking requests decided each month?', subtitle='Each bar splits that month’s requests by outcome.',
           help_text='Every booking request by the month it starts and its current outcome.')
    ap.add('kind', 'clusteredColumnChart', b, phone=(21, 220),
           query={'Category': [col('AvenueCheckIns', 'Kind', 'Check-in type')],
                  'Y': [mea('Check-ins recorded', label='Submitted'), mea('Check-ins failed', label='Failed')],
                  'Tooltips': [mea('Check-ins with a critical fail', label='Critical fails')]},
           objects=series(chart(pad=70), (('Check-ins recorded', 'blue'), ('Check-ins failed', 'red'))),
           title='Do check-ins pass?', subtitle='Submitted and failed, by check-in type.',
           help_text='A check-in fails when any answer is No; critical fails are a No on a critical question.')
    mini_cards(ap, 'handling', c, [('Average time to decide (min)', 'Time to decide', 'min'), ('Declined bookings', 'Declined', 'count'),
                                   ('Cancellations', 'Cancellations', 'count'), ('Check-ins with a critical fail', 'Critical fails', 'count')],
               'How requests are handled', 'In the chart dates.', phone=(22, 0))

    # Compliance
    kpi_band(co, [('Who cannot book?', [K['blocked'], K['compliant']]), ('What needs renewing?', [K['expired'], K['expiring']])])
    a, b, c = body()
    table(co, 'expiry', a, [DOC_MEMBER(), col('AvenueMemberDocuments', 'DocType', 'Type'),
          col('AvenueMemberDocuments', 'ExpiryDate', 'Expires'), mea('Document status', label='Status')],
          'Which documents expire first?', 'Soonest expiry at the top; status is as of today.',
          'Live documents only (not replaced or rejected). Expiring = within the next 30 days.',
          status='Document status', sort=[(fcol('AvenueMemberDocuments', 'ExpiryDate'), 'Ascending')],
          min_w={'AvenueMemberDocuments.ExpiryDate': 96, 'Measures.Document status': 104, 'AvenueMemberDocuments.DocType': 76},
          totals=False, phone=(20, 300))
    co.add('bytype', 'columnChart', b, phone=(21, 220),
           query={'Category': [col('AvenueMemberDocuments', 'DocType', 'Document type')], 'Y': [
               mea('Documents current', label='Current'), mea('Documents expiring in 30 days', label='Expiring in 30 days'),
               mea('Documents expired', label='Expired')]},
           objects=series(chart(pad=50), (('Documents current', 'green'), ('Documents expiring in 30 days', 'amber'), ('Documents expired', 'red'))),
           title='Which types need attention?', subtitle='Green current, amber expiring soon, red expired.',
           help_text='Live documents by type and status at the end of the chart dates (today if they run to today).')
    co.add('renew', 'clusteredBarChart', c, phone=(22, 220),
           query={'Category': [DOC_MEMBER()], 'Y': [mea('Documents expired', label='Expired'),
                  mea('Documents expiring in 30 days', label='Expiring in 30 days')]},
           objects=series(chart(pad=50), (('Documents expired', 'red'), ('Documents expiring in 30 days', 'amber'))),
           sort=DESC('Documents expired'), title='Who needs to renew?', subtitle='Expired or expiring documents per member.',
           help_text='Counts of each member’s expired and expiring live documents.')

    # Scorecard: every KPI in one table
    table(sc, 'kpis', (M, GRID['kpi_y'], INNER, GRID['foot_y'] - 8 - GRID['kpi_y']),
          [col('KPI list', 'KPI', 'KPI'), col('KPI list', 'Section', 'Area'), mea('KPI now', label='This month so far'),
           mea('KPI a month ago', label='Same days last month'), mea('KPI change', label='Change'), col('KPI list', 'Meaning', 'What it means')],
          'All KPIs, this month against last month', 'Green change is good for the business, red is bad.',
          'Flow KPIs (hours, requests, money) add up this month to today and the same days last month. '
          'Point-in-time KPIs (members, recurring revenue, documents) compare today with the same day last month.',
          status='KPI change', sort=[(fcol('KPI list', 'KPI'), 'Ascending')], totals=False, phone=(20, 400),
          min_w={'KPI list.Meaning': 470, 'Measures.KPI now': 130, 'Measures.KPI a month ago': 150, 'Measures.KPI change': 110,
                 'KPI list.Section': 96})

    pages = [wel] + P
    return pages

# ---- output --------------------------------------------------------------------------------
# ---- phone layout ------------------------------------------------------------------------
# The phone canvas is PHONE_W logical px wide and is scaled to the device width, so fonts keep their
# point size relative to it. Every phone box below is sized from its content and every text is fit-checked
# against its phone width (PHONE_CHECKS); the build fails if anything would clip or ellipsize.
PHONE_CHECKS = []      # (name, text, pt, semibold, available px, max lines)
PHONE_DROPPED = []     # visuals left off the phone layout because they cannot fit without scrolling
LINE = lambda pt: pt * 4 / 3 * 1.35

def lines_needed(text, pt, bold, width):
    import math
    return max(1, math.ceil(text_px(text, pt, bold) / max(1, width)))

def phone_text_height(v, w):
    h = 12
    for para in v['visual']['objects']['general'][0]['properties']['paragraphs']:
        runs = para['textRuns']; text = ''.join(r['value'] for r in runs)
        pt = max(int(r['textStyle']['fontSize'][:-2]) for r in runs)
        bold = any(r['textStyle']['fontFamily'] == FONT_SB for r in runs)
        h += lines_needed(text, pt, bold, w - 8) * LINE(pt)
    return int(h + 0.5)

def phone_titles(v, name, w):
    """Titles and subtitles may wrap to two lines on the phone; returns the height they take."""
    vco = json.loads(json.dumps(v['visual']['visualContainerObjects']))
    h = 0
    for key, pt, bold in (('title', STYLE['visual_title_pt'], True), ('subTitle', STYLE['visual_sub_pt'], False)):
        p = vco.get(key, [{}])[0].get('properties', {})
        if 'text' in p:
            text = p['text']['expr']['Literal']['Value'].strip("'").replace("''", "'")
            avail = w - 40 - (28 if key == 'title' else 0)
            PHONE_CHECKS.append((f'{name} phone {key}', text, pt, bold, avail, 2))
            h += lines_needed(text, pt, bold, avail) * LINE(pt) + 2
            p['titleWrap'] = lit(True)
    return vco, int(h)

def phone_layout(page):
    """Returns {visual name: (position, objects override or None, visualContainerObjects override or None)}."""
    w, y, out = PHONE_W, 0, {}
    for v in sorted([v for v in page.visuals if v['_phone']], key=lambda v: v['_phone'][0]):
        vt, name = v['visual']['visualType'], v['name']
        objs = vco = None
        if vt == 'textbox':
            card_pad = 2 * 16 + 8 if v['visual']['visualContainerObjects'].get('background', [{}])[0]['properties'].get('show', {}).get('expr', {}).get('Literal', {}).get('Value') == 'true' else 0
            h = phone_text_height(v, w - card_pad) + card_pad
        elif vt == 'pageNavigator':        # 2-column grid of readable buttons instead of seven columns
            objs = json.loads(json.dumps(v['visual']['objects']))
            objs['layout'] = props(orientation=Int(0), columnCount=Int(2), rowCount=Int(4), cellPadding=6)
            h = 4 * 34 + 3 * 6
            PHONE_CHECKS.append((f'{name} phone tab', 'Utilisation', STYLE['label_pt'], True, w / 2 - 6 - 24, 1))
        elif vt == 'card':
            h = 26
        elif vt == 'slicer':
            h = 90
        elif vt == 'cardVisual':           # KPI band: 2 cards per row, wrapped labels, 20 pt values, no icon
            projs = v['visual']['query']['queryState']['Data']['projections']
            n = len(projs); rows = (n + 1) // 2; cw = (w - 8) / 2
            objs = json.loads(json.dumps(v['visual']['objects']))
            objs['layout'] = props(DEFAULT, style='Cards', orientation=Int(0), columnCount=Int(2), rowCount=Int(rows),
                                   alignment='left', columnPadding=8, rowPadding=8, backgroundShow=False)
            objs['value'] = [dict(it, properties=dict(it['properties'], fontSize=lit(18))) for it in objs['value']]
            objs['label'] = props(DEFAULT, show=True, position='aboveValue', fontFamily=FONT, fontSize=STYLE['label_pt'],
                                  fontColor=color('muted'), horizontalAlignment='left', textWrap=True)
            objs['padding'] = props(DEFAULT, paddingSelection='Custom', paddingIndividual=True, topMargin=10, bottomMargin=10,
                                    leftMargin=14, rightMargin=10)
            if 'image' in objs:
                objs['image'] = [dict(it, properties=dict(it['properties'], show=lit(False))) for it in objs['image']]
            for p in projs:
                PHONE_CHECKS.append((f'{name} phone label', p.get('displayName', ''), STYLE['label_pt'], False, cw - 4 - 24, 2))
            kinds = page.kpi_kinds.get(name, [])
            for k in kinds:
                PHONE_CHECKS.append((f'{name} phone value', SAMPLE[k], 18, True, cw - 24, 1))
            h = rows * 96 + (rows - 1) * 8
        elif vt == 'tableEx' and v['visual'].get('query', {}).get('queryState', {}).get('Values', {}).get('projections', [{}])[0].get('field', {}).get('Measure', {}).get('Property') == 'Avenue wordmark':
            objs = json.loads(json.dumps(v['visual']['objects']))
            objs['grid'] = props(imageHeight=Int(68), imageWidth=Int(300), gridHorizontal=False, gridVertical=False,
                                 outlineWeight=Int(0), rowPadding=0)
            h = 100
        elif vt == 'tableEx':
            fields = v['visual']['query']['queryState']['Values']['projections']
            usable = int((w - 40 - 8) * 0.95)
            mins = v.get('_min_w') or {}
            rest = [(f['queryRef'], max(int(text_px(f.get('displayName') or f['nativeQueryRef'], STYLE['label_pt'], True)) + 12, 48,
                                        mins.get(f['queryRef'], 0)))
                    for f in fields[1:]]
            first = usable - sum(x for _, x in rest)
            if first < text_px('M' * 9, STYLE['label_pt'], False):
                PHONE_DROPPED.append(name); continue
            objs = json.loads(json.dumps(v['visual']['objects']))
            objs['columnWidth'] = [{'properties': {'value': lit(x)}, 'selector': {'metadata': r}}
                                   for r, x in [(fields[0]['queryRef'], first)] + rest]
            vco, th = phone_titles(v, name, w)
            h = 40 + th + 230
        elif vt == 'pivotTable':           # the weekday x hour grid needs desktop width
            PHONE_DROPPED.append(name); continue
        elif vt == 'actionButton':
            text = v['visual']['objects']['text'][0]['properties']['text']['expr']['Literal']['Value'].strip("'")
            for line in text.split('\n'):
                PHONE_CHECKS.append((f'{name} phone text', line, 14, True, w - 20 - 52, 1))
            h = 64
        else:                              # charts
            vco, th = phone_titles(v, name, w)
            h = 40 + th + 200
        out[name] = ({'x': 0, 'y': y, 'z': v['position']['z'], 'width': w, 'height': h, 'tabOrder': v['position']['tabOrder']}, objs, vco)
        y += h + 8
    return out

def parts(pages):
    out = {}
    dump = lambda o: json.dumps(o, indent=2, ensure_ascii=False) + '\n'
    order = [p.pid for p in pages]
    out['definition/pages/pages.json'] = dump({'$schema': f"{SCHEMA}/{VER['pages']}/schema.json",
                                               'pageOrder': order, 'activePageName': 'welcome'})
    for p in pages:
        page = {'$schema': f"{SCHEMA}/{VER['page']}/schema.json", 'name': p.pid, 'displayName': p.name,
                'displayOption': 'FitToPage', 'height': p.size[1], 'width': p.size[0]}
        page.update(p.extra)
        page['objects'] = {'background': props(color=color('page'), transparency=0), 'outspace': props(color=color('page'))}
        out[f'definition/pages/{p.pid}/page.json'] = dump(page)
        phone = phone_layout(p) if OPTIONS['mobile'] else {}
        for v in p.visuals:
            if v.get('_pair') in phone:
                pos = dict(phone[v['_pair']][0]); pos['z'] = v['position']['z']; pos['tabOrder'] = v['position']['tabOrder']
                phone[v['name']] = (pos, None, None)
            v = {k: val for k, val in v.items() if k not in ('_phone', '_pair', '_min_w')}
            out[f"definition/pages/{p.pid}/visuals/{v['name']}/visual.json"] = dump(v)
            if v['name'] in phone:
                pos, objs, vco = phone[v['name']]
                m = {'$schema': f"{SCHEMA}/{VER['mobile']}/schema.json"}
                if objs: m['objects'] = objs
                if vco: m['visualContainerObjects'] = vco
                m['position'] = pos
                out[f"definition/pages/{p.pid}/visuals/{v['name']}/mobile.json"] = dump(m)
    out[THEME_PART] = THEME_TEXT
    return out

def overlaps(a, b):
    return a['x'] < b['x'] + b['width'] and b['x'] < a['x'] + a['width'] and a['y'] < b['y'] + b['height'] and b['y'] < a['y'] + a['height']

LIMITS = dict(objects=25, data=15)
DATA_TYPES = {'cardVisual', 'card', 'slicer', 'tableEx', 'pivotTable', 'clusteredBarChart', 'clusteredColumnChart', 'columnChart',
              'barChart', 'lineChart', 'lineClusteredColumnComboChart', 'donutChart'}

def check(pages):
    names = set()
    for p in pages:
        pw, ph = p.size
        assert p.pid.replace('_', '').isalnum() and len(p.pid) <= 50
        assert len(p.visuals) <= LIMITS['objects'], (p.pid, len(p.visuals))
        assert sum(v['visual']['visualType'] in DATA_TYPES for v in p.visuals) <= LIMITS['data'], p.pid
        for v in p.visuals:
            n, pos = v['name'], v['position']
            assert len(n) <= 50 and n.replace('_', '').isalnum(), n
            assert n not in names, n; names.add(n)
            m = 8 if p.pid.startswith('tt_') else M
            assert pos['x'] >= m and pos['x'] + pos['width'] <= pw - m, (n, pos)
            assert pos['y'] >= 8 and pos['y'] + pos['height'] <= ph - 8, (n, pos)
        boxes = [(v['name'], v['position']) for v in p.visuals if '_trend' not in v['name'] and '_desc' not in v['name'] and '_pair' not in v]   # comparison and description lines sit on the KPI cards
        for i, (n1, a) in enumerate(boxes):
            for n2, b in boxes[i + 1:]:
                assert not overlaps(a, b), (n1, n2)
    for name, text, pt, bold, avail in TEXT_CHECKS:
        need = text_px(text, pt, bold)
        assert need <= avail, f'{name}: "{text}" needs ~{need:.0f}px, has {avail:.0f}px'
    if OPTIONS['mobile']:
        PHONE_CHECKS.clear(); PHONE_DROPPED.clear()
        for p in pages: phone_layout(p)
        for name, text, pt, bold, avail, max_lines in PHONE_CHECKS:
            n = lines_needed(text, pt, bold, avail)
            assert n <= max_lines, f'{name}: "{text}" needs {n} lines at {avail:.0f}px (max {max_lines})'
    assert all(STYLE[k] >= 10 for k in ('title_pt', 'sub_pt', 'visual_title_pt', 'visual_sub_pt', 'label_pt', 'kpi_label_pt', 'callout_pt'))
    text = json.dumps([v['visual'] for p in pages for v in p.visuals])
    for small in ("'8D'", "'9D'", '"8pt"', '"9pt"'):
        assert small not in text, small
    for bad in ('IsDemo', 'Q-16', 'gaptest', 'MemberKey\'', 'PROPOSED'):
        visible = [t for t in TEXT_CHECKS if bad in t[1]]
        assert not visible, (bad, visible[:1])

def generate(on):
    for k in OPTIONS: OPTIONS[k] = on
    pages = build(); check(pages)
    return pages, parts(pages)

def summary(pages):
    rows = []
    for p in pages:
        data = sum(v['visual']['visualType'] in DATA_TYPES for v in p.visuals)
        rows.append(f'{p.pid}: {len(p.visuals)} objects, {data} data visuals')
    return rows

if __name__ == '__main__':
    pages, full = generate(True)
    if OUT.exists(): shutil.rmtree(OUT)
    for path, text in full.items():
        f = OUT / path; f.parent.mkdir(parents=True, exist_ok=True); f.write_text(text, encoding='utf-8')
    print('\n'.join(summary(pages)))
    print('left off the phone layout (cannot fit 320 px without scrolling):', ', '.join(sorted(set(PHONE_DROPPED))) or 'none')
    if '--bundle' in sys.argv:
        (ROOT / 'report_bundle.full.json').write_text(json.dumps(full, ensure_ascii=False), encoding='utf-8')
        _, safe = generate(False)
        (ROOT / 'report_bundle.safe.json').write_text(json.dumps(safe, ensure_ascii=False), encoding='utf-8')
        for f in ('report_bundle.full.json', 'report_bundle.safe.json'):
            b = json.loads((ROOT / f).read_text())
            print(f, len(b), 'parts', sum(k.endswith('visual.json') for k in b), 'visuals', sum(k.endswith('mobile.json') for k in b), 'phone')
        shutil.rmtree(ROOT / 'bundles', ignore_errors=True)
