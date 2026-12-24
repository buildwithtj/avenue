import * as React from 'react';
import type { ILists, ListName, IAvenueFacilities, IAvenueMembers, IAvenueEquipment } from '../../staff/schema.generated';
import type { StaffStore } from '../../staff/store';
import type { Capability } from '../../staff/types';
import type { Tone } from '../../staff/rules';

export interface IStaff {
  store: StaffStore;
  me: { name: string; email: string };
  /** The owner accounts (Flavors). */
  owner: boolean;
  /** Shows or hides a button. Not security: SharePoint permissions decide. */
  can(cap: Capability): boolean;
  toast(text: string, tone?: Tone): void;
  phone: boolean;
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
  return { rows: e.rows || [], loading: !e.rows && !e.error, error: e.error, refresh: () => store.refresh(list, filter) };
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
/** Equipment names for a reservation: "Gas Stove #1, Gas Stove #2", or the space when it holds no equipment. */
export function useEquipmentNames(): (b: { EquipmentIds?: string | null; Space?: string | null; PeopleCount?: number | null }) => string {
  const { rows } = useList('AvenueEquipment');
  return React.useMemo(() => {
    const m: Record<string, string> = {};
    rows.forEach((r: IAvenueEquipment) => { if (r.EquipmentId) { m[r.EquipmentId] = r.Title || r.EquipmentId; } });
    return b => {
      const names: string[] = (b.EquipmentIds || '').split(';').map(x => x.trim()).filter(x => x).map(x => m[x] || x);
      return names.length ? names.join(', ') : b.Space === 'Dining' ? `Dining Room${b.PeopleCount ? `, ${b.PeopleCount} people` : ''}` : b.Space === 'Whole facility' ? 'Entire facility' : b.Space || '';
    };
  }, [rows]);
}

/** Runs a write once: busy while it runs, a message when it ends. Every button that saves uses this. */
export function useAction(): { busy: string; run(key: string, work: () => Promise<unknown>, done?: string): Promise<boolean> } {
  const { toast } = useStaff();
  const [busy, setBusy] = React.useState<string>('');
  const lock: React.MutableRefObject<boolean> = React.useRef<boolean>(false);
  const run = React.useCallback(async (key: string, work: () => Promise<unknown>, done?: string): Promise<boolean> => {
    if (lock.current) { return false; }
    lock.current = true; setBusy(key);
    try { await work(); if (done) { toast(done, 'ok'); } return true; }
    catch (x) { toast((x as Error).message || 'Could not save. Try again.', 'bad'); return false; }
    finally { lock.current = false; setBusy(''); }
  }, [toast]);
  return { busy, run };
}

// ---- routing: #/page/tab/record. The browser's Back button, a refresh and a shared link all land on the same place. ----
const read = (): string[] => window.location.hash.replace(/^#\/?/, '').split('/').filter(x => x).map(decodeURIComponent);
export const href = (...parts: (string | number)[]): string => `#/${parts.map(p => encodeURIComponent(String(p))).join('/')}`;
export const go = (...parts: (string | number)[]): void => { window.location.hash = href(...parts); };
export function useRoute(): string[] {
  const [r, set] = React.useState<string[]>(read);
  React.useEffect(() => { const f = (): void => set(read()); window.addEventListener('hashchange', f); return () => window.removeEventListener('hashchange', f); }, []);
  return r;
}
