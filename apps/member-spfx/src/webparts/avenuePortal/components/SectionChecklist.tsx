import * as React from 'react';
import { type Answer, missingPhotos, photoError, requiredPhotoSlots } from '../../../avenue/checkin';
import type { IChecklistQuestion } from '../../../avenue/contracts';
import {
  STORAGE_KEY, STRUCTURED, applies, parseQuestion, storageError, choices, criticalNeedsNote, emptyState, fieldErrors, itemDone, sectionsOf, validateStructured,
  type IParsedQuestion, type ISessionField, type IStructuredState, type ISection, type StructuredKind
} from '../../../avenue/checklistModel';
import { answerHeading, itemNumber, splitSection, titleCase } from '../../../avenue/checklistDoc';
import { checklistText, withClientName as full } from '../../../avenue/checklistText';
import { NONE_ON_DUTY } from '../../../avenue/checkin';
import { WaveLoader } from './Loaders';
import { CRITICAL_CONSEQUENCE, firstOpen, gate, readingState, reviewFlags, summaryLine, totals } from '../../../avenue/checklistFlow';
import { RefIcon } from './RefUi';
import TickAnswer from './TickAnswer';
import { useReducedMotion } from './motion';
import CheckInPhotos, { StorageDeclaration, type Photo } from './CheckInPhotos';
import m from './ChecklistTable.module.scss';
import { CLIENT_NAME } from '../../../avenue/copy';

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
  /** The member's answers are collected, not sent here: the last step reads `sendLabel` (default Continue) and hands the state up. */
  collect?: boolean;
  /** Collect mode: answers kept so far (the member came back), reported on every change, and what Back does on the first section. */
  initial?: { st: IStructuredState; photos: Record<string, Photo[]> };
  onDraft?: (st: IStructuredState, photos: Record<string, Photo[]>) => void;
  onBack?: () => void;
  /** Read-only session facts Avenue already knows (Member / Business Name, Date, check-in time), shown in the header table. */
  facts?: { label: string; value: string }[];
  /** Header fields filled from the member's records (fields marked fromData). Each shows only when its data is present (Part 2 §6.2). */
  fromData?: { permitNo?: string; fsms?: { name: string; certNo: string }[]; fsmError?: boolean; teamOn?: boolean };
  /** Session values known before the member starts (Check-Out: the signature starts as the member's own name; still editable). */
  prefill?: Record<string, string>;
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

/** One document item: number and text, the YES / NO (or PASS / FAIL / N/A) tick boxes on the right, the reading, the note. Memoised: answering one item re-renders only it. */
const Row = React.memo(function Row(props: IRowProps): React.ReactElement {
  const { p, answer, note, value } = props;
  const st: IStructuredState = { answers: answer ? { [p.id]: answer } : {}, notes: { [p.id]: note }, values: { [p.id]: value }, session: {} };
  const done: boolean = itemDone(p, st);
  const needNote: boolean = criticalNeedsNote(p, st);
  const fail: boolean = answer === 'No';
  const qid: string = `sc-q-${p.id}`;
  const rs = p.unit && answer !== 'N/A' ? readingState(p, value) : undefined;
  return (
    <li className={`${m.item} ${fail ? m.isFail : ''} ${props.shown && !done ? m.isMissing : ''}`} data-item={p.id}>
      <div className={m.itemText}>
        <span className={m.itemNo}>{props.no}</span>
        <span className={m.itemQ} id={qid}>{p.critical && <span className={m.crit}><RefIcon name="triangle-alert" size={16} /><span className={m.sr}>Critical. </span></span>}{full(p.text)}</span>
      </div>
      <TickAnswer label={`Answer for item ${props.no || p.id}`} value={answer} onChange={a => props.onAnswer(p.id, a)} choices={choices(p.type)} />
      {p.unit && (
        <span className={m.reading}>
          {p.type === 'tf' && <span>Temp:</span>}
          <input type="text" inputMode="decimal" maxLength={8} value={answer === 'N/A' ? '' : value} disabled={answer === 'N/A'} placeholder={answer === 'N/A' ? 'N/A' : ''}
            aria-label={`Reading in ${p.unit} for item ${props.no || ''}`.trim()} title={answer === 'N/A' ? 'No reading needed when the item is N/A' : undefined}
            onChange={e => props.onValue(p.id, e.target.value)} />
          <span>{p.unit}</span>
          {rs && <b className={rs === 'in' ? m.rIn : m.rOut} role="status">{rs === 'in' ? 'In range' : 'Out of range'}</b>}
        </span>
      )}
      {p.critical && fail && <p className={m.consequence} role="status">{CRITICAL_CONSEQUENCE}</p>}
      <input className={m.noteIn} type="text" maxLength={500} value={note} aria-label={`Notes for item ${props.no || ''}${needNote ? ' (required)' : ''}`.trim()} aria-invalid={needNote}
        placeholder={needNote ? 'Required: what did you find?' : 'Notes'} onChange={e => props.onNote(p.id, e.target.value)} />
    </li>
  );
});

