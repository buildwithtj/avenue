// Storage rental request. Prices: client document "New Member Onboarding", 3 Dec 2026 (references/client-2026-12-03/NOTES.md 4.4);
// the half-door freezer is only in the client sheet (Q-D8).
// Not booking, and no Stripe object is created: staff approve and bill by hand.
import { STORAGE_ITEMS, type StorageItem } from './contracts';

export interface IStorageOffer { item: StorageItem; label: string; /** Cents, or undefined = price on request. */ cents?: number; per: string; note?: string }

export const OFFERS: IStorageOffer[] = [
  { item: 'Half-door fridge', label: 'Half door refrigerator', cents: 25000, per: 'door per month', note: 'Each door includes 2 shelves inside.' },
  { item: 'Half-door freezer', label: 'Half door freezer', cents: 25000, per: 'door per month', note: 'Flavors confirms this price.' },
  { item: 'Full-door fridge', label: 'Full refrigerator', cents: 40000, per: 'door per month', note: 'Or $700 a month for the full unit. Each door includes 4 shelves inside.' },
  { item: 'Full-door freezer', label: 'Full freezer', cents: 40000, per: 'door per month', note: 'Or $700 a month for the full unit. Each door includes 4 shelves inside.' },
  { item: 'Dry shelf single', label: 'Dry storage, single lockable unit: one shelf', cents: 13500, per: 'shelf per month', note: 'Or $250 a month for the whole single lockable unit.' },
  { item: 'Dry shelf double', label: 'Dry storage, double lockable unit: one shelf', cents: 23500, per: 'shelf per month', note: 'Or $450 a month for the whole double lockable unit.' },
  { item: 'Daily dry shelf', label: 'Dry storage, daily', cents: 5000, per: 'shelf per day' },
  { item: 'Daily cold shelf', label: 'Cold storage, daily', cents: 7500, per: 'shelf per day' }
];

/** Client document "New Member Onboarding", 3 Dec 2026: storage is optional and can be bundled with kitchen hours. */
export const BUNDLE_NOTE: string = 'Optional. If you need kitchen hours, a private refrigerator, dry storage and/or freezer, Flavors can provide a bundled rate.';

export const offerFor = (item: string): IStorageOffer | undefined => OFFERS.filter(o => o.item === item)[0];

export interface IStorageInput { facilityId: string; item: StorageItem | ''; quantity: number; notes: string }

export function validateStorage(i: IStorageInput): string[] {
  const e: string[] = [];
  if (STORAGE_ITEMS.indexOf(i.item as StorageItem) < 0) { e.push('Choose what you need.'); }
  if (!Number.isInteger(i.quantity) || i.quantity < 1 || i.quantity > 20) { e.push('Quantity must be a whole number from 1 to 20.'); }
  if (i.notes.length > 1000) { e.push('Notes can be up to 1000 characters.'); }
  return e;
}

export function toStorageItem(i: IStorageInput, requestId: string): Record<string, unknown> {
  return { Title: `${i.item} x${i.quantity}`, FacilityId: i.facilityId, RequestId: requestId, Item: i.item, Quantity: i.quantity, Notes: i.notes.trim() };
}

/** Estimated cost in cents for a priced item (quantity x price), or undefined when the price is on request. Daily items are per day. */
export function estimateCents(item: string, quantity: number): number | undefined {
  const o: IStorageOffer | undefined = offerFor(item);
  return o && o.cents !== undefined ? o.cents * quantity : undefined;
}
