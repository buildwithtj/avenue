# Old-style (absolute X/Y) screen code -> UI v2 flat screen. exec()'d by gen.py after write_v2 (shares its globals).
# While _REC is a dict, ctl() / nav() / write() record instead of emitting YAML; conv_write() then lays the recorded controls out
# with the v2 builders. Every functional property (OnSelect, Items, Default, Visible, DisplayMode, ...) is copied unchanged; only layout and style change.
_REC = None
ROW_H = {'mUpcoming': 76}
SEL_BAR = {'supGal'}      # master lists that mark the open row like Requests (fill + left bar)      # gallery rows that carry a date line and a time line
_gal = gal   # Data admin code in gen.py later reuses the name gal as a variable
CONV_PFX = {'c', 'k', 'n', 'q', 'm', 'u', 'pay', 'sen', 'sup', 'ev', 'sto', 'app', 'per', 'rpt', 'ma', 'kos', 'fc', 'mc', 'ec', 'ob', 'hc'}
HH = f'If({PHONE}, 44, 36)'


class Rec:
    def __init__(s, name, ctype, props, variant=None, kids=None, grp=None):
        s.name, s.ctype, s.props, s.variant, s.kids, s.grp = name, ctype, dict(props), variant, list(kids or []), grp


def _n(v, d=None):
    if isinstance(v, (int, float)): return v
    if isinstance(v, str) and re.fullmatch(r'-?\d+(\.\d+)?', v.strip()): return float(v)
    return d


GREYS = {SUBTLE, 'RGBA(96,94,92,1)', MUTED}
PLAINS = {TEXT, 'RGBA(36,36,36,1)', 'RGBA(31,31,31,1)', INK, OLIVE, SURFACE}
KEEP = {'Items', 'Default', 'DefaultDate', 'DefaultSelectedItems', 'OnChange', 'OnSelect', 'DisplayMode', 'TrueText', 'FalseText', 'SelectMultiple', 'MaxLength', 'Reset', 'OnCheck',
        'OnUncheck', 'Mode', 'Format', 'IsEditable', 'Tooltip', 'Required'}


def _col(c, dflt=TEXT):
    if c is None: return dflt
    if c in GREYS: return SUBTLE
    if c in PLAINS: return dflt
    return c


def _txtkind(p):
    size = _n(p.get('Size'), 12)
    if size >= 20: return PT['fig'], True, _col(p.get('Color'), INK), 'fig'
    bold = 'Bold' in str(p.get('FontWeight', '')) or 'Semibold' in str(p.get('FontWeight', ''))
    col = _col(p.get('Color'))
    if col == SUBTLE: return PT['small'], bold, col, 'cap' if bold else 'hint'
    if bold: return (PT['title'] if size >= 15 else PT['h3']), True, col, 'head'
    if size <= 11: return PT['small'], False, SUBTLE if col == TEXT else col, 'hint'
    return PT['body'], False, col, 'body'


def conv_txt(r, **place):
    p = r.props
    pt, bold, col, kind = _txtkind(p)
    t = p['Text']
    if 'AM/PM' in t: t = nb(t)
    e = txt(r.name, t, pt=pt, bold=bold, color=col, vis=p.get('Visible'), **place)
    lit = re.fullmatch(r'"((?:[^"]|"")*)"', t.strip())
    if lit and len(lit.group(1)) > 90:      # long intro note: AutoHeight clipped it in Studio (Sensors, 10 Dec 2026); height from the measured text at the label's own width
        e.props.pop('AutoHeight'); e.props['VerticalAlign'] = 'VerticalAlign.Top'
        e.props['Height'] = f'{lh(pt)} * Max(1, RoundUp({round(tpx(lit.group(1), pt, bold) * 1.15)} / Max(1, Self.Width), 0))'
    return e, kind


def conv_btn(r, cap=True, **place):
    p = r.props; t = str(p.get('Text', '""'))
    lit = re.fullmatch(r'"([^"]*)"', t)
    bc, fill = p.get('BorderColor'), p.get('Fill')
    kind = 'bad' if (bc == BAD or fill == 'RGBA(164,38,44,1)') else ('out' if (fill == SURFACE or str(fill).startswith('If(')) else 'pri')
    longest = lit.group(1) if lit else max(re.findall(r'"([^"]*)"', t) or ['Button'], key=len)
    e = pbtn(r.name, lit.group(1) if lit else 'x', p.get('OnSelect', 'false'), kind=kind, label=longest, vis=p.get('Visible'), **place)
    if not lit: e.props['Text'] = t
    if cap and isinstance(e.props.get('Width'), int): e.props['Width'] = f"Min({e.props['Width']}, Parent.Width)"
    if 'DisplayMode' in p: e.props['DisplayMode'] = p['DisplayMode']
    if str(fill).startswith('If('):      # state colour (selected answer, active tab): keep the formula
        e.props['Fill'] = fill
        for k in ('HoverFill', 'PressedFill'): e.props[k] = fill
        if 'Color' in p: e.props['Color'] = p['Color']; e.props['HoverColor'] = p['Color']
    return e


def conv_chip(r, w=None):
    p = r.props
    t = str(p.get('Text', '""'))
    words = re.findall(r'"([^"]*)"', t) or ['Status']
    ww = w or max(tpx(x, PT['pill'], True) for x in words) + 24
    q = chip_props(t, p.get('Fill', MUTEDTINT), p.get('Color', MUTED), 0, 0, ww, 24)
    q['DisabledFill'] = p.get('DisabledFill', p.get('Fill', MUTEDTINT)); q['DisabledColor'] = p.get('DisabledColor', p.get('Color', MUTED))
    for k in ('X', 'Y', 'Width', 'Height'): q.pop(k)
    q.update(Size=PT['pill'], Font=V2_FONT, FontWeight=SEMI, PaddingLeft=0, PaddingRight=0)
    if p.get('Visible'): q['Visible'] = p['Visible']
    return El(r.name, 'Classic/Button', _place(q, w=ww, h=24)), ww