/** The column heads for a type's choices, as rendered before: YES / NO in capitals, Pass / Fail / N/A as they are. */
const heads = (type: IParsedQuestion['type']): string => choices(type).map(c => (type === 'yn' ? c.label.toUpperCase() : c.label)).join('|');

const PART2_LAST: RegExp = /^2[A-H]$/;
const LEAVE_MS: number = 180;

/**
 * Structured checklist, one section at a time (developer, 7 Dec 2026): a progress header (section N of M, X of Y answered, a bar that
 * scales), the section's items, Back and Next (Next waits for every item and says why), completed sections as a one-line summary that
 * reopens, then a Review step that lists every No / Fail / out-of-range reading (critical first) before Send. The document's headings,
 * notes and wording are unchanged; every item stays required and a critical No still needs a note. Submit logic and data shape are untouched.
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
  // Exactly one FSM on file: chosen for the member (shown read-only), so nothing is asked (developer, 8 Dec 2026).
  const onlyFsm: { name: string; certNo: string } | undefined = fsms.length === 1 ? fsms[0] : undefined;
  const [st, setSt] = React.useState<IStructuredState>(() => (props.initial ? props.initial.st : {
    ...emptyState(),
    session: { ...(props.prefill || {}), ...(permitNo ? { permitNo } : {}), ...(onlyFsm ? { fsmName: onlyFsm.name, fsmCert: onlyFsm.certNo } : {}) } as Record<string, string>
  }));
  const [shown, setShown] = React.useState<boolean>(false);
  const [photos, setPhotos] = React.useState<Record<string, Photo[]>>(() => (props.initial ? props.initial.photos : {}));
  const [step, setStep] = React.useState<number>(() => (props.initial ? firstOpen(sections, props.initial.st) : 0));
  React.useEffect(() => { if (props.onDraft) { props.onDraft(st, photos); } }, [st, photos]);
  const [dir, setDir] = React.useState<1 | -1>(1);
  const [leaving, setLeaving] = React.useState<boolean>(false);
  const timer: React.MutableRefObject<number | undefined> = React.useRef<number | undefined>();
  React.useEffect(() => () => window.clearTimeout(timer.current), []);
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

  // Client 24 Dec 2026: the FSM on Duty answer is required; "None on duty" is an answer, is never blocked and is sent to management.
  const needFsm: boolean = !!props.fromData && !props.fromData.fsmError && cfg.head.some(f => f.key === 'fsmName') && !(st.session.fsmName || '').trim();
  const M: number = sections.length;
  const review: boolean = step >= M;
  const tot = totals(sections, st);
  const sendState: IStructuredState = st;
  const problems: string[] = validateStructured(props.kind, props.questions, sendState)
    .concat(needFsm ? ['Choose the FSM on duty.'] : [])
    .concat(noPhoto.length > 0 ? [photoError(noPhoto)] : []);
  const flags = reviewFlags(sections, st, id => numberOf.get(id) || '');
  const criticalFails: number = flags.filter(f => f.critical && f.why !== 'Out of range').length;
  const secId = (i: number): string => `sc-sec-${props.kind}-${i}`;

  const go = (to: number): void => {
    const target: number = Math.max(0, Math.min(M, to));
    if (target === step || leaving) { return; }
    const d: 1 | -1 = target > step ? 1 : -1;
    const land = (): void => {
      setDir(d); setStep(target); setLeaving(false);
      if (root.current && root.current.scrollIntoView) { root.current.scrollIntoView({ behavior: 'auto', block: 'start' }); }
    };
    if (reduced) { land(); return; }
    setDir(d); setLeaving(true);
    timer.current = window.setTimeout(land, LEAVE_MS);
  };

  const send = (): void => {
    if (problems.length > 0) {
      setShown(true);
      // Take the member to the first thing missing: a section not complete, else a header field, else the sign-off.
      const open: number = firstOpen(sections, st);
      if (open < M) { go(open); return; }
      const badHead: ISessionField | undefined = cfg.head.filter(f => fieldErrors([f], st.session).length > 0 || (f.key === 'fsmName' && needFsm))[0];
      // The header fields are drawn on the first section only.
      if (badHead && step !== 0) { go(0); return; }
      const el: Element | null = !root.current ? null : badHead ? root.current.querySelector(`#sc-${badHead.key}`)?.closest('label') || null
        : noPhoto.length > 0 ? root.current.querySelector(`[data-photo-item="${noPhoto[0]}"]`)
        : cfg.storage && storageError(st.session[STORAGE_KEY]) ? root.current.querySelector('[data-storage]') : root.current.querySelector('[aria-label="Sign-off"]');
      if (el && (el as HTMLElement).scrollIntoView) { (el as HTMLElement).scrollIntoView({ behavior: reduced ? 'auto' : 'smooth', block: 'start' }); }
      const focus: HTMLElement | null = el ? el.querySelector('input, select, textarea') : null;
      if (focus) { focus.focus({ preventScroll: true }); }
      return;
    }
    props.onSend(sendState, photos);
  };

  const sec: ISection | undefined = sections[step];
  const g = sec ? gate(sec, st) : { ok: true, why: '' };
  const tx = checklistText();
  const pd = sec ? tx.part(sec.part) : undefined;
  const firstOfPart: boolean = !!sec && (step === 0 || sections[step - 1].part !== sec.part);
  const { code, name } = sec ? splitSection(sec.title) : { code: '', name: '' };
  const sd = sec ? tx.section(sec.title) : {};
  const off: boolean = !!sd.lastPerson && st.session.lastPerson !== 'yes';
  const next: ISection | undefined = sections[step + 1];
  const protocolHere: boolean = numbered && !!sec && PART2_LAST.test(code) && !(next && PART2_LAST.test(splitSection(next.title).code));
  const stageCls: string = `${m.stage} ${leaving ? (dir === 1 ? m.leaveFwd : m.leaveBack) : dir === 1 ? m.enterFwd : m.enterBack}`;
  const doneBefore: number[] = sections.map((s, i) => i).filter(i => i !== step && gate(sections[i], st).ok && sections[i].items.some(p => applies(p, st)) && i < step);

  return (
    <div className={m.wrap} ref={root}>
      <div className={m.flowHead}>
        <div className={m.flowTop}>
          <span className={m.count}>{review ? 'Review' : `Section ${step + 1} of ${M}`}</span>
          <span className={m.count} role="status">{tot.answered} of {tot.total} answered</span>
        </div>
        <span className={m.meter} role="progressbar" aria-valuemin={0} aria-valuemax={tot.total} aria-valuenow={tot.answered} aria-label="Checklist progress"><i style={{ transform: `scaleX(${tot.total ? tot.answered / tot.total : 0})` }} /></span>
      </div>

      {doneBefore.length > 0 && (
        <ul className={m.doneList} aria-label="Completed sections">
          {doneBefore.map(i => (
            <li key={sections[i].key}>
              <button type="button" className={m.doneRow} onClick={() => go(i)} aria-label={`Reopen ${sections[i].title}`}>
                <span className={m.doneTick}><RefIcon name="check" size={16} /></span>
                <span className={m.doneName}>{splitSection(sections[i].title).code && <span className={m.code}>{splitSection(sections[i].title).code}</span>}{titleCase(splitSection(sections[i].title).name)}</span>
                <span className={m.doneSum}>{summaryLine(sections[i], st)}</span>
              </button>
            </li>
          ))}
        </ul>
      )}

      <div className={stageCls} key={step}>
        {!review && sec && (
          <>
            {step === 0 && cfg.head.length > 0 && (
              <section className={m.block} aria-label="Session information">
                <h4 className={m.part}>{props.kind === 'Entry' ? 'Member Session Information' : 'Session Information'}</h4>
                <div className={m.grid} data-head="">
                  {(props.facts || []).map(f => <div key={f.label} className={m.cell}><span className={m.cellLabel}>{f.label}:</span><span className={m.fact}>{f.value}</span></div>)}
                  {cfg.head.map(f => !f.fromData
                    ? <Field key={f.key} f={f} value={st.session[f.key] || ''} invalid={shown && fieldErrors([f], st.session).length > 0} onChange={v => setSession(f.key, v)} />
                    : f.key === 'permitNo' ? (permitNo ? <div key={f.key} className={m.cell}><span className={m.cellLabel}>{f.docLabel}:</span><span className={m.fact}>{permitNo}</span></div> : null)
                    : f.key === 'fsmName' && props.fromData && props.fromData.fsmError ? (
                      <div key={f.key} className={m.cell}><span className={m.cellLabel}>{f.docLabel}:</span><span className={m.err} role="alert">We could not load your team.</span></div>)
                    : f.key === 'fsmName' && props.fromData ? (
                      <label key={f.key} className={m.cell} htmlFor={`sc-${f.key}`}>
                        <span className={m.cellLabel}>{f.docLabel}:</span>
                        <select id={`sc-${f.key}`} value={st.session.fsmName || ''} aria-invalid={shown && needFsm}
                          onChange={e => { const pick = fsms.filter(x => x.name === e.target.value)[0]; setSt(prev => ({ ...prev, session: { ...prev.session, fsmName: e.target.value, fsmCert: pick ? pick.certNo : '' } })); }}>
                          <option value="">Choose</option>{fsms.map(x => <option key={x.name} value={x.name}>{x.name}</option>)}<option value={NONE_ON_DUTY}>{NONE_ON_DUTY}</option>
                        </select>
                        {shown && needFsm && <span className={m.err} role="alert">Choose the FSM on duty.</span>}
                        {fsms.length === 0 && <span className={m.fact}>No FSM on file.{props.fromData.teamOn ? ' Add one in My Team.' : ''}</span>}
                      </label>)
                    : f.key === 'fsmCert' ? (fsms.length > 0 ? <div key={f.key} className={m.cell}><span className={m.cellLabel}>{f.docLabel}:</span><span className={m.fact}>{st.session.fsmCert || '—'}</span></div> : null)
                    : null)}
                </div>
              </section>
            )}
            {firstOfPart && sec.part && (
              <div className={m.partBlock}>
                <h4 className={m.part}>{full(titleCase(pd && pd.title ? pd.title : sec.part))}</h4>
                {pd && pd.note && <p className={m.note}>{full(pd.note)}</p>}
                {pd && pd.warn && <p className={m.warn}>⚠ {full(pd.warn)}</p>}
              </div>
            )}
            <section className={m.block} id={secId(step)} aria-labelledby={`${secId(step)}-h`}>
              <h5 className={m.secHead} id={`${secId(step)}-h`}>{code && <span className={m.code}>{code}</span>}<span className={m.secName}>{titleCase(name)}</span></h5>
              {sd.note && <p className={m.note}>{full(sd.note)}</p>}
              {sd.warn && <p className={m.warn}>⚠ {full(sd.warn)}</p>}
              {sd.lastPerson && (
                <label className={m.toggle}>
                  <input type="checkbox" checked={st.session.lastPerson === 'yes'} onChange={e => setSession('lastPerson', e.target.checked ? 'yes' : '')} />
                  <span>I am the last person on-site</span>
                </label>
              )}
              {off ? <p className={m.skip}>Only for the last person on-site. Tick the box above if that is you.</p> : (
                <ul className={m.items} aria-label={`${answerHeading(sec.items.map(p => p.type))}, ${name}`}>
                  {sec.items.map((p, i) => [
                    // Column heads once above the rows, again only where the choices change (a section can mix Yes / No and Pass / Fail).
                    (i === 0 || heads(sec.items[i - 1].type) !== heads(p.type)) && (
                      <li key={`h${p.id}`} className={m.tickHeadRow} aria-hidden="true"><span /><span className={m.tickHeads}>{heads(p.type).split('|').map(h => <span key={h}>{h}</span>)}</span></li>
                    ),
                    <Row key={p.id} p={p} no={numberOf.get(p.id) || ''} answer={st.answers[p.id]} note={st.notes[p.id] || ''} value={st.values[p.id] || ''} shown={shown}
                      onAnswer={onAnswer} onNote={onNote} onValue={onValue} />
                  ])}
                </ul>
              )}
            </section>
            {protocolHere && (
              <aside className={m.protocol} aria-label="Flavors Culinary Hub | Hyattsville 3-Step Cleaning Protocol">
                <strong>{full(tx.protocol.title)}</strong>
                <ul>{tx.protocol.lines.map(l => <li key={l}>{full(l)}</li>)}</ul>
              </aside>
            )}
            <div className={m.nav}>
              <button type="button" className={m.back} disabled={step === 0 && !props.onBack} onClick={() => { if (step === 0 && props.onBack) { props.onBack(); } else { go(step - 1); } }}>Back</button>
              <button type="button" className={m.send} disabled={!g.ok} onClick={() => go(step + 1)}>{step === M - 1 ? 'Review' : 'Next'}</button>
            </div>
            {!g.ok && <p className={m.note} role="status">{g.why}</p>}
          </>
        )}

        {review && (
          <>
            <section className={m.block} aria-label="Review">
              <h4 className={m.part}>Review</h4>
              {flags.length === 0 ? <p className={m.note}>Nothing flagged.</p> : (
                <div className={criticalFails ? m.alert : m.note} role={criticalFails ? 'alert' : undefined}>
                  <strong>{flags.length} item{flags.length === 1 ? '' : 's'} flagged{criticalFails ? `, ${criticalFails} critical: tell ${CLIENT_NAME} staff now. If a critical item cannot be corrected, do not proceed.` : '. Flavors Culinary Hub | Hyattsville staff can see every answer.'}</strong>
                  <ul className={m.flagList}>{flags.map(f => (
                    <li key={f.id}>
                      <span className={m.flagText}>{f.critical && <RefIcon name="triangle-alert" size={16} />}{f.no ? `${f.no}. ` : ''}{full(f.text)}</span>
                      <span className={m.flagWhy}>{f.why}</span>
                      <button type="button" className={m.link} onClick={() => go(f.section)} aria-label={`Change item ${f.no || f.id}`}>Change</button>
                    </li>))}
                  </ul>
                </div>
              )}
            </section>

            {cfg.issue && (
              <CheckInPhotos kind={props.kind === 'Exit' ? 'Exit' : 'Entry'} required={required} photos={photos} shown={shown}
                onChange={(slot, files) => setPhotos(prev => ({ ...prev, [slot]: files }))} note={st.session.issueNote || ''} onNote={v => setSession('issueNote', v)} />
            )}
            {cfg.storage && <StorageDeclaration value={st.session[STORAGE_KEY] || ''} onChange={v => setSession(STORAGE_KEY, v)} invalid={shown && !!storageError(st.session[STORAGE_KEY])} />}

            {(cfg.attest || cfg.foot.length > 0) && (
              <section className={m.block} aria-label="Sign-off">
                <h4 className={m.part}>{full(titleCase(cfg.attest ? tx.attestTitle : 'Sign-Off'))}</h4>
                {cfg.attest && (
                  <>
                    <p className={m.note}>{full(tx.attestLead)}</p>
                    <ul className={m.attest}>{tx.attest.map(x => <li key={x}>{full(x)}</li>)}</ul>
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
                {cfg.attest && <p className={m.note}>{full(tx.recordNote)}</p>}
              </section>
            )}

            <div className={m.end}>
              {shown && problems.length > 0 && <p className={m.err} role="alert">{problems.join(' ')}</p>}
              <div className={m.nav}>
                <button type="button" className={m.back} disabled={props.sending} onClick={() => go(M - 1)}>Back</button>
                <button type="button" className={m.send} disabled={props.sending || !props.canSend} onClick={send}>
                  {props.sending ? <><WaveLoader />Sending…</> : props.sendLabel || (props.collect ? 'Continue' : 'Send Checklist')}
                </button>
              </div>
              {!props.canSend && <p className={m.note}>Choose a reservation above to send this checklist.</p>}
            </div>
          </>
        )}
      </div>
    </div>
  );
}
