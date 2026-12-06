import * as React from 'react';
import { ISSUE_SLOT, MAX_PHOTOS_PER_SLOT, PHOTO_ACCEPT, validatePhotos } from '../../../avenue/checkin';
import { FRIDGES, NO_STORAGE, STORAGE_LABEL, storageFridges, storageValue } from '../../../avenue/checklistModel';
import { Media } from './Media';
import m from './ChecklistTable.module.scss';

/** A photo the member picked (a File in the browser). */
export type Photo = Blob & { name: string; size: number };

/** Thumbnails only for formats every browser draws (as in Messages); HEIC shows its name. */
const drawable = (name: string): boolean => /\.(jpe?g|png|webp)$/i.test(name);

function Slot(props: { id: string; label: string; files: Photo[]; missing: boolean; onChange: (files: Photo[]) => void }): React.ReactElement {
  const { files } = props;
  const [local, setLocal] = React.useState<string | undefined>();
  const previews: string[] = React.useMemo(() => files.map(f => (drawable(f.name) && typeof URL !== 'undefined' && typeof URL.createObjectURL === 'function' ? URL.createObjectURL(f) : '')), [files]);
  React.useEffect(() => () => { previews.forEach(u => { if (u) { URL.revokeObjectURL(u); } }); }, [previews]);
  const full: boolean = files.length >= MAX_PHOTOS_PER_SLOT;
  const pick = (list: FileList | null, input: HTMLInputElement): void => {
    const added: Photo[] = list ? Array.from(list) : [];
    const problems: string[] = validatePhotos(added);
    const ok: Photo[] = files.concat(added.filter(f => validatePhotos([f]).length === 0));
    setLocal(problems.length ? problems.join(' ') : ok.length > MAX_PHOTOS_PER_SLOT ? `Up to ${MAX_PHOTOS_PER_SLOT} photos here.` : undefined);
    props.onChange(ok.slice(0, MAX_PHOTOS_PER_SLOT));
    input.value = '';
  };
  return (
    <div className={m.uploadSlot}>
      <span className={m.uploadList}>
        {files.map((f, n) => (
          <span key={`${f.name}-${n}`} className={m.uploadChip}>
            {previews[n] ? <Media src={previews[n]} size="icon" /> : null}
            <span className={m.uploadName}>{f.name}</span>
            <button type="button" className={m.uploadRemove} aria-label={`Remove ${f.name}`} onClick={() => props.onChange(files.filter((_, i) => i !== n))}>×</button>
          </span>
        ))}
        <label className={`${m.uploadAdd} ${props.missing ? m.uploadMissing : ''}`} title={full ? `Up to ${MAX_PHOTOS_PER_SLOT} photos here` : undefined}>
          <input id={props.id} className={m.sr} type="file" multiple accept={PHOTO_ACCEPT} disabled={full} aria-label={props.label} aria-invalid={props.missing}
            onChange={e => pick(e.target.files, e.target)} />
          {full ? `${MAX_PHOTOS_PER_SLOT} Photos Added` : files.length ? 'Add Another Photo' : 'Add Photo'}
        </label>
      </span>
      {local && <span className={m.err} role="alert">{local}</span>}
    </div>
  );
}

export interface ICheckInPhotosProps {
  kind: 'Entry' | 'Exit';
  /** Check-Out items that need a photo (client numbers 74 to 79), with their text. */
  required: { no: string; text: string }[];
  photos: Record<string, Photo[]>;
  onChange: (slot: string, files: Photo[]) => void;
  note: string;
  onNote: (v: string) => void;
  /** Send was pressed: required items without a photo are marked. */
  shown: boolean;
}

/**
 * Client 5 Dec 2026 (Part 2 §6.3). Check-In: an optional place to upload a picture of any issue or concern. Check-Out: a
 * required photo for items 74 to 79, plus optional photos of any issue or repair. Laid out like the checklist tables (no cards).
 */