def conv_input(r, **place):
    p = r.props; ct = r.ctype; vis = p.get('Visible')
    if vis: place['vis'] = vis
    extra = {k: v for k, v in p.items() if k in KEEP}
    if ct == 'Classic/TextInput':
        multi = 'MultiLine' in str(p.get('Mode', ''))
        e = field(r.name, p.get('HintText', '""'), default=p.get('Default', '""'), h=88 if multi else HH, **place)
        for k in ('Mode', 'Format', 'DisplayMode', 'OnChange', 'MaxLength', 'Reset'):
            if k in p: e.props[k] = p[k]
        return e
    if ct == 'Classic/Toggle':
        e = tog(r.name, p.get('Default', 'false'), p.get('OnChange', 'false'), p.get('DisplayMode', 'DisplayMode.Edit'), **place)
        for k in ('TrueText', 'FalseText'):
            if k in p: e.props[k] = p[k]
        if 'OnChange' not in p: e.props.pop('OnChange')
        return e
    extra.pop('Mode', None)
    return pick(r.name, ct, extra, h=HH, **place)


def _gsize(k):
    p = k.props; size = _n(p.get('Size'), 12); bold = 'Bold' in str(p.get('FontWeight', '')) or 'Semibold' in str(p.get('FontWeight', ''))
    col = _col(p.get('Color'))
    if bold: return PT['body'], True, col
    if col == SUBTLE or size <= 12: return PT['small'], False, (SUBTLE if col == TEXT else col)
    return PT['body'], False, col


