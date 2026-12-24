/** One piece of work at a time per key: two events of one invoice delivered together must not both read the old state (the host is one process). */
const chains = new Map();
export function serial(key, work) {
  const run = (chains.get(key) || Promise.resolve()).then(work);
  const tail = run.catch(() => {}).then(() => { if (chains.get(key) === tail) chains.delete(key); });
  chains.set(key, tail);
  return run;
}
