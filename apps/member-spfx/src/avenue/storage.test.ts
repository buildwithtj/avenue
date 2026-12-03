import { estimateCents, offerFor, OFFERS, toStorageItem, validateStorage } from './storage';
import { STORAGE_ITEMS } from './contracts';

describe('storage', () => {
  it('has an offer for every item, priced from the 3 Dec onboarding document', () => {
    expect(OFFERS.map(o => o.item)).toEqual(STORAGE_ITEMS);
    expect(offerFor('Half-door fridge')?.cents).toBe(25000);
    expect(offerFor('Daily cold shelf')?.cents).toBe(7500);
    expect(offerFor('Dry shelf single')?.cents).toBe(13500);
    expect(offerFor('Dry shelf double')?.cents).toBe(23500);
    expect(offerFor('Dry shelf single')?.note).toContain('$250');
    expect(offerFor('Dry shelf double')?.note).toContain('$450');
    expect(offerFor('Full-door fridge')?.note).toContain('$700');
    expect(OFFERS.every(o => o.cents !== undefined)).toBe(true);
  });
  it('estimates priced items and says nothing for an unknown item', () => {
    expect(estimateCents('Full-door freezer', 2)).toBe(80000);
    expect(estimateCents('Dry shelf double', 2)).toBe(47000);
    expect(estimateCents('nonsense', 1)).toBeUndefined();
  });
  it('validates item and quantity', () => {
    expect(validateStorage({ facilityId: 'f', item: 'Half-door fridge', quantity: 1, notes: '' })).toEqual([]);
    expect(validateStorage({ facilityId: 'f', item: '', quantity: 0, notes: '' }).length).toBe(2);
    expect(validateStorage({ facilityId: 'f', item: 'Daily dry shelf', quantity: 21, notes: '' }).length).toBe(1);
    expect(validateStorage({ facilityId: 'f', item: 'Daily dry shelf', quantity: 1.5, notes: '' }).length).toBe(1);
  });
  it('builds the intake item', () => {
    expect(toStorageItem({ facilityId: 'f', item: 'Half-door fridge', quantity: 2, notes: ' ok ' }, 'r1')).toMatchObject({ RequestId: 'r1', Item: 'Half-door fridge', Quantity: 2, Notes: 'ok' });
  });
});