def conv_gal(r, galx=None):
    if galx and r.name in galx: return galx[r.name](r)
    p = r.props; g = r.name
    Wg = _n(p.get('Width'), 640); tsz = int(_n(p.get('TemplateSize'), 60))
    TWV = 'Parent.TemplateWidth'; TN = '@TN@'
    kids = [k for k in r.kids if not k.name.endswith('Sep')]
    ys = [round(_n(k.props.get('Y'), 0) / 4) for k in kids if k.ctype == 'Label' and 'Text' in k.props and k.props.get('Text') != '""']
    if len(ys) >= 3 and max(ys.count(v) for v in set(ys)) >= 3 and all(k.ctype == 'Label' for k in kids):      # table row: columns keep their share of the width
        els = []
        for k in kids:
            kp = k.props; pt, bold, col = _gsize(k)
            x0, w0 = _n(kp.get('X'), 8), _n(kp.get('Width'), 80)
            e = gtxt(k.name, kp['Text'], f'Round({TWV} * {x0 / Wg:.4f}, 0)', int(_n(kp.get('Y'), 4)), f'Round({TWV} * {w0 / Wg:.4f}, 0) - 4', pt=pt, bold=bold, color=col)
            if 'Align.Right' in str(kp.get('Align', '')): e.props['Align'] = 'Align.Right'
            if kp.get('Visible'): e.props['Visible'] = kp['Visible']
            els.append(e)
        return _gal(g, p.get('Items', 'Blank()'), tsz, els, fill_sel=f'If(ThisItem.IsSelected, {TEALSEL}, {CLEAR})', onselect=p.get('OnSelect'), vis=p.get('Visible'))
    isright = lambda k: _n(k.props.get('X'), 0) >= 0.5 * Wg
    istile = lambda k: k.ctype == 'Label' and 'Fill' in k.props and 30 <= _n(k.props.get('Width'), 0) <= 140 and 30 <= _n(k.props.get('Height'), 0) <= 140
    texts = sorted([k for k in kids if k.ctype == 'Label' and not isright(k) and not istile(k)], key=lambda k: _n(k.props.get('Y'), 0))
    right = [k for k in kids if isright(k)]
    left = [k for k in kids if k not in texts and k not in right]
    els, prev = [], None
    for k in left:
        kp = k.props; x = int(_n(kp.get('X'), 8)); y = int(_n(kp.get('Y'), 6)); w = int(_n(kp.get('Width'), 100)); h = int(_n(kp.get('Height'), 36))
        if k.ctype == 'Image':
            els.append(El(k.name, 'Image', {**{a: b for a, b in kp.items() if a in ('Image', 'Visible', 'ImagePosition')}, 'X': x, 'Y': y, 'Width': w, 'Height': h})); continue
        if k.ctype == 'Label':
            e = El(k.name, 'Label', {**kp, 'X': x, 'Y': y, 'Width': w, 'Height': h, 'Wrap': 'false', 'Font': V2_FONT, 'Size': min(_n(kp.get('Size'), 12) * 0.75, PT['fig'])}); els.append(e); continue
        if k.ctype == 'Classic/Button':
            e = conv_btn(k, cap=False)
            for a in ('FillPortions', 'LayoutMinWidth', 'LayoutMinHeight', 'AlignInContainer'): e.props.pop(a, None)
            nx = min((_n(q.props.get('X'), 0) for q in left if q.ctype == 'Classic/Button' and _n(q.props.get('X'), 0) > x and _n(q.props.get('Y'), 0) == y), default=9999)
            e.props.update(X=x, Y=y, Width=int(min(max(w, e.props['Width']) if isinstance(e.props['Width'], int) else w, nx - x - 6)), Height=36); els.append(e); continue      # never over the next button
        e = conv_input(k)
        for a in ('FillPortions', 'LayoutMinWidth', 'LayoutMinHeight', 'AlignInContainer'): e.props.pop(a, None)
        e.props.update(X=x, Y=y, Width=f'Min({w}, {TWV} - {x + 12})', Height=h if h >= 36 else 36); els.append(e)
    ntext = 0; tb = []
    for k in texts:
        kp = k.props; x = int(_n(kp.get('X'), 8)); y = int(_n(kp.get('Y'), 4)); w = int(_n(kp.get('Width'), 300)); h = int(_n(kp.get('Height'), 24))
        pt, bold, col = _gsize(k)
        pad = 12
        for q in right:
            qy, qh = _n(q.props.get('Y'), 0), _n(q.props.get('Height'), 30)
            if qy < y + h and qy + qh > y and _n(q.props.get('X'), 0) > x: pad = max(pad, int(Wg - _n(q.props.get('X'), 0) + 8))
        wide_w = f'{TWV} - {x + pad}'
        yv = str(y) if prev is None else f'Max({y}, {prev}.Y + {prev}.Height + 2)'
        t = kp['Text']
        if 'AM/PM' in t: t = nb(t)
        e = gtxt(k.name, t, x, yv, f'If({TN}, {TWV} - {x + 12}, {wide_w})', pt=pt, bold=bold, color=col, Wrap='true', AutoHeight='true', Height=lh(pt))
        if kp.get('Visible'): e.props['Visible'] = kp['Visible']
        if 'Align.Right' in str(kp.get('Align', '')): e.props['Align'] = 'Align.Right'
        if kp.get('OnSelect'): e.props['OnSelect'] = kp['OnSelect']      # e.g. a file name that opens the file
        els.append(e); prev = k.name; tb.append(k.name); ntext += 2 * lh(pt) + 2
    # right-hand controls: anchored to the right edge on wide rows, in a line under the text on narrow rows
    cum, maxh = 12, 0
    bot = ('Max(' + ', '.join(f'{n}.Y + {n}.Height' for n in tb) + ')') if tb else '8'
    for k in sorted(right, key=lambda k: _n(k.props.get('X'), 0)):
        kp = k.props; cx = int(_n(kp.get('X'), 0)); y = int(_n(kp.get('Y'), 10)); w = int(_n(kp.get('Width'), 90)); h = int(_n(kp.get('Height'), 30))
        if k.ctype == 'Classic/Button' and str(kp.get('DisplayMode', '')).strip() == 'DisplayMode.Disabled':
            e, w = conv_chip(k); h = 24
        elif k.ctype == 'Classic/Button':
            e = conv_btn(k, cap=False); w = max(w, e.props['Width']); h = 36; e.props['Height'] = 36
        elif k.ctype == 'Label':
            pt, bold, col = _gsize(k)
            e = gtxt(k.name, kp['Text'], 0, y, w, pt=pt, bold=bold, color=col, Align='Align.Right'); e.props['Wrap'] = 'false'
            if kp.get('Visible'): e.props['Visible'] = kp['Visible']
            h = lh(pt)
        else:
            e = conv_input(k); h = 36; e.props['Height'] = 36; w = min(w, 160)
        for a in ('FillPortions', 'LayoutMinWidth', 'LayoutMinHeight', 'AlignInContainer'): e.props.pop(a, None)
        e.props['Width'] = w
        e.props['X'] = f'If({TN}, {cum}, {TWV} - {max(int(Wg - cx), w + 4)})'
        e.props['Y'] = f'If({TN}, {bot} + 8, {y})'
        els.append(e); cum += w + 8; maxh = max(maxh, h)
    narrow = 8 + ntext + ((8 + maxh + 10) if right else 10)
    if left: narrow = max(narrow, tsz)
    wide = tsz + (lh(PT['small']) if texts else 0)
    if g in ROW_H: narrow = max(narrow, ROW_H[g])
    ts = f'If(@TN@, {int(narrow)}, {ROW_H.get(g, wide)})' if (texts or right) else str(tsz)
    sel = 'ThisItem.IsSelected'
    if g in SEL_BAR:    # Requests' selected row: light teal fill + 4 px teal bar on the left (rqRowBar)
        els.insert(0, El(g + 'RowBar', 'Label', {'Text': '""', 'X': 0, 'Y': 0, 'Width': 4, 'Height': 'Parent.TemplateHeight', 'Fill': INK, 'Visible': sel}))
    return _gal(g, p.get('Items', 'Blank()'), ts, els, fill_sel=f'If({sel}, {TEALSEL}, {CLEAR})', onselect=p.get('OnSelect'), vis=p.get('Visible'))


class _B:
    def __init__(s, kind, el, x, y, w, h, rec=None, grp=None, fill=False, head=False, vis=None):
        s.kind, s.el, s.x, s.y, s.w, s.h, s.rec, s.grp, s.fill, s.head, s.vis = kind, el, x, y, w, h, rec, grp, fill, head, vis


_RUNN = [0]
GAL_COL_SCREENS = {'checklist'}      # screens whose columns come from their galleries (headings and empty lines stay with their list); the other multi-list screens were judged on screen as built (ponytail: extend after looking at them)
_GC = [False]      # gallery-derived columns on; off only for the dry run that keeps the generated-name counter where the old layout left it (names of later screens stay unchanged)


def _uid(px, tag):
    _RUNN[0] += 1
    return f'{px}{tag}{_RUNN[0]}'


