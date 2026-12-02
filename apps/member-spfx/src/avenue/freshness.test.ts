import { bundleIn, checkFreshness, GUARD_MS, shouldReload } from './freshness';

const OLD = 'avenue-portal-web-part_6aff8c92864b3a69a9bf.js';
const NEW = 'avenue-portal-web-part_403f8c799a0131036e55.js';
const T = 1_800_000_000_000;
const mem = (): { getItem: (k: string) => string | null; setItem: (k: string, v: string) => void; v: Record<string, string> } => {
  const v: Record<string, string> = {};
  return { v, getItem: k => v[k] ?? null, setItem: (k, x) => { v[k] = x; } };
};

describe('freshness', () => {
  it('finds the bundle name in an escaped registry answer', () => {
    expect(bundleIn(`{\\"path\\":\\"${NEW}\\"}`)).toBe(NEW);
    expect(bundleIn('nothing')).toBeUndefined();
  });
  it('reloads only for a different, known bundle, at most once a minute for the same bundle', () => {
    expect(shouldReload(OLD, NEW, null, T)).toBe(true);
    expect(shouldReload(NEW, NEW, null, T)).toBe(false);
    expect(shouldReload(OLD, NEW, `${NEW}|${T}`, T + 5000)).toBe(false);   // just reloaded for NEW: no loop
    expect(shouldReload(OLD, NEW, `${NEW}|${T}`, T + GUARD_MS + 1)).toBe(true);   // a later visit may heal again
    expect(shouldReload(OLD, NEW, `${OLD}|${T}`, T + 1)).toBe(true);   // guard for another bundle does not block
    expect(shouldReload(undefined, NEW, null, T)).toBe(false);   // debug / unknown running bundle
    expect(shouldReload(OLD, undefined, null, T)).toBe(false);   // registry answer unreadable
  });
  it('clears the worker and reloads once; a still-stale reload does not reload again', async () => {
    const s = mem(); let reloads = 0; let clears = 0; let now = T;
    const deps = { running: OLD, fetchLatest: async () => NEW, storage: s, clearWorker: async () => { clears++; }, reload: () => { reloads++; }, now: () => now };
    expect(await checkFreshness(deps)).toBe(true);
    now += 3000;
    expect(await checkFreshness(deps)).toBe(false);
    expect([reloads, clears, s.v['avenue.freshReloadFor']]).toEqual([1, 1, `${NEW}|${T}`]);
  });
  it('does nothing on a failed check or without storage', async () => {
    let reloads = 0;
    expect(await checkFreshness({ running: OLD, fetchLatest: async () => { throw new Error('403'); }, storage: mem(), clearWorker: async () => undefined, reload: () => { reloads++; } })).toBe(false);
    expect(await checkFreshness({ running: OLD, fetchLatest: async () => NEW, storage: undefined, clearWorker: async () => undefined, reload: () => { reloads++; } })).toBe(false);
    expect(reloads).toBe(0);
  });
});
