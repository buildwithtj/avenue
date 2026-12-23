import * as React from 'react';
import { RENTAL_PERIODS, STORAGE_RATES, money, type IStorageRate, type StoragePortion } from '../../../avenue/storageRates';
import st from './StorageRates.module.scss';

const PORTIONS: StoragePortion[] = ['Full Unit', '1 Door', '1 Shelf'];
const UNITS: IStorageRate[] = STORAGE_RATES.filter((r, i, a) => a.findIndex(x => x.unit === r.unit) === i);

/** The one rates table (client sheet, 5 Dec 2026), built from STORAGE_RATES. Used by the Storage page and Join. */
export default function StorageRates(): React.ReactElement {
  return (
    <div className={st.scroll}>
      <table className={st.table} aria-label="Storage rates">
        <thead>
          <tr><th scope="col" rowSpan={2}>Unit</th>{PORTIONS.map(p => <th key={p} scope="colgroup" colSpan={3}>{p}</th>)}</tr>
          <tr>{PORTIONS.map(p => RENTAL_PERIODS.map(r => <th key={p + r} scope="col">{r}</th>))}</tr>
        </thead>
        <tbody>
          {UNITS.map(u => (
            <tr key={u.unit}>
              <th scope="row">{`${u.unit} (${u.count})`}</th>
              {PORTIONS.map(p => {
                const rate: IStorageRate | undefined = STORAGE_RATES.filter(x => x.unit === u.unit && x.portion === p)[0];
                return RENTAL_PERIODS.map(r => rate ? <td key={p + r}>{money(rate.usd[r])}</td> : <td key={p + r} className={st.none} aria-label="Not offered">–</td>);
              })}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
