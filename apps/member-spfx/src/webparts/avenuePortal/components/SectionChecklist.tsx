import * as React from 'react';
import type { Answer } from '../../../avenue/checkin';
import type { IChecklistQuestion } from '../../../avenue/contracts';
import {
  STRUCTURED, choices, criticalFailed, criticalNeedsNote, emptyState, fieldErrors, sectionProgress, sectionsOf, validateStructured,
  type ISessionField, type IStructuredState, type ISection, type StructuredKind
} from '../../../avenue/checklistModel';
import rx from './Ref.module.scss';
import { WaveLoader } from './Loaders';
import m from './Checklist29.module.scss';

export interface ISectionChecklistProps {
  kind: StructuredKind;
  /** Questions of this kind, in order. */
  questions: IChecklistQuestion[];
  onSend: (st: IStructuredState) => void;
  sending: boolean;
  /** A booking or event is chosen: sending is allowed. */
  canSend: boolean;
  sendLabel?: string;
}

type Step = { t: 'head' } | { t: 'sec'; i: number } | { t: 'end' };

function Field(props: { f: ISessionField; value: string; onChange: (v: string) => void }): React.ReactElement {
  const { f, value } = props;
  const id: string = `sc-${f.key}`;
  return (
    <label className={m.field} htmlFor={id}>{f.label}{f.required ? '' : ' (optional)'}
      {f.kind === 'select'
        ? <select id={id} value={value} onChange={e => props.onChange(e.target.value)}><option value="">Choose</option>{(f.options || []).map(o => <option key={o} value={o}>{o}</option>)}</select>
        : f.kind === 'long'
          ? <textarea id={id} value={value} maxLength={f.max} onChange={e => props.onChange(e.target.value)} />
          : <input id={id} type="text" value={value} maxLength={f.max} onChange={e => props.onChange(e.target.value)} />}
    </label>
  );
}

/**
 * Structured checklist: a header step (when the kind has header fields), one step per section with its own progress, then a
 * review and sign-off step. A critical item answered No needs a note and shows a "tell Flavors staff" message; until then neither
 * the section nor the checklist can be finished. State lives here; the parent only receives it on send.
 */
