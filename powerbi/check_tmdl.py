#!/usr/bin/env python3
"""Offline cross-check of powerbi/avenue.model.tmdl against itself and schema/lists.v2.json.

Run: python3 powerbi/check_tmdl.py   (exit 1 on any error)
It cannot prove the service will accept the script; it catches typos, missing columns,
broken indentation, dangling references, ambiguous relationship paths and the DST rule.
"""
import json, re, sys, datetime as dt
from pathlib import Path
from zoneinfo import ZoneInfo

HERE = Path(__file__).resolve().parent
TMDL = (HERE / 'avenue.model.tmdl').read_text()
SCHEMA = json.loads((HERE.parent / 'schema' / 'lists.v2.json').read_text())
SP_BUILTINS = {'Title', 'Created', 'Modified', 'ID', 'Id'}  # SharePoint system columns, not in lists.v2.json
errors = []
err = errors.append
unq = lambda s: s.strip().strip("'")

# ---- 1. indentation and code blocks -------------------------------------------------
in_block, prev_depth = False, 0
for n, line in enumerate(TMDL.split('\n'), 1):
    if line.strip() == '':
        continue
    lead = re.match(r'^[\t ]*', line).group(0)
    if ' ' in lead:
        err(f'line {n}: space in indentation')
    depth = len(lead)
    if line.strip() == '```':
        if not in_block:
            err(f'line {n}: stray ```')
        in_block = False
        continue
    if line.strip().endswith('```'):  # "source = ```" opener
        in_block = True
        prev_depth = depth
        continue
    if not in_block and depth > prev_depth + 1:
        err(f'line {n}: indentation jumps from {prev_depth} to {depth}')
    if not in_block:
        prev_depth = depth
if in_block:
    err('unterminated ``` block')

# ---- 2. parse objects ---------------------------------------------------------------
tables, measures, rels, exprs, refs = {}, {}, [], {}, []
cur_table = cur_obj = None
blocks = {}  # (kind, table, name) -> code text
lines = TMDL.split('\n')
i = 0
while i < len(lines):
    line = lines[i]; s = line.strip(); depth = len(line) - len(line.lstrip('\t'))
    def grab_code(first):
        """Return code for 'name = <code>' or a ``` block starting after '='."""
        global i
        if first.strip() == '```':
            body = []
            i += 1
            while lines[i].strip() != '```':
                body.append(lines[i]); i += 1
            return '\n'.join(body)
        return first
    if depth == 1 and s.startswith('table '):
        cur_table = unq(s[6:]); tables.setdefault(cur_table, {'columns': {}, 'partitions': {}})
        if any(t == cur_table for t in list(tables)[:-1]):
            err(f'duplicate table {cur_table}')
    elif depth == 1 and s.startswith('relationship '):
        cur_table = None; rels.append({'name': s[13:].strip(), 'active': True})
    elif depth == 1 and s.startswith('expression '):
        cur_table = None
        name, _, rest = s[11:].partition('=')
        exprs[name.strip()] = grab_code(rest)
    elif depth == 1:
        cur_table = None
    elif depth == 2 and s.startswith('ref table '):
        refs.append(unq(s[10:]))
    elif rels and depth == 2 and cur_table is None and ':' in s:
        k, v = s.split(':', 1)
        rels[-1][k.strip()] = v.strip()
        if k.strip() == 'isActive':
            rels[-1]['active'] = v.strip() != 'false'
    elif cur_table and depth == 2 and s.startswith('column '):
        name = unq(s[7:])
        if name in tables[cur_table]['columns']:
            err(f'duplicate column {cur_table}.{name}')
        cur_obj = tables[cur_table]['columns'][name] = {}
    elif cur_table and depth == 2 and s.startswith('measure '):
        name, _, rest = s[8:].partition('=')
        name = unq(name)
        if name in measures:
            err(f'duplicate measure {name}')
        measures[name] = {'table': cur_table, 'dax': grab_code(rest)}
        cur_obj = measures[name]
    elif cur_table and depth == 2 and s.startswith('partition '):
        name, _, kind = s[10:].partition('=')
        cur_obj = tables[cur_table]['partitions'][unq(name)] = {'kind': kind.strip()}
    elif cur_table and depth == 3 and s.startswith('source ='):
        cur_obj['m'] = grab_code(s.split('=', 1)[1])
    elif cur_table and depth == 3 and cur_obj is not None:
        k, _, v = s.partition(':')
        cur_obj[k.strip()] = v.strip() if _ else True
    i += 1

