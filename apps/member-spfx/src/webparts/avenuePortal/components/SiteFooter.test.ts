// 20 Dec 2026 (portal test): the footer said "Kitchen time EST" while every time on the page follows the device; it now shows the
// kitchen's own clock with its zone, so the label states a fact instead of contradicting the device-time rule.
import { kitchenClock } from './SiteFooter';

describe('footer kitchen clock', () => {
  it('shows the time in the facility zone with the zone name', () => {
    expect(kitchenClock('America/New_York', new Date('2026-12-20T20:42:00Z'))).toBe('3:42 PM EST');
    expect(kitchenClock('America/New_York', new Date('2026-07-01T13:05:00Z'))).toBe('9:05 AM EDT');
  });
  it('is undefined for an unknown zone', () => {
    expect(kitchenClock('Not/AZone', new Date())).toBeUndefined();
  });
});
