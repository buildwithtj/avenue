import * as React from 'react';
import { COPY, MAX_ITEMS, emptyHaccp, haccpToText, validateHaccp, type IHaccpAnswers, type Lang, type Process } from '../../../avenue/haccp';
import { NO_EXPIRY } from '../../../avenue/onboardingDocs';
import type { IDocumentInput } from '../../../avenue/documents';
import { type AvenueReadSource, newSubmissionId } from '../../../avenue/readSource';
import { celebrate } from './feedback';
import rx from './Ref.module.scss';
import { PhotoPick } from './RefUi';
import m from './Checklist29.module.scss';

export interface IHaccpFormProps { source: AvenueReadSource; today: string; business?: string; onSent: () => void }

/** HACCP intake (English or Spanish). Sends a "HACCP questionnaire" document (a generated text file) and, when a menu file is attached, a "Menu" document. */
export default function HaccpForm(props: IHaccpFormProps): React.ReactElement {
  const [a, setA] = React.useState<IHaccpAnswers>(emptyHaccp);
  const [menu, setMenu] = React.useState<File | undefined>();
  const [errors, setErrors] = React.useState<string[]>([]);
  const [busy, setBusy] = React.useState<boolean>(false);
  const inFlight: React.MutableRefObject<boolean> = React.useRef<boolean>(false);
  const t = COPY[a.lang];
  const setItem = (i: number, patch: Partial<IHaccpAnswers['items'][number]>): void => setA(prev => ({ ...prev, items: prev.items.map((x, k) => (k === i ? { ...x, ...patch } : x)) }));
  const doc = (docType: 'HACCP questionnaire' | 'Menu', f: File): IDocumentInput => ({ facilityId: props.source.facilityId, docType, issueDate: props.today, expiryDate: NO_EXPIRY, file: { name: f.name, size: f.size } });

  const submit = (e: React.FormEvent): void => {
    e.preventDefault();
    const problems: string[] = validateHaccp(a);
    if (problems.length > 0) { setErrors(problems); return; }
    if (inFlight.current) { return; }
    inFlight.current = true; setBusy(true); setErrors([]);
    const file: File = new File([haccpToText(a, props.business)], 'haccp-questionnaire.txt', { type: 'text/plain' });
    props.source.submitDocument(doc('HACCP questionnaire', file), file, newSubmissionId('doc'))
      .then(() => (menu ? props.source.submitDocument(doc('Menu', menu), menu, newSubmissionId('doc')) : undefined))
      .then(() => { celebrate('Questionnaire sent'); props.onSent(); })
      .catch((err: Error) => setErrors([err.message.replace(/^Avenue: /, '')]))
      .then(() => { inFlight.current = false; setBusy(false); }, () => { inFlight.current = false; setBusy(false); });
  };

  return (
    <form className={m.wrap} onSubmit={submit} noValidate aria-label={t.title}>
      <div className={m.lang} role="group" aria-label="Language">
        {(['en', 'es'] as Lang[]).map(l => <button key={l} type="button" aria-pressed={a.lang === l} onClick={() => setA(prev => ({ ...prev, lang: l }))}>{l === 'en' ? 'English' : 'Español'}</button>)}
      </div>
      <h3 className={m.title}>{t.menu}</h3>
      <p className={m.hint}>{t.menuHelp}</p>
      {a.items.map((it, i) => (
        <div key={i} className={m.menuRow}>
          <label className={m.field} htmlFor={`hq-n-${i}`}>{t.item}<input id={`hq-n-${i}`} type="text" maxLength={120} value={it.name} onChange={e => setItem(i, { name: e.target.value })} /></label>
          <label className={m.field} htmlFor={`hq-i-${i}`}>{t.ingredients}<textarea id={`hq-i-${i}`} maxLength={600} value={it.ingredients} onChange={e => setItem(i, { ingredients: e.target.value })} /></label>
          <div role="radiogroup" aria-label={`${t.process}: ${it.name || t.item}`} className={m.proc}>
            {([['1', t.p1], ['2', t.p2], ['3', t.p3]] as [Process, string][]).map(([k, label]) => (
              <button key={k} type="button" role="radio" aria-checked={it.process === k} className={`${m.choice} ${it.process === k ? m.on : ''}`} onClick={() => setItem(i, { process: k })}>{label}</button>
            ))}
          </div>
          {a.items.length > 1 && <button type="button" className={m.link} onClick={() => setA(prev => ({ ...prev, items: prev.items.filter((_x, k) => k !== i) }))}>{t.remove}</button>}
        </div>
      ))}
      <button type="button" className={rx['secondary-button']} disabled={a.items.length >= MAX_ITEMS} onClick={() => setA(prev => ({ ...prev, items: prev.items.concat({ name: '', ingredients: '', process: '' }) }))}>{t.add}</button>
      <div className={m.field} role="group" aria-label={t.menuFile}>{t.menuFile}<PhotoPick id="hq-menu" accept=".pdf,.jpg,.jpeg,.png" fileName={menu && menu.name} onPick={list => setMenu(list && list[0] ? list[0] : undefined)} /></div>
      <label className={m.field} htmlFor="hq-pack">{t.packaging}<textarea id="hq-pack" maxLength={600} value={a.packaging} onChange={e => setA({ ...a, packaging: e.target.value })} /></label>
      <label className={m.field} htmlFor="hq-sup">{t.supplier}<input id="hq-sup" type="text" maxLength={600} value={a.supplier} onChange={e => setA({ ...a, supplier: e.target.value })} /></label>
      <label className={m.field} htmlFor="hq-shelf">{t.shelf}<input id="hq-shelf" type="text" maxLength={600} value={a.shelfLife} onChange={e => setA({ ...a, shelfLife: e.target.value })} /></label>
      <fieldset style={{ border: 0, padding: 0, margin: 0 }}>
        <legend className={m.part} style={{ marginBottom: 8 }}>{t.storage}</legend>
        {([['chilled', t.chilled], ['frozen', t.frozen], ['room', t.room]] as [string, string][]).map(([k, label]) => (
          <label key={k} className={m.check} style={{ marginBottom: 8 }}>
            <input type="checkbox" checked={a.storage.indexOf(k) >= 0} onChange={e => setA(prev => ({ ...prev, storage: e.target.checked ? prev.storage.concat(k) : prev.storage.filter(x => x !== k) }))} /><span>{label}</span>
          </label>
        ))}
      </fieldset>
      <label className={m.field} htmlFor="hq-note">{t.note}<textarea id="hq-note" maxLength={600} value={a.storageNote} onChange={e => setA({ ...a, storageNote: e.target.value })} /></label>
      {errors.length > 0 && <p className={m.err} role="alert">{errors.join(' ')}</p>}
      <div className={m.nav}><span /><button type="submit" className={rx['primary-button']} disabled={busy}>{busy ? t.sending : t.send}</button></div>
    </form>
  );
}
