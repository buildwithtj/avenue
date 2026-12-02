// After a deploy, SharePoint's own service worker (odspserviceworkerproxy.aspx, scope = the whole tenant origin) can keep serving
// the cached page, whose inline manifest names the OLD bundle. This build checks once per load: the component version it runs vs
// the version the site's component registry names now (asked with cache: 'no-store'). Only when the registry is NEWER (the registry
// itself lags a minute or two after a deploy, so "different" is not enough) it clears the stale worker and caches and reloads.
// Every release must raise the component version (package.json version for live; build-staging.mjs sets it for staging). The guard (bundle + time) allows at most one such reload per minute per tab, so a still-stale answer
// cannot loop, while a later visit in the same tab can still heal (seen 2 Dec: SharePoint's worker re-registers and serves the
// stale page again for a while after a deploy).

const GUARD_KEY: string = 'avenue.freshReloadFor';

/** The component version in a GetClientSideComponentsById answer ({ value: [{ Manifest: "<json>" }] }), or undefined. */
export function registryVersion(text: string | undefined): string | undefined {
  try {
    const v: unknown = JSON.parse(JSON.parse(text || '').value[0].Manifest).version;
    return typeof v === 'string' && /^\d+(\.\d+)*$/.test(v) ? v : undefined;
  } catch { return undefined; }
}

/** a > b for dotted numeric versions (2.25.0 > 2.24.9; missing parts count as 0). */
export function newer(a: string, b: string): boolean {
  const x: number[] = a.split('.').map(Number); const y: number[] = b.split('.').map(Number);
  for (let i: number = 0; i < Math.max(x.length, y.length); i++) {
    const d: number = (x[i] || 0) - (y[i] || 0);
    if (d !== 0) { return d > 0; }
  }
  return false;
}

export const GUARD_MS: number = 60000;

/** Reload only when both versions are known, the registry's is newer, and this tab did not reload for it in the last minute.
 * `guard` is the stored "<version>|<epoch ms>" of the last reload. */
export function shouldReload(running: string | undefined, latest: string | undefined, guard: string | null | undefined, now: number): boolean {
  if (!running || !latest || !newer(latest, running)) { return false; }
  const [target, at] = (guard || '').split('|');
  return !(target === latest && now - Number(at) < GUARD_MS);
}

export interface IFreshnessDeps {
  /** The running component version (this.manifest.version). */
  running: string | undefined;
  /** Returns the registry's answer text for this web part (throws or returns '' on failure). */
  fetchLatest: () => Promise<string>;
  storage: Pick<Storage, 'getItem' | 'setItem'> | undefined;
  /** Unregisters service workers and deletes caches; must not throw. */
  clearWorker: () => Promise<void>;
  reload: () => void;
  now?: () => number;
}

/** Returns true when it started a reload. Any failure = do nothing (the page keeps working on the build it has). */
export async function checkFreshness(d: IFreshnessDeps): Promise<boolean> {
  try {
    const latest: string | undefined = registryVersion(await d.fetchLatest());
    const now: number = (d.now || Date.now)();
    let guard: string | null = null;
    try { guard = d.storage ? d.storage.getItem(GUARD_KEY) : null; } catch { /* storage blocked */ }
    if (!shouldReload(d.running, latest, guard, now)) { return false; }
    if (!d.storage) { return false; }   // without a guard a reload could repeat; stay on this build
    try { d.storage.setItem(GUARD_KEY, `${latest}|${now}`); } catch { return false; }
    await d.clearWorker();
    d.reload();
    return true;
  } catch { return false; }
}

/** Browser side: unregister this origin's service workers (SharePoint registers its worker again on the next load) and delete caches. */
export async function clearWorkerAndCaches(): Promise<void> {
  try {
    if (typeof navigator !== 'undefined' && navigator.serviceWorker) {
      const regs: readonly ServiceWorkerRegistration[] = await navigator.serviceWorker.getRegistrations();
      await Promise.all(regs.map(r => r.unregister().catch(() => false)));
    }
  } catch { /* not allowed here */ }
  try {
    if (typeof caches !== 'undefined') {
      const keys: string[] = await caches.keys();
      await Promise.all(keys.map(k => caches.delete(k).catch(() => false)));
    }
  } catch { /* not allowed here */ }
}
