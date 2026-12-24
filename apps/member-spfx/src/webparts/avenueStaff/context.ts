import * as React from 'react';
import type { ILists, ListName, IAvenueFacilities, IAvenueMembers, IAvenueEquipment } from '../../staff/schema.generated';
import type { StaffStore } from '../../staff/store';
import type { Capability } from '../../staff/types';
import type { Tone } from '../../staff/rules';

/** The owner accounts, as in the Power Apps staff app. Shows buttons only; SharePoint permissions decide. */
export const OWNERS: string[] = ['hyattsville@flavorsculinaryhub.com', 'manage@appetitesbyrj.com'];
export interface IStaff {
  store: StaffStore;
  me: { name: string; email: string };
  /** The owner accounts (Flavors). */
  owner: boolean;
  /** Shows or hides a button. Not security: SharePoint permissions decide. */
  can(cap: Capability): boolean;
  toast(text: string, tone?: Tone): void;
  /** Asks before a decision, with an optional note. The note ('' when none was asked), or undefined when cancelled. */
  ask(q: IAsk): Promise<string | undefined>;
  phone: boolean;
  /** Where the panel with an open record is drawn: above the page, inside the app. */
  layer: HTMLElement | null;
}
export interface IAsk {
  title: string; text?: string; yes: string; bad?: boolean;
  /** Label of a note box; `required` keeps the button off until it is filled. */
  note?: string; required?: boolean; initial?: string; hint?: string;
  /** This exact text has to be typed first. */
  type?: string;
}
export const StaffContext: React.Context<IStaff> = React.createContext<IStaff>(undefined as unknown as IStaff);
export const useStaff = (): IStaff => React.useContext(StaffContext);

export interface IListState<T> { rows: T[]; loading: boolean; error?: string; refresh(): Promise<void> }
/** A list, live: cached, shared between screens, read again every minute while it is on screen. `filter` is extra OData. */
export function useList<K extends ListName>(list: K, filter?: string): IListState<ILists[K]> {
  const { store } = useStaff();
  const [, tick] = React.useState<number>(0);
  React.useEffect(() => { const off: () => void = store.subscribe(list, filter, () => tick(n => n + 1)); store.ensure(list, filter); return off; }, [store, list, filter]);
  const e: { rows?: ILists[K][]; error?: string } = store.peek(list, filter);
  // Rows already on screen stay when a background read fails: a half-typed form must not be replaced by an error (the shell says it is not up to date).
  return { rows: e.rows || [], loading: !e.rows && !e.error, error: e.rows ? undefined : e.error, refresh: () => store.refresh(list, filter) };
}

/** The answer a flow writes back on something staff sent, read again every few seconds until it comes. `quiet`: no answer after three minutes. */
export function useOutcome(list: 'AvenueBookingRequests' | 'AvenueDocumentSubmissions', key: 'RequestId' | 'SubmissionId', id: string): { text: string; waiting: boolean; quiet: boolean } {
  const st = useList(list); const row = id ? (st.rows as unknown as Record<string, unknown>[]).filter(r => r[key] === id)[0] : undefined; const text: string = (row && row.Outcome as string) || '';
  const waiting: boolean = !!id && !text; const [quiet, setQuiet] = React.useState<boolean>(false);
  React.useEffect(() => {
    if (!waiting) { return undefined; }
    const t: number = window.setInterval(() => { st.refresh().catch(() => undefined); }, 5000); const q: number = window.setTimeout(() => setQuiet(true), 180000);
    return () => { window.clearInterval(t); window.clearTimeout(q); setQuiet(false); };
  }, [waiting, id]);
  return { text, waiting, quiet };
}

/** The clock, once a minute (or as asked). */
export function useNow(everyMs: number = 60000): number {
  const [now, set] = React.useState<number>(Date.now());
  React.useEffect(() => { const t: number = window.setInterval(() => set(Date.now()), everyMs); return () => window.clearInterval(t); }, [everyMs]);
  return now;
}

export const useFacility = (): IAvenueFacilities | undefined => useList('AvenueFacilities').rows[0];
/** The business name for a member id (sign-in e-mail), never the bare id when a name is known. */
export function useMemberName(): (id: string | null | undefined) => string {
  const { rows } = useList('AvenueMembers');
  return React.useMemo(() => {
    const m: Record<string, string> = {};
    rows.forEach((r: IAvenueMembers) => { if (r.MemberId) { m[r.MemberId.toLowerCase()] = r.BusinessName || r.MemberId; } });
    return (id: string | null | undefined): string => (id ? m[id.toLowerCase()] || id : 'Unknown member');
  }, [rows]);
}
/** What a reservation holds: "Gas Stove #1, Gas Stove #2", with the space and the people first when it is not the kitchen. */
export function useEquipmentNames(): (b: { EquipmentIds?: string | null; Space?: string | null; PeopleCount?: number | null }) => string {
  const { rows } = useList('AvenueEquipment');
  return React.useMemo(() => {
    const m: Record<string, string> = {};
    rows.forEach((r: IAvenueEquipment) => { if (r.EquipmentId) { m[r.EquipmentId] = r.Title || r.EquipmentId; } });
    return b => {
      const names: string[] = (b.EquipmentIds || '').split(';').map(x => x.trim()).filter(x => x).map(x => m[x] || x);
      const space: string = b.Space === 'Dining' ? 'Dining Room' : b.Space === 'Whole facility' ? 'Entire facility' : '';
      return [space, space && b.PeopleCount ? `${b.PeopleCount} people` : ''].concat(names).filter(x => x).join(', ') || b.Space || '';
    };
  }, [rows]);
}

/** Runs a write once: busy while it runs, a message when it ends. Every button that saves uses this. */
export function useAction(): { busy: string; run(key: string, work: () => Promise<unknown>, done?: string): Promise<boolean> } {
  const { toast } = useStaff();
  const [busy, setBusy] = React.useState<string>('');
  const lock: React.MutableRefObject<boolean> = React.useRef<boolean>(false);
  // The ref is only ever this button's own latch: set before the write, cleared after it.
  const latch = (on: boolean): void => { lock.current = on; };
  const run = React.useCallback(async (key: string, work: () => Promise<unknown>, done?: string): Promise<boolean> => {
    if (lock.current) { toast('Still saving. Try again in a moment.', 'warn'); return false; }
    latch(true); setBusy(key);
    try { await work(); if (done) { toast(done, 'ok'); } return true; }
    catch (x) { toast((x as Error).message || 'Could not save. Try again.', 'bad'); return false; }
    finally { latch(false); setBusy(''); }
  }, [toast]);
  return { busy, run };
}

// ---- routing: #/page/tab/record. The browser's Back button, a refresh and a shared link all land on the same place. ----
const plain = (s: string): string => { try { return decodeURIComponent(s); } catch { return s; } };
const read = (): string[] => window.location.hash.replace(/^#\/?/, '').split('/').filter(x => x).map(plain);
export const href = (...parts: (string | number)[]): string => `#/${parts.map(p => encodeURIComponent(String(p))).join('/')}`;
export const go = (...parts: (string | number)[]): void => { window.location.hash = href(...parts); };
export function useRoute(): string[] {
  const [r, set] = React.useState<string[]>(read);
  React.useEffect(() => { const f = (): void => set(read()); window.addEventListener('hashchange', f); return () => window.removeEventListener('hashchange', f); }, []);
  return r;
}