# ---- 3. model-level consistency -----------------------------------------------------
# The service's TMDL view rejects `ref table` in a createOrReplace script (1 Dec 2026), so refs are optional.
if refs and sorted(refs) != sorted(tables):
    err(f'ref table list {sorted(refs)} != tables {sorted(tables)}')
names = [r['name'] for r in rels]
if len(set(names)) != len(names):
    err('duplicate relationship names')
for t, td in tables.items():
    if len(td['partitions']) != 1:
        err(f'{t}: expected exactly one partition')
    for c, cd in td['columns'].items():
        if cd.get('summarizeBy') != 'none':
            err(f'{t}.{c}: summarizeBy is not none')
        if 'dataType' not in cd or 'sourceColumn' not in cd:
            err(f'{t}.{c}: missing dataType/sourceColumn')
        if 'sortByColumn' in cd and cd['sortByColumn'] not in td['columns']:
            err(f'{t}.{c}: sortByColumn {cd["sortByColumn"]} missing')
    for m in measures:
        if m in td['columns']:
            err(f'measure name {m} clashes with column {t}.{m}')
for m, md in measures.items():
    is_text = md.get('dax', '').lstrip().startswith('"') or m.endswith((' trend', ' colour', ' status', 'Document status', ' vs a month ago', 'Busiest time', 'Data note', 'KPI now', 'KPI a month ago', 'KPI change'))
    if 'formatString' not in md and not is_text:  # text measures need none
        err(f'measure {m}: no formatString')

# ---- 4. DAX references --------------------------------------------------------------
def colref_ok(t, c):
    return t in tables and c in tables[t]['columns']
for m, md in measures.items():
    dax = re.sub(r'"[^"]*"', '""', md['dax'])
    for t, c in re.findall(r"('[^']+'|[A-Za-z_][A-Za-z0-9_]*)\[([^\]]+)\]", dax):
        if not colref_ok(unq(t), c):
            err(f'measure {m}: unknown column {unq(t)}[{c}]')
    bare = re.sub(r"('[^']+'|[A-Za-z_][A-Za-z0-9_]*)\[[^\]]+\]", '', dax)
    for ref in re.findall(r'\[([^\]]+)\]', bare):
        if ref not in measures:
            err(f'measure {m}: unknown measure [{ref}]')
    for tname in re.findall(r"(?:COUNTROWS|VALUES|FILTER|SUMX|TREATAS)\(\s*('[^']+'|[A-Za-z_]\w*)\s*[,)]", dax):
        if unq(tname) not in tables:
            err(f'measure {m}: unknown table {tname}')
    if dax.count('(') != dax.count(')'):
        err(f'measure {m}: unbalanced parentheses')

# ---- 5. relationships: columns exist, types match, no ambiguous active paths --------
def split_ref(r):
    t, c = r.rsplit('.', 1)
    return unq(t), unq(c)
edges = []
for r in rels:
    f, to = split_ref(r['fromColumn']), split_ref(r['toColumn'])
    for t, c in (f, to):
        if not colref_ok(t, c):
            err(f'relationship {r["name"]}: unknown column {t}.{c}')
    if colref_ok(*f) and colref_ok(*to):
        a, b = tables[f[0]]['columns'][f[1]]['dataType'], tables[to[0]]['columns'][to[1]]['dataType']
        if a != b:
            err(f'relationship {r["name"]}: type {a} vs {b}')
    if r['active']:
        edges.append((to[0], f[0]))  # filter flows from the one side to the many side
def paths(src, dst, seen=()):
    if src == dst:
        return 1
    return sum(paths(b, dst, seen + (src,)) for a, b in edges if a == src and b not in seen)
for a in tables:
    for b in tables:
        if a != b and paths(a, b) > 1:
            err(f'ambiguous: {paths(a, b)} active filter paths {a} -> {b}')

# ---- 6. M partitions vs lists.v2.json and TMDL columns ------------------------------
schema = {l['title']: {f['name']: f for f in l['fields']} for l in SCHEMA['lists']}
TYPEMAP = {'Choice': {'string'}, 'Text': {'string'}, 'Note': {'string'}, 'Boolean': {'boolean'},
           'Number': {'int64', 'double'}, 'DateTime': {'dateTime'}}
