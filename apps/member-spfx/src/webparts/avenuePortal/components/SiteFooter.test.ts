// 20 Dec 2026 (portal test): the footer shows the kitchen's clock with its zone. Client, 24 Dec 2026: copyright 2027.
import { copyrightYear, kitchenClock } from './SiteFooter';

describe('footer kitchen clock', () => {
  it('shows the time in the facility zone with the zone name', () => {
    expect(kitchenClock('America/New_York', new Date('2026-12-20T20:42:00Z'))).toBe('3:42 PM EST');
    expect(kitchenClock('America/New_York', new Date('2026-07-01T13:05:00Z'))).toBe('9:05 AM EDT');
  });
  it('is undefined for an unknown zone', () => {
    expect(kitchenClock('Not/AZone', new Date())).toBeUndefined();
  });
});

describe('footer copyright year', () => {
  it('reads 2027 (client, 24 Dec 2026), then follows the calendar', () => {
    expect(copyrightYear(new Date('2026-12-24T12:00:00Z'))).toBe(2027);
    expect(copyrightYear(new Date('2028-03-01T12:00:00Z'))).toBe(2028);
  });
});
