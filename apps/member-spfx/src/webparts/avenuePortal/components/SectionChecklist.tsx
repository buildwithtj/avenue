import * as React from 'react';
import { type Answer, missingPhotos, photoError, requiredPhotoSlots } from '../../../avenue/checkin';
import type { IChecklistQuestion } from '../../../avenue/contracts';
import {
  STORAGE_KEY, STRUCTURED, applies, parseQuestion, storageError, choices, criticalNeedsNote, emptyState, fieldErrors, itemDone, sectionProgress, sectionsOf, validateStructured,
  type IParsedQuestion, type ISessionField, type IStructuredState, type ISection, type StructuredKind
} from '../../../avenue/checklistModel';
import { ATTEST_LEAD, ATTEST_TITLE, PROTOCOL, RECORD_NOTE, answerHeading, itemNumber, partDoc, sectionDoc, splitSection } from '../../../avenue/checklistDoc';
import { WaveLoader } from './Loaders';
import { useReducedMotion } from './motion';
import CheckInPhotos, { StorageDeclaration, type Photo } from './CheckInPhotos';
import m from './ChecklistTable.module.scss';

export interface ISectionChecklistProps {
  kind: StructuredKind;
  /** Questions of this kind, in order. */
  questions: IChecklistQuestion[];
  /** `photos`: Check-In / Check-Out photos per slot (item number or "issue"); empty for the event checklists. */
  onSend: (st: IStructuredState, photos: Record<string, Photo[]>) => void;
  sending: boolean;
  /** A booking or event is chosen: sending is allowed. */
  canSend: boolean;
  sendLabel?: string;
  /** Read-only session facts Avenue already knows (Member / Business Name, Date, check-in time), shown in the header table. */
  facts?: { label: string; value: string }[];
  /** Header fields filled from the member's records (fields marked fromData). Each shows only when its data is present (Part 2 §6.2). */
  fromData?: { permitNo?: string; fsms?: { name: string; certNo: string }[] };
}

function Field(props: { f: ISessionField; value: string; invalid: boolean; onChange: (v: string) => void }): React.ReactElement {
  const { f, value } = props;
  const id: string = `sc-${f.key}`;
  const label: string = `${f.docLabel || f.label}${f.required ? '' : ' (optional)'}`;
  return (
    <label className={m.cell} htmlFor={id}>
      <span className={m.cellLabel}>{label}:</span>
      {f.kind === 'select'
        ? <select id={id} value={value} aria-invalid={props.invalid} onChange={e => props.onChange(e.target.value)}><option value="">Choose</option>{(f.options || []).map(o => <option key={o} value={o}>{o}</option>)}</select>
        : f.kind === 'long'
          ? <textarea id={id} rows={2} value={value} maxLength={f.max} aria-invalid={props.invalid} onChange={e => props.onChange(e.target.value)} />
          : <input id={id} type="text" value={value} maxLength={f.max} aria-invalid={props.invalid} onChange={e => props.onChange(e.target.value)} />}
    </label>
  );
}

interface IRowProps {
  p: IParsedQuestion;
  no: string;
  answer: Answer | undefined;
  note: string;
  value: string;
  /** Validation was asked for (Send pressed): unanswered rows show it. */
  shown: boolean;
  onAnswer: (id: number, a: Answer) => void;
  onNote: (id: number, v: string) => void;
  onValue: (id: number, v: string) => void;
}