def conv_tabs(px, tabrecs):
    items = []
    for r in tabrecs:
        p = r.props
        m = re.match(r'^Set\((var\w+), "([^"]+)"\)(;.*)?$', p['OnSelect'])
        f = re.match(r'^If\((.+), RGBA\(15,76,92,1\), RGBA\(255,255,255,1\)\)$', str(p.get('Fill', '')))
        on_ = f.group(1) if f else f'{m.group(1)} = "{m.group(2)}"'
        items.append((r, on_))
    tabs = []
    for i, (r, on_) in enumerate(items):
        p = r.props; t = str(p.get('Text', '""'))
        lit = re.fullmatch(r'"([^"]*)"', t)
        cap0 = re.match(r'"([^"]*\()" & ', t)     # "All (" & <count> & ")": the caption is the first literal; later literals sit inside the count's filter
        longest = lit.group(1) if lit else (cap0.group(1) + '999)' if cap0 else max(re.findall(r'"([^"]*)"', t) or ['Button'], key=len) + ' (99 open)')
        bw = tpx(longest, PT['btn'], True) + 24
        b = btn(r.name, lit.group(1) if lit else 'x', p['OnSelect'], kind='nav', h=41, vis=p.get('Visible'), style=dict(Fill=CLEAR, Color=f'If({on_}, {INK}, {SUBTLE})', HoverFill=PAGE, PressedFill=MUTEDTINT, HoverColor=INK,
                FontWeight=f'If({on_}, FontWeight.Semibold, FontWeight.Normal)', RadiusTopLeft=0, RadiusTopRight=0, RadiusBottomLeft=0, RadiusBottomRight=0))
        if not lit: b.props['Text'] = t
        b.props['Width'] = bw
        tabs.append(box(f'{r.name}T', [b, El(f'{r.name}U', 'Label', _place({'Text': '""', 'Fill': f'If({on_}, {CITRUS}, {CLEAR})'}, h=3))], d='v', w=bw, h=44, vis=p.get('Visible')))
    # One row that wraps onto more lines when narrow. Height = number of wrapped lines x 44, from the row's own Width and the fixed tab widths.
    # Never hug the children here: a row with LayoutAlignItems.Stretch sets the children's Height itself, so reading it back is a loop
    # (Studio settled it at ~0 on Member admin and the whole tab row vanished, 2 Dec 2026).
    name = f'{px}InTabs'
    return box(name, tabs, d='h', gap=8, wrap=True, items='Start', h=tab_rows_h(name, [(t.name, t.props['Width'], t.props.get('Visible')) for t in tabs]))


def tab_lines(ws, W, gap=8):
    """Lines a left-to-right wrapping row of fixed widths ws needs at width W."""
    n, x = 1, 0
    for w in ws:
        if x and x + gap + w > W: n, x = n + 1, w
        else: x = x + gap + w if x else w
    return n


def tab_rows_h(name, tabs, gap=8, th=44):
    """Height formula of a wrapping tab row: If(<name>.Width >= W1, 1 line, >= W2, 2 lines, ...); tabs with a Visible formula are switched on their own .Visible."""
    opt = [n for n, _, v in tabs if v]
    def f(off):
        ws = [w for n, w, _ in tabs if n not in off]
        if not ws: return '0'
        cands = sorted({sum(ws[i:j]) + gap * (j - i - 1) for i in range(len(ws)) for j in range(i + 1, len(ws) + 1)})
        steps = []
        for k in range(1, len(ws)):
            W = min(c for c in cands if tab_lines(ws, c, gap) <= k)
            if not steps or W < steps[-1][0]: steps.append((W, k))
        hk = lambda k: th * k + gap * (k - 1)
        return 'If(' + ', '.join(f'{name}.Width >= {W}, {hk(k)}' for W, k in steps) + f', {hk(len(ws))})' if steps else str(th)
    def tree(i, off):
        if i == len(opt): return f(off)
        return f'If({opt[i]}.Visible, {tree(i + 1, off)}, {tree(i + 1, off | {opt[i]})})'
    return tree(0, frozenset())


assert tab_lines([83, 125, 104], 400) == 1 and tab_lines([83, 125, 104], 250) == 2 and tab_lines([83, 125, 104], 100) == 3
assert tab_rows_h('t', [('a', 100, None), ('b', 100, None)]) == 'If(t.Width >= 208, 44, 96)'
assert tab_rows_h('t', [('a', 100, None), ('b', 100, 'x')]) == 'If(b.Visible, If(t.Width >= 208, 44, 96), 44)'


def _colbox(px, kids, cond, portions):
    """One column of a side-by-side layout: top-aligned and sharing the row when the row is horizontal, stretched to the parent's width when the row is vertical (a vertical parent with Start would give it the default width)."""
    c = box(_uid(px, 'C'), kids, d='v', gap=12, fp=f'If({cond}, {portions}, 0)')
    c.props['AlignInContainer'] = f'If({cond}, AlignInContainer.Start, AlignInContainer.Stretch)'
    return c


def _ocard(b):
    """Option A card look on a converted box: white, radius 12, hairline, 16/24 padding (no new control, so names stay as they were)."""
    b.props.update({'Fill': SURFACE, 'BorderColor': LINE, 'BorderThickness': 1, 'RadiusTopLeft': 12, 'RadiusTopRight': 12, 'RadiusBottomLeft': 12, 'RadiusBottomRight': 12,
                    'PaddingTop': f'If({PHONE}, 16, 20)', 'PaddingBottom': f'If({PHONE}, 16, 20)', 'PaddingLeft': f'If({PHONE}, 16, 24)', 'PaddingRight': f'If({PHONE}, 16, 24)'})
    return b


