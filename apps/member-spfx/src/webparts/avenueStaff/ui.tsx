// The few parts every staff screen is made of. A screen is a Page; most are a Split: a list on the left, the open record on the right.
// On a phone the list and the record are two screens, so nobody scrolls past one to reach the other.
import * as React from 'react';
import styles from './Staff.module.scss';
import { go, href, useRoute, useStaff } from './context';
import type { Tone } from '../../staff/rules';

const P: Record<string, string> = {
  dash: 'M4 11l8-7 8 7v9h-5v-6H9v6H4z', res: 'M5 10h14v9H5zM3 10h18M9 10V7a3 3 0 0 1 6 0v3', cal: 'M4 6h16v14H4zM4 10h16M8 3v4M16 3v4', chk: 'M6 5h12v16H6zM9 3h6v4H9zM9 14l2 2 4-4',
  mem: 'M9 11a3.5 3.5 0 1 0 0-7 3.5 3.5 0 0 0 0 7zM3 20c0-4 3-6 6-6s6 2 6 6M16 5a3 3 0 0 1 0 6M18 14c2 1 3 3 3 6', add: 'M9 11a3.5 3.5 0 1 0 0-7 3.5 3.5 0 0 0 0 7zM3 20c0-4 3-6 6-6s6 2 6 6M19 8v6M16 11h6',
  doc: 'M6 3h8l4 4v14H6zM14 3v4h4M9 12h6M9 16h6', pay: 'M3 6h18v12H3zM3 10h18', bell: 'M6 16V11a6 6 0 0 1 12 0v5l1.5 2h-15zM10 20.5h4', msg: 'M4 5h16v12H9l-5 4z', evt: 'M5 21V4h13l-3 4.5 3 4.5H5', sto: 'M4 4h16v5H4zM5 9v11h14V9M10 13h4',
  temp: 'M10 13V5a2 2 0 0 1 4 0v8a4 4 0 1 1-4 0zM12 9v7', set: 'M4 7h10M18 7h2M4 17h2M10 17h10M16 5v4M8 15v4', warn: 'M12 4l9 16H3zM12 10v4M12 17v.5', more: 'M5 12h.01M12 12h.01M19 12h.01', l: 'M14 6l-6 6 6 6', r: 'M10 6l6 6-6 6',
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
export const Word = ({ t, children }: { t?: Tone; children: React.ReactNode }): JSX.Element => <em className={styles[t || 'mute']}>{children}</em>;

const TINTS: number = 6;
export function Avatar({ name }: { name: string }): JSX.Element {
  const w: string[] = name.replace(/[!-/:-@[-`{-~]/g, ' ').split(' ').filter(x => x);
  let h: number = 0; for (let i: number = 0; i < name.length; i++) { h = (h * 31 + name.charCodeAt(i)) % 9973; }
  return <span className={cx(styles.av, (styles as unknown as Record<string, string>)[`a${h % TINTS}`])} aria-hidden="true">{((w[0] || '?').charAt(0) + (w[1] || '').charAt(0)).toUpperCase()}</span>;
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
export const Switch = ({ label, hint, value, onChange, off }: { label: string; hint?: string; value: boolean; onChange(v: boolean): void; off?: boolean }): JSX.Element => (
  <label className={styles.sw}><span><b>{label}</b>{hint && <small>{hint}</small>}</span><input type="checkbox" role="switch" aria-checked={value} checked={value} disabled={off} onChange={e => onChange(e.target.checked)} /><i /></label>
);
export const Ticks = ({ label, options, value, onChange }: { label: string; options: [string, string, string?][]; value: string[]; onChange(v: string[]): void }): JSX.Element => (
  <fieldset className={cx(styles.fd, styles.wide)}><legend>{label}</legend><div className={styles.ticks}>{options.map(([id, name, note]) => {
    const on: boolean = value.indexOf(id) >= 0;
    return <label key={id} className={cx(on && styles.on)}><input type="checkbox" checked={on} onChange={() => onChange(on ? value.filter(x => x !== id) : value.concat(id))} /><span>{name}{note && <small className={styles.bad}>{note}</small>}</span></label>;
  })}</div></fieldset>
);
export const Seg = ({ label, options, value, onChange }: { label: string; options: Opt[]; value: string; onChange(v: string): void }): JSX.Element => (
  <div className={styles.seg} role="radiogroup" aria-label={label}>{options.map(o => <button key={val(o)} type="button" role="radio" aria-checked={val(o) === value} onClick={() => onChange(val(o))}>{lab(o)}</button>)}</div>
);
export function useForm<T extends object>(init: T): [T, <K extends keyof T>(k: K) => (v: T[K]) => void, (v: T) => void] {
  const [f, set] = React.useState<T>(init);
  return [f, k => v => set(x => ({ ...x, [k]: v })), set];
}

// ---- layout ----
export interface ITab { id: string; label: string; n?: number }
interface IPage { title: string; sub?: string; actions?: React.ReactNode; tabs?: ITab[]; tab?: string; base?: string; children: React.ReactNode; flow?: boolean; /** How many route parts are still this page's own list: more than that is an open record, which on a phone has no page header. */ deep?: number }
/** `flow` pages scroll as one; the others fill the window and each panel scrolls on its own. */
export function Page({ title, sub, actions, tabs, tab, base, children, flow, deep }: IPage): JSX.Element {
  const { phone } = useStaff(); const route: string[] = useRoute();
  const inside: boolean = phone && route.length > (deep || (tabs ? 2 : 1));
  const bar: React.MutableRefObject<HTMLElement | null> = React.useRef<HTMLElement | null>(null);
  React.useEffect(() => { const on: Element | null | undefined = bar.current?.querySelector('[aria-current]'); if (on && bar.current) { bar.current.scrollLeft = (on as HTMLElement).offsetLeft - 60; } }, [tab, inside]);
  return (
    <div className={cx(styles.page, flow && styles.flow)}>
      {!inside && <header className={styles.top}><div><h1>{title}</h1>{sub && <p>{sub}</p>}</div>{actions && <div className={styles.acts}>{actions}</div>}</header>}
      {!inside && tabs && <nav className={styles.tabs} aria-label={title} ref={bar}>{tabs.map(t => <Go key={t.id} to={[base || '', t.id]} aria-current={t.id === tab ? 'page' : undefined}>{t.label}{!!t.n && <b>{t.n}</b>}</Go>)}</nav>}
      {children}
    </div>
  );
}
export const Panel = ({ title, actions, children, className }: { title?: string; actions?: React.ReactNode; children: React.ReactNode; className?: string }): JSX.Element => (
  <section className={cx(styles.pn, className)}>{title && <div className={styles.hd}><h2>{title}</h2>{actions}</div>}{children}</section>
);
export const Empty = ({ children }: { children: React.ReactNode }): JSX.Element => <p className={styles.empty}>{children}</p>;
interface IState { loading: boolean; error?: string; refresh(): Promise<void> }
/** Loading, failed or the content: every list on every screen goes through here. */
export function Ready({ of, children }: { of: IState | IState[]; children(): React.ReactNode }): JSX.Element {
  const all: IState[] = Array.isArray(of) ? of : [of];
  const bad: IState | undefined = all.filter(s => s.error)[0];
  if (bad) { return <div className={styles.empty} role="alert"><p>{bad.error}</p><Btn onClick={() => { all.forEach(s => { if (s.error) { s.refresh().catch(() => undefined); } }); }}>Try Again</Btn></div>; }
  if (all.some(s => s.loading)) { return <div className={styles.sk} aria-busy="true" aria-label="Loading"><i /><i /><i /><i /></div>; }
  return <>{children()}</>;
}

export interface IRowView { name?: string; title: React.ReactNode; sub?: React.ReactNode; side?: React.ReactNode }
interface ISplit<T> {
  state: IState | IState[]; rows: T[]; id(r: T): string; base: string[]; open?: string; row(r: T): IRowView; detail(r: T): React.ReactNode;
  empty: string; find?(r: T): string; findLabel?: string; tools?: React.ReactNode; create?: React.ReactNode; back: string;
  /** A row outside `rows` that a link may still open (for example one just decided). */
  all?: T[];
}
/** The list and the open record. Desktop: side by side, the first record open. Phone: one or the other. */
export function Split<T>({ state, rows, id, base, open, row, detail, empty, find, findLabel, tools, create, back, all }: ISplit<T>): JSX.Element {
  const { phone } = useStaff();
  const step: number = phone ? 15 : 40;
  const [q, setQ] = React.useState<string>(''); const [n, setN] = React.useState<number>(step);
  const last: React.MutableRefObject<number> = React.useRef<number>(0); const held: React.MutableRefObject<string> = React.useRef<string>('');
  const shown: T[] = q.trim() && find ? rows.filter(r => find(r).toLowerCase().indexOf(q.trim().toLowerCase()) >= 0) : rows;
  const states: IState[] = Array.isArray(state) ? state : [state]; const order: string[] = shown.map(id);
  // Nothing chosen yet: the record on screen stays the same one when a new row arrives above it.
  const at: number = open ? order.indexOf(open) : phone ? -1 : order.indexOf(held.current);
  if (at >= 0) { last.current = at; }
  const busy: boolean = states.some(s => s.loading || !!s.error);
  const linked: T | undefined = at < 0 && open ? (all || rows).filter(r => id(r) === open)[0] : undefined;
  const adding: boolean = open === 'new' && !!create;
  // The open record left this list (decided, archived): a phone goes back to the list, a desktop opens the next one.
  const gone: boolean = !!open && !adding && at < 0 && !linked && !busy;
  React.useEffect(() => { if (gone && phone) { go(...base); } }, [gone, phone]);
  const cur: T | undefined = adding ? undefined : at >= 0 ? shown[at] : linked || (phone ? undefined : shown[Math.min(last.current, shown.length - 1)]);
  const curId: string = cur ? id(cur) : ''; held.current = curId;
  const list: JSX.Element = (
    <section className={cx(styles.pn, styles.list)} aria-label="List">
      <div className={styles.tools}>
        {find && <label className={styles.find}><Icon n="find" /><input type="search" aria-label={findLabel || 'Search'} placeholder={findLabel || 'Search'} value={q} onChange={e => { setQ(e.target.value); setN(step); }} /></label>}
        {tools}<IconBtn n="again" label="Refresh" onClick={() => { states.forEach(s => { s.refresh().catch(() => undefined); }); }} />
      </div>
      <div className={styles.scroll}><Ready of={state}>{() => (shown.length ? <ul>{shown.slice(0, n).map(r => {
        const v: IRowView = row(r); const k: string = id(r);
        return <li key={k}><Go to={[...base, k]} className={cx(styles.row, k === curId && styles.on)} aria-current={k === curId ? 'true' : undefined}>
          {v.name !== undefined && <Avatar name={v.name} />}<span className={styles.tx}><b>{v.title}</b>{v.sub && <span>{v.sub}</span>}</span>{v.side && <span className={styles.sd}>{v.side}</span>}
        </Go></li>;
      })}</ul> : <Empty>{q.trim() ? `Nothing matches “${q.trim()}”.` : empty}</Empty>)}</Ready>
      {shown.length > n && <div className={styles.moreRow}><Btn onClick={() => setN(n + step)}>Show More ({shown.length - n})</Btn></div>}</div>
    </section>
  );
  const body: JSX.Element = <section className={cx(styles.pn, styles.detail)} key={adding ? 'new' : curId} aria-label="Details">{adding ? create : cur ? detail(cur) : <Empty>{busy ? 'Loading.' : 'Nothing to show here.'}</Empty>}</section>;
  if (phone) { return open ? <div className={styles.one}><Go to={base} className={styles.back}><Icon n="l" />{back}</Go><Ready of={state}>{() => body}</Ready></div> : list; }
  return <div className={styles.split}>{list}{body}</div>;
}

export interface IDetail { name?: string; title: React.ReactNode; sub?: React.ReactNode; word?: React.ReactNode; acts?: React.ReactNode; children?: React.ReactNode; alert?: React.ReactNode; tone?: Tone }
/** An open record: who and what at the top, the facts, and its actions always in view at the bottom. */
export const Detail = ({ name, title, sub, word, acts, children, alert, tone }: IDetail): JSX.Element => (<>
  <div className={styles.scroll}>
    <div className={styles.dh}>{name !== undefined && <Avatar name={name} />}<div><h2>{title}</h2>{sub && <p>{sub}</p>}</div>{word}</div>
    {alert && <div className={cx(styles.al, styles[`al${tone || 'warn'}`])}>{alert}</div>}
    {children}
  </div>
  {acts && <div className={styles.foot}>{acts}</div>}
</>);
export const Facts = ({ of }: { of: [string, React.ReactNode][] }): JSX.Element => (
  <dl className={styles.facts}>{of.filter(([, v]) => v !== undefined && v !== null && v !== '' && v !== false).map(([k, v]) => <div key={k}><dt>{k}</dt><dd>{v}</dd></div>)}</dl>
);
export const Sec = ({ title, actions, children }: { title: string; actions?: React.ReactNode; children: React.ReactNode }): JSX.Element => <section className={styles.sec}><div className={styles.hd}><h3>{title}</h3>{actions}</div>{children}</section>;
/** Plain rows inside a record: text, a word, an action. */
export const Rows = ({ of, empty }: { of: { key: string | number; title: React.ReactNode; sub?: React.ReactNode; side?: React.ReactNode; acts?: React.ReactNode }[]; empty: string }): JSX.Element => {
  const { phone } = useStaff(); const step: number = phone ? 8 : 20; const [n, setN] = React.useState<number>(step);
  return of.length ? <><ul className={styles.rows}>{of.slice(0, n).map(r => <li key={r.key}><span className={styles.tx}><b>{r.title}</b>{r.sub && <span>{r.sub}</span>}</span>{r.side}{r.acts && <span className={styles.acts}>{r.acts}</span>}</li>)}</ul>
    {of.length > n && <Btn kind="text" onClick={() => setN(n + step)}>Show More ({of.length - n})</Btn>}</> : <Empty>{empty}</Empty>;
};
export const Form = ({ children, onSubmit }: { children: React.ReactNode; onSubmit?(): void }): JSX.Element => <form className={styles.form} noValidate onSubmit={e => { e.preventDefault(); if (onSubmit) { onSubmit(); } }}>{children}</form>;
