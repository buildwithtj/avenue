# Responsive layout engine for the generated staff-app screens (30 Nov 2026). Imported by gen.py (write()).
# Screens are still described with design coordinates (a 1366-wide page); this module turns each screen body into three layouts
# (phone < 600, tablet 600-1023, desktop >= 1024) by an XY-cut of the design: horizontal cuts become a vertical stack, vertical cuts become a
# row of columns that wraps (stacks) when the columns no longer fit, cards (`panel()`) re-flow their own children, galleries re-flow their row template.
# Every X / Width is a linear formula of Parent.Width (or Parent.TemplateWidth inside a gallery); every Y / Height is a number per mode.
# The three layouts are chosen with  If(App.Width < 600, ..., App.Width < 1024, ..., ...)  so the app follows rotation and window resize.
# Pure standard library. Nothing here touches the network or SharePoint.
import re

PHONE_MAX, TABLET_MAX = 600, 1024
MODES = [  # name, lower bound of the page width P (Parent.Width of the page container), side padding, compact?
    ('phone', 320, 12, True), ('tablet', 600, 16, True), ('laptop', 1024, 20, False), ('desktop', 1280, 20, False)]
BREAKS = [600, 1024, 1280]   # App.Width thresholds between the four layouts
DESIGN_W = 1326          # design content width (page 1366 minus 20 px each side)
DESIGN_X0 = 20
TOUCH = 44               # minimum height of buttons and inputs in the compact layouts
WARN = []                # screens/galleries that cannot reflow (reported by gen.py)


class L:
    """Linear length a + b * P (P = width of the page container, or the gallery template)."""
    __slots__ = ('a', 'b')
    def __init__(s, a=0, b=0): s.a, s.b = a, b
    @staticmethod
    def of(v): return v if isinstance(v, L) else L(v, 0)
    def __add__(s, o): o = L.of(o); return L(s.a + o.a, s.b + o.b)
    __radd__ = __add__
    def __sub__(s, o): o = L.of(o); return L(s.a - o.a, s.b - o.b)
    def __mul__(s, k): return L(s.a * k, s.b * k)
    def ev(s, P): return s.a + s.b * P
    def fx(s, P):
        a, b = int(round(s.a)), round(s.b, 4)
        if b == 0: return str(a)
        base = P if b == 1 else f'Round({P} * {b:g}, 0)'
        return base if a == 0 else f'{base} {"+" if a > 0 else "-"} {abs(a)}'


def pick(v):
    """One formula string per mode (phone, tablet, laptop, desktop) -> one formula; adjacent equal modes are merged."""
    segs = []      # [upper bound (exclusive), value]
    for val, hi in zip(v, BREAKS + [None]):
        if segs and segs[-1][1] == val: segs[-1][0] = hi
        else: segs.append([hi, val])
    if len(segs) == 1: return segs[0][1]
    return 'If(' + ', '.join(f'App.Width < {hi}, {val}' for hi, val in segs[:-1]) + f', {segs[-1][1]})'


# ---------------------------------------------------------------- parsing of the generated control text
class Node:
    def parse(text):
        lines = text.split('\n')
        n = Node()
        n.name = re.match(r'^- (\w+):$', lines[0]).group(1)
        n.ctype = re.match(r'^    Control: (\S+)', lines[1]).group(1)
        pi = lines.index('    Properties:')
        n.pre = lines[:pi + 1]
        ci = lines.index('    Children:') if '    Children:' in lines else len(lines)
        n.props = []
        for ln in lines[pi + 1:ci]:
            m = re.match(r'^      (\w+):( ?)(.*)$', ln)
            if m: n.props.append([m.group(1), [ln]])
            else: n.props[-1][1].append(ln)
        blocks = []
        for ln in lines[ci + 1:]:
            if re.match(r'^      - \w+:$', ln): blocks.append([ln[6:]])
            else: blocks[-1].append(ln[6:])
        n.kids = [Node.parse('\n'.join(b)) for b in blocks]
        return n
    def get(s, k):
        for key, ls in s.props:
            if key == k: return ls[0].split(': ', 1)[1] if ': ' in ls[0] else ''
        return None
    def ival(s, k):
        v = s.get(k)
        m = re.match(r'^=(-?\d+)$', v or '')
        return int(m.group(1)) if m else None
    def set(s, k, formula):
        line = f'      {k}: ={formula}'
        for p in s.props:
            if p[0] == k: p[1] = [line]; return
        s.props.append([k, [line]])
    def ser(s):
        out = list(s.pre) + [l for _, ls in s.props for l in ls]
        if s.kids:
            out.append('    Children:')
            for k in s.kids: out += ['      ' + l for l in k.ser().split('\n')]
        return '\n'.join(out)