def _section(px, blocks, ncols=None, frac=1.0):
    """Blocks (positioned) -> one column or several side by side; rows of blocks at the same height are a row that wraps to a column when narrow."""
    blocks = [b for b in blocks if b]
    if not blocks: return []
    # captions paired with the input just below them
    used = set()
    ins = [b for b in blocks if b.kind == 'i']
    for b in ins:
        cands = [t for t in blocks if t.kind == 't' and t.rec is not None and id(t) not in used and t.grp == b.grp and abs(t.x - b.x) <= 10 and 0 < b.y - t.y <= 30 and t.w > 0 and t.el.props['Size'] == PT['small'] and re.fullmatch(r'"[^"]{1,48}"', t.rec.props['Text'] or '')]
        if cands:
            t = max(cands, key=lambda t: t.y); used.add(id(t))
            vis = b.rec.props.get('Visible')
            b.el = box(b.rec.name + 'W', [t.el, b.el], d='v', gap=6, vis=vis)
            b.y = t.y
    blocks = [b for b in blocks if id(b) not in used]
    for a in [b for b in blocks if b.kind == 'x']:             # a picture and its stand-in tile share one spot (only one is visible): one slot
        for b in [b for b in blocks if b.kind == 'x' and b is not a and abs(b.x - a.x) < 2 and abs(b.y - a.y) < 2 and id(b) not in used and id(a) not in used]:
            a.el = box(a.rec.name + 'Slot', [a.el, b.el], d='h', w=int(a.w), h=int(a.h)); used.add(id(b))
    blocks = [b for b in blocks if id(b) not in used]
    wide = [b for b in blocks if b.w >= 900]
    rest = [b for b in blocks if b.w < 900]
    # columns = merged x extents
    tiles = [b for b in rest if b.kind == 'k']                 # figure tiles span the page: one strip above the columns, never split into columns
    rest = [b for b in rest if b.kind != 'k']
    wide += tiles
    gl = sorted((b.x, b.x + b.w) for b in rest if b.kind == 'g' and b.w >= 300)
    gal_cols = []       # columns derived from the galleries: each list owns the heading and empty line above/under it (checklist: Entry | Exit | Wellness)
    for a, z in gl:
        if gal_cols and a - gal_cols[-1][1] < 14: gal_cols[-1][1] = max(gal_cols[-1][1], z)
        else: gal_cols.append([a, z])
    if len(gal_cols) >= 2 and _GC[0]:
        cut = min(min([t.y for t in rest if t.kind == 't' and 0 < g.y - t.y <= 45 and g.x - 1 <= t.x < g.x + g.w] + [g.y]) for g in rest if g.kind == 'g' and g.w >= 300)
        wide += [b for b in rest if b.y < cut - 4]
        rest = [b for b in rest if b.y >= cut - 4]
    ivs = gal_cols if len(gal_cols) >= 2 and _GC[0] else sorted((b.x, b.x + b.w) for b in rest if b.w >= 300)
    cols = []
    for a, z in ivs:
        if cols and a - cols[-1][1] < 14: cols[-1][1] = max(cols[-1][1], z)
        else: cols.append([a, z])
    cols = cols[:3] if len(cols) > 3 else cols
    def colof(b):
        for i, (a, z) in enumerate(cols):
            if a - 1 <= b.x < z + 1: return i
        return len(cols) - 1
    out = []
    NC = [ncols or max(1, len(cols))]
    def stack(bs, name, nc=None):
        bs = sorted(bs, key=lambda b: (b.y, b.x))
        rows = []
        for b in bs:        # a row: items within 14 px of its first y, then read left to right (a label 4 px under its input came out under it, 10 Dec 2026)
            if rows and b.kind != 'g' and rows[-1][0].kind != 'g' and abs(b.y - rows[-1][0].y) <= 14: rows[-1].append(b)
            else: rows.append([b])
        split = []
        for row in rows:
            row = sorted(row, key=lambda b: b.x)
            if all(row[k + 1].x >= row[k].x + row[k].w - 4 for k in range(len(row) - 1)): split.append(row)
            else: split += [[b] for b in sorted(row, key=lambda b: (b.y, b.x))]
        rows = split
        els = []
        for i, row in enumerate(rows):
            if len(row) == 1:
                e = row[0].el
                if row[0].kind == 'b': e.props['AlignInContainer'] = 'AlignInContainer.Start'      # a lone button keeps its own width (was a full-width gold bar, 10 Dec 2026)
                if row[0].head and i > 0: e = box(_uid(px, 'H'), [e], pad=(12, 0, 0, 0))
                els.append(e)
            else:
                kids, tot = [], 0
                for b in row:
                    e = b.el
                    if b.kind in ('t',) or (b.kind == 'i' and b.w >= 300) or b.fill:
                        e.props['FillPortions'] = 1; e.props['Width'] = 0 if False else e.props.get('Width', 0); tot += 160
                        if 'Width' in e.props and b.kind != 'i': e.props.pop('Width', None)
                        e.props['LayoutMinWidth'] = 160
                    else:
                        tot += int(b.w if b.kind != 'b' else (e.props['Width'] if isinstance(e.props.get('Width'), int) else b.w))
                        if b.kind == 'i' and b.w < 300: e.props['Width'] = int(b.w); e.props['FillPortions'] = 0
                    kids.append(e); tot += 12
                anyw = any(isinstance(k.name, str) and k.name.endswith('W') and k.ctype == 'GroupContainer@1.3.0' for k in kids)
                els.append(rowcol(_uid(px, 'R'), kids, row_if=rcond(tot - 12, nc or NC[0], frac if nc is None else 1.0), gap=12, items_row='End' if anyw else 'Center'))
        return els
    colcond = {2: 'App.Width >= 900', 3: 'App.Width >= 1024'}
    if len(cols) <= 1:
        col_els = [stack(rest, 'c')]
    else:
        col_els = [stack([b for b in rest if colof(b) == i], f'c{i}') for i in range(len(cols))]
    top = [b for b in wide if not rest or b.y <= min(x.y for x in rest)]
    low = [b for b in wide if b not in top]
    out += stack(top, 'top', 1)
    if len(cols) <= 1: out += col_els[0]
    else:
        cond = colcond[len(cols)]
        cs = [_colbox(px, ce, cond, 1) for ce in col_els if ce]
        out.append(rowcol(_uid(px, 'CR'), cs, row_if=cond, gap=24, items_row='Start'))
    out += stack(low, 'low', 1)
    fill_tokens(out, 'App.Width < 600' if NC[0] == 1 else '(App.Width < 600 || (App.Width >= 900 && App.Width < 1024))')
    return out