/** One document row: ✓ | # | Item / Question | answer | Notes. Memoised: answering one row re-renders only that row. */
const Row = React.memo(function Row(props: IRowProps): React.ReactElement {
  const { p, answer, note, value } = props;
  const st: IStructuredState = { answers: answer ? { [p.id]: answer } : {}, notes: { [p.id]: note }, values: { [p.id]: value }, session: {} };
  const done: boolean = itemDone(p, st);
  const needNote: boolean = criticalNeedsNote(p, st);
  const fail: boolean = answer === 'No';
  const qid: string = `sc-q-${p.id}`;
  const reading = (
    <span className={m.reading}>
      {p.type === 'tf' && <span>Temp:</span>}
      <input type="text" inputMode="decimal" maxLength={8} value={answer === 'N/A' ? '' : value} disabled={answer === 'N/A'} placeholder={answer === 'N/A' ? 'N/A' : ''}
        aria-label={`Reading in ${p.unit} for item ${props.no || ''}`.trim()} title={answer === 'N/A' ? 'No reading needed when the item is N/A' : undefined}
        onChange={e => props.onValue(p.id, e.target.value)} />
      <span>{p.unit}</span>
    </span>
  );
  return (
    <tr className={`${m.row} ${fail ? m.isFail : ''} ${props.shown && !done ? m.isMissing : ''}`} data-item={p.id}>
      <td className={m.tick} aria-hidden="true">{needNote ? <b className={m.tickWarn}>!</b> : done ? <b className={m.tickOn}>✓</b> : <i className={m.tickBox} />}</td>
      <td className={m.num}>{props.no}</td>
      <td className={m.q} id={qid}>{p.critical && <span className={m.crit}>● CRITICAL</span>}{p.text}</td>
      <td className={m.ans}>
        {p.unit && reading}
        <span className={m.opts} role="radiogroup" aria-labelledby={qid}>
          {choices(p.type).map(c => (
            <label key={c.label} className={`${m.opt} ${c.value === 'No' ? m.optNo : c.value === 'N/A' ? m.optNa : m.optYes}`}>
              <input type="radio" name={`sc-r-${p.id}`} checked={answer === c.value} onChange={() => props.onAnswer(p.id, c.value)} />
              <span>{p.type === 'yn' ? c.label.toUpperCase() : c.label}</span>
            </label>
          ))}
        </span>
      </td>
      <td className={m.notes}>
        <input type="text" maxLength={500} value={note} aria-label={`Notes for item ${props.no || ''}${needNote ? ' (required)' : ''}`.trim()} aria-invalid={needNote}
          placeholder={needNote ? 'Required: what did you find?' : 'Notes'} onChange={e => props.onNote(p.id, e.target.value)} />
      </td>
    </tr>
  );
});

const PART2_LAST: RegExp = /^2[A-H]$/;

/**
 * Structured checklist laid out like the client's paper document: the session information table, then each part (dark heading
 * and note) and each section as a compact table (✓, #, Item / Question, Response / Result / Temperature, Notes), then, for the
 * exit, the attestation and sign-off. Every item is required; a critical item answered NO / Fail needs a note and is listed at
 * the end so the member tells Flavors staff. A sticky bar shows progress and jumps to a section. Below 600 px each row stacks.
 */