FLUID_CHILD_TYPES = ('Gallery@2.15.0',)


class Item:
    def __init__(s, node, x, y, w, h):
        s.node, s.x, s.y, s.w, s.h = node, x, y, w, h
        s.kids, s.parent = [], None
        s.ctype = node.ctype if node else 'Rigid'
        s.card = False
        s.tmpl = None            # gallery: list of child Items
        s.rigid_tmpl = False
    def label_text(s): return s.node.get('Text') if s.node else None


def make_item(node):
    g = [node.ival(k) for k in ('X', 'Y', 'Width', 'Height')]
    node.dyn = None
    if g[2] is None:      # data-driven bar width: Max(4, Min(<track>, ThisItem.N * <track> / ...)): the track is the design width, re-expressed per mode
        m = re.match(r'^=Max\(4, Min\((\d+), ', node.get('Width') or '')
        if m: g[2] = int(m.group(1)); node.dyn = ('w', m.group(1))
    if node.name.startswith('senTMark') and g[0] is None and g[1] is not None and g[2] is not None and g[3] is not None:
        g[0] = 8; node.dyn = ('mark', None)           # position marker on the range track: placed like the track, X set from the track in apply()
    if any(v is None for v in g): return None
    it = Item(node, *g)
    t = node.ctype
    txt = node.get('Text')
    if t == 'Classic/Button' and node.get('DisplayMode') == '=DisplayMode.Disabled' and txt == '=""' and it.w >= 24 and it.h >= 24: it.card = True
    if t == 'Label' and txt == '=""' and node.get('Fill') is not None and it.w >= 40 and it.h >= 24: it.card = True
    return it


def is_chip(it):
    n = it.node
    return bool(n) and it.ctype == 'Classic/Button' and n.get('DisplayMode') == '=DisplayMode.Disabled' and n.get('Text') != '=""'


def _contains(c, i, tol=8):
    return i.x >= c.x - tol and i.y >= c.y - tol and i.x + i.w <= c.x + c.w + tol and i.y + i.h <= c.y + c.h + tol


def attach(items):
    """Cards own the controls drawn inside them; returns the controls that are not inside any card."""
    cards = [c for c in items if c.card]
    for i in items:
        best = None
        for c in cards:
            if c is i or not _contains(c, i): continue
            if c.w * c.h < i.w * i.h: continue
            if c.w * c.h == i.w * i.h and items.index(c) > items.index(i): continue
            if best is None or c.w * c.h < best.w * best.h: best = c
        i.parent = best
        i.kids = []
    for i in items:
        if i.parent: i.parent.kids.append(i)
    return [i for i in items if not i.parent]


# ---------------------------------------------------------------- XY-cut tree (independent of the mode)
def _one(it):
    return ('card', it, build(it.kids)) if it.kids else ('leaf', it)

def _split(items, axis):
    if axis:   # cut between rows (y)
        key = lambda i: (i.y, i.x); lo = lambda i: i.y; hi = lambda i: i.y + i.h
    else:
        key = lambda i: (i.x, i.y); lo = lambda i: i.x; hi = lambda i: i.x + i.w
    s = sorted(items, key=key)
    groups, edge = [[s[0]]], hi(s[0])
    for it in s[1:]:
        if lo(it) >= edge - 2: groups.append([it]); edge = hi(it)
        else: groups[-1].append(it); edge = max(edge, hi(it))
    return groups

def build(items):
    if len(items) == 1: return _one(items[0])
    for axis in (1, 0):
        g = _split(items, axis)
        if len(g) > 1: return ('stack' if axis else 'row', [build(x) for x in g])
    return ('rigid', items)

def flatten(items):
    out = []
    for i in items:
        out.append(i); out += flatten(i.kids)
    return out

def bbox(t):
    k = t[0]
    if k in ('leaf', 'card'): i = t[1]; return (i.x, i.y, i.w, i.h)
    if k == 'rigid': bs = [(i.x, i.y, i.w, i.h) for i in flatten(t[1])]
    else: bs = [bbox(c) for c in t[1]]
    x0 = min(b[0] for b in bs); y0 = min(b[1] for b in bs)
    return (x0, y0, max(b[0] + b[2] for b in bs) - x0, max(b[1] + b[3] for b in bs) - y0)