def make_blocks(px, recs, subs=None, galx=None):
    subs = subs or {}
    blocks, tabrecs, timers = [], [], []
    ly = 0
    taken = {}      # label name -> tile panel name (labels sitting on a small panel make one tile)
    tiles = {}
    for r in recs:
        q = r.props
        if r.ctype == 'Classic/Button' and str(q.get('Text')) == '""' and str(q.get('DisplayMode', '')).strip() == 'DisplayMode.Disabled' and 100 <= _n(q.get('Width'), 0) <= 420 and _n(q.get('Height'), 999) <= 150:
            inner = [l for l in recs if l.ctype == 'Label' and l.name not in taken and l.grp == r.grp and _n(l.props.get('X'), -1) >= _n(q.get('X'), 0) - 1 and _n(l.props.get('X'), -1) < _n(q.get('X'), 0) + _n(q.get('Width'), 0)
                     and _n(l.props.get('Y'), -1) >= _n(q.get('Y'), 0) - 1 and _n(l.props.get('Y'), -1) < _n(q.get('Y'), 0) + _n(q.get('Height'), 0) and str(l.props.get('Text')) != '""']
            if len(inner) >= 2:
                tiles[r.name] = inner
                for l in inner: taken[l.name] = r.name
    for r in recs:
        p = r.props
        if r.name in taken: continue
        if r.name in tiles:
            kids = [conv_txt(l)[0] for l in sorted(tiles[r.name], key=lambda l: _n(l.props.get('Y'), 0))]
            b = _B('k', box(r.name + 'T', kids, d='v', gap=2, pad=(12, 16, 12, 16), fill=SURFACE, r=12, border=True, vis=p.get('Visible')), _n(p.get('X'), 0), _n(p.get('Y'), ly), _n(p.get('Width'), 200), _n(p.get('Height'), 80), r, r.grp, fill=True)
            blocks.append(b); continue
        if r.name in subs: p.update(subs[r.name])
        if r.ctype == 'Timer': timers.append(r); continue
        dis = str(p.get('DisplayMode', '')).strip() == 'DisplayMode.Disabled'
        if r.ctype == 'Classic/Button' and str(p.get('Text')) == '""' and dis: continue
        if r.ctype == 'Label' and str(p.get('Text')) == '""': continue
        if r.ctype == 'Classic/Button' and re.match(r'^Set\(var\w+, "[^"]+"\)(;.*)?$', str(p.get('OnSelect', ''))) and 'If(' in str(p.get('Fill', '')): tabrecs.append(r); continue
        x, y, w, h = _n(p.get('X'), 0), _n(p.get('Y'), ly), _n(p.get('Width'), 200), _n(p.get('Height'), 30)
        ly = y
        if r.ctype == 'Label' and 'Fill' in p and 40 <= w <= 140 and 40 <= h <= 140:      # picture tile: a letter on a tinted square
            e = El(r.name, 'Label', _place({'Text': p['Text'], 'Fill': p['Fill'], 'Color': INK, 'Size': PT['fig'], 'Font': V2_FONT, 'Wrap': 'false', 'Align': 'Align.Center', 'VerticalAlign': 'VerticalAlign.Middle',
                                            'FontWeight': SEMI, 'PaddingTop': 0, 'PaddingBottom': 0, 'PaddingLeft': 0, 'PaddingRight': 0, 'Visible': p.get('Visible', 'true')}, w=int(w), h=int(h)))
            blocks.append(_B('x', e, x, y, w, h, r, r.grp))
        elif r.ctype == 'Image':
            e = El(r.name, 'Image', _place({'Image': p['Image'], 'ImagePosition': 'ImagePosition.Fit', 'Visible': p.get('Visible', 'true')}, w=int(w), h=int(h)))
            blocks.append(_B('x', e, x, y, w, h, r, r.grp))
        elif r.ctype == 'Label':
            e, kind = conv_txt(r); blocks.append(_B('t', e, x, y, w, min(h, 28), r, r.grp, head=(kind == 'head')))
        elif r.ctype == 'Classic/Button' and dis:
            e, ww = conv_chip(r); blocks.append(_B('c', e, x, y, ww, 24, r, r.grp))
        elif r.ctype == 'Classic/Button':
            e = conv_btn(r); bw = e.props['Width']; bw = int(re.match(r'Min\((\d+)', bw).group(1)) if isinstance(bw, str) else bw; blocks.append(_B('b', e, x, y, bw, 40, r, r.grp))
        elif r.ctype in ('Classic/TextInput', 'Classic/DropDown', 'Classic/DatePicker', 'Classic/Toggle', 'ListBox'):
            e = conv_input(r); blocks.append(_B('i', e, x, y, min(w, 640), h, r, r.grp))
        elif r.ctype.startswith('Form@'):       # form kept as built (its data cards are added in Studio); full width, same height
            e = El(r.name, r.ctype, _place({k: v for k, v in p.items() if k not in ('X', 'Y', 'Width', 'Height', 'Fill', 'BorderColor', 'BorderThickness')}, h=int(h)))
            blocks.append(_B('x', e, x, y, w, h, r, r.grp))
        elif r.ctype.startswith('Gallery'):
            e = conv_gal(r, galx); blocks.append(_B('g', e, x, y, w, h, r, r.grp))
            gv = p.get('Visible')
            blocks.append(_B('t', txt(r.name + 'Empty', '"Nothing here yet."', pt=PT['small'], color=SUBTLE, vis=f'CountRows({r.name}.AllItems) = 0' + (f' && ({gv})' if gv else '')), x, y + h + 1, w, 20, None, r.grp)) if False else None
            blocks[-1].empty = txt(r.name + 'Empty', '"Nothing to show."', pt=PT['small'], color=SUBTLE, vis=f'CountRows({r.name}.AllItems) = 0' + (f' && ({gv})' if gv else ''))
        else:
            raise SystemExit(f'conv: unhandled control {r.name} {r.ctype}')
    return blocks, tabrecs, timers


