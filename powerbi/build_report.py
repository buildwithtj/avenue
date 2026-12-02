#!/usr/bin/env python3
"""Generate the PBIR pages of "Avenue — B Street overview" (v8) from one style/grid block.

  python3 powerbi/build_report.py            -> powerbi/report/definition/pages/** (full set)
  python3 powerbi/build_report.py --bundle   -> powerbi/report_bundle.full.json (every OPTION on)
                                                powerbi/report_bundle.safe.json (every OPTION off)

A bundle maps part path -> file text: definition/pages/** (page.json, visual.json, mobile.json) plus the
report's registered theme part. definition.pbir, report.json, version.json, .platform and the base theme stay
as the service returned them. Schemas: pagesMetadata 1.1.0, page 2.1.0, visualContainer 2.13.0,
visualContainerMobileState 2.4.0; object names checked against reportThemeSchema-2.160.

v8 design (1 Dec 2026): a Welcome landing page; every section page = header (title as a question, navigator
tabs, help button, refreshed time), slicers, ONE multi-card KPI band, one primary chart (2/3 width) and two
supporting visuals, a plain footnote. ~11 objects per page instead of 19-27.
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
    card_icons=True,      # SVG icon per KPI card (cardVisual image object, static data-URI literal per measure)
    card_tooltips=False,  # v8: tooltip fields on the multi-card did not show on hover; trends are overlays instead
    tooltip_page=True,    # report-page tooltip for the monthly hours chart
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
STATUS = {'Approved': 'green', 'Pending': 'amber', 'Declined': 'red', 'Cancelled': 'red', 'Cancelled (hours kept)': 'red'}
W, H, M, G = 1280, 720, 24, 16
INNER = W - 2 * M                                    # 1232
GRID = dict(label_y=12, nav_x=232, nav_y=10, nav_h=30, help_w=30, q_y=50, q_h=56,
            slicer_y=44, slicer_h=84, kpi_y=136, kpi_h=104, body_y=254, foot_h=20)   # date inputs need ~40 px under the title
GRID['foot_y'] = H - M - GRID['foot_h']             # 676
GRID['body_h'] = GRID['foot_y'] - 8 - GRID['body_y']  # 380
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

# ---- icons (SVG data URIs, static literals: no model measure, no query) ----------------
ICON_PATHS = {   # 24x24 stroke icons
    'check': "<path d='M5 12.5l4.5 4.5L19 7.5'/>",
    'clock': "<circle cx='12' cy='12' r='8.5'/><path d='M12 7.5V12l3 2'/>",
    'gauge': "<path d='M4 16a8 8 0 1116 0'/><path d='M12 16l4-5'/>",
    'people': "<circle cx='9' cy='9' r='3.2'/><path d='M3.5 19a5.5 5.5 0 0111 0'/><circle cx='17' cy='10' r='2.5'/><path d='M15.5 19a4.5 4.5 0 015.2-4.4'/>",
    'trend': "<path d='M4 17l5.5-5.5 3.5 3.5L20 8'/><path d='M15 8h5v5'/>",
    'cross': "<path d='M7 7l10 10M17 7L7 17'/>",
    'undo': "<path d='M9 7L4.5 11.5 9 16'/><path d='M5 11.5h9a5 5 0 010 10h-2'/>",
    'alert': "<path d='M12 4l9 16H3z'/><path d='M12 10v4M12 17v.5'/>",
    'doc': "<path d='M7 3.5h7l4 4V20.5H7z'/><path d='M14 3.5v4h4'/>",
    'money': "<rect x='3.5' y='6.5' width='17' height='11' rx='2'/><circle cx='12' cy='12' r='2.5'/>",
    'plus': "<path d='M12 5v14M5 12h14'/>",
    'cog': "<circle cx='12' cy='12' r='3'/><path d='M12 3v3M12 18v3M3 12h3M18 12h3M5.6 5.6l2.1 2.1M16.3 16.3l2.1 2.1M5.6 18.4l2.1-2.1M16.3 7.7l2.1-2.1'/>",
}

def icon_uri(kind, accent):
    hexc = STYLE[accent]
    svg = (f"<svg xmlns='http://www.w3.org/2000/svg' width='40' height='40' viewBox='0 0 40 40'>"
           f"<rect width='40' height='40' rx='12' fill='{hexc}' fill-opacity='0.12'/>"
           f"<g transform='translate(8 8)' fill='none' stroke='{hexc}' stroke-width='2' stroke-linecap='round' stroke-linejoin='round'>"
           f"{ICON_PATHS[kind]}</g></svg>")
    return 'data:image/svg+xml;utf8,' + svg.replace('%', '%25').replace('#', '%23')

# ---- KPI band: one multi-card visual ---------------------------------------------------
TRENDS = {'Approved bookings', 'Booked hours', 'Check-ins recorded', 'Invoiced amount', 'Paid amount'}
SAMPLE = {'count': '1,234', 'hours': '1,234.5', 'pct': '100.0%', 'money': '$12,345', 'wait': '123.4'}

ICON_PCT = 20      # icon area as a percentage of each KPI card (v8 used 40 and squeezed values)

def kpi_band(page, items, box=None, phone=(4, 0), with_trends=True):
    """items: (measure, label, accent, icon, kind, blank text). One cardVisual, one card per measure:
    11 pt grey label above a 28 pt semibold value, 4 px accent bar, optional SVG icon top right."""
    box = box or (M, GRID['kpi_y'], INNER, GRID['kpi_h'])
    n = len(items)
    cw = (box[2] - G * (n - 1)) / n
    # v9 on the phone canvas: a 4-card band stayed 4 narrow columns (the mobile layout override was ignored).
    # So the band is built from chunks of at most CHUNK cards; on desktop the chunks sit with the normal gutter
    # and look like one row, on a phone each chunk is one row of two.
    chunk = CHUNK if OPTIONS['mobile'] and phone is not None else n
    for c0 in range(0, n, chunk):
        part = items[c0:c0 + chunk]
        x0 = box[0] + round(c0 * (cw + G)); x1 = box[0] + round((c0 + len(part)) * (cw + G) - G)
        kpi_chunk(page, 'kpis' + ('' if c0 == 0 else str(c0 // chunk + 1)), part, (x0, box[1], x1 - x0, box[3]),
                  None if phone is None else (phone[0] + c0 / 100, 0))
    icon_w = cw * ICON_PCT / 100 if OPTIONS['card_icons'] else 0
    for i, (m, label, accent, icon, kind, blank) in enumerate(items):
        avail = cw - 4 - 36 - icon_w
        TEXT_CHECKS.append((f'{page.pid} kpi {m} label', label, STYLE['kpi_label_pt'], False, avail))
        TEXT_CHECKS.append((f'{page.pid} kpi {m} value', SAMPLE[kind], STYLE['callout_pt'], True, avail))
        if m in TRENDS and with_trends:     # "▲/▼ n vs last month" under the value, coloured up green / down red
            cx = box[0] + round(i * (cw + G))
            page.add(f'trend{i}', 'cardVisual', (cx + 22, box[1] + box[3] - 28, int(cw) - 40, 18),
                     query={'Data': [mea(f'{m} trend')]}, card=False, phone=None, objects={
                         'value': props(DEFAULT, fontFamily=FONT_SB, fontSize=STYLE['label_pt'], horizontalAlignment='left',
                                        showBlankAs=' ', fontColor={'solid': {'color': {'expr': fmea(f'{m} trend colour')}}}),
                         'label': props(DEFAULT, show=False), 'outline': props(DEFAULT, show=False),
                         'fillCustom': props(DEFAULT, show=False),
                         'padding': props(DEFAULT, paddingSelection='Custom', paddingIndividual=True,
                                          topMargin=0, bottomMargin=0, leftMargin=0, rightMargin=0)})
            TEXT_CHECKS.append((f'{page.pid} trend {m}', '\u25bc ' + SAMPLE[kind] + ' vs last month', STYLE['label_pt'], True, cw - 40))

CHUNK = 2

def kpi_chunk(page, vid, items, box, phone):
    n = len(items)
    data = [mea(m, label=label) for m, label, *_ in items]
    objects = {
        'layout': props(DEFAULT, style='Cards', orientation=Int(2), columnCount=Int(n), maxTiles=Int(n),
                        alignment='left', columnPadding=G, rowPadding=0, backgroundShow=False),
        'value': props(DEFAULT, fontFamily=FONT_SB, fontSize=STYLE['callout_pt'], fontColor=color('text'), horizontalAlignment='left'),
        'label': props(DEFAULT, show=True, position='aboveValue', fontFamily=FONT, fontSize=STYLE['kpi_label_pt'],
                       fontColor=color('muted'), horizontalAlignment='left'),
        'fillCustom': props(DEFAULT, show=True, fillColor=color('card'), transparency=0),
        'outline': props(DEFAULT, show=False),
        'shapeCustomRectangle': props(DEFAULT, tileShape='rectangleRounded', rectangleRoundedCurve=STYLE['radius']),
        'padding': props(DEFAULT, paddingSelection='Custom', paddingIndividual=True, topMargin=12, bottomMargin=30,
                         leftMargin=18, rightMargin=18),
        'accentBar': [], 'image': []}
    for m, label, accent, icon, kind, blank in items:
        ref = f'Measures.{m}'
        objects['accentBar'] += props(META(ref), show=True, position='Left', width=4, color=color(accent))
        objects['value'] += (props(META(ref), showBlankAs=blank, customFormatString='$#,0') if kind == 'money'
                             else props(META(ref), showBlankAs=blank))
        if OPTIONS['card_icons']:
            objects['image'] += props(META(ref), show=True, imageType='imageUrl', imageUrl=icon_uri(icon, accent),
                                      position='Right', size=32, imageAreaSize=Int(ICON_PCT), altText=label)
    if not objects['image']: del objects['image']
    query = {'Data': data}
    if OPTIONS['card_tooltips']:
        tips = [mea(f'{t} trend', label=f'{t} vs last month') for t in [i[0] for i in items] if t in TRENDS]
        if tips: query['Tooltips'] = tips
    page.add(vid, 'cardVisual', box, query=query, objects=objects, card=False, phone=phone)
    page.kpi_kinds[f'{page.pid}_{vid}'] = [it[4] for it in items]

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
          min_w=None, totals=True, phone=None, tooltips=None):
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
NOTE = 'Figures are provisional and include test data. Payments are in Stripe test mode. Hover any chart for details.'
SECTIONS = ['overview', 'utilisation', 'members', 'approvals', 'compliance', 'revenue']

def header(page, slicers=True):
    """Row 1: AVENUE · SECTION label, navigator tabs across the width, help button.
    Row 2: the page question (left) and the Date range / Membership plan slicers (right).
    Footer: plain footnote (left) and the data refresh time (right)."""
    textbox(page, 'label', (M, GRID['label_y'], GRID['nav_x'] - M - G, 26),
            [[('AVENUE  ', FONT_SB, STYLE['label_pt'], 'blue'), (page.name.upper(), FONT_SB, STYLE['label_pt'], 'muted')]], phone=(0, 32))
    textbox(page, 'question', (M, GRID['q_y'], 640, GRID['q_h']), [[(page.question, FONT_SB, STYLE['title_pt'] - 2, 'text')]], phone=(1, 64))
    nav_w = W - M - GRID['help_w'] - 8 - GRID['nav_x']
    page.add('nav', 'pageNavigator', (GRID['nav_x'], GRID['nav_y'], nav_w, GRID['nav_h']), card=False, phone=(2, 0), objects={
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
    TEXT_CHECKS.append((f'{page.pid} nav tab', 'Utilisation', STYLE['label_pt'], True, nav_w / 7 - 6 - 24))
    page.add('help', 'actionButton', (W - M - GRID['help_w'], GRID['nav_y'], GRID['help_w'], GRID['nav_h']), card=False, phone=None,
             objects={'icon': props(DEFAULT, show=True, shapeType='information', lineColor=color('blue'), lineWeight=2),
                      'fill': props(DEFAULT, show=True, fillColor=color('blue_soft'), transparency=0),
                      'outline': props(DEFAULT, show=False), 'shape': props(tileShape='oval'),
                      'text': props(DEFAULT, show=False)},
             link=dict(show=True, type='PageNavigation', navigationSection=page.pid, tooltip=page.help,
                       enabledTooltip=page.help, disabledTooltip=page.help))
    if slicers:
        y, h = GRID['slicer_y'], GRID['slicer_h']
        st = lambda: {'header': props(show=True, fontFamily=FONT_SB, textSize=STYLE['label_pt'], fontColor=color('muted')),
                      'items': props(fontFamily=FONT, textSize=STYLE['label_pt']),
                      'date': props(fontFamily=FONT, textSize=STYLE['label_pt'])}
        pw = 232; dw = 320
        page.add('date', 'slicer', (W - M - pw - G - dw, y, dw, h), query={'Values': [col('Date', 'Date', 'Dates shown')]},
                 # v10/v11: with the title and the slider the Between slicer had no room and drew only its funnel icon;
                 # the two date boxes alone fit and read clearly
                 objects=dict(st(), header=props(show=False), data=props(mode='Between'), slider=props(show=False)),
                 sync='avenue_date', phone=(30, 0), slicer_title='Dates shown', pad=6)
        page.add('plan', 'slicer', (W - M - pw, y, pw, h), query={'Values': [col('AvenuePlans', 'PlanName', 'Membership plan')]},
                 objects=dict(st(), data=props(mode='Dropdown')), sync='avenue_plan', phone=(31, 0), pad=6)
    TEXT_CHECKS.append((f'{page.pid} question', page.question, STYLE['title_pt'] - 2, True, 640 - 8))
    footer(page)

def footer(page, refreshed_phone=3):
    rw = 300
    textbox(page, 'foot', (M, GRID['foot_y'], INNER - rw - G, GRID['foot_h']), [[(NOTE, FONT, STYLE['label_pt'], 'muted')]], phone=(95, 56))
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

# ---- pages -------------------------------------------------------------------------------
def build():
    TEXT_CHECKS.clear()
    wel = Page('welcome', 'Welcome', 'Avenue at a glance')
    P = [Page('overview', 'Overview', 'Is the kitchen busy, and are plans used?',
              'Overview. The top row shows this period’s headline numbers. Change the dates or the plan at the top left; '
              'every number and chart on the page follows. Hover a chart to see exact values.'),
         Page('utilisation', 'Utilisation', 'When are the kitchen and equipment used?',
              'Utilisation. Darker squares in the grid mean more hours booked at that weekday and hour. '
              'The table lists every piece of equipment and how many hours it was booked.'),
         Page('members', 'Members', 'How much of their plan do members use?',
              'Members. Plan hours are the hours included in each member’s plan for the months shown. '
              'Utilisation above 100% means a member used more than their plan.'),
         Page('approvals', 'Approvals', 'How are requests and check-ins going?',
              'Approvals. Requests are booking requests from members, shown by their outcome. '
              'Check-ins are the safety and cleanliness checklists members submit at the kitchen.'),
         Page('compliance', 'Compliance', 'Are member documents up to date?',
              'Compliance. Each document is current, expiring within 30 days, or expired, as of today. '
              'The dates filter does not apply to documents.'),
         Page('revenue', 'Revenue', 'How much was invoiced and paid?',
              'Revenue. Amounts come from Stripe and are in test mode for now, so they are not real payments. '
              'Outstanding means invoiced but not yet paid.')]

    # Welcome: wordmark, one line, refreshed time, six section tiles, how-to strip, footnote
    wel.add('wordmark', 'tableEx', (W // 2 - 460, 72, 920, 222), card=False, phone=(0, 120),
            query={'Values': [mea('Avenue wordmark', label=' ')]}, objects={
                'grid': props(imageHeight=Int(176), imageWidth=Int(774), gridHorizontal=False, gridVertical=False,
                              outlineWeight=Int(0), rowPadding=0),
                'columnHeaders': props(fontColor=color('page'), backColor=color('page'), outlineStyle=Int(0)),
                'values': props(backColorPrimary=color('page'), backColorSecondary=color('page'), outlineStyle=Int(0)),
                'total': props(totals=False)})
    textbox(wel, 'tagline', (W // 2 - 500, 300, 1000, 32), [[('Bookings, members, compliance and payments for Flavors Culinary Hub, in one place.',
                                                                FONT, 14, 'muted')]], align='center', phone=(1, 56))
    tiles = [('overview', 'Overview', 'Bookings and hours'), ('utilisation', 'Utilisation', 'When it is busy'),
             ('members', 'Members', 'Plans and hours used'), ('approvals', 'Approvals', 'Requests, check-ins'),
             ('compliance', 'Compliance', 'Permits and licences'), ('revenue', 'Revenue', 'Invoices, payments')]
    tw = split(INNER - 2 * 120, 3, G)
    for i, (pid, label, desc) in enumerate(tiles):
        r, c = divmod(i, 3)
        x = M + 120 + sum(tw[:c]) + G * c; y = 372 + r * (96 + G)
        # v8/v9: button text never rendered, so the words are a text box card and the button on top is transparent
        textbox(wel, f'tile_{pid}', (x, y, tw[c], 96), [[(label, FONT_SB, 15, 'text')], [(desc, FONT, 11, 'muted')]],
                card=True, phone=(3 + i, 0))
        wel.add(f'go_{pid}', 'actionButton', (x, y, tw[c], 96), card=False, phone=None,
                objects={'text': props(DEFAULT, show=False),
                         'icon': props(DEFAULT, show=True, shapeType='rightArrow', lineColor=color('blue'), lineWeight=2,
                                       horizontalAlignment='right', rightMargin=20),
                         'fill': props(DEFAULT, show=True, fillColor=color('card'), transparency=100)
                                 + props({'id': 'hover'}, show=True, fillColor=color('blue'), transparency=92),
                         'outline': props(DEFAULT, show=False) + props({'id': 'hover'}, show=True, lineColor=color('blue'), weight=1),
                         'shape': props(tileShape='rectangleRounded', rectangleRoundedCurve=STYLE['radius'])},
                link=dict(show=True, type='PageNavigation', navigationSection=pid, tooltip=f'Open {label}: {desc}'))
        wel.visuals[-1]['_pair'] = f'welcome_tile_{pid}'
    textbox(wel, 'howto', (M + 120, 616, INNER - 240, 40), [
        [('How to read this report  ', FONT_SB, 11, 'text'),
         ('Pick a section above or use the tabs at the top of each page. Change the dates at the top left of a page; '
          'hover any chart for exact values.', FONT, 10, 'muted')]], align='center', phone=(9, 96))
    TEXT_CHECKS.pop()  # the how-to line wraps to two lines by design
    footer(wel, refreshed_phone=97)

    for p in P: header(p)
    ov, ut, me, ap, co, rv = P

    # Overview
    kpi_band(ov, [('Approved bookings', 'Approved bookings', 'green', 'check', 'count', '0'),
                  ('Booked hours', 'Hours booked', 'blue', 'clock', 'hours', '0'),
                  ('Utilisation %', 'Plan hours used', 'violet', 'gauge', 'pct', '0%'),
                  ('Adoption %', 'Members who booked', 'amber', 'people', 'pct', '0%')])
    a, b, c = body()
    ov.add('hours', 'clusteredColumnChart', a, phone=(20, 260),
           query={'Category': [D('MonthLabel', 'Month')], 'Y': [mea('Hours used', label='Hours used')],
                  'Tooltips': [mea('Plan hours per month', label='Plan hours in the month'), mea('Utilisation %', label='Share of plan used')]},
           objects=target_line(series(chart(legend=False, pad=50), (('Hours used', 'blue'),)), 'Plan hours per month', 'Plan'),
           title='How many hours did members use each month?',
           subtitle='Bars: hours used. Dashed line: hours included in plans.',
           help_text='Hours used come from the hours ledger (bookings and credits). Plan hours = plan hours per active member per month.',
           tooltip_page='tt_hours' if OPTIONS['tooltip_page'] else None)
    ov.add('week', 'lineClusteredColumnComboChart', b, phone=(21, 220),
           query={'Category': [D('WeekLabel', 'Week starting')], 'Y': [mea('Approved bookings', label='Approved bookings')],
                  'Y2': [mea('Booked hours', label='Hours booked')], 'Tooltips': [mea('Bookings', label='All requests')]},
           objects=series(chart(labels=False, sec_zero=True, pad=60), (('Approved bookings', 'blue'), ('Booked hours', 'slate'))),
           title='Approved bookings per week', subtitle='Bars: bookings (left). Line: hours (right).',
           help_text='Counts approved bookings by the Monday of the week they start. Hours are booked hours, not attended hours.')
    ov.add('status', 'clusteredBarChart', c, phone=(22, 220),
           query={'Category': [col('AvenueBookings', 'Status', 'Outcome')], 'Y': [mea('Bookings', label='Requests')],
                  'Tooltips': [mea('Booked hours', label='Hours booked (approved only)')]},
           objects=status_points(chart(legend=False, pad=40)), sort=DESC('Bookings'),
           title='What happened to booking requests?', subtitle='Green approved, amber waiting, red declined.',
           help_text='Every booking request in the selected dates, by its current outcome.')

    # Utilisation
    kpi_band(ut, [('Booked hours', 'Hours booked', 'blue', 'clock', 'hours', '0'),
                  ('Equipment hours', 'Equipment hours', 'violet', 'cog', 'hours', '0'),
                  ('Equipment utilisation %', 'Equipment in use', 'amber', 'gauge', 'pct', '0%'),
                  ('Utilisation %', 'Plan hours used', 'green', 'trend', 'pct', '0%')])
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
           title='At what days and hours is the kitchen booked?', subtitle='Rows are weekdays, columns are start hours; darker = more hours booked.',
           help_text='Approved bookings only, by the weekday and hour (Eastern time) the booking starts.')
    table(ut, 'eqtable', (b[0], b[1], b[2], b[3] + G + c[3]), [col('AvenueEquipment', 'EquipmentName', 'Equipment'),
          mea('Equipment hours', label='Hours'), mea('Equipment utilisation %', label='In use')],
          'Which equipment was booked?', 'Hours each item was booked; blank means not used.',
          'Hours from approved bookings that list the item. In use = hours / (days in range x 24 h).',
          bars=('Measures.Equipment hours',), sort=[(fcol('AvenueEquipment', 'EquipmentName'), 'Ascending')], show_all=True,
          phone=(21, 300), tooltips=[col('AvenueEquipment', 'Category', 'Category')])

    # Members
    kpi_band(me, [('Active members', 'Active members', 'green', 'people', 'count', '0'),
                  ('Onboarding members', 'Being onboarded', 'amber', 'clock', 'count', '0'),
                  ('Total members', 'All members', 'slate', 'people', 'count', '0'),
                  ('New members', 'Joined in these dates', 'blue', 'plus', 'count', '0')])
    a, b, c = body()
    table(me, 'table', a, [NAME(), col('AvenuePlans', 'PlanName', 'Plan'), mea('Hours used', label='Hours used'),
          mea('Plan hours', label='Plan hours'), mea('Utilisation %', label='Share used'), mea('Extra hours', label='Extra hours')],
          'How many hours has each member used against their plan?', 'One row per member; the bar shows hours used.',
          'Hours used from the hours ledger; plan hours = the plan’s monthly hours x months in the dates. Extra hours are above plan.',
          bars=('Measures.Hours used',), sort=DESC('Hours used'), min_w={'AvenuePlans.PlanName': 150}, phone=(20, 300))
    me.add('byplan', 'clusteredBarChart', b, phone=(21, 220),
           query={'Category': [col('AvenuePlans', 'PlanName', 'Plan')], 'Y': [mea('Active members', label='Active members')],
                  'Tooltips': [mea('Plan hours', label='Plan hours in these dates')]},
           objects=series(chart(legend=False, pad=50), (('Active members', 'green'),)), sort=DESC('Active members'),
           filters=[{'name': 'plan_named', 'field': fcol('AvenuePlans', 'PlanName'), 'type': 'Advanced', 'filter': {
               'Version': 2, 'From': [{'Name': 't', 'Entity': 'AvenuePlans', 'Type': 0}],
               'Where': [{'Condition': {'Not': {'Expression': {'Comparison': {'ComparisonKind': 0,
                   'Left': {'Column': {'Expression': {'SourceRef': {'Source': 't'}}, 'Property': 'PlanName'}},
                   'Right': {'Literal': {'Value': 'null'}}}}}}}]}}],
           title='Which plans are members on?', subtitle='Active members per plan.',
           help_text='Members whose status is Active today, by their membership plan.')
    me.add('adopt', 'lineChart', c, phone=(22, 220),
           query={'Category': [D('MonthLabel', 'Month')], 'Y': [mea('Adoption %', label='Members who booked')],
                  'Tooltips': [mea('Members with a booking', label='Members with a booking'), mea('Active members', label='Active members')]},
           objects=series(chart(legend=False), (('Adoption %', 'amber'),)),
           title='Members who booked, by month', subtitle='Active members with an approved booking.',
           help_text='Members with an approved booking in the month divided by active members.')

    # Approvals
    kpi_band(ap, [('Decline rate', 'Declined', 'red', 'cross', 'pct', '0%'),
                  ('Cancel rate', 'Cancelled', 'amber', 'undo', 'pct', '0%'),
                  ('Average approval wait (h)', 'Hours to decide', 'slate', 'clock', 'wait', 'Not recorded'),
                  ('Check-ins recorded', 'Check-ins', 'blue', 'check', 'count', '0'),
                  ('Check-ins with a critical fail', 'Critical fails', 'red', 'alert', 'count', '0')])
    a, b, c = body()
    ap.add('status', 'columnChart', a, phone=(20, 260),
           query={'Category': [D('MonthLabel', 'Month')], 'Y': [mea('Bookings', label='Requests')],
                  'Series': [col('AvenueBookings', 'Status', 'Outcome')],
                  'Tooltips': [mea('Decline rate', label='Share declined'), mea('Cancel rate', label='Share cancelled')]},
           objects=status_points(chart(pad=50)),
           title='How were booking requests decided each month?', subtitle='Each bar splits that month’s requests by outcome.',
           help_text='Every booking request by the month it starts and its current outcome.')
    ap.add('kind', 'clusteredColumnChart', b, phone=(21, 220),
           query={'Category': [col('AvenueCheckIns', 'Kind', 'Check-in type')],
                  'Y': [mea('Check-ins recorded', label='Submitted'), mea('Check-ins failed', label='Failed')],
                  'Tooltips': [mea('Check-ins with a critical fail', label='Critical fails')]},
           objects=series(chart(pad=70), (('Check-ins recorded', 'blue'), ('Check-ins failed', 'red'))),
           title='Do check-ins pass?', subtitle='Submitted vs failed, by check-in type.',
           help_text='A check-in fails when any answer is No; critical fails are a No on a critical question.')
    table(ap, 'bymember', c, [NAME(), mea('Check-ins recorded', label='Check-ins'), mea('Check-ins failed', label='Failed')],
          'Who submitted check-ins?', 'Check-ins and failures per member.',
          'Check-ins by the member who submitted them.', sort=DESC('Check-ins recorded'), phone=(22, 220),
          tooltips=[mea('Check-ins with a critical fail', label='Critical fails')])

    # Compliance
    kpi_band(co, [('Documents current', 'Documents current', 'green', 'check', 'count', '0'),
                  ('Documents expiring in 30 days', 'Expiring within 30 days', 'amber', 'clock', 'count', '0'),
                  ('Documents expired', 'Documents expired', 'red', 'cross', 'count', '0')])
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
               mea('Documents current', label='Current'), mea('Documents expiring in 30 days', label='Expiring within 30 days'),
               mea('Documents expired', label='Expired')]},
           objects=series(chart(pad=50), (('Documents current', 'green'), ('Documents expiring in 30 days', 'amber'), ('Documents expired', 'red'))),
           title='Which documents need attention?', subtitle='Green current, amber expiring soon, red expired.',
           help_text='Live documents by type and status as of today.')
    co.add('renew', 'clusteredBarChart', c, phone=(22, 220),
           query={'Category': [DOC_MEMBER()], 'Y': [mea('Documents expired', label='Expired'),
                  mea('Documents expiring in 30 days', label='Expiring within 30 days')]},
           objects=series(chart(pad=50), (('Documents expired', 'red'), ('Documents expiring in 30 days', 'amber'))),
           sort=DESC('Documents expired'), title='Who needs to renew?', subtitle='Members with expired or soon-expiring documents.',
           help_text='Counts of each member’s expired and expiring live documents.')

    # Revenue
    kpi_band(rv, [('Invoiced amount', 'Invoiced', 'blue', 'doc', 'money', '$0'),
                  ('Paid amount', 'Paid', 'green', 'check', 'money', '$0'),
                  ('Outstanding amount', 'Still to be paid', 'amber', 'clock', 'money', '$0'),
                  ('Extra hours value', 'Extra hours value', 'violet', 'money', 'money', '$0')])
    a, b, c = body()
    rv.add('bymonth', 'clusteredColumnChart', a, phone=(20, 260),
           query={'Category': [D('MonthLabel', 'Month')], 'Y': [mea('Invoiced amount', label='Invoiced'), mea('Paid amount', label='Paid')],
                  'Tooltips': [mea('Outstanding amount', label='Still to be paid')]},
           objects=series(chart(pad=50), (('Invoiced amount', 'blue'), ('Paid amount', 'green'))),
           title='How much was invoiced and paid each month?', subtitle='Blue invoiced, green paid, by invoice month.',
           help_text='Invoice amounts from Stripe (test mode), excluding draft and void invoices.')
    rv.add('bykind', 'columnChart', b, phone=(21, 220),
           query={'Category': [D('MonthLabel', 'Month')], 'Y': [mea('Paid amount', label='Paid')],
                  'Series': [col('AvenueInvoices', 'Kind', 'Invoice type')]},
           objects=chart(pad=50), title='What were payments for?', subtitle='Paid amounts by invoice type.',
           help_text='Membership fees, extra hours and other invoice types.')
    table(rv, 'bymember', c, [NAME(), mea('Invoiced amount', label='Invoiced'), mea('Paid amount', label='Paid')],
          'Invoices by member', 'Invoiced and paid per member.',
          'Stripe test-mode invoices by member.', bars=('Measures.Paid amount',), sort=DESC('Invoiced amount'), phone=(22, 220),
          tooltips=[mea('Outstanding amount', label='Still to be paid')])

    pages = [wel] + P
    if OPTIONS['tooltip_page']:
        tt = Page('tt_hours', 'Hours tooltip', '')
        tt.size = (320, 200)
        tt.extra = {'type': 'Tooltip', 'visibility': 'HiddenInViewMode',
                    'pageBinding': {'name': 'tt_hours_binding', 'type': 'Tooltip'}}
        kpi_band(tt, [('Hours used', 'Hours used', 'blue', 'clock', 'hours', '0'),
                      ('Plan hours per month', 'Plan hours', 'slate', 'gauge', 'hours', '0'),
                      ('Utilisation %', 'Share of plan used', 'violet', 'trend', 'pct', '0%')],
                 box=(8, 8, 304, 184), phone=None, with_trends=False)
        tt.visuals[-1]['visual']['objects']['layout'] = props(DEFAULT, style='Cards', orientation=Int(1), columnCount=Int(1),
                                                              alignment='left', rowPadding=6, backgroundShow=False)
        TEXT_CHECKS[:] = [t for t in TEXT_CHECKS if not t[0].startswith('tt_hours kpi')]
        pages.append(tt)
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
            objs['value'] = [dict(it, properties=dict(it['properties'], fontSize=lit(20))) for it in objs['value']]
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
                PHONE_CHECKS.append((f'{name} phone value', SAMPLE[k], 20, True, cw - 4 - 24, 1))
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
        boxes = [(v['name'], v['position']) for v in p.visuals if '_trend' not in v['name'] and '_pair' not in v]   # trend lines sit on the KPI band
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
