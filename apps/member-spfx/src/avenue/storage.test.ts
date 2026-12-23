import { estimateUsd, portionsFor, toStorageItem, validateStorage, type IStorageInput } from './storage';
import { STORAGE_ITEMS, STORAGE_UNITS } from './contracts';

const ok: IStorageInput = { facilityId: 'f', item: 'Full Refrigerator', portion: '1 Door', rentalPeriod: 'Weekly', quantity: 2, notes: ' ok ' };

describe('storage', () => {
  it('keeps legacy values readable and adds the six new units', () => {
    expect(STORAGE_UNITS.length).toBe(6);
    expect(STORAGE_ITEMS).toContain('Half-door fridge');
    expect(STORAGE_ITEMS).toContain('Double Dry Storage Cage');
  });
  it('offers only the portions that exist for a unit', () => {
    expect(portionsFor('Full Freezer')).toEqual(['Full Unit', '1 Door', '1 Shelf']);
    expect(portionsFor('Half Door Refrigerator')).toEqual(['1 Door']);
    expect(portionsFor('Single Dry Storage Cage')).toEqual(['Full Unit', '1 Shelf']);
  });
  it('estimates quantity x the new rate', () => {
    expect(estimateUsd('Full Refrigerator', 'Full Unit', 'Monthly', 2)).toBe(1400);
    expect(estimateUsd('Double Dry Storage Cage', '1 Shelf', 'Daily', 3)).toBe(255);
    expect(estimateUsd('Half Door Freezer', '1 Door', 'Weekly', 1)).toBe(100);
    expect(estimateUsd('Half Door Freezer', '1 Shelf', 'Weekly', 1)).toBeUndefined();
    expect(estimateUsd('nonsense', '1 Door', 'Daily', 1)).toBeUndefined();
  });
  it('validates unit, portion, period and quantity', () => {
    expect(validateStorage(ok)).toEqual([]);
    expect(validateStorage({ ...ok, item: '', portion: '' })).toEqual(['Choose a unit.']);
    expect(validateStorage({ ...ok, item: 'Half Door Refrigerator', portion: '1 Shelf' })).toEqual(['Choose a portion for this unit.']);
    expect(validateStorage({ ...ok, rentalPeriod: '' })).toEqual(['Choose a rental period.']);
    expect(validateStorage({ ...ok, quantity: 21 }).length).toBe(1);
    expect(validateStorage({ ...ok, quantity: 1.5 }).length).toBe(1);
  });
  it('builds the intake item with the new fields', () => {
    const p = toStorageItem(ok, 'r1');
    expect(p).toMatchObject({ RequestId: 'r1', FacilityId: 'f', Item: 'Full Refrigerator', RentalPeriod: 'Weekly', Portion: '1 Door', Quantity: 2, Notes: 'ok' });
    expect(p.ReservationRequestId).toBeUndefined();
    expect(toStorageItem({ ...ok, reservationRequestId: 'bk-1' }, 'r1').ReservationRequestId).toBe('bk-1');
  });
});