# ---------------------------------------------------------------- per-mode rendering
class Env:
    def __init__(s, mode, Pn, pstr, res):
        s.name, s.lb, s.pad, s.compact = mode
        s.Pn, s.pstr, s.res = Pn, pstr, res
        s.idx = [m[0] for m in MODES].index(s.name)


def label_height(it, w_num, env):
    """Label height grows when the text must wrap in a narrower box (never shrinks)."""
    n = it.node
    size = n.ival('Size') or 12
    lh = size * 1.45 + 3
    lines_design = max(1, round(it.h / lh))
    need = lines_design * it.w / max(w_num, 40) * 0.75      # designers leave about a quarter of slack in a label
    txt = n.get('Text') or ''
    m = re.match(r'^="([^"]*)"$', txt)
    if m:
        need = min(need, len(m.group(1)) * size * 0.54 / max(w_num, 40))
    lines = max(1, int(-(-need // 1)))
    return max(it.h, int(lines * lh + 2)) if lines > lines_design else it.h


def hpol(it, Wf, rx0, WD, env):
    """(x, width) of one control inside a region of width Wf (a form of P) whose design origin/width are rx0 / WD."""
    xrel = it.x - rx0
    if env.compact:
        small = it.w <= 64 or it.ctype == 'Classic/Toggle' or is_chip(it) or (it.ctype == 'Rigid' and it.w < 160)
        if small: return L(0), L(min(it.w, max(40, Wf.ev(env.Pn))))
        return L(0), Wf
    fluid = it.w >= 0.45 * WD or (it.ctype in FLUID_CHILD_TYPES and it.w >= 0.3 * WD)
    if fluid: return Wf * (xrel / WD), Wf * (it.w / WD)
    if xrel + it.w / 2 > WD / 2: return Wf + (xrel - WD), L(it.w)
    return L(xrel), L(it.w)


def leaf_h(it, w, env):
    if not it.node: return it.h
    t = it.ctype
    h = it.h
    if t == 'Label': h = label_height(it, w.ev(env.Pn), env)
    if env.compact and (t in ('Classic/TextInput', 'Classic/DropDown', 'Classic/DatePicker', 'Classic/Toggle') or (t == 'Classic/Button' and not is_chip(it) and not it.card and it.h >= 20)):
        h = max(h, TOUCH)
    if env.compact and t.startswith('Gallery'): h = min(h, 440)
    return h


def render(t, Wf, rx0, WD, env):
    """-> (height, [(item, x, y, w, h)]) relative to the region origin."""
    k = t[0]
    if k == 'leaf':
        it = t[1]; x, w = hpol(it, Wf, rx0, WD, env); h = leaf_h(it, w, env)
        if it.ctype.startswith('Gallery'): h = render_gallery(it, w, h, env)
        return h, [(it, x, 0, w, h)]
    if k == 'card':
        it = t[1]; x, w = hpol(it, Wf, rx0, WD, env)
        inner = t[2]; ks = it.kids
        plx = max(8, min(28, min(c.x for c in ks) - it.x)); ply = max(8, min(28, min(c.y for c in ks) - it.y))
        px, py = (12, 12) if env.compact else (plx, ply)
        hin, pls = render(inner, w - 2 * px, it.x + plx, max(1, it.w - 2 * plx), env)
        out = [(i, x + xx + px, yy + py, ww, hh) for i, xx, yy, ww, hh in pls]
        h = hin + 2 * py
        h = max(h, it.h) if not env.compact else max(h, 40)
        return h, [(it, x, 0, w, h)] + out
    if k == 'stack':
        y, prev, out = 0, None, []
        for c in t[1]:
            b = bbox(c)
            if prev is not None:
                g = max(0, b[1] - prev)
                y += g if not env.compact else (0 if g <= 2 else min(g, 10))
            h, pls = render(c, Wf, rx0, WD, env)
            out += [(i, xx, yy + y, ww, hh) for i, xx, yy, ww, hh in pls]
            y += h; prev = b[1] + b[3]
        return y, out
    if k == 'row': return render_row(t[1], Wf, rx0, WD, env)
    # rigid: overlapping controls keep their relative layout, scaled to the width of the region
    mem = flatten(t[1]); b = bbox(t)
    fake = Item(None, b[0], b[1], b[2], b[3])
    x, w = hpol(fake, Wf, rx0, WD, env)
    out = []
    for m in mem:
        off = m.x - b[0]
        small = m.w <= 0.4 * b[2] and not m.ctype.startswith('Gallery') and m.ctype != 'Label'
        if small and not env.compact:      # desktop: small controls keep their width and stick to the nearer edge
            mw = L(m.w)
            mx = x + off if off + m.w / 2 <= b[2] / 2 else x + w - (b[2] - off)
        else:
            mx = x + w * (off / b[2]); mw = w * (m.w / b[2])
        out.append((m, mx, m.y - b[1], mw, m.h))
        if m.ctype.startswith('Gallery'): render_gallery(m, mw, m.h, env)
    return b[3], out


def minw(c, env):
    b = bbox(c); nw = b[2]
    if c[0] == 'leaf':
        i = c[1]
        if i.w <= 64 or i.ctype == 'Classic/Toggle' or is_chip(i): return nw
        if i.ctype == 'Label': return min(nw, 140)
        if i.ctype == 'Classic/Button': return min(nw, 96)
        if i.ctype in ('Classic/TextInput', 'Classic/DropDown', 'Classic/DatePicker'): return min(nw, 160)
    return min(nw, 280 if env.compact else 180)


def render_row(cols, Wf, rx0, WD, env):
    cols = sorted(cols, key=lambda c: bbox(c)[0])
    bbs = [bbox(c) for c in cols]; nw = [b[2] for b in bbs]
    Wn = Wf.ev(env.Pn)
    n = len(cols)
    gd = [max(0, bbs[i + 1][0] - bbs[i][0] - bbs[i][2]) for i in range(n - 1)]       # design gaps
    grid = n >= 5 and all(c[0] == 'leaf' for c in cols) and max(nw) <= 1.35 * min(nw) and sum(nw) + sum(gd) > Wn
    if env.compact:
        gp = [4 if grid else 8] * (n - 1)
        mw = [28 if grid else minw(c, env) for c in cols]
    else:
        gp = [min(g, 4) if grid else min(g, 24) for g in gd]
        mw = [28 if grid else minw(c, env) for c in cols]
    lead0 = 0 if env.compact else bbs[0][0] - rx0
    lines, cur, s = [], [], 0
    for i in range(n):
        need = (lead0 if not lines else 0) + s + mw[i] + sum(gp[j] for j in cur)      # cur holds earlier columns of this line; gaps before column i
        if cur and need > Wn: lines.append(cur); cur, s = [], 0
        cur.append(i); s += mw[i]
    lines.append(cur)
    y, out = 0, []
    for li, line in enumerate(lines):
        k = len(line); gaps = [gp[line[j]] for j in range(k - 1)]; G = sum(gaps)
        snw = sum(nw[i] for i in line); smw = sum(mw[i] for i in line)
        start = lead0 if li == 0 else 0
        ws, gs = {}, list(gaps)
        if env.compact:
            if snw + G > Wn or grid:      # shrink between min and natural width
                D = snw - smw
                for i in line:
                    if D <= 0: ws[i] = L(mw[i])
                    else: ws[i] = L(mw[i]) + (Wf - (G + smw)) * ((nw[i] - mw[i]) / D)
            else:                           # stretch: free space goes to the wide columns
                F = [i for i in line if nw[i] >= 100] or [i for i in line if nw[i] > 64]
                sf = sum(nw[i] for i in F) or 1
                extra = Wf - (snw + G)
                for i in line: ws[i] = (L(nw[i]) + extra * (nw[i] / sf)) if i in F else L(nw[i])
        else:
            spans = (bbs[line[-1]][0] + bbs[line[-1]][2] - rx0) >= WD - 30 or li > 0 or (start + snw + sum(gd[j] for j in line[:-1])) > Wn
            def fixed(i):
                c = cols[i]
                return nw[i] < 150 or (c[0] == 'leaf' and (is_chip(c[1]) or c[1].ctype in ('Classic/Button', 'Classic/Toggle', 'Image')))
            F = [i for i in line if not fixed(i)]
            for i in line: ws[i] = L(nw[i])
            dg = [gd[line[j]] for j in range(k - 1)]                 # design gaps of this line
            Gd = sum(dg); slack = [g - min(g, 24) for g in dg]; Esl = sum(slack)
            gs = list(dg)
            E = Wf - (start + snw + Gd)                              # width above (+) or below (-) the design span
            El = E.ev(env.Pn)
            if grid:
                for i in line: ws[i] = (Wf - (start + sum(gaps))) * (1 / k)
                gs = list(gaps)
            elif spans and k > 1:
                sf = sum(nw[i] for i in F) or 1
                if El >= 0 and F:
                    for i in F: ws[i] = L(nw[i]) + E * (nw[i] / sf)
                elif Esl > 0 and (El >= 0 or Esl >= -El):
                    gs = [L(g) + E * (sl / Esl) if sl else g for g, sl in zip(dg, slack)]
                elif El < 0:
                    gs = [min(g, 24) for g in dg]
                    for i in F: ws[i] = L(nw[i]) + (E + Esl) * (nw[i] / sf)
        xcur, lh, lout = L(start), 0, []
        if not env.compact and k == 1 and start + nw[line[0]] > Wn and ws[line[0]].b == 0: xcur = Wf - nw[line[0]]      # a lone fixed control that would overhang sticks to the right edge
        for j, i in enumerate(line):
            h, pls = render(cols[i], ws[i], bbs[i][0], max(1, nw[i]), env)
            lout += [(it, xcur + xx, yy, ww, hh) for it, xx, yy, ww, hh in pls]
            lh = max(lh, h)
            xcur = xcur + ws[i] + (gs[j] if j < k - 1 else 0)
        out += [(it, xx, yy + y, ww, hh) for it, xx, yy, ww, hh in lout]
        y += lh + (10 if li < len(lines) - 1 else 0)
    return y, out


def render_gallery(it, w, h, env):
    """Re-flow the row template of a gallery; writes the child geometry into env.res and the template height. Returns the gallery height."""
    node = it.node
    if it.tmpl is None:
        ch = []
        for kn in node.kids:
            if kn.name.endswith('Sep'): continue
            c = make_item(kn)
            if c is None: ch = None; break
            ch.append(c)
        it.tmpl = ch if ch is not None else False
        if it.tmpl is False: WARN.append(f'{node.name}: row template has data-driven geometry, left at design size')
    if it.tmpl is False or not it.tmpl:
        it.tsize = {}; return min(h, it.h) if env.compact else it.h
    ts = node.ival('TemplateSize') or 60
    items = it.tmpl
    roots = attach(items)
    tree = build(roots) if roots else None
    Tn = max(120, w.ev(env.Pn) - 8)          # TemplateWidth at the lower bound (scrollbar)
    e2 = Env(MODES[env.idx], Tn, 'Parent.TemplateWidth', env.res)
    pad = 8 if env.compact else 0
    Wf = L(-2 * pad, 1)
    hin, pls = render(tree, Wf, 0, max(100, it.w), e2)
    for c, x, y, ww, hh in pls:
        env.res.setdefault(id(c), {})[env.idx] = ((x + pad), y + (6 if env.compact else 0), ww, hh, 'Parent.TemplateWidth', Tn, pad)
        c.node_ref = c.node
    tsz = hin + 12 if env.compact else max(ts, hin + 4)
    env.res.setdefault(id(it), {}).setdefault('ts', {})[env.idx] = tsz
    return h


# ---------------------------------------------------------------- entry point used by gen.py
def section_key(vis):
    """Tab / view a control belongs to, from its Visible formula (tabbed screens switch whole sections with one variable)."""
    if not vis: return None
    vis = vis[1:] if vis.startswith('=') else vis
    m = re.search(r'Coalesce\((?:var\w+|\w+\.Selected\.Value), "[^"]*"\) = "[^"]+"', vis)
    if m: return m.group(0)
    if re.match(r'^Coalesce\(varSchedMonth, false\)$', vis): return 'month'
    if vis.startswith('Coalesce(varScheduleWeek, false) &&'): return 'week'
    if vis.startswith('!Coalesce(varScheduleWeek, false) &&'): return 'day'
    return None


def layout_page(body_parts, top):
    """body_parts: list of control texts (top-level, design coordinates, Y already includes the shell offset `top`).
    -> (list of control texts re-laid-out, [page height per mode])"""
    nodes = [Node.parse(p) for p in body_parts]
    pinned, items = [], []
    for n in nodes:
        it = None if (n.ctype == 'Timer' or n.get('Visible') == '=false') else make_item(n)       # hidden helpers keep their place
        if it is None: pinned.append(n)
        else:
            it.y -= top; items.append(it)
    parts = {}
    for it in items: parts.setdefault(section_key(it.node.get('Visible')), []).append(it)
    secs = [k for k in parts if k is not None]
    base = parts.get(None, [])
    # Each tab/view is laid out TOGETHER with the shared controls (one XY-cut per section), so a tab's content sits where the design puts it,
    # e.g. beside a member list instead of below it (the old head/section/foot split left a gap the height of that list). Shared controls take
    # their place from the tallest section of each mode, so nothing they share a column with can overlap them.
    runs = []      # (section key, res, heights)
    for k in (secs or [None]):
        its = base + (parts[k] if k is not None else [])
        tree = build(attach(its))
        rk, hk = {}, []
        for mi, mode in enumerate(MODES):
            env = Env(mode, mode[1], 'Parent.Width', rk)
            Wf = L(-2 * mode[2], 1)
            yb = 8 if mode[3] else 0
            h, pls = render(tree, Wf, DESIGN_X0, DESIGN_W, env)
            for it, x, y, w, hh in pls:
                rk.setdefault(id(it), {})[mi] = (x + mode[2], y + yb, w, hh, 'Parent.Width', mode[1], mode[2])
            hk.append(yb + h)
        runs.append((k, rk, hk))
    owner = {id(i): k for k in secs for i in parts[k]}
    res = {}
    heights = [max(r[2][mi] for r in runs) + 32 for mi in range(len(MODES))]
    tallest = [max(runs, key=lambda r: r[2][mi])[1] for mi in range(len(MODES))]
    keys = set(); [keys.update(r[1].keys()) for r in runs]
    for key in keys:
        for mi in range(len(MODES)):
            src = next((r[1] for r in runs if r[0] == owner[key]), None) if key in owner else tallest[mi]
            if src is None or key not in src or mi not in src[key]:
                src = next((r[1] for r in runs if key in r[1] and mi in r[1][key]), None)
            if src is None: continue
            res.setdefault(key, {})[mi] = src[key][mi]
            ts = src[key].get('ts', {})
            if mi in ts: res[key].setdefault('ts', {})[mi] = ts[mi]
    # write the formulas
    def fxs(i, idx):
        r = res[id(i)]
        out = []
        for m in range(len(MODES)):
            v = r[m]; f = v[idx].fx(v[4])
            if idx == 0 and v[0].ev(v[5]) + v[2].ev(v[5]) > v[5] - v[6] + 1:          # safety net: never overhang the right edge
                f = f'Min({f}, {v[4]} - ({v[2].fx(v[4])}) - {v[6]})'
            out.append(f)
        return pick(out)
    def apply(it, siblings):
        n = it.node; r = res.get(id(it))
        if r is None or any(m not in r for m in range(len(MODES))): return
        kind = n.dyn[0] if n.dyn else None
        old_w = n.get('Width')
        if kind != 'mark': n.set('X', fxs(it, 0))
        n.set('Y', pick([str(int(r[m][1])) for m in range(len(MODES))]))
        n.set('Height', pick([str(int(r[m][3])) for m in range(len(MODES))]))
        if kind == 'w': n.set('Width', re.sub(r'\b' + n.dyn[1] + r'\b', '(' + fxs(it, 2) + ')', old_w[1:]))
        else: n.set('Width', fxs(it, 2))
        if kind == 'mark':
            tr = next((c for c in siblings if c.node.name == n.name.replace('Mark', 'Track')), None)
            if tr is not None and id(tr) in res and all(m in res[id(tr)] for m in range(len(MODES))):
                n.set('X', f'{fxs(tr, 0)} + Round(ThisItem.Pos * ({fxs(tr, 2)} - 8), 0)')
        if 'ts' in r and len(r['ts']) == len(MODES): n.set('TemplateSize', pick([str(int(r['ts'][m])) for m in range(len(MODES))]))
        if it.tmpl:
            for c in it.tmpl: apply(c, it.tmpl)
            for kn in n.kids:
                if kn.name.endswith('Sep'):
                    kn.set('X', '8'); kn.set('Y', 'Parent.TemplateHeight - 1'); kn.set('Width', 'Parent.TemplateWidth - 32')
    for it in items: apply(it, items)
    return [n.ser() for n in nodes], heights
