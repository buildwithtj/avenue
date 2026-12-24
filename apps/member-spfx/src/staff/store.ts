// The staff portal's one door to SharePoint. Lists are read whole for the facility (newest first), cached, and shared by every
// screen; a write goes to SharePoint first and then updates the cache. SharePoint list permissions decide what an account can do:
// the capability switches only hide buttons (Q-15).
import { SCHEMA, type ILists, type ListName } from './schema.generated';
import type { IRow } from './types';

export interface ITransport {
  get(path: string): Promise<Record<string, unknown>>;
  post(path: string, body: unknown, headers?: Record<string, string>): Promise<Record<string, unknown>>;
}
export interface IFileRef { name: string; url: string }

const PAGE: number = 500;
/** ponytail: newest 5,000 rows per list; add date windows if a list outgrows it (logs are filtered by the caller already). */
const MAX_PAGES: number = 10;
export const STALE_MS: number = 60000;

interface IEntry { rows?: IRow[]; at: number; error?: string; cut?: boolean; loading?: Promise<void>; subs: (() => void)[]; list: ListName; filter?: string }

export class StaffStore {
  private _c: Record<string, IEntry> = {};
  /** Writes finished per list: a read that a write overtook is thrown away and done again, so it never puts old values back on the screen. */
  private _w: Record<string, number> = {};
  public constructor(private _t: ITransport, public readonly facilityId: string) {}

  private _path(list: ListName): string {
    if (!Object.prototype.hasOwnProperty.call(SCHEMA, list)) { throw new Error('Avenue: unknown list.'); }
    return `lists/getbytitle('${list}')`;
  }
  private _e(list: ListName, filter?: string): IEntry {
    const k: string = `${list}|${filter || ''}`;
    return this._c[k] || (this._c[k] = { at: 0, subs: [], list, filter });
  }
  private _emit(e: IEntry): void { e.subs.slice().forEach(f => f()); }

  public peek<K extends ListName>(list: K, filter?: string): { rows?: ILists[K][]; error?: string } { return this._e(list, filter) as unknown as { rows?: ILists[K][]; error?: string }; }

  public subscribe(list: ListName, filter: string | undefined, f: () => void): () => void {
    const e: IEntry = this._e(list, filter);
    e.subs.push(f);
    return () => { e.subs = e.subs.filter(x => x !== f); };
  }

  /** Reads the list again (or joins a read already running). Rows shown stay on screen while it runs. */
  public refresh(list: ListName, filter?: string): Promise<void> {
    const e: IEntry = this._e(list, filter);
    if (e.loading) { return e.loading; }
    // A team row belongs to the member who wrote it, and an override names who granted it, so the author is read too.
    const who: string = list === 'AvenueTeamMembers' || list === 'AvenueComplianceOverrides' ? '$select=*,Author/EMail&$expand=Author&' : '';
    // The narrow (indexed) filter goes first: SharePoint looks at the first condition when a list is long.
    const url = (f: string): string => `${this._path(list)}/items?${who}${f ? `$filter=${encodeURIComponent(f)}&` : ''}$orderby=ID desc&$top=${PAGE}`;
    const own: string = `FacilityId eq '${this.facilityId.replace(/'/g, "''")}'`;
    let cut: boolean = false;
    const page = (path: string, n: number, got: IRow[]): Promise<IRow[]> => this._t.get(path).then(r => {
      const rows: IRow[] = got.concat((r.value || []) as IRow[]);
      const next: string | undefined = (r['@odata.nextLink'] || r['odata.nextLink']) as string | undefined;
      if (next && n >= MAX_PAGES) { cut = true; }
      return next && n < MAX_PAGES ? page(next, n + 1, rows) : rows;
    });
    // Over 5,000 rows SharePoint can refuse the facility filter (a 500): read by ID alone and pick the facility's rows here.
    const all = (): Promise<IRow[]> => page(url(filter ? `(${filter}) and ${own}` : own), 1, []).catch((x: Error) => { if (filter || (x.message || '').indexOf('500') < 0) { throw x; } cut = false; return page(url(''), 1, []).then(rows => rows.filter(r => (r as { FacilityId?: string }).FacilityId === this.facilityId)); });
    const read = (again: number): Promise<IRow[]> => { const w: number = this._w[list] || 0; cut = false; return all().then(rows => ((this._w[list] || 0) !== w && again > 0 ? read(again - 1) : rows)); };
    e.loading = read(3).then(rows => { e.rows = rows; e.error = undefined; e.cut = cut; }, (x: Error) => { e.error = x.message || 'Could not load this list.'; })
      .then(() => { e.at = Date.now(); e.loading = undefined; this._emit(e); });
    return e.loading;
  }
  public ensure(list: ListName, filter?: string): void { if (Date.now() - this._e(list, filter).at > STALE_MS) { this.refresh(list, filter).catch(() => undefined); } }
  /** Fresh rows for a decision (approve, reserve): never decide on a cached copy. Throws when the read fails. */
  public fresh<K extends ListName>(list: K, filter?: string): Promise<ILists[K][]> {
    const e: IEntry = this._e(list, filter);
    return (e.loading || Promise.resolve()).then(() => this.refresh(list, filter)).then(() => { if (e.error) { throw new Error(e.error); } return e.rows as unknown as ILists[K][]; });
  }
  /** Everything on screen that is older than a minute (called by the app's timer while the tab is visible). */
  public refreshVisible(): void { Object.keys(this._c).forEach(k => { const e: IEntry = this._c[k]; if (e.subs.length) { this.ensure(e.list, e.filter); } }); }

