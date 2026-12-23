// Developer, 8 Dec 2026: UI fixes pinned (no completeness ring on Documents, plain outcome and case wording, the phone link edge).
export {}; // a module, so these names do not clash with other test files
import { flagState } from '../../../avenue/compliance';
// eslint-disable-next-line @typescript-eslint/no-require-imports
const fs: { readFileSync(p: string, enc: string): string } = require('fs');
// eslint-disable-next-line @typescript-eslint/no-require-imports
const cwd: () => string = require('process').cwd;
const dir: string = cwd() + '/src/webparts/avenuePortal/components/';
const read = (f: string): string => fs.readFileSync(dir + f, 'utf8');

describe('8 Dec 2026 UI fixes', () => {
  it('Documents has no completeness ring: the count is words, the figures are one band (8 Dec 2026, option A)', () => {
    expect(read('DocumentsView.tsx')).not.toMatch(/Ring|dc-ring/);
    expect(read('Ref.module.scss')).not.toMatch(/\.dc-ring/);
    // Documents status first (developer, 8 Dec 2026, option A): the four figures became one band, "N to send" and three small facts
    expect(read('DocumentsView.tsx')).not.toMatch(/StatCard|dc-stats/);
    expect(read('Site.module.scss')).toMatch(/^\.dcFacts \{ grid-column: 1 \/ -1; display: grid; grid-template-columns: repeat\(3, minmax\(0, 1fr\)\)/m);
  });

  it('a compliance case with no note reads "Cleared", never "Cleared:"', () => {
    expect(flagState('Cleared:').text).toBe('Cleared');
    expect(flagState('Cleared: Name matches the permit').text).toBe('Cleared: Name matches the permit');
    expect(flagState('Cleared:').state).toBe('cleared');
  });

  it('a request outcome never shows the flow separator (mid-dot) to the member', () => {
    expect(read('ui.tsx')).toMatch(/props\.outcome\.split\(' · '\)\.join\(', '\)/);
  });

  it('no cross link repeats the navigation on Membership or Billing (9 Dec 2026)', () => {
    expect(read('AvenuePortal.tsx')).not.toMatch(/crossLink|>Billing and Payments<|>My Membership</);
  });
});
