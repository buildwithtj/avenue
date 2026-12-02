import { checkFreshness, GUARD_MS, newer, registryVersion, shouldReload } from './freshness';

const T = 1_800_000_000_000;
const answer = (version: string): string => JSON.stringify({ value: [{ Manifest: JSON.stringify({ id: 'x', version }) }] });
const mem = (): { getItem: (k: string) => string | null; setItem: (k: string, v: string) => void; v: Record<string, string> } => {
  const v: Record<string, string> = {};
  return { v, getItem: k => v[k] ?? null, setItem: (k, x) => { v[k] = x; } };
};

describe('freshness', () => {
  it('reads the version from the registry answer', () => {
    expect(registryVersion(answer('2.25.0'))).toBe('2.25.0');
    expect(registryVersion('{"value":[]}')).toBeUndefined();
    expect(registryVersion('<html>')).toBeUndefined();
  });
  it('compares dotted versions numerically', () => {
    expect(newer('2.25.0', '2.24.9')).toBe(true);
    expect(newer('2.10.0', '2.9.0')).toBe(true);
    expect(newer('2.24.0', '2.25.0')).toBe(false);
    expect(newer('1.17.18', '1.17.18')).toBe(false);
  });
  it('reloads only toward a newer version, at most once a minute for the same version', () => {
    expect(shouldReload('2.24.0', '2.25.0', null, T)).toBe(true);
    expect(shouldReload('2.25.0', '2.25.0', null, T)).toBe(false);
    expect(shouldReload('2.25.0', '2.24.0', null, T)).toBe(false);   // registry still lagging after a deploy: never downgrade
    expect(shouldReload('2.24.0', '2.25.0', `2.25.0|${T}`, T + 5000)).toBe(false);   // just reloaded: no loop
    expect(shouldReload('2.24.0', '2.25.0', `2.25.0|${T}`, T + GUARD_MS + 1)).toBe(true);   // a later visit may heal again
    expect(shouldReload(undefined, '2.25.0', null, T)).toBe(false);
    expect(shouldReload('2.24.0', undefined, null, T)).toBe(false);
  });
  it('clears the worker and reloads once; a still-stale reload does not reload again', async () => {
    const s = mem(); let reloads = 0; let clears = 0; let now = T;
    const deps = { running: '2.24.0', fetchLatest: async () => answer('2.25.0'), storage: s, clearWorker: async () => { clears++; }, reload: () => { reloads++; }, now: () => now };
    expect(await checkFreshness(deps)).toBe(true);
    now += 3000;
    expect(await checkFreshness(deps)).toBe(false);
    expect([reloads, clears, s.v['avenue.freshReloadFor']]).toEqual([1, 1, `2.25.0|${T}`]);
  });
  it('does nothing on a failed check or without storage', async () => {
    let reloads = 0;
    expect(await checkFreshness({ running: '2.24.0', fetchLatest: async () => { throw new Error('403'); }, storage: mem(), clearWorker: async () => undefined, reload: () => { reloads++; } })).toBe(false);
    expect(await checkFreshness({ running: '2.24.0', fetchLatest: async () => answer('2.25.0'), storage: undefined, clearWorker: async () => undefined, reload: () => { reloads++; } })).toBe(false);
    expect(reloads).toBe(0);
  });
});
