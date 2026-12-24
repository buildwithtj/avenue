import { DEPOSIT_CENTS, eventNotes, eventQuote, eventTotalCents, firstEventDay, PACKAGES, toEventItem, validateEvent } from './events';

const ok = { facilityId: 'f', pkg: 'Opulence' as const, eventDate: '2027-02-10', guests: 40, notes: '' };

describe('events', () => {
  it('has the sheet member prices', () => {
    expect(Object.keys(PACKAGES).map(k => PACKAGES[k as keyof typeof PACKAGES].priceCents)).toEqual([95000, 120000, 140000, 185000]);
    expect(PACKAGES.Platinum.hours).toBe(12);
    expect(DEPOSIT_CENTS).toBe(50000);
  });
  it('validates package, date, guests and notes', () => {
    expect(validateEvent(ok, '2026-11-23')).toEqual([]);
    expect(validateEvent({ ...ok, pkg: '' }, '2026-11-23').length).toBe(1);
    expect(validateEvent({ ...ok, eventDate: '2026-11-23' }, '2026-11-23')).toEqual(['The event date must be at least 14 days from today.']);
    // 20 Dec 2026: the flow's 14-day notice. Day 14 is refused (the flow passes it only before about 7 AM), day 15 is the first allowed.
    expect(validateEvent({ ...ok, eventDate: '2026-12-07' }, '2026-11-23')).toEqual(['The event date must be at least 14 days from today.']);
    expect(validateEvent({ ...ok, eventDate: '2026-12-08' }, '2026-11-23')).toEqual([]);
    expect(firstEventDay('2026-12-20')).toBe('2027-01-04');
    expect(validateEvent({ ...ok, eventDate: '' }, '2026-11-23')).toEqual(['Choose the event date.']);
    expect(validateEvent({ ...ok, guests: 0 }, '2026-11-23').length).toBe(1);
    expect(validateEvent({ ...ok, guests: 61 }, '2026-11-23').length).toBe(1);
    expect(validateEvent({ ...ok, guests: 2.5 }, '2026-11-23').length).toBe(1);
    expect(validateEvent({ ...ok, notes: 'x'.repeat(4001) }, '2026-11-23').length).toBe(1);
  });
  it('balance is due 30 days before, or now when sooner, including month ends and the boundary', () => {
    expect(eventQuote('Opulence', '2027-03-15', '2026-11-23', 10)).toMatchObject({ balanceDueYmd: '2027-02-13', balanceDueNow: false, packageCents: 120000, hours: 6 });
    expect(eventQuote('Simplicity', '2026-12-10', '2026-11-23', 10)).toMatchObject({ balanceDueYmd: '2026-11-23', balanceDueNow: true });
    expect(eventQuote('Simplicity', '2026-12-23', '2026-11-23', 10)).toMatchObject({ balanceDueYmd: '2026-11-23', balanceDueNow: true });
    expect(eventQuote('Simplicity', '2026-12-24', '2026-11-23', 10)).toMatchObject({ balanceDueYmd: '2026-11-24', balanceDueNow: false });
    expect(eventQuote('Simplicity', '2027-03-01', '2026-11-23', 10).balanceDueYmd).toBe('2027-01-30');
  });
  it('flags a party over the 50 seats', () => {
    expect(eventQuote('Simplicity', '2027-03-01', '2026-11-23', 51).overSeats).toBe(true);
    expect(eventQuote('Simplicity', '2027-03-01', '2026-11-23', 50).overSeats).toBe(false);
  });
  it('writes the date at noon UTC so no time zone moves it a day', () => {
    expect(toEventItem(ok, 'r1')).toMatchObject({ RequestId: 'r1', Package: 'Opulence', EventDate: '2027-02-10T12:00:00Z', Guests: 40 });
  });
});

describe('private event total and notes (client, 24 Dec 2026)', () => {
  it('adds additional hours and the $250 cleaning to the package; the deposit and quoted items are not in it', () => {
    expect(eventTotalCents('Simplicity', 0, [])).toBe(95000 + 25000);
    expect(eventTotalCents('Platinum', 2, [{ id: 'chairs', quantity: 40 }])).toBe(185000 + 20000 + 25000);
  });
  it('writes readable lines and leaves out empty ones', () => {
    const t = eventNotes({ pkg: 'Simplicity', extraHours: 0, start: '10:00 AM EST', decor: ' ', picks: [{ id: 'event-staff', quantity: 2 }], equipment: [], notes: '', accepted: 'Reservation Guidelines accepted: x' });
    expect(t.split('\n')).toEqual(['Reserves the entire facility.', 'Start: 10:00 AM EST', 'Hours: 4 (Simplicity 4)', 'Paid services: Event Staff x 2',
      'Total: Simplicity $950.00 + Event Cleaning $250.00 = $1,200.00, before quoted items. Refundable deposit $500.00 (separate).', 'Reservation Guidelines accepted: x']);
  });
});
