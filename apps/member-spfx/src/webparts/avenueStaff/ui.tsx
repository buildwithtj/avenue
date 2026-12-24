// The few parts every staff screen is made of: a Page, a full-width table (Split), and a panel that slides in from the right with the open record (Drawer).
// On a phone the panel is the whole screen.
import * as React from 'react';
import { createPortal } from 'react-dom';
import styles from './Staff.module.scss';
import { go, href, useStaff } from './context';
import type { Tone } from '../../staff/rules';

const P: Record<string, string> = {
  dash: 'M4 11l8-7 8 7v9h-5v-6H9v6H4z', res: 'M5 10h14v9H5zM3 10h18M9 10V7a3 3 0 0 1 6 0v3', cal: 'M4 6h16v14H4zM4 10h16M8 3v4M16 3v4', chk: 'M6 5h12v16H6zM9 3h6v4H9zM9 14l2 2 4-4',
  mem: 'M9 11a3.5 3.5 0 1 0 0-7 3.5 3.5 0 0 0 0 7zM3 20c0-4 3-6 6-6s6 2 6 6M16 5a3 3 0 0 1 0 6M18 14c2 1 3 3 3 6', add: 'M9 11a3.5 3.5 0 1 0 0-7 3.5 3.5 0 0 0 0 7zM3 20c0-4 3-6 6-6s6 2 6 6M19 8v6M16 11h6',
  doc: 'M6 3h8l4 4v14H6zM14 3v4h4M9 12h6M9 16h6', pay: 'M3 6h18v12H3zM3 10h18', bell: 'M6 16V11a6 6 0 0 1 12 0v5l1.5 2h-15zM10 20.5h4', msg: 'M4 5h16v12H9l-5 4z', evt: 'M5 21V4h13l-3 4.5 3 4.5H5', sto: 'M4 4h16v5H4zM5 9v11h14V9M10 13h4',
  temp: 'M10 13V5a2 2 0 0 1 4 0v8a4 4 0 1 1-4 0zM12 9v7', set: 'M4 7h10M18 7h2M4 17h2M10 17h10M16 5v4M8 15v4', warn: 'M12 4l9 16H3zM12 10v4M12 17v.5', more: 'M5 12h.01M12 12h.01M19 12h.01', l: 'M14 6l-6 6 6 6', r: 'M10 6l6 6-6 6',
  oven: 'M5 4h14v16H5zM5 9h14M8 6.5h.01M11 6.5h.01M8.5 12h7v5h-7z', tbl: 'M3 9h18M6 9v10M18 9v10M3 9l2-3h14l2 3', key: 'M8 15a4 4 0 1 0 0-8 4 4 0 0 0 0 8zM12 11h9v4M17 11v3', clock: 'M12 20a8 8 0 1 0 0-16 8 8 0 0 0 0 16zM12 8v4l3 2', mail: 'M4 6h16v12H4zM4 7l8 6 8-6',
  ok: 'M5 12.5l4.5 4.5L19 7.5', find: 'M11 18a7 7 0 1 0 0-14 7 7 0 0 0 0 14zM16 16l4.5 4.5', plus: 'M12 5v14M5 12h14', x: 'M6 6l12 12M18 6L6 18', up: 'M6 14l6-6 6 6', down: 'M6 10l6 6 6-6', again: 'M19 12a7 7 0 1 1-2-5M19 4v4h-4', file: 'M10 14l8-8M12 5h7v7M17 14v5H5V7h5'
};
export const Icon = ({ n }: { n: string }): JSX.Element => <svg className={styles.i} viewBox="0 0 24 24" aria-hidden="true"><path d={P[n]} /></svg>;
export const cx = (...c: (string | false | undefined)[]): string => c.filter(x => x).join(' ');

/** A link inside the portal. SharePoint's own page router must leave it alone. */
export const Go = ({ to, className, children, ...rest }: { to: (string | number)[]; className?: string; children: React.ReactNode } & React.AriaAttributes): JSX.Element =>
  <a href={href(...to)} data-interception="off" className={className} {...rest}>{children}</a>;