export default function SectionChecklist(props: ISectionChecklistProps): React.ReactElement {
  const cfg = STRUCTURED[props.kind];
  const reduced: boolean = useReducedMotion();
  const sections: ISection[] = React.useMemo(() => sectionsOf(props.questions), [props.questions]);
  const numbered: boolean = props.kind === 'Entry' || props.kind === 'Exit';
  const numberOf: Map<number, string> = React.useMemo(() => {
    const out: Map<number, string> = new Map();
    let i: number = 0;
    props.questions.forEach(q => { i += 1; out.set(q.id, numbered ? itemNumber(q.order) || String(i) : String(i)); });
    return out;
  }, [props.questions, numbered]);
  const fsms: { name: string; certNo: string }[] = (props.fromData && props.fromData.fsms) || [];
  const permitNo: string = ((props.fromData && props.fromData.permitNo) || '').trim();
  const [st, setSt] = React.useState<IStructuredState>(() => ({ ...emptyState(), session: (permitNo ? { permitNo } : {}) as Record<string, string> }));
  const [shown, setShown] = React.useState<boolean>(false);
  const [photos, setPhotos] = React.useState<Record<string, Photo[]>>({});
  // Part 2 §6.3: Check-Out items 74 to 79 need a photo (by the client's item number); counts decide, the source checks again.
  const required: { no: string; text: string }[] = React.useMemo(() => props.kind !== 'Exit' ? [] : requiredPhotoSlots(props.questions)
    .map(no => ({ no, text: parseQuestion(props.questions.filter(q => numberOf.get(q.id) === no)[0]).text })), [props.questions, props.kind, numberOf]);
  const counts: Record<string, number> = {};
  Object.keys(photos).forEach(k => { counts[k] = photos[k].length; });
  const noPhoto: string[] = props.kind === 'Exit' ? missingPhotos(props.questions, counts) : [];
  const root: React.RefObject<HTMLDivElement> = React.useRef<HTMLDivElement>(null);

  const onAnswer = React.useCallback((id: number, a: Answer) => setSt(prev => ({ ...prev, answers: { ...prev.answers, [id]: a } })), []);
  const onNote = React.useCallback((id: number, v: string) => setSt(prev => ({ ...prev, notes: { ...prev.notes, [id]: v } })), []);
  const onValue = React.useCallback((id: number, v: string) => setSt(prev => ({ ...prev, values: { ...prev.values, [id]: v } })), []);
  const setSession = (key: string, v: string): void => setSt(prev => ({ ...prev, session: { ...prev.session, [key]: v } }));

  const progress = sections.map(s => sectionProgress(s, st));
  const all: number = progress.reduce((n, x) => n + x.total, 0);
  const done: number = progress.reduce((n, x) => n + x.answered, 0);
  const problems: string[] = validateStructured(props.kind, props.questions, st)
    .concat(fsms.length > 0 && !(st.session.fsmName || '').trim() ? ['Choose the FSM on duty.'] : [])
    .concat(noPhoto.length > 0 ? [photoError(noPhoto)] : []);
  const fails: { no: string; text: string; critical: boolean }[] = [];
  sections.forEach(s => s.items.forEach(p => { if (applies(p, st) && st.answers[p.id] === 'No') { fails.push({ no: numberOf.get(p.id) || '', text: p.text, critical: p.critical }); } }));
  const criticalFails: number = fails.filter(f => f.critical).length;
  const secId = (i: number): string => `sc-sec-${props.kind}-${i}`;

  const scrollTo = (el: Element | null): void => {
    if (!el) { return; }
    if ((el as HTMLElement).scrollIntoView) { (el as HTMLElement).scrollIntoView({ behavior: reduced ? 'auto' : 'smooth', block: 'start' }); }
    const focus: HTMLElement | null = el.querySelector('input, select, textarea');
    if (focus) { focus.focus({ preventScroll: true }); }
  };
  const send = (): void => {
    if (problems.length > 0) {
      setShown(true);
      // Take the member to the first thing missing: a header field, else the first unfinished row, else the sign-off.
      const badHead: ISessionField | undefined = cfg.head.filter(f => fieldErrors([f], st.session).length > 0 || (f.key === 'fsmName' && fsms.length > 0 && !(st.session.fsmName || '').trim()))[0];
      const badRow: IParsedQuestion | undefined = sections.reduce<IParsedQuestion[]>((a, s) => a.concat(s.items), []).filter(p => applies(p, st) && (!itemDone(p, st) || criticalNeedsNote(p, st)))[0];
      const el: Element | null = !root.current ? null : badHead ? root.current.querySelector(`#sc-${badHead.key}`)?.closest('label') || null
        : badRow ? root.current.querySelector(`[data-item="${badRow.id}"]`)
        : noPhoto.length > 0 ? root.current.querySelector(`[data-photo-item="${noPhoto[0]}"]`)
        : cfg.storage && storageError(st.session[STORAGE_KEY]) ? root.current.querySelector('[data-storage]') : root.current.querySelector('[aria-label="Sign-off"]');
      scrollTo(el);
      return;
    }
    props.onSend(st, photos);
  };

  let lastPart: string = '';
  return (
    <div className={m.wrap} ref={root}>
      <div className={m.bar}>
        <span className={m.count} role="status">{done} of {all} items answered</span>
        <span className={m.meter} role="progressbar" aria-valuemin={0} aria-valuemax={all} aria-valuenow={done} aria-label="Checklist progress"><i style={{ transform: `scaleX(${all ? done / all : 0})` }} /></span>
        {sections.length > 1 && (
          <select className={m.jump} aria-label="Go to section" value="" onChange={e => { const i: number = Number(e.target.value); scrollTo(document.getElementById(secId(i))); }}>
            <option value="" disabled>Go to section</option>
            {sections.map((s, i) => <option key={s.key} value={i}>{s.title} ({progress[i].answered}/{progress[i].total})</option>)}
          </select>
        )}
      </div>

      {cfg.head.length > 0 && (
        <section className={m.block} aria-label="Session information">
          <h4 className={m.part}>{props.kind === 'Entry' ? 'MEMBER SESSION INFORMATION' : 'SESSION INFORMATION'}</h4>
          <div className={m.grid} data-head="">
            {(props.facts || []).map(f => <div key={f.label} className={m.cell}><span className={m.cellLabel}>{f.label}:</span><span className={m.fact}>{f.value}</span></div>)}
            {cfg.head.map(f => !f.fromData
              ? <Field key={f.key} f={f} value={st.session[f.key] || ''} invalid={shown && fieldErrors([f], st.session).length > 0} onChange={v => setSession(f.key, v)} />
              : f.key === 'permitNo' ? (permitNo ? <div key={f.key} className={m.cell}><span className={m.cellLabel}>{f.docLabel}:</span><span className={m.fact}>{permitNo}</span></div> : null)
              : f.key === 'fsmName' ? (fsms.length > 0 ? (
                <label key={f.key} className={m.cell} htmlFor={`sc-${f.key}`}>
                  <span className={m.cellLabel}>{f.docLabel}:</span>
                  <select id={`sc-${f.key}`} value={st.session.fsmName || ''} aria-invalid={shown && !(st.session.fsmName || '').trim()}
                    onChange={e => { const pick = fsms.filter(x => x.name === e.target.value)[0]; setSt(prev => ({ ...prev, session: { ...prev.session, fsmName: pick ? pick.name : '', fsmCert: pick ? pick.certNo : '' } })); }}>
                    <option value="">Choose</option>{fsms.map(x => <option key={x.name} value={x.name}>{x.name}</option>)}
                  </select>
                </label>) : null)
              : f.key === 'fsmCert' ? (fsms.length > 0 ? <div key={f.key} className={m.cell}><span className={m.cellLabel}>{f.docLabel}:</span><span className={m.fact}>{st.session.fsmCert || '—'}</span></div> : null)
              : null)}
          </div>
        </section>
      )}

      {sections.map((sec, i) => {
        const pd = partDoc(sec.part);
        const showPart: boolean = sec.part !== lastPart;
        lastPart = sec.part;
        const { code, name } = splitSection(sec.title);
        const sd = sectionDoc(sec.title);
        const off: boolean = !!sd.lastPerson && st.session.lastPerson !== 'yes';
        const next: ISection | undefined = sections[i + 1];
        const protocolHere: boolean = numbered && PART2_LAST.test(code) && !(next && PART2_LAST.test(splitSection(next.title).code));
        return (
          <React.Fragment key={sec.key}>
            {showPart && sec.part && (
              <div className={m.partBlock}>
                <h4 className={m.part}>{pd ? pd.title : sec.part}</h4>
                {pd && <p className={m.note}>{pd.note}</p>}
                {pd && pd.warn && <p className={m.warn}>⚠ {pd.warn}</p>}
              </div>
            )}
            <section className={m.block} id={secId(i)} aria-labelledby={`${secId(i)}-h`}>
              <h5 className={m.secHead} id={`${secId(i)}-h`}>{code && <span className={m.code}>{code}</span>}<span className={m.secName}>{name}</span><span className={m.secCount}>{progress[i].answered}/{progress[i].total}</span></h5>
              {sd.note && <p className={m.note}>{sd.note}</p>}
              {sd.warn && <p className={m.warn}>⚠ {sd.warn}</p>}
              {sd.lastPerson && (
                <label className={m.toggle}>
                  <input type="checkbox" checked={st.session.lastPerson === 'yes'} onChange={e => setSession('lastPerson', e.target.checked ? 'yes' : '')} />
                  <span>I am the last person on-site</span>
                </label>
              )}
              {off ? <p className={m.skip}>Only for the last person on-site. Tick the box above if that is you.</p> : (
                <table className={m.table}>
                  <colgroup><col className={m.cTick} /><col className={m.cNum} /><col /><col className={m.cAns} /><col className={m.cNotes} /></colgroup>
                  <thead><tr><th scope="col"><span aria-hidden="true">✓</span><span className={m.sr}>Done</span></th><th scope="col">#</th><th scope="col">Item / Question</th><th scope="col">{answerHeading(sec.items.map(p => p.type))}</th><th scope="col">Notes</th></tr></thead>
                  <tbody>
                    {sec.items.map(p => (
                      <Row key={p.id} p={p} no={numberOf.get(p.id) || ''} answer={st.answers[p.id]} note={st.notes[p.id] || ''} value={st.values[p.id] || ''} shown={shown}
                        onAnswer={onAnswer} onNote={onNote} onValue={onValue} />
                    ))}
                  </tbody>
                </table>
              )}
            </section>
            {protocolHere && (
              <aside className={m.protocol} aria-label="Flavors 3-Step Cleaning Protocol">
                <strong>{PROTOCOL.title}</strong>
                <ul>{PROTOCOL.lines.map(l => <li key={l}>{l}</li>)}</ul>
              </aside>
            )}
          </React.Fragment>
        );
      })}

      {cfg.issue && (
        <CheckInPhotos kind={props.kind === 'Exit' ? 'Exit' : 'Entry'} required={required} photos={photos} shown={shown}
          onChange={(slot, files) => setPhotos(prev => ({ ...prev, [slot]: files }))} note={st.session.issueNote || ''} onNote={v => setSession('issueNote', v)} />
      )}
      {cfg.storage && <StorageDeclaration value={st.session[STORAGE_KEY] || ''} onChange={v => setSession(STORAGE_KEY, v)} invalid={shown && !!storageError(st.session[STORAGE_KEY])} />}

      {(cfg.attest || cfg.foot.length > 0) && (
        <section className={m.block} aria-label="Sign-off">
          <h4 className={m.part}>{cfg.attest ? ATTEST_TITLE : 'SIGN-OFF'}</h4>
          {cfg.attest && (
            <>
              <p className={m.note}>{ATTEST_LEAD}</p>
              <ul className={m.attest}>{cfg.attest.map(x => <li key={x}>{x}</li>)}</ul>
              <label className={m.toggle}>
                <input type="checkbox" checked={st.session.attested === 'yes'} aria-invalid={shown && st.session.attested !== 'yes'} onChange={e => setSession('attested', e.target.checked ? 'yes' : '')} />
                <span>I attest to all of the statements above.</span>
              </label>
            </>
          )}
          <div className={m.grid}>
            {(cfg.attest ? props.facts || [] : []).map(f => <div key={f.label} className={m.cell}><span className={m.cellLabel}>{f.label}:</span><span className={m.fact}>{f.value}</span></div>)}
            {cfg.foot.map(f => <Field key={f.key} f={f} value={st.session[f.key] || ''} invalid={shown && fieldErrors([f], st.session).length > 0} onChange={v => setSession(f.key, v)} />)}
          </div>
          {cfg.attest && <p className={m.note}>{RECORD_NOTE}</p>}
        </section>
      )}

      <div className={m.end}>
        {fails.length > 0 && (
          <div className={criticalFails ? m.alert : m.note} role={criticalFails ? 'alert' : undefined}>
            <strong>{fails.length} item{fails.length === 1 ? '' : 's'} answered NO or Fail{criticalFails ? `, ${criticalFails} critical: tell Flavors staff now. If a critical item cannot be corrected, do not proceed.` : '. Flavors staff can see every answer.'}</strong>
            <ul className={m.attest}>{fails.map(f => <li key={f.no + f.text}>{f.no ? `${f.no}. ` : ''}{f.critical ? '● CRITICAL ' : ''}{f.text}</li>)}</ul>
          </div>
        )}
        {shown && problems.length > 0 && <p className={m.err} role="alert">{problems.join(' ')}</p>}
        <div className={m.actions}>
          <span className={m.count}>{done} of {all} answered</span>
          <button type="button" className={m.send} disabled={props.sending || !props.canSend} onClick={send}>
            {props.sending ? <><WaveLoader />Sending…</> : props.sendLabel || 'Send Checklist'}
          </button>
        </div>
        {!props.canSend && <p className={m.note}>Choose a reservation above to send this checklist.</p>}
      </div>
    </div>
  );
}