export default function CheckInPhotos(props: ICheckInPhotosProps): React.ReactElement {
  const exit: boolean = props.kind === 'Exit';
  const issue: Photo[] = props.photos[ISSUE_SLOT] || [];
  return (
    <section className={m.block} aria-label={exit ? 'Check-Out Photos' : 'Issue or Concern Photos'} data-photos="">
      <h4 className={m.part}>{exit ? 'Check-Out Photos' : 'Issue or Concern Photos (Optional)'}</h4>
      {exit && props.required.length > 0 && (
        <>
          <p className={m.note}>Photos are required for items {props.required.map(r => r.no).join(', ').replace(/, (\w+)$/, ' and $1')}. You cannot check out without them.</p>
          <ul className={m.uploadRows}>
            {props.required.map(r => {
              const files: Photo[] = props.photos[r.no] || [];
              const missing: boolean = props.shown && files.length === 0;
              return (
                <li key={r.no} className={`${m.uploadRow} ${missing ? m.isMissing : ''}`} data-photo-item={r.no}>
                  <span className={m.num}>{r.no}</span>
                  <span className={m.uploadText}>{files.length > 0 && <b className={m.tickOn} aria-hidden="true">✓ </b>}{r.text}</span>
                  <Slot id={`ph-${r.no}`} label={`Photo for item ${r.no}`} files={files} missing={missing} onChange={f => props.onChange(r.no, f)} />
                </li>
              );
            })}
          </ul>
        </>
      )}
      <p className={m.note}>{exit ? 'Take a photo and report any issue/repair required found during check-out (optional).' : 'Upload a picture of any issue or concern for Flavors management.'}</p>
      <Slot id="ph-issue" label={exit ? 'Photo of an issue or repair required' : 'Photo of an issue or concern'} files={issue} missing={false} onChange={f => props.onChange(ISSUE_SLOT, f)} />
      <label className={m.cell} htmlFor="sc-issueNote">
        <span className={m.cellLabel}>{exit ? 'Issue or Repair Required (optional):' : 'Issue or Concern (optional):'}</span>
        <textarea id="sc-issueNote" rows={2} maxLength={500} value={props.note} onChange={e => props.onNote(e.target.value)} />
      </label>
    </section>
  );
}

/**
 * Client 5 Dec 2026 (Part 2 §2.5, §6.4): the complimentary overnight storage declaration at Check-Out, "No Overnight Storage"
 * or "Yes" with the Member Refrigerator(s) used. `value` is the stored text (checklistModel.storageValue).
 */
export function StorageDeclaration(props: { value: string; onChange: (v: string) => void; invalid: boolean }): React.ReactElement {
  const v: string = props.value || '';
  const yes: boolean = v.indexOf('Yes') === 0;
  const fridges: string[] = storageFridges(v);
  return (
    <section className={m.block} aria-label={STORAGE_LABEL} data-storage="">
      <h4 className={m.part}>{STORAGE_LABEL}</h4>
      <p className={m.note}>All complimentary overnight storage must be declared during checkout through Avenue, including the refrigerator(s) utilized, so the Flavors Team can properly coordinate storage availability and upcoming reservations.</p>
      <span className={m.opts} role="radiogroup" aria-label={STORAGE_LABEL} aria-invalid={props.invalid}>
        <label className={`${m.opt} ${m.optYes}`}>
          <input type="radio" name="sc-storage" checked={v === NO_STORAGE} onChange={() => props.onChange(NO_STORAGE)} /><span>No Overnight Storage</span>
        </label>
        <label className={`${m.opt} ${m.optYes}`}>
          <input type="radio" name="sc-storage" checked={yes} onChange={() => props.onChange(storageValue(true, fridges))} /><span>Yes</span>
        </label>
      </span>
      {yes && (
        <fieldset className={m.declareFields}>
          <legend className={m.cellLabel}>Refrigerator(s) Used</legend>
          {FRIDGES.map(f => (
            <label key={f} className={m.toggle}>
              <input type="checkbox" checked={fridges.indexOf(f) >= 0} aria-invalid={props.invalid && fridges.length === 0}
                onChange={e => props.onChange(storageValue(true, e.target.checked ? fridges.concat(f) : fridges.filter(x => x !== f)))} />
              <span>{f}</span>
            </label>
          ))}
        </fieldset>
      )}
    </section>
  );
}