interface IBtn { children: React.ReactNode; onClick?(): void; kind?: 'ink' | 'line' | 'bad' | 'text'; busy?: boolean; off?: boolean; why?: string; submit?: boolean; label?: string }
/** Every button. One that cannot be pressed says why. */
export const Btn = ({ children, onClick, kind, busy, off, why, submit, label }: IBtn): JSX.Element => (
  <button type={submit ? 'submit' : 'button'} className={cx(styles.btn, styles[kind || 'line'])} disabled={off || busy} title={off ? why : undefined} aria-label={label} aria-busy={busy || undefined} onClick={onClick}>
    {busy ? <span className={styles.wave} aria-label="Saving"><i /><i /><i /></span> : children}
  </button>
);
export const IconBtn = ({ n, label, onClick, off }: { n: string; label: string; onClick(): void; off?: boolean }): JSX.Element => <button type="button" className={styles.rb} aria-label={label} title={label} disabled={off} onClick={onClick}><Icon n={n} /></button>;
export const Word = ({ t, children }: { t?: Tone; children: React.ReactNode }): JSX.Element => <em className={cx(styles.tag, styles[`t${t || 'mute'}`])}>{children}</em>;

const TINTS: number = 6;
export function Avatar({ name }: { name: string }): JSX.Element {
  const w: string[] = name.replace(/[!-/:-@[-`{-~]/g, ' ').split(' ').filter(x => x);
  let h: number = 0; for (let i: number = 0; i < name.length; i++) { h = (h * 31 + name.charCodeAt(i)) % 9973; }
  return <span className={cx(styles.av, (styles as unknown as Record<string, string>)[`a${h % TINTS}`])} aria-hidden="true">{((w[0] || '?').charAt(0) + (w[1] || '').charAt(0)).toUpperCase()}</span>;
}

// ---- motion ----
/** A marker that travels to the chosen item (menu, tabs, switches, figures). The chosen child carries data-on. */
export function useThumb<T extends HTMLElement>(): React.MutableRefObject<T | null> {
  const box: React.MutableRefObject<T | null> = React.useRef<T | null>(null); const was: React.MutableRefObject<HTMLElement | null> = React.useRef<HTMLElement | null>(null);
  const place = (): void => {
    const el: T | null = box.current; if (!el) { return; } const on: HTMLElement | null = el.querySelector('[data-on=true]');
    ([['--x', on ? on.offsetLeft : 0], ['--y', on ? on.offsetTop : 0], ['--w', on ? on.offsetWidth : 0], ['--h', on ? on.offsetHeight : 0]] as [string, number][]).forEach(([k, v]) => el.style.setProperty(k, `${v}px`));
    if (on && on !== was.current && el.scrollWidth > el.clientWidth) { el.scrollLeft = on.offsetLeft - 48; }
    was.current = on;
  };
  React.useLayoutEffect(place);
  React.useEffect(() => { const t: number = window.setTimeout(() => { place(); if (box.current) { box.current.dataset.ready = '1'; } }, 60); window.addEventListener('resize', place); return () => { window.clearTimeout(t); window.removeEventListener('resize', place); }; }, []);
  return box;
}
const still = (): boolean => !('IntersectionObserver' in window) || (!!window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches);
/** A figure that counts up once, when it first appears. */
export function Count({ n }: { n: number }): JSX.Element {
  const [v, set] = React.useState<number>(() => (still() ? n : 0)); const from: React.MutableRefObject<number> = React.useRef<number>(v);
  React.useEffect(() => {
    if (still() || from.current === n) { set(n); return undefined; }
    const a: number = from.current; const t0: number = Date.now(); let id: number = 0;
    const step = (): void => { const p: number = Math.min(1, (Date.now() - t0) / 480); const x: number = Math.round(a + (n - a) * (1 - Math.pow(1 - p, 3))); from.current = x; set(x); if (p < 1) { id = window.setTimeout(step, 16); } };
    step(); return () => window.clearTimeout(id);
  }, [n]);
  return <span aria-label={String(n)}>{v}</span>;
}

// ---- fields ----
let nextId: number = 0;
const useId = (): string => React.useState<string>(() => `st-${++nextId}`)[0];
interface IField { label: string; hint?: string; error?: string; wide?: boolean }
export function Field({ label, hint, error, wide, children }: IField & { children(id: string, by?: string): React.ReactNode }): JSX.Element {
  const id: string = useId(); const msg: string | undefined = error || hint;
  return <div className={cx(styles.fd, wide && styles.wide)}><label htmlFor={id}>{label}</label>{children(id, msg ? `${id}h` : undefined)}{msg && <small id={`${id}h`} className={error ? styles.bad : undefined}>{msg}</small>}</div>;
}
interface IText extends IField { value: string; onChange(v: string): void; type?: 'text' | 'email' | 'tel' | 'date' | 'datetime-local' | 'time' | 'number'; max?: number; min?: string; off?: boolean; ph?: string; area?: number }
export const Text = ({ value, onChange, type, max, min, off, ph, area, ...f }: IText): JSX.Element => (
  <Field {...f} wide={f.wide || !!area}>{(id, by) => (area
    ? <textarea id={id} aria-describedby={by} rows={area} value={value} maxLength={max} disabled={off} placeholder={ph} onChange={e => onChange(e.target.value)} />
    : <input id={id} aria-describedby={by} type={type === 'number' ? 'text' : type || 'text'} inputMode={type === 'number' ? 'decimal' : undefined} value={value} maxLength={max} min={min} disabled={off} placeholder={ph} autoComplete="off" onChange={e => onChange(e.target.value)} />)}
  </Field>
);
export type Opt = string | [value: string, label: string];
const val = (o: Opt): string => (typeof o === 'string' ? o : o[0]); const lab = (o: Opt): string => (typeof o === 'string' ? o : o[1]);
/** A drop-down. A stored value that is not in the list is kept and shown. */
export const Select = ({ value, onChange, options, off, empty, ...f }: IField & { value: string; onChange(v: string): void; options: Opt[]; off?: boolean; empty?: string }): JSX.Element => (
  <Field {...f}>{(id, by) => <select id={id} aria-describedby={by} value={value} disabled={off} onChange={e => onChange(e.target.value)}>
    {(empty !== undefined || !value) && <option value="">{empty || 'Choose'}</option>}
    {value && !options.some(o => val(o) === value) && <option value={value}>{value}</option>}
    {options.map(o => <option key={val(o)} value={val(o)}>{lab(o)}</option>)}
  </select>}</Field>
);
export const Switch = ({ label, hint, value, onChange, off, name }: { name?: string; label: string; hint?: string; value: boolean; onChange(v: boolean): void; off?: boolean }): JSX.Element => (
  <label className={styles.sw}><span><b>{label}</b>{hint && <small>{hint}</small>}</span><input type="checkbox" role="switch" aria-label={name} aria-checked={value} checked={value} disabled={off} onChange={e => onChange(e.target.checked)} /><i /></label>
);
export const Ticks = ({ label, options, value, onChange }: { label: string; options: [string, string, string?][]; value: string[]; onChange(v: string[]): void }): JSX.Element => (
  <fieldset className={cx(styles.fd, styles.wide)}><legend>{label}</legend><div className={styles.ticks}>{options.map(([id, name, note]) => {
    const on: boolean = value.indexOf(id) >= 0;
    return <label key={id} className={cx(on && styles.on)}><input type="checkbox" checked={on} onChange={() => onChange(on ? value.filter(x => x !== id) : value.concat(id))} /><span>{name}{note && <small className={styles.bad}>{note}</small>}</span></label>;
  })}</div></fieldset>
);
export type Pick = [value: string, label: string, n?: number];
/** A row of choices with a marker that travels; `n` is how many each one holds. */
export function Seg({ label, options, value, onChange }: { label: string; options: (string | Pick)[]; value: string; onChange(v: string): void }): JSX.Element {
  const box = useThumb<HTMLDivElement>();
  return <div className={styles.seg} role="radiogroup" aria-label={label} ref={box}><i className={styles.thumb} aria-hidden="true" />{options.map(o => { const v: string = typeof o === 'string' ? o : o[0]; const n: number | undefined = typeof o === 'string' ? undefined : o[2];
    return <button key={v} type="button" role="radio" aria-checked={v === value} data-on={v === value} onClick={() => onChange(v)}>{typeof o === 'string' ? o : o[1]}{n !== undefined && <small aria-hidden="true">{n}</small>}</button>; })}</div>;
}
export function useForm<T extends object>(init: T): [T, <K extends keyof T>(k: K) => (v: T[K]) => void, (v: T) => void] {
  const [f, set] = React.useState<T>(init);
  return [f, k => v => set(x => ({ ...x, [k]: v })), set];
}

// ---- layout ----
export interface ITab { id: string; label: string; n?: number }
interface IPage { /** A link back, above the title. */ back?: React.ReactNode; title: string; sub?: React.ReactNode; actions?: React.ReactNode; tabs?: ITab[]; tab?: string; base?: string; children: React.ReactNode }
export function Tabs({ tabs, tab, base, label }: { tabs: ITab[]; tab?: string; base: (string | number)[]; label: string }): JSX.Element {
  const box = useThumb<HTMLElement>();
  return <nav className={styles.tabs} aria-label={label} ref={box}><i className={styles.thumb} aria-hidden="true" />{tabs.map(t => <a key={t.id} href={href(...base, t.id)} data-interception="off" data-on={t.id === tab} aria-current={t.id === tab ? 'page' : undefined}>{t.label}{!!t.n && <b>{t.n}</b>}</a>)}</nav>;
}
export function Page({ title, sub, actions, tabs, tab, base, back, children }: IPage): JSX.Element {
  return (
    <div className={styles.page}>
      {back}<header className={styles.top}><div><h1>{title}</h1>{sub && <p>{sub}</p>}</div>{actions && <div className={styles.acts}>{actions}</div>}</header>
      {tabs && <Tabs tabs={tabs} tab={tab} base={[base || '']} label={title} />}
      <div className={styles.body} key={tab || ''}>{children}</div>
    </div>
  );
}
export const Panel = ({ title, actions, children, className }: { title?: string; actions?: React.ReactNode; children: React.ReactNode; className?: string }): JSX.Element => (
  <section className={cx(styles.pn, className)}>{title && <div className={styles.hd}><h2>{title}</h2>{actions}</div>}{children}</section>
);
export const Empty = ({ children }: { children: React.ReactNode }): JSX.Element => <div className={styles.empty}><Icon n="ok" /><p>{children}</p></div>;
interface IState { loading: boolean; error?: string; refresh(): Promise<void> }
/** Loading, failed or the content: every list on every screen goes through here. */
export function Ready({ of, children }: { of: IState | IState[]; children(): React.ReactNode }): JSX.Element {
  const all: IState[] = Array.isArray(of) ? of : [of];
  const bad: IState | undefined = all.filter(s => s.error)[0];
  if (bad) { return <div className={cx(styles.empty, styles.fail)} role="alert"><Icon n="warn" /><p>{bad.error}</p><Btn onClick={() => { all.forEach(s => { if (s.error) { s.refresh().catch(() => undefined); } }); }}>Try Again</Btn></div>; }
  if (all.some(s => s.loading)) { return <div className={styles.sk} aria-busy="true" aria-label="Loading"><i /><i /><i /><i /><i /></div>; }
  return <>{children()}</>;
}

/** The open record, sliding in from the right over the list. It stays on screen while it slides out. */
export function Drawer({ open, base, back, nav, id, wide, children }: { open: boolean; base: (string | number)[]; back: string; nav?: { prev?: string; next?: string }; id: string; wide?: boolean; children: React.ReactNode }): JSX.Element | null {
  const { layer, phone } = useStaff(); const [live, setLive] = React.useState<boolean>(open); const last: React.MutableRefObject<{ id: string; el: React.ReactNode }> = React.useRef<{ id: string; el: React.ReactNode }>({ id, el: children }); const box: React.MutableRefObject<HTMLElement | null> = React.useRef<HTMLElement | null>(null);
  if (open) { last.current = { id, el: children }; }
  React.useEffect(() => { if (open) { setLive(true); return undefined; } const t: number = window.setTimeout(() => setLive(false), 220); return () => window.clearTimeout(t); }, [open]);
  const shut = (): void => go(...base);
  React.useEffect(() => {
    if (!open) { return undefined; }
    if (box.current && !box.current.contains(document.activeElement)) { box.current.focus({ preventScroll: true }); }
    const f = (e: KeyboardEvent): void => { if (e.key === 'Escape' && !document.querySelector('[role=dialog]')) { shut(); } };
    document.addEventListener('keydown', f); return () => document.removeEventListener('keydown', f);
  }, [open, id, !!layer]);
  if (!layer || (!open && !live)) { return null; }
  return createPortal(<div className={cx(styles.over, !open && styles.out)}><div className={styles.shade} onClick={shut} />
    <aside className={cx(styles.drawer, wide && styles.wideD)} aria-label="Details" tabIndex={-1} ref={box}>
      <div className={styles.dbar}><button type="button" className={styles.close} onClick={shut} aria-label={phone ? `Back to ${back}` : 'Close'}><Icon n={phone ? 'l' : 'x'} />{phone && back}</button>
        {nav && <span className={styles.step}><IconBtn n="up" label="Previous" off={!nav.prev} onClick={() => go(...base, nav.prev || '')} /><IconBtn n="down" label="Next" off={!nav.next} onClick={() => go(...base, nav.next || '')} /></span>}</div>
      <div className={styles.rec} key={last.current.id}>{last.current.el}</div>
    </aside></div>, layer);
}

export interface IRowView { name?: string; title: React.ReactNode; sub?: React.ReactNode; side?: React.ReactNode }
/** A column of a table: its heading, its width, its content. */
export interface ICol<T> { h: string; w?: string; end?: boolean; v(r: T): React.ReactNode }
/** Who a row is about: initials, the name, one muted line. */
export const Who = ({ name, sub }: { name: string; sub?: React.ReactNode }): JSX.Element => <span className={styles.who}><Avatar name={name} /><span className={styles.tx}><b>{name}</b>{sub && <span>{sub}</span>}</span></span>;
/** Two lines in a cell: the fact, then what explains it. */
export const Two = ({ a, b }: { a: React.ReactNode; b?: React.ReactNode }): JSX.Element => <span className={styles.tx}><b>{a}</b>{b && <span>{b}</span>}</span>;
interface ISplit<T> {
  state: IState | IState[]; rows: T[]; id(r: T): string; base: string[]; open?: string; row(r: T): IRowView; cols?: ICol<T>[]; detail(r: T): React.ReactNode;
  empty: string; find?(r: T): string; findLabel?: string; tools?: React.ReactNode; create?: React.ReactNode; back: string; wide?: boolean;
  /** A row outside `rows` that a link may still open (for example one just decided). */
  all?: T[];
}
/** The columns that fit: the one before the last is dropped until they do; the first, the amount and the status stay, and the open record has the rest. */
const least = (w?: string): number => Number((/(\d+)px/.exec(w || '') || [])[1] || 120);
function useFit<T>(cols: ICol<T>[]): ICol<T>[] {
  const [win, setWin] = React.useState<number>(() => window.innerWidth);
  React.useEffect(() => { const f = (): void => setWin(window.innerWidth); window.addEventListener('resize', f); return () => window.removeEventListener('resize', f); }, []);
  const room: number = win - (win < 1100 ? 130 : 330); const out: ICol<T>[] = cols.slice();
  while (out.length > 2 && out.reduce((n, c) => n + least(c.w) + 20, 20) > room) { let i: number = out.length - 2; while (i > 1 && out[i].end) { i--; } out.splice(i, 1); }
  return out;
}
/** A full-width table. A row opens its record in the panel; the list stays where it was. */
export function Split<T>({ state, rows, id, base, open, row, cols, detail, empty, find, findLabel, tools, create, back, all, wide }: ISplit<T>): JSX.Element {
  const { phone } = useStaff();
  const step: number = phone ? 15 : 40;
  const [q, setQ] = React.useState<string>(''); const [n, setN] = React.useState<number>(step);
  const shown: T[] = q.trim() && find ? rows.filter(r => find(r).toLowerCase().indexOf(q.trim().toLowerCase()) >= 0) : rows;
  const states: IState[] = Array.isArray(state) ? state : [state]; const order: string[] = shown.map(id);
  const at: number = open ? order.indexOf(open) : -1; const busy: boolean = states.some(s => s.loading || !!s.error);
  const cur: T | undefined = at >= 0 ? shown[at] : open ? (all || rows).filter(r => id(r) === open)[0] : undefined;
  const adding: boolean = open === 'new' && !!create;
  // The open record left this list (decided, archived): the panel closes.
  const gone: boolean = !!open && !adding && !cur && !busy;
  React.useEffect(() => { if (gone) { go(...base); } }, [gone]);
  const table: boolean = !phone && !!cols; const heads: ICol<T>[] = useFit(cols || []);
  return <>
    <section className={styles.list} aria-label="List">
      <div className={styles.tools}>
        {tools}<span className={styles.gap} />
        {find && <label className={styles.find}><Icon n="find" /><input type="search" aria-label={findLabel || 'Search'} placeholder={findLabel || 'Search'} value={q} onChange={e => { setQ(e.target.value); setN(step); }} /></label>}
        <IconBtn n="again" label="Refresh" onClick={() => { states.forEach(s => { s.refresh().catch(() => undefined); }); }} />
      </div>
      <div className={cx(styles.table, table && styles.cols)} style={table ? { '--cols': `${heads.map(c => c.w || 'minmax(0, 1fr)').join(' ')} 20px` } as React.CSSProperties : undefined}>
        <Ready of={state}>{() => (shown.length ? <>{table && <div className={styles.th} aria-hidden="true">{heads.map(c => <span key={c.h} className={cx(c.end && styles.end)}>{c.h}</span>)}</div>}
          <ul>{shown.slice(0, n).map((r, i) => {
            const v: IRowView = row(r); const k: string = id(r);
            return <li key={k} style={{ '--i': Math.min(i, 12) } as React.CSSProperties}><Go to={[...base, k]} className={cx(styles.row, k === open && styles.on)} aria-current={k === open ? 'true' : undefined}>
              {table ? heads.map(c => <span key={c.h} className={cx(styles.td, c.end && styles.end)}>{c.v(r)}</span>)
                : <>{v.name !== undefined && <Avatar name={v.name} />}<span className={styles.tx}><b>{v.title}</b>{v.sub && <span>{v.sub}</span>}</span><span className={styles.sd}>{v.side}</span></>}<Icon n="r" />
            </Go></li>;
          })}</ul></> : <Empty>{q.trim() ? `Nothing matches “${q.trim()}”.` : empty}</Empty>)}</Ready>
      </div>
      {!busy && shown.length > n && <div className={styles.moreRow}><Btn onClick={() => setN(n + step)}>Show More ({shown.length - n})</Btn></div>}
    </section>
    <Drawer open={adding || !!cur || (!!open && busy)} id={adding ? 'new' : cur ? id(cur) : ''} base={base} back={back} wide={wide} nav={at >= 0 ? { prev: order[at - 1], next: order[at + 1] } : undefined}>{adding ? create : cur ? detail(cur) : <Ready of={state}>{() => null}</Ready>}</Drawer>
  </>;
}

type Fact = [string, React.ReactNode];
const has = ([, v]: [string, React.ReactNode, ...unknown[]]): boolean => v !== undefined && v !== null && v !== '' && v !== false;
export interface IDetail { name?: string; title: React.ReactNode; sub?: React.ReactNode; word?: React.ReactNode; acts?: React.ReactNode; children?: React.ReactNode; alert?: React.ReactNode; tone?: Tone; /** The two to four answers staff look for first, large. */ keys?: [string, React.ReactNode, React.ReactNode?][] }
/** An open record: who and its state, the answers in large type, what stands in the way, the rest, and its actions always in view. */
export const Detail = ({ name, title, sub, word, acts, children, alert, tone, keys }: IDetail): JSX.Element => { const ks = (keys || []).filter(has); return (<>
  <div className={styles.scroll}>
    <header className={styles.dh}>{name !== undefined && <Avatar name={name} />}<div><h2>{title}</h2>{sub && <p>{sub}</p>}</div>{word}</header>
    {!!ks.length && <dl className={styles.keys} data-n={ks.length}>{ks.map(([k, v, s]) => <div key={k}><dt>{k}</dt><dd>{v}{s && <small>{s}</small>}</dd></div>)}</dl>}
    {alert && <div className={cx(styles.al, styles[`al${tone || 'warn'}`])}><Icon n={tone === 'ok' ? 'ok' : tone === 'mute' ? 'doc' : 'warn'} /><div>{alert}</div></div>}
    <div className={styles.parts}>{children}</div>
  </div>
  {acts && <div className={styles.foot}>{acts}</div>}
</>); };
/** Supporting facts: the label on the left, the answer on the right, one line each. */
export const Facts = ({ of }: { of: Fact[] }): JSX.Element | null => { const xs = of.filter(has); return xs.length ? <dl className={styles.facts}>{xs.map(([k, v]) => <div key={k}><dt>{k}</dt><dd>{v}</dd></div>)}</dl> : null; };
export const Sec = ({ title, actions, children }: { title: string; actions?: React.ReactNode; children: React.ReactNode }): JSX.Element => <section className={styles.sec}><div className={styles.hd}><h3>{title}</h3>{actions}</div>{children}</section>;
/** What happened, in order: a step without a time has not happened and is left out. */
export const Trail = ({ of }: { of: [what: string, when: string, by?: React.ReactNode, tone?: Tone][] }): JSX.Element | null => { const xs = of.filter(x => !!x[1]); return xs.length ? <Sec title="History"><ol className={styles.trail}>{xs.map(([k, w, by, t]) => <li key={k} className={t && t !== 'mute' ? styles[`d${t}`] : undefined}><b>{k}</b><span>{w}</span>{by && <small>{by}</small>}</li>)}</ol></Sec> : null; };
/** Amounts that add up to a total. */
export const Bill = ({ of, total }: { of: [string, string][]; total?: [string, string] }): JSX.Element => <dl className={styles.bill}>{of.map(([k, v]) => <div key={k}><dt>{k}</dt><dd>{v}</dd></div>)}{total && <div className={styles.sum}><dt>{total[0]}</dt><dd>{total[1]}</dd></div>}</dl>;
/** Plain rows inside a record: text, a word, an action. */
export const Rows = ({ of, empty }: { of: { key: string | number; title: React.ReactNode; sub?: React.ReactNode; side?: React.ReactNode; acts?: React.ReactNode }[]; empty: string }): JSX.Element => {
  const { phone } = useStaff(); const step: number = phone ? 8 : 20; const [n, setN] = React.useState<number>(step);
  return of.length ? <><ul className={styles.rows}>{of.slice(0, n).map(r => <li key={r.key}><span className={styles.tx}><b>{r.title}</b>{r.sub && <span>{r.sub}</span>}</span>{r.side}{r.acts && <span className={styles.acts}>{r.acts}</span>}</li>)}</ul>
    {of.length > n && <Btn kind="text" onClick={() => setN(n + step)}>Show More ({of.length - n})</Btn>}</> : <Empty>{empty}</Empty>;
};
export const Form = ({ children, onSubmit }: { children: React.ReactNode; onSubmit?(): void }): JSX.Element => <form className={styles.form} noValidate onSubmit={e => { e.preventDefault(); if (onSubmit) { onSubmit(); } }}>{children}</form>;
