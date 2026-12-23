import { formatCents } from './billing';
// Paid storage rates: the client's sheet "Avenue Phase 1 - Information Needed from B Street & Flavors", tab "Spaces", rows 40-51
// (yellow = latest figures, e-mail of 5 Dec 2026, Part 2 sec. 2.6). They replace the 3 Dec onboarding rates in storage.ts.
// All rows are add-ons per reservation, not booked with membership hours. Prices are whole dollars here (the sheet has no cents).
export type RentalPeriod = 'Monthly' | 'Weekly' | 'Daily';
export type StoragePortion = 'Full Unit' | '1 Door' | '1 Shelf';
export type StorageGroup = 'Refrigerator' | 'Freezer' | 'Dry Storage';

export const RENTAL_PERIODS: RentalPeriod[] = ['Monthly', 'Weekly', 'Daily'];

export interface IStorageRate {
  /** Stable id, e.g. "full-refrigerator:1-door". */
  id: string;
  group: StorageGroup;
  /** The unit as the client names it, e.g. "Full Refrigerator". */
  unit: string;
  /** How many of this unit the facility has. */
  count: number;
  portion: StoragePortion;
  /** Dollars per rental period. */
  usd: Record<RentalPeriod, number>;
}

const r = (group: StorageGroup, unit: string, count: number, portion: StoragePortion, m: number, w: number, d: number): IStorageRate =>
  ({ id: `${unit.toLowerCase().replace(/[^a-z]+/g, '-')}:${portion.toLowerCase().replace(/[^a-z0-9]+/g, '-')}`, group, unit, count, portion, usd: { Monthly: m, Weekly: w, Daily: d } });

export const STORAGE_RATES: IStorageRate[] = [
  r('Refrigerator', 'Full Refrigerator', 2, 'Full Unit', 700, 175, 100),
  r('Refrigerator', 'Full Refrigerator', 2, '1 Door', 385, 150, 75),
  r('Refrigerator', 'Full Refrigerator', 2, '1 Shelf', 200, 100, 75),
  r('Freezer', 'Full Freezer', 2, 'Full Unit', 700, 175, 100),
  r('Freezer', 'Full Freezer', 2, '1 Door', 385, 150, 75),
  r('Freezer', 'Full Freezer', 2, '1 Shelf', 200, 100, 75),
  r('Refrigerator', 'Half Door Refrigerator', 4, '1 Door', 265, 100, 75),
  r('Freezer', 'Half Door Freezer', 2, '1 Door', 265, 100, 75),
  r('Dry Storage', 'Single Dry Storage Cage', 4, 'Full Unit', 330, 175, 75),
  r('Dry Storage', 'Single Dry Storage Cage', 4, '1 Shelf', 135, 100, 75),
  r('Dry Storage', 'Double Dry Storage Cage', 3, 'Full Unit', 400, 185, 100),
  r('Dry Storage', 'Double Dry Storage Cage', 3, '1 Shelf', 145, 110, 85)
];

export const rateById = (id: string): IStorageRate | undefined => STORAGE_RATES.filter(x => x.id === id)[0];
/** Label for a rate, e.g. "Full Refrigerator: 1 Door". */
export const rateLabel = (x: IStorageRate): string => `${x.unit}: ${x.portion}`;
export const usdFor = (x: IStorageRate, p: RentalPeriod): number => x.usd[p];
/** Subtotal in dollars for a quantity of one rate over one rental period. */
export const subtotalUsd = (x: IStorageRate, p: RentalPeriod, quantity: number): number => x.usd[p] * Math.max(0, Math.floor(quantity));
/** "$1,085.00" */
export const money = (usd: number): string => formatCents(Math.round(usd * 100)); // the one money format (8 Dec 2026)