def conv_write(fname, parts, info, pre=None, skip=(), subs=None, post=None, galx=None):
    key = fname.replace('.pa.yaml', '')
    px = 'z' + info['prefix']; title = info['title']; screen = info['screen']
    recs = [r for r in parts if r.name not in skip]
    apply_text_rules(recs)
    blocks, tabrecs, timers = make_blocks(px, recs, subs, galx)
    # galleries carry an empty-state line directly under them
    final = []
    for b in blocks:
        final.append(b)
        if getattr(b, 'empty', None) is not None:
            final.append(_B('t', b.empty, b.x, b.y + 0.5, b.w, 20, None, b.grp))
    groups = []
    for b in final:
        if b.grp not in [g for g, _ in groups]: groups.append((b.grp, []))
        dict(groups)[b.grp].append(b)
    def lay(final, groups, move):
        body = list(pre or [])
        if tabrecs:     # the page heading row (shared controls drawn above the tabs) comes first, the tab row directly under it, then the content
            ty = min(_n(r.props.get('Y'), 0) for r in tabrecs)
            top = [b for b in final if b.grp is None and b.y < ty - 4]
            if top and move:
                body += _section(px, top)
                for g, bs in groups: bs[:] = [b for b in bs if b not in top]
                groups = [(g, bs) for g, bs in groups if bs]
            body.append(conv_tabs(px, tabrecs))
        gb = dict(groups)
        base = gb.get(None, [])
        grouped = [b for g, bs in groups if g is not None for b in bs]
        master = grouped and base and min(b.x for b in grouped) >= 600 and any(b.x < 600 and b.w >= 300 for b in base)
        if master:      # master list (left) with the selected item's tab sections beside it (right)
            left = [b for b in base if b.x < 600]
            right = [b for b in base if b.x >= 600]
            r_els = _section(px, right, 2, 0.67)
            for g, bs in groups:
                if g is None: continue
                els = _section(px, bs, 2, 0.67)
                if els: r_els.append(box(_uid(px, 'S'), els, d='v', gap=12, vis=g))
            l_els = _section(px, left, 2, 0.33)
            cond = 'App.Width >= 900'
            # Option A refined (10 Dec 2026): the list column is a list card 380 wide, the selected item's sections one record card beside it.
            lc = _ocard(_colbox(px, l_els, cond, 1)); lc.props['FillPortions'] = 0; lc.props['Width'] = 380
            body.append(rowcol(_uid(px, 'CR'), [lc, _ocard(_colbox(px, [box(_uid(px, 'RB'), r_els, d='v', gap=12)], cond, 2))], row_if=cond, gap=24, items_row='Start'))
        else:
            for g, bs in groups:
                els = _section(px, bs)
                if not els: continue
                if g is None: body += els
                else: body.append(_ocard(box(_uid(px, 'S'), els, d='v', gap=12, vis=g)))
        return body

    # The moved heading row changes how many generated names (_uid) this screen uses; the running counter is put back to where the old layout
    # would have left it so every later screen keeps its names (byte-identical files). ponytail: dry run of the old layout, drop it once all screens are repasted.
    import copy
    c0 = _RUNN[0]
    _GC[0] = False
    lay(*copy.deepcopy((final, groups)), False)
    _GC[0] = key in GAL_COL_SCREENS
    c_old = _RUNN[0]; _RUNN[0] = c0
    # "Back to More" (10 Dec 2026): not a full-width gold bar in the body but a small white button in the page head actions (the dry run above keeps it, so later names stay put)
    backs = [b.rec for b in final if b.rec is not None and b.kind == 'b' and b.rec.props.get('OnSelect') == 'Navigate(Screen12)' and 'Back to More' in str(b.rec.props.get('Text'))]
    final = [b for b in final if b.rec not in backs]
    groups = [(g, bs) for g, bs in ((g, [b for b in bs if b.rec not in backs]) for g, bs in groups) if bs]
    body = lay(final, groups, True)
    _GC[0] = False
    _RUNN[0] = c_old
    body += list(post or [])
    acts = [pbtn(r.name, 'Back to More', 'Navigate(Screen12)', kind='out', vis=r.props.get('Visible')) for r in backs]
    finish_v2(fname, key, px, screen, title, body, timers, **({'actions': acts} if acts else {}))


