import { RENTAL_PERIODS, STORAGE_RATES, money, rateById, rateLabel, subtotalUsd, usdFor } from './storageRates';

describe('storageRates (client sheet, 5 Dec 2026)', () => {
  it('has the 12 rows of the sheet with unique ids', () => {
    expect(STORAGE_RATES.length).toBe(12);
    expect(new Set(STORAGE_RATES.map(x => x.id)).size).toBe(12);
  });
  it('prices every row for monthly, weekly and daily', () => {
    STORAGE_RATES.forEach(x => RENTAL_PERIODS.forEach(p => expect(usdFor(x, p)).toBeGreaterThan(0)));
  });
  it('matches the sheet', () => {
    const fr = STORAGE_RATES.filter(x => x.unit === 'Full Refrigerator');
    expect(fr.map(x => [x.portion, x.usd.Monthly, x.usd.Weekly, x.usd.Daily])).toEqual([['Full Unit', 700, 175, 100], ['1 Door', 385, 150, 75], ['1 Shelf', 200, 100, 75]]);
    expect(rateById('half-door-freezer:1-door')?.usd).toEqual({ Monthly: 265, Weekly: 100, Daily: 75 });
    expect(rateById('single-dry-storage-cage:full-unit')?.usd).toEqual({ Monthly: 330, Weekly: 175, Daily: 75 });
    expect(rateById('double-dry-storage-cage:1-shelf')?.usd).toEqual({ Monthly: 145, Weekly: 110, Daily: 85 });
  });
  it('counts the units and labels and totals them', () => {
    expect(STORAGE_RATES.filter(x => x.portion === 'Full Unit' && x.group === 'Refrigerator').map(x => x.count)).toEqual([2]);
    expect(rateLabel(rateById('full-freezer:1-door')!)).toBe('Full Freezer: 1 Door');
    expect(subtotalUsd(rateById('full-refrigerator:1-shelf')!, 'Weekly', 3)).toBe(300);
    expect(subtotalUsd(rateById('full-refrigerator:1-shelf')!, 'Weekly', -2)).toBe(0);
    expect(money(1085)).toBe('$1,085.00');
  });
});