export default function SectionChecklist(props: ISectionChecklistProps): React.ReactElement {
  const cfg = STRUCTURED[props.kind];
  const sections: ISection[] = React.useMemo(() => sectionsOf(props.questions), [props.questions]);
  const steps: Step[] = React.useMemo(() => (cfg.head.length ? [{ t: 'head' } as Step] : []).concat(sections.map((_s, i) => ({ t: 'sec', i }) as Step), [{ t: 'end' }]), [cfg, sections]);
  const [st, setSt] = React.useState<IStructuredState>(emptyState);
  const [step, setStep] = React.useState<number>(0);
  const [openNote, setOpenNote] = React.useState<Record<number, boolean>>({});
  const [shown, setShown] = React.useState<boolean>(false);
  const top: React.RefObject<HTMLDivElement> = React.useRef<HTMLDivElement>(null);

  const all = sections.reduce((n, s) => n + s.items.length, 0);
  const done: number = sections.reduce((n, s) => n + sectionProgress(s, st).answered, 0);
  const cur: Step = steps[Math.min(step, steps.length - 1)];
  const go = (to: number): void => { setStep(Math.max(0, Math.min(steps.length - 1, to))); setShown(false); if (top.current && top.current.scrollIntoView) { top.current.scrollIntoView({ block: 'start' }); } };
  const setAnswer = (id: number, a: Answer): void => setSt(prev => ({ ...prev, answers: { ...prev.answers, [id]: a } }));
  const setSession = (key: string, v: string): void => setSt(prev => ({ ...prev, session: { ...prev.session, [key]: v } }));

  const headErrors: string[] = fieldErrors(cfg.head, st.session);
  const problems: string[] = validateStructured(props.kind, props.questions, st);
  const fails: { sec: string; text: string; critical: boolean }[] = [];
  sections.forEach(s => s.items.forEach(p => { if (st.answers[p.id] === 'No') { fails.push({ sec: s.title, text: p.text, critical: p.critical }); } }));
  const criticalFails: number = fails.filter(f => f.critical).length;
  const label: string = cur.t === 'head' ? 'Session information' : cur.t === 'end' ? 'Review and sign-off' : sections[cur.i].title;
  const partName: string = cur.t === 'sec' ? sections[cur.i].part : '';
  const secNo: string = cur.t === 'sec' ? `Section ${cur.i + 1} of ${sections.length}` : cur.t === 'head' ? 'Before you start' : 'Last step';

  const sectionStep = (s: ISection): React.ReactElement => {
    const sp = sectionProgress(s, st);
    return (
      <>
        <ul className={m.list}>
          {s.items.map(p => {
            const a: Answer | undefined = st.answers[p.id];
            const fail: boolean = criticalFailed(p, st);
            const note: string = st.notes[p.id] || '';
            const noteOpen: boolean = !!openNote[p.id] || note.length > 0 || fail;
            return (
              <li key={p.id} className={`${m.item} ${p.critical ? m.isCritical : ''} ${a === 'No' ? m.isFail : ''}`} data-item={p.id}>
                <p className={m.text} id={`sc-q-${p.id}`}>{p.critical && <span className={m.crit}>Critical</span>}{p.text}</p>
                <div className={m.choices} role="radiogroup" aria-labelledby={`sc-q-${p.id}`}>
                  {choices(p.type).map(c => (
                    <button key={c.label} type="button" role="radio" aria-checked={a === c.value}
                      className={`${m.choice} ${a === c.value ? (c.value === 'No' ? m.onNo : c.value === 'N/A' ? m.onNa : m.on) : ''}`}
                      onClick={() => setAnswer(p.id, c.value)}>{c.label}</button>
                  ))}
                </div>
                {p.unit && a !== 'N/A' && (
                  <label className={`${m.field} ${m.reading}`} htmlFor={`sc-v-${p.id}`}>Reading ({p.unit})
                    <input id={`sc-v-${p.id}`} type="text" inputMode="decimal" maxLength={8} value={st.values[p.id] || ''} onChange={e => setSt(prev => ({ ...prev, values: { ...prev.values, [p.id]: e.target.value } }))} />
                  </label>
                )}
                {fail && <p className={m.alert} role="alert"><strong>Tell Flavors staff now.</strong> This is a critical item. If it cannot be fixed, do not continue with food preparation. Add a note about what you found.</p>}
                {noteOpen ? (
                  <label className={m.field} htmlFor={`sc-n-${p.id}`}>{fail ? 'Note (required)' : 'Note (optional)'}
                    <textarea id={`sc-n-${p.id}`} maxLength={500} value={note} onChange={e => setSt(prev => ({ ...prev, notes: { ...prev.notes, [p.id]: e.target.value } }))} />
                  </label>
                ) : <button type="button" className={m.link} onClick={() => setOpenNote(prev => ({ ...prev, [p.id]: true }))}>Add a note</button>}
                {criticalNeedsNote(p, st) && shown && <p className={m.err} role="alert">A note is needed on this item.</p>}
              </li>
            );
          })}
        </ul>
        <p className={m.hint} role="status">{sp.answered} of {sp.total} answered in this section{sp.blocked ? `, ${sp.blocked} critical note${sp.blocked === 1 ? '' : 's'} missing` : ''}</p>
      </>
    );
  };

  const nextOk: boolean = cur.t === 'head' ? headErrors.length === 0 : cur.t === 'sec' ? sectionProgress(sections[cur.i], st).complete : true;
  const unfinished: ISection | undefined = sections.filter(s => !sectionProgress(s, st).complete)[0];

  return (
    <div className={m.wrap} ref={top}>
      <div className={m.top}><span>{secNo}</span><span>{done} of {all} items answered</span></div>
      <div className={m.bar} role="progressbar" aria-valuemin={0} aria-valuemax={all} aria-valuenow={done} aria-label="Checklist progress"><i style={{ width: `${all ? (100 * done) / all : 0}%` }} /></div>
      {partName && <p className={m.part}>{partName}</p>}
      <h3 className={m.title}>{label}</h3>

      {cur.t === 'head' && <div className={m.row3}>{cfg.head.map(f => <Field key={f.key} f={f} value={st.session[f.key] || ''} onChange={v => setSession(f.key, v)} />)}</div>}
      {cur.t === 'sec' && sectionStep(sections[cur.i])}
      {cur.t === 'end' && (
        <>
          {unfinished && <p className={m.err} role="alert">Not finished: {unfinished.title}. <button type="button" className={m.link} onClick={() => go(steps.findIndex(s => s.t === 'sec' && sections[s.i] === unfinished))}>Go there</button></p>}
          <p className={m.text}>{fails.length === 0 ? 'Every item is answered with a pass.' : `${fails.length} item${fails.length === 1 ? ' is' : 's are'} marked No or Fail${criticalFails ? `, ${criticalFails} of them critical` : ''}. Flavors staff can see every answer.`}</p>
          {fails.length > 0 && <ul className={m.sum}>{fails.map((f, i) => <li key={i}>{f.critical ? 'Critical: ' : ''}{f.text}</li>)}</ul>}
          {criticalFails > 0 && <p className={m.alert} role="alert"><strong>Tell Flavors staff about the critical items above.</strong> Sending this checklist does not replace telling them.</p>}
          {cfg.attest && (
            <div className={m.attest}>
              <p className={m.text}>By sending, I attest that:</p>
              <ul className={m.sum}>{cfg.attest.map(x => <li key={x}>{x}</li>)}</ul>
              <label className={m.check}><input type="checkbox" checked={st.session.attested === 'yes'} onChange={e => setSession('attested', e.target.checked ? 'yes' : '')} /><span>I confirm all of the statements above.</span></label>
            </div>
          )}
          <div className={m.row3}>{cfg.foot.map(f => <Field key={f.key} f={f} value={st.session[f.key] || ''} onChange={v => setSession(f.key, v)} />)}</div>
          {shown && problems.length > 0 && <p className={m.err} role="alert">{problems.join(' ')}</p>}
        </>
      )}

      <div className={m.nav}>
        <button type="button" className={rx['secondary-button']} disabled={step === 0} onClick={() => go(step - 1)}>Back</button>
        <div className={m.navEnd}>
          {cur.t !== 'end' && !nextOk && <span className={m.hint}>{cur.t === 'head' ? 'Fill in the fields to continue.' : 'Finish this section to continue.'}</span>}
          {cur.t !== 'end'
            ? <button type="button" className={rx['primary-button']} disabled={!nextOk} onClick={() => go(step + 1)}>{cur.t === 'sec' && cur.i === sections.length - 1 ? 'Review' : 'Next'}</button>
            : <button type="button" className={rx['primary-button']} disabled={props.sending || !props.canSend}
                onClick={() => { if (problems.length > 0) { setShown(true); return; } props.onSend(st); }}>{props.sending ? <><WaveLoader />Sending…</> : props.sendLabel || 'Send checklist'}</button>}
        </div>
      </div>
    </div>
  );
}
