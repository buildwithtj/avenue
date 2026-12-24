// Storage rental request. Rates: avenue/storageRates.ts (client sheet, 5 Dec 2026). No Stripe object is created: staff confirm and bill by hand (Q-P11 open).
import { STORAGE_UNITS, type StorageUnit } from './contracts';
import { RENTAL_PERIODS, STORAGE_RATES, subtotalUsd, type IStorageRate, type RentalPeriod, type StoragePortion } from './storageRates';

/** Client document "New Member Onboarding", 3 Dec 2026: storage is optional and can be bundled with kitchen hours. */
export const BUNDLE_NOTE: string = 'Optional. If you need kitchen hours, a private refrigerator, dry storage and/or freezer, Flavors Culinary Hub | Hyattsville can provide a bundled rate.';
/** Client rule, Part 2 sec. 2.6. */
export const STORAGE_RULES: string = 'Weekly and daily storage can be requested on its own, without a reservation. A monthly add-on is permanent until you remove it, and you can remove it at any time.';
export const STORAGE_CHARGE_NOTE: string = 'Charges appear on your monthly invoice once staff confirm your request.';

/** Display label for any stored Item value; legacy rows keep their old text. */
export const itemLabel = (item: string): string => item;

/** The portions that exist for a unit, in the sheet's order. */
export const portionsFor = (unit: string): StoragePortion[] => STORAGE_RATES.filter(r => r.unit === unit).map(r => r.portion);
export const rateFor = (unit: string, portion: string): IStorageRate | undefined => STORAGE_RATES.filter(r => r.unit === unit && r.portion === portion)[0];

export interface IStorageInput {
  facilityId: string;
  item: StorageUnit | '';
  portion: StoragePortion | '';
  rentalPeriod: RentalPeriod | '';
  quantity: number;
  notes: string;
  /** Set when the storage goes with a reservation; empty for storage requested on its own. */
  reservationRequestId?: string;
}

export function validateStorage(i: IStorageInput): string[] {
  const e: string[] = [];
  if (STORAGE_UNITS.indexOf(i.item as StorageUnit) < 0) { e.push('Choose a unit.'); }
  else if (!rateFor(i.item, i.portion)) { e.push('Choose a portion for this unit.'); }
  if (RENTAL_PERIODS.indexOf(i.rentalPeriod as RentalPeriod) < 0) { e.push('Choose a rental period.'); }
  if (!Number.isInteger(i.quantity) || i.quantity < 1 || i.quantity > 20) { e.push('Quantity must be a whole number from 1 to 20.'); }
  if (i.notes.length > 1000) { e.push('Notes can be up to 1000 characters.'); }
  return e;
}

export function toStorageItem(i: IStorageInput, requestId: string): Record<string, unknown> {
  const out: Record<string, unknown> = { Title: `${i.item}: ${i.portion}, ${i.rentalPeriod} x${i.quantity}`, FacilityId: i.facilityId, RequestId: requestId, Item: i.item, RentalPeriod: i.rentalPeriod, Portion: i.portion, Quantity: i.quantity, Notes: i.notes.trim() };
  if (i.reservationRequestId) { out.ReservationRequestId = i.reservationRequestId; }
  return out;
}

/** Estimated cost in dollars (quantity x rate), or undefined while the choice is incomplete. */
export function estimateUsd(item: string, portion: string, period: string, quantity: number): number | undefined {
  const r: IStorageRate | undefined = rateFor(item, portion);
  return r && RENTAL_PERIODS.indexOf(period as RentalPeriod) >= 0 ? subtotalUsd(r, period as RentalPeriod, quantity) : undefined;
}
