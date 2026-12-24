// Every date, time and amount the staff portal shows. Times are Eastern (the facility's zone) on every device, stored as UTC.
import { RANGE_DASH, addDays, localDay, localTime, timeRange, zoneLabel, zonedToUtc } from '../avenue/calendar';

export const TZ: string = 'America/New_York';
export { RANGE_DASH, addDays };
export const dayOf = (iso: string | Date): string => localDay(iso, TZ);
export const today = (): string => dayOf(new Date());
export const time = (iso: string | null | undefined): string => (iso ? localTime(iso, TZ) : '');
export const range = (a: string | null | undefined, b: string | null | undefined): string => (a && b ? timeRange(a, b, TZ) : 'Time unavailable');
export const zone = (iso?: string): string => zoneLabel(iso || new Date().toISOString(), TZ);
/** "2026-12-24" + "09:00" (Eastern) to the UTC instant that is stored. */
export const toUtc = (ymd: string, hm: string): string => zonedToUtc(ymd, hm, TZ);
/** A date that cannot be read is shown as it is stored: one bad row must not take a page down. */
const ymdFmt = (ymd: string, o: Intl.DateTimeFormatOptions): string => { const d: Date = new Date(`${ymd}T12:00:00Z`); return isNaN(d.getTime()) ? ymd : new Intl.DateTimeFormat('en-US', { timeZone: 'UTC', ...o }).format(d); };
/** "Today", "Tomorrow" or "Sun, Dec 27". */
export function dayLabel(ymd: string): string {
  const t: string = today();
  return ymd === t ? 'Today' : ymd === addDays(t, 1) ? 'Tomorrow' : ymd === addDays(t, -1) ? 'Yesterday' : ymdFmt(ymd, { weekday: 'short', month: 'short', day: 'numeric' });
}
export const dayLong = (ymd: string): string => ymdFmt(ymd, { weekday: 'long', month: 'long', day: 'numeric' });
export const monthLong = (ymd: string): string => ymdFmt(ymd, { month: 'long', year: 'numeric' });
/** Record dates: "Dec 8, 2026". A date-only column is read as its calendar day. */
export const date = (v: string | null | undefined): string => (v ? ymdFmt(/T00:00:00Z?$/.test(v) || v.length === 10 ? v.slice(0, 10) : dayOf(v), { month: 'short', day: 'numeric', year: 'numeric' }) : '');
/** A document sent without an expiry date is stored as expiring in 2099: that is no expiry. */
export const expiry = (v: string | null | undefined): string => (v && v.slice(0, 4) < '2099' ? date(v) : '');
export const dateTime = (iso: string | null | undefined): string => (iso ? `${date(dayOf(iso))}, ${time(iso)}` : '');
export const when = (iso: string | null | undefined): string => (iso ? `${dayLabel(dayOf(iso))}, ${time(iso)}` : '');
export const money = (cents: number | null | undefined): string => `$${((cents || 0) / 100).toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
export const hours = (n: number | null | undefined): string => `${Math.round((n || 0) * 100) / 100} h`;
export const plural = (n: number, one: string, many?: string): string => `${n} ${n === 1 ? one : many || `${one}s`}`;
