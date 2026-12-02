// After a deploy, SharePoint's own service worker (odspserviceworkerproxy.aspx, scope = the whole tenant origin) can keep serving
// the cached page, whose inline manifest names the OLD bundle. This build checks once per load: the bundle file it runs vs the
// bundle the site's component registry names now (asked with cache: 'no-store'). If they differ, it clears the stale worker and
// caches and reloads. The guard (bundle + time) allows at most one such reload per minute per tab, so a still-stale answer
// cannot loop, while a later visit in the same tab can still heal (seen 2 Dec: SharePoint's worker re-registers and serves the
// stale page again for a while after a deploy).

const GUARD_KEY: string = 'avenue.freshReloadFor';
const BUNDLE: RegExp = /avenue-portal-web-part_[0-9a-f]{20}\.js/;

/** The bundle file name in a text (a manifest or the registry answer), or undefined. */
export const bundleIn = (text: string | undefined): string | undefined => (text ? (text.match(BUNDLE) || [])[0] : undefined);

export const GUARD_MS: number = 60000;

/** Reload only when both names are known, they differ, and this tab did not reload for that bundle in the last minute.
 * `guard` is the stored "<bundle>|<epoch ms>" of the last reload. */
export function shouldReload(running: string | undefined, latest: string | undefined, guard: string | null | undefined, now: number): boolean {
  if (!running || !latest || running === latest) { return false; }
  const [bundle, at] = (guard || '').split('|');
  return !(bundle === latest && now - Number(at) < GUARD_MS);
}

export interface IFreshnessDeps {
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
    const latest: string | undefined = bundleIn(await d.fetchLatest());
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