def finish_v2(fname, key, px, screen, title, body, timers=(), tms=None, **head):
    """Shell + body + the screen-show timer (+ hidden timers) -> screens/<fname>; the time-zone note shows when the screen formats times.
    head: actions / head_vis / aw / pinned for the Option A page head (shell_v2)."""
    tm = {'Duration': 420, 'AutoStart': 'true', 'Repeat': 'false', 'Visible': 'false', 'X': 0, 'Y': 0, 'Width': 10, 'Height': 10}
    if key in ON_SHOW: tm['OnTimerEnd'] = ON_SHOW[key]
    tms = [ctl('tm_' + key.replace('-', '_'), 'Timer', tm)] + [ctl(r.name, 'Timer', r.props) for r in timers]
    root = shell_v2(px, screen, title, list(body), key=key, **head)
    if TZ_MARK in root.yaml(0):
        right = [txt(px + 'Tz', '"' + TZ_TITLE.strip(' ·') + '"', pt=PT['small'], color=SUBTLE, one_line=True, w=tpx(TZ_TITLE, PT['small']) + 8, align='Right', vis=TZ_VIS)]
        root = shell_v2(px, screen, title, list(body), right=right, key=key, **head)
    write_v2(fname, root, tms)


# ---- member shown by business name (e-mail text before "@" as the fallback); the e-mail stays once, in the detail line, as helper text ----
def NAMEOF(x): return 'Coalesce(LookUp(AvenueMembers, MemberId = ' + x + ').BusinessName, If(IsBlank(Find("@", ' + x + ')), ' + x + ', Left(' + x + ', Find("@", ' + x + ') - 1)))'
_MID = re.compile(r'\b([A-Za-z_][\w\.]*)\.MemberId\b(?! =)')
NAME_ONLY = {'cDocTitle', 'cCaseTitle', 'cSel', 'cCaseSel', 'cOvItem', 'kRecTitle', 'supItemMeta', 'evItemMeta', 'stoItemMeta', 'evSelHead'}
NAME_EMAIL = {'supSelInfo', 'stoSelInfo', 'piDetail'}      # "Name (e-mail)": the e-mail once, as helper text
TXT_EDITS = {}                                              # control name -> new Text formula (overrides)


def apply_text_rules(recs):
    for r in recs:
        if r.ctype == 'Label' and 'Text' in r.props:
            if r.name in TXT_EDITS: e = TXT_EDITS[r.name]; r.props['Text'] = e(r.props['Text']) if callable(e) else e
            elif r.name in NAME_ONLY: r.props['Text'] = _MID.sub(lambda m: NAMEOF(m.group(0)), r.props['Text'])
            elif r.name in NAME_EMAIL: r.props['Text'] = _MID.sub(lambda m: NAMEOF(m.group(0)) + ' & " (" & ' + m.group(0) + ' & ")"', r.props['Text'], count=1)
        apply_text_rules(r.kids)


def rcond(min_w, ncols=1, frac=1.0):
    """Row-or-column condition from the standard App.Width breakpoints (600 / 900 / 1024) only: a row where the column is at least min_w wide at the lower end of the band."""
    SAFE = 16      # margin: the width estimates are not exact (Members' Status/Plan/Day/Save row was 12 px too wide without it)
    def avail(w):
        if w < 600: return w - 48 - SAFE
        if w < 900: return w - 48 - SAFE
        n = ncols
        return (w - 48 - 24 * (n - 1)) / n * frac - SAFE if n > 1 else w - 48 - SAFE
    bands = [(0, 390, 600), (600, 600, 900), (900, 900, 1024), (1024, 1024, None)]
    ok = [(lo, hi) for lo, w, hi in bands if avail(w) >= min_w]
    if len(ok) == 4: return 'true'
    if not ok: return 'false'
    return ' || '.join((f'(App.Width >= {lo} && App.Width < {hi})' if hi else f'App.Width >= {lo}') if lo else f'App.Width < {hi}' for lo, hi in ok)


def fill_tokens(els, tn):
    """Replace the @TN@ placeholder (narrow gallery row) in every formula of the element trees."""
    def walk(e):
        for k, v in list(e.props.items()):
            if isinstance(v, str) and '@TN@' in v: e.props[k] = v.replace('@TN@', tn)
        for c in e.kids: walk(c)
    for e in els: walk(e)


def _local(x): return 'If(IsBlank(Find("@", ' + x + ')), ' + x + ', Left(' + x + ', Find("@", ' + x + ') - 1))'
_NM = lambda x, b: 'Coalesce(' + b + ', ' + _local(x) + ')'
TXT_EDITS.update({
    'mItemTitle': _NM('ThisItem.MemberId', 'ThisItem.BusinessName'),
    'mItemMeta': lambda t: 'ThisItem.MemberId & " · " & ' + t,
    'mSel': 'If(IsBlank(mList.Selected), "Select a member", ' + _NM('mList.Selected.MemberId', 'mList.Selected.BusinessName') + ' & If(IsBlank(mList.Selected.Status.Value), "", " · " & mList.Selected.Status.Value))',
    'mUpItem': 'ThisItem.Space.Value & " · " & ThisItem.Status.Value & Char(10) & ' + when2('ThisItem.StartUtc', 'ThisItem.EndUtc'),
})