  /** Lists on screen whose last read failed while older rows are still shown. */
  public stale(): boolean { return Object.keys(this._c).some(k => { const e: IEntry = this._c[k]; return !!e.subs.length && !!e.rows && !!e.error; }); }

  public refreshStale(): void { Object.keys(this._c).forEach(k => { const e: IEntry = this._c[k]; if (e.subs.length && e.error) { this.refresh(e.list, e.filter).catch(() => undefined); } }); }

  /** Lists on screen with more rows than are read: only the newest are shown. */
  public cut(): ListName[] { return Object.keys(this._c).map(k => this._c[k]).filter(e => e.cut && !!e.subs.length).map(e => e.list); }

  private _each(list: ListName, f: (rows: IRow[]) => IRow[]): void {
    this._w[list] = (this._w[list] || 0) + 1;
    Object.keys(this._c).forEach(k => { const e: IEntry = this._c[k]; if (e.list === list && e.rows) { e.rows = f(e.rows); this._emit(e); } });
  }

  public update<K extends ListName>(list: K, id: number, fields: Partial<ILists[K]>): Promise<void> {
    return this._t.post(`${this._path(list)}/items(${Math.trunc(id)})`, fields, { 'X-HTTP-Method': 'MERGE', 'IF-MATCH': '*' })
      .then(() => this._each(list, rows => rows.map(r => (r.Id === id ? { ...r, ...fields, Modified: new Date().toISOString() } : r))));
  }
  public add<K extends ListName>(list: K, item: Partial<ILists[K]>): Promise<number> {
    return this._t.post(`${this._path(list)}/items`, { FacilityId: this.facilityId, ...item }).then(r => {
      if (typeof r.Id !== 'number') { throw new Error('SharePoint did not return the new item.'); }
      this._each(list, rows => rows.some(x => x.Id === r.Id) ? rows : [{ FacilityId: this.facilityId, Created: new Date().toISOString(), ...item, Id: r.Id } as IRow].concat(rows));
      return r.Id as number;
    });
  }
  /** To the site recycle bin (never a permanent delete). */
  public recycle(list: ListName, id: number): Promise<void> {
    return this._t.post(`${this._path(list)}/items(${Math.trunc(id)})/recycle()`, undefined).then(() => this._each(list, rows => rows.filter(r => r.Id !== id)));
  }
  public attach(list: ListName, id: number, file: File): Promise<void> {
    return this._t.post(`${this._path(list)}/items(${Math.trunc(id)})/AttachmentFiles/add(FileName='${encodeURIComponent(file.name.replace(/'/g, "''"))}')`, file).then(() => undefined);
  }
  public attachments(list: ListName, id: number): Promise<IFileRef[]> {
    return this._t.get(`${this._path(list)}/items(${Math.trunc(id)})/AttachmentFiles`).then(r => ((r.value || []) as { FileName: string; ServerRelativeUrl: string }[]).map(f => ({ name: f.FileName, url: f.ServerRelativeUrl })));
  }
  /** The stored file behind a document-library row (AvenueDocumentFiles, AvenueSupportFiles). */
  public file(list: ListName, id: number): Promise<IFileRef | undefined> {
    return this._t.get(`${this._path(list)}/items(${Math.trunc(id)})/File?$select=Name,ServerRelativeUrl`).then(f => (f.ServerRelativeUrl ? { name: String(f.Name), url: String(f.ServerRelativeUrl) } : undefined));
  }
}