def m_list(expr, fn):
    """Second-argument string list of the first call `fn(x, {..})` in expr."""
    m = re.search(re.escape(fn) + r'\(\s*\w+\s*,\s*\{([^}]*)\}', expr)
    return re.findall(r'"([^"]+)"', m.group(1)) if m else None
listed_counts = {}
for t, td in tables.items():
    for p, pd in td['partitions'].items():
        m = pd.get('m', '')
        if pd['kind'] != 'm' or pd.get('mode') != 'import':
            err(f'{t}: partition must be "= m" with mode: import')
        for o, c in (('(', ')'), ('[', ']'), ('{', '}')):
            if m.count(o) != m.count(c):
                err(f'{t}: unbalanced {o}{c} in M')
        if m.count('"') % 2:
            err(f'{t}: odd number of quotes in M')
        for fn in re.findall(r'\b(ToEastern|NormKey|IsTestId)\b', m):
            if fn not in exprs:
                err(f'{t}: uses undefined expression {fn}')
        title = re.search(r'Source\{\[Title = "([^"]+)"\]\}', m)
        if not title:
            continue
        lst = title.group(1)
        listed_counts[lst] = listed_counts.get(lst, 0) + 1
        if lst not in schema:
            err(f'{t}: list {lst} not in lists.v2.json'); continue
        kept = m_list(m, 'Table.SelectColumns') or []
        for c in kept:
            if c not in schema[lst] and c not in SP_BUILTINS:
                err(f'{t}: column {c} not in {lst} (lists.v2.json)')
        final = m_list(m[m.rfind('Table.SelectColumns('):], 'Table.SelectColumns')  # last projection = output
        if final is not None and set(final) != {cd['sourceColumn'] for cd in td['columns'].values()}:
            err(f'{t}: M output {sorted(final)} != TMDL columns {sorted(cd["sourceColumn"] for cd in td["columns"].values())}')
        for c, cd in td['columns'].items():
            f = schema[lst].get(cd['sourceColumn'])
            if f and cd['dataType'] not in TYPEMAP.get(f['type'], {cd['dataType']}):
                err(f'{t}.{c}: dataType {cd["dataType"]} but list type {f["type"]}')

# ---- 7. ToEastern DST rule vs zoneinfo (Python port of the M function) ---------------
def to_eastern(u):
    y = u.year
    mar1, nov1 = dt.date(y, 3, 1), dt.date(y, 11, 1)
    dow = lambda d: (d.weekday() + 1) % 7  # Sunday = 0, as Date.DayOfWeek(d, Day.Sunday)
    sec_sun_mar = mar1 + dt.timedelta(days=(7 - dow(mar1)) % 7 + 7)
    first_sun_nov = nov1 + dt.timedelta(days=(7 - dow(nov1)) % 7)
    start = dt.datetime(y, 3, sec_sun_mar.day, 7); end = dt.datetime(y, 11, first_sun_nov.day, 6)
    return u + dt.timedelta(hours=-4 if start <= u < end else -5)
ny, u = ZoneInfo('America/New_York'), dt.datetime(2025, 1, 1)
while u < dt.datetime(2030, 1, 1):
    want = u.replace(tzinfo=dt.timezone.utc).astimezone(ny).replace(tzinfo=None)
    if to_eastern(u) != want:
        err(f'ToEastern rule wrong at {u} UTC: {to_eastern(u)} vs {want}'); break
    u += dt.timedelta(minutes=30)

# ---- report -------------------------------------------------------------------------
print(f'tables {len(tables)}, columns {sum(len(t["columns"]) for t in tables.values())}, '
      f'measures {len(measures)}, relationships {len(rels)} ({sum(not r["active"] for r in rels)} inactive), '
      f'expressions {len(exprs)}')
print('SharePoint lists read:', ', '.join(f'{k} x{v}' if v > 1 else k for k, v in sorted(listed_counts.items())))
if errors:
    print(f'{len(errors)} error(s):'); [print('  -', e) for e in errors]; sys.exit(1)
print('OK: indentation, blocks, refs, names, DAX refs, relationship columns/types/paths, M columns vs lists.v2.json, DST rule 2025-2029')
