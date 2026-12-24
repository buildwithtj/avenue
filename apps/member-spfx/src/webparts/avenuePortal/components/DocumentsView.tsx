import * as React from 'react';
import { Count } from './siteMotion';
import { scrollMainTo } from './smoothScroll';
import { celebrate } from './feedback';
import { MessageBar, MessageBarType } from '@fluentui/react';
import styles from './AvenuePortal.module.scss';
import { ALLOWED_EXTENSIONS, validateDocument } from '../../../avenue/documents';
import { DOC_TYPES, docNumberLabel, type DocType, type IMyDocumentSubmission } from '../../../avenue/contracts';
import { type AvenueReadSource, newSubmissionId } from '../../../avenue/readSource';
import { documentCards } from '../../../avenue/home';
import ComplianceWizard from './ComplianceWizard';
import HaccpForm from './HaccpForm';
import { Sheet } from './Sheet';
import { COI_COVERAGE, NO_EXPIRY, ONB_DOCS, isMobileMember, onbByType, requiredDocs, requiredTypesFor, type IOnbDoc, type RequiredEntry } from '../../../avenue/onboardingDocs';
import m29 from './Checklist29.module.scss';
import s from './Site.module.scss';
import { flagState, hasHold, onboarding, requiredRows, requiredSummary, type IRequiredRow, type RequiredState } from '../../../avenue/compliance';
import type { IMyMembership } from '../../../avenue/contracts';
import type { IMyFlag } from '../../../avenue/contracts';
import rx from './Ref.module.scss';
import { EmptyState, ModuleCard, ModuleRow, PhotoPick } from './RefUi';
import { ErrorBar, formatDate, LoadError, useFresh, useLoad } from './ui';
import { Skeleton, WaveLoader } from './Loaders';
import { CLIENT_NAME } from '../../../avenue/copy';

export interface IDocumentsViewProps {
  source: AvenueReadSource;
  /** The facility's time zone, so "expired today" matches Home and the flows. */
  timeZone: string;
  /** Staff page only (see the web part setting). */
  staffUpload?: boolean;
  /** The signed-in member, for the onboarding checklist. */
  userEmail?: string;
}


/** The original generic types, replaced by the client's named documents in the type list; old rows keep their label. */
const GENERIC_TYPES: DocType[] = ['Permit', 'Licence', 'Insurance', 'Certification'];

const STATE_LABEL: Record<RequiredState, string> = { current: 'Current', waiting: 'Waiting for verification', expiring: 'Expiring', expired: 'Expired', missing: 'Missing' };

const STATE_TONE: Record<RequiredState, string> = { current: 'ok', waiting: 'wait', expiring: 'wait', expired: 'bad', missing: 'bad' };
/** Rows needing a document first (developer, 8 Dec 2026, Documents option A): missing and expired, then expiring, waiting, current. */
const STATE_RANK: Record<RequiredState, number> = { missing: 0, expired: 0, expiring: 1, waiting: 2, current: 3 };
const toSend = (r: IRequiredRow): boolean => r.state === 'missing' || r.state === 'expired';
const actWord = (row: IRequiredRow, def: IOnbDoc): string => def.haccp ? (row.doc ? 'Fill In Again' : 'Fill In') : row.doc ? 'Upload New' : 'Upload';
const rowId = (row: IRequiredRow): string => `dc-${row.type.replace(/[^A-Za-z0-9]+/g, '-')}`;

/**
 * One required document (developer, 8 Dec 2026, option A): the name (600 15/22), a muted 13/20 date line and any cleared case as a
 * history line, the status as a coloured word, and the row's own action (Upload, Upload New, Fill In, Fill In Again). The name opens
 * the detail and help text (and the COI coverage table) as before.
 */
function DocRow(props: { row: IRequiredRow; def: IOnbDoc; open: boolean; history: string[]; notRequired?: boolean; onToggle: () => void; onUpload: () => void }): React.ReactElement {
  const { row, open, def } = props;
  const id: string = rowId(row);
  const act: string = actWord(row, def);
  // Developer, 9 Dec 2026: a Section B document that the plan does not require is muted ("Not required"), never a red Missing.
  const muted: boolean = !!props.notRequired && toSend(row);
  return (
    <div className={s.dcRow} id={`${id}-row`} data-state={row.state}>
      <button type="button" className={s.dcHead} aria-expanded={open} aria-controls={`${id}-panel`} id={`${id}-head`} onClick={props.onToggle}>
        <span className={s.dcName}>
          <b>{def.label}</b>
          {/* One status per row (developer, 9 Dec 2026): nothing sent is said by the status word alone, so no "Not sent yet" line. */}
          {row.doc && <small>{def.noExpiry ? 'Sent' : `${row.state === 'expired' ? 'Expired' : 'Expires'} ${formatDate(row.doc.expiryDate)}`}</small>}
          {props.history.map(h => <small key={h}>{h}</small>)}
        </span>
        <span className={s.dcState} data-tone={muted ? 'muted' : STATE_TONE[row.state]}>{muted ? 'Not required' : STATE_LABEL[row.state]}</span>
      </button>
      <button type="button" className={row.doc || muted ? s.btn : `${s.btn} ${s.btnCitrus}`} onClick={props.onUpload} aria-label={`${act} ${def.label}`}>{act}</button>
      <div className={s.dcBody} id={`${id}-panel`} role="region" aria-labelledby={`${id}-head`} hidden={!open}>
        <span>{rowDetail(row, def)}</span>
        <span>{def.help}</span>
        {def.coverage && (
          <table className={m29.covTable}><caption className={rx['visually-hidden']}>Minimum required coverage</caption>
            <thead><tr><th scope="col">Coverage</th><th scope="col">Minimum Limit</th></tr></thead>
            <tbody>{COI_COVERAGE.map(c => <tr key={c.type}><td>{c.type}</td><td>{c.limit}</td></tr>)}</tbody>
          </table>
        )}
      </div>
    </div>
  );
}


function rowDetail(r: IRequiredRow, def?: IOnbDoc): string {
  if (!r.doc) { return 'Not sent yet.'; }
  if (r.rejected) { return r.doc.outcome || 'Not accepted. Please send it again.'; }
  if (def && def.noExpiry) { return r.state === 'waiting' ? 'Sent. Flavors Culinary Hub | Hyattsville will check it.' : 'Sent and on file.'; }
  if (r.state === 'expired') { return `Expired ${formatDate(r.doc.expiryDate)}. You cannot reserve until a current one is on file.`; }
  const left: string = r.daysLeft === 0 ? 'today' : r.daysLeft === 1 ? 'tomorrow' : `in ${r.daysLeft} days`;
  if (r.state === 'expiring') { return `Expires ${left} (${formatDate(r.doc.expiryDate)}). ${r.warn !== undefined ? `${r.warn}-day reminder: ` : ''}send the renewal.`; }
  return r.state === 'waiting' ? `Expires ${formatDate(r.doc.expiryDate)}. ${CLIENT_NAME} will verify it.` : `Verified. Expires ${formatDate(r.doc.expiryDate)}.`;
}

// Permits, licences, insurance and certifications (CMP-01). Files go to the member's own submission and are copied by
// a flow into a private library only Flavors can read. Expired documents block new bookings unless the owner overrides.
export default function DocumentsView(props: IDocumentsViewProps): React.ReactElement {
  const { source, timeZone, staffUpload } = props;
  const userEmail: string = props.userEmail || '';
  const flags = useLoad<IMyFlag[]>(() => source.listMyFlags().catch((): IMyFlag[] => []), [source]);
  // `listed` undefined = the read failed: requiredDocs then falls back to the bundled checklist (same rule as Home).
  const required = useLoad<{ listed?: RequiredEntry[] }>(() => source.listRequiredDocTypes().then(listed => ({ listed })).catch(() => ({})), [source]);
  const docDefs: IOnbDoc[] = requiredDocs(required.data && required.data.listed);
  /** Staff's row for a type (AvenueRequiredDocTypes), else the bundled checklist's. */
  const defOf = (t: DocType | undefined): IOnbDoc | undefined => docDefs.filter(d => d.type === t)[0] || onbByType(t);
  /** The required-documents name for a DocType choice ("Liability insurance" is the COI), else the choice itself. */
  /** US spelling on screen: the old stored choice "Licence" reads "License". */
  const docLabel = (t: DocType): string => (defOf(t) ? defOf(t)!.label : t === 'Licence' ? 'License' : t);
  // Send a Document types (20 Dec 2026 test, #17): the client's named documents first (Flavors' required list, then the rest of the
  // onboarding checklist), then the other choices, without the four generic types the named ones replace (kept only for old rows).
  const typeChoices: DocType[] = docDefs.map(d => d.type).concat(ONB_DOCS.map(d => d.type), DOC_TYPES.filter(t => GENERIC_TYPES.indexOf(t) < 0))
    .filter((t, i, all) => all.indexOf(t) === i);
  const membership = useLoad<IMyMembership | undefined>(() => source.getMyMembership(userEmail), [source, userEmail]);
  const [forMember, setForMember] = React.useState<string>('');
  const [openRow, setOpenRow] = React.useState<string>('');
  const docs = useLoad<IMyDocumentSubmission[]>(() => source.listMyDocuments(), [source]);
  useFresh('documents', () => { docs.reload(); flags.reload(); });
  const [docType, setDocType] = React.useState<DocType | undefined>();
  const [issueDate, setIssueDate] = React.useState<string>('');
  const [expiryDate, setExpiryDate] = React.useState<string>('');
  // Part 2 B4: a permit or FSM upload asks for its number (DocNumber), which Check-In pre-fills.
  const [docNumber, setDocNumber] = React.useState<string>('');
  const numberLabel: string | undefined = docNumberLabel(docType);
  const [file, setFile] = React.useState<File | undefined>();
  const [errors, setErrors] = React.useState<string[]>([]);
  const [sending, setSending] = React.useState<boolean>(false);
  const [sent, setSent] = React.useState<boolean>(false);
  const fileInput: React.RefObject<HTMLInputElement> = React.useRef<HTMLInputElement>(null);
  const formRef: React.RefObject<HTMLFormElement> = React.useRef<HTMLFormElement>(null);
  const issueInput: React.RefObject<HTMLInputElement> = React.useRef<HTMLInputElement>(null);

  // "Upload" on a required row opens the one upload form below, preset to that type.
  const [haccpOpen, setHaccpOpen] = React.useState<boolean>(false);
  const startUpload = (type: DocType): void => {
    if (type === 'HACCP questionnaire') { setHaccpOpen(true); return; }
    setDocType(type); setSent(false); setErrors([]);
    if (formRef.current) { scrollMainTo(formRef.current); }
    window.setTimeout(() => { if (issueInput.current) { issueInput.current.focus({ preventScroll: true }); } }, 0);
  };

  const today: string = new Intl.DateTimeFormat('en-CA', { timeZone, year: 'numeric', month: '2-digit', day: '2-digit' }).format(new Date());

  const inFlight: React.MutableRefObject<boolean> = React.useRef<boolean>(false);
  const noExp: boolean = !!defOf(docType) && !!defOf(docType)!.noExpiry;
  const input = { facilityId: source.facilityId, docType, issueDate: noExp ? today : issueDate, expiryDate: noExp ? NO_EXPIRY : expiryDate, file: file ? { name: file.name, size: file.size } : undefined, ...(staffUpload && forMember.trim() ? { onBehalfOf: forMember } : {}) };
  const problemsNow = (): string[] => validateDocument(input).concat(numberLabel && !docNumber.trim() ? [`Enter the ${numberLabel}.`] : []);
  // 20 Dec 2026 test (#15): once errors show, a field change re-checks the form, so a fixed field's error goes at once.
  React.useEffect(() => { if (errors.length) { setErrors(problemsNow()); } }, [docType, issueDate, expiryDate, docNumber, file, forMember]);
  const submit = (e: React.FormEvent): void => {
    e.preventDefault();
    const problems: string[] = problemsNow();
    setErrors(problems);
    if (problems.length > 0 || !file) {
      return;
    }
    if (inFlight.current) { return; }
    inFlight.current = true;
    setSending(true);
    source.submitDocument(input, file, newSubmissionId('doc'), numberLabel ? docNumber : undefined)
      .then(() => {
        setSent(true);
        celebrate('Document sent');
        setDocType(undefined);
        setIssueDate('');
        setExpiryDate('');
        setDocNumber('');
        setFile(undefined);
        if (fileInput.current) {
          fileInput.current.value = '';
        }
        docs.reload();
      })
      // Our own validation text is shown as is; a raw server error becomes a plain sentence (A3).
      .catch((err: Error) => setErrors([/^SharePoint returned|Failed to fetch|NetworkError/i.test(err.message) ? 'We could not send your document. Check your connection and try again.' : err.message.replace(/^Avenue: /, '')]))
      .then(() => { inFlight.current = false; setSending(false); }, () => { inFlight.current = false; setSending(false); });
  };

  // A cleared or released case becomes a history line in its document's row; open, more-information and on-hold cases stay listed.
  const isPast = (f: IMyFlag): boolean => { const st = flagState(f.outcome).state; return (st === 'cleared' || st === 'released') && docDefs.some(d => d.type === f.docType); };
  const openCases: IMyFlag[] = (flags.data || []).filter(f => !isPast(f));
  const docsReady: boolean = !!docs.data && !!required.data && !membership.loading;
  // A case history line belongs to a document the member sent; a missing row never carries one (20 Dec 2026 test, #16).
  const historyFor = (type: DocType): string[] => (flags.data || []).filter(f => f.docType === type && isPast(f)).map(f => `${f.reason}: ${flagState(f.outcome).text}`);

  return (
    <div className={styles.stack}>
      {/* Developer, 8 Dec 2026 (Documents option A, status first): Getting Started is one line while a step is open; the hold banner and
          only the open or on-hold cases; one ink band with the only count; one white card per section, rows needing a document first. */}
      {!staffUpload && docs.data && required.data && membership.data !== undefined && (() => {
        const left = onboarding(membership.data, docs.data, requiredTypesFor(required.data.listed, membership.data), today).steps.filter(x => !x.done);
        return left.length === 0 ? null : (
          <section aria-label="Getting Started"><p className={s.dcSteps} data-testid="getting-started"><b>Still to Do:</b> {left.map(x => x.label).join(', ')}</p></section>
        );
      })()}
      {!staffUpload && flags.data && hasHold(flags.data) && <div className={s.cwBanner} role="alert"><strong>New reservations are paused.</strong> {CLIENT_NAME} is reviewing a compliance issue on your account. Follow the instructions below or contact management.</div>}
      {!staffUpload && openCases.length > 0 && (
        <section aria-label="Your compliance cases" className={s.cwCases}>
          <h2 className={styles.sectionLabel}>Your Compliance Cases</h2>
          {openCases.map(f => { const st = flagState(f.outcome); return (
            <div key={f.submissionId} className={`${s.cwCase} ${st.state === 'hold' ? s.cwCaseHold : st.state === 'info' ? s.cwCaseInfo : ''}`}>
              <strong>{f.docType}: {f.reason}</strong>
              <span>{st.state === 'open' ? 'Waiting for Flavors Culinary Hub | Hyattsville to review.' : st.text}</span>
            </div>); })}
        </section>
      )}
      {!staffUpload && <LoadError error={docs.error} what="your documents" onRetry={docs.reload} />}
      {!staffUpload && !docs.error && <LoadError error={membership.error} what="your membership" onRetry={membership.reload} />}
      {/* 10 Dec 2026: the skeleton stays until the documents, the required list and the membership (Section B) have all loaded. */}
      {!docsReady && !docs.error && <Skeleton label="Loading your documents" shape="rows" />}
      {!staffUpload && docsReady && docs.data && required.data && (() => {
        // Section A for everyone; Section B (mobile kitchens) counts only when the plan says so.
        const mobile: boolean | undefined = isMobileMember(membership.data);
        const mk = (defs: IOnbDoc[]): { def: IOnbDoc; row: IRequiredRow }[] => defs.map(def => ({ def, row: requiredRows([def.type], docs.data!, today)[0] }))
          .sort((x, y) => STATE_RANK[x.row.state] - STATE_RANK[y.row.state]);
        const secA = mk(docDefs.filter(d => d.section === 'A'));
        const secB = mk(docDefs.filter(d => d.section === 'B'));
        const counted = secA.concat(mobile ? secB : []);
        const n = requiredSummary(counted.map(x => x.row));
        const first = counted.filter(x => toSend(x.row))[0];
        const goFirst = (): void => {
          if (!first) { return; }
          setOpenRow(first.def.key);
          const el: HTMLElement | null = document.getElementById(`${rowId(first.row)}-row`);
          if (el) { scrollMainTo(el); }
        };
        const sent = (list: { row: IRequiredRow }[]): string => `${list.filter(x => !toSend(x.row)).length} of ${list.length} sent`;
        const card = (key: string, title: string, list: { def: IOnbDoc; row: IRequiredRow }[], count: boolean, intro?: string, foot?: string): React.ReactNode => (
          <section className={s.dcSec} aria-labelledby={`dc-sec-${key}`} data-testid={`doc-section-${key}`} data-attn={count && list.some(x => toSend(x.row)) ? 'warn' : undefined}>
            {/* Developer, 9 Dec 2026: the head shows only "N of M sent"; the band above holds the one "N to send" count. */}
            <div className={s.dcSecHead}><h2 id={`dc-sec-${key}`}>{title}</h2>{count && <span>{sent(list)}</span>}</div>
            {intro && <p className={s.dcSecNote}>{intro}</p>}
            <div className={s.dcRows}>{list.map(x => <DocRow key={x.def.key} row={x.row} def={x.def} notRequired={!count} history={x.row.doc ? historyFor(x.def.type) : []} open={openRow === x.def.key} onToggle={() => setOpenRow(openRow === x.def.key ? '' : x.def.key)} onUpload={() => startUpload(x.def.type)} />)}</div>
            {foot && <p className={s.dcSecNote}>{foot}</p>}
          </section>
        );
        return (
          <div className={s.dcStatus}>
            <section className={s.dcBand} data-done={first ? undefined : '1'} aria-label="Summary" data-testid="doc-band">
              <div>
                <p className={s.dcFig}>{first ? <Count text={`${n.missing + n.expired} to send`} /> : 'Nothing missing'}</p>
                {/* Developer, 9 Dec 2026: no Upload here (the row's own Upload does it); the name scrolls to and opens its row. */}
                {first && <p className={s.dcNext}><button type="button" className={s.dcNextLink} onClick={goFirst}>{first.def.label}</button><span className={s.dcNextState}>{STATE_LABEL[first.row.state]}</span></p>}
              </div>
              <div className={s.dcFacts} role="list">
                <div role="listitem"><b>{`${n.current} current`}</b>Verified and in date</div>
                <div role="listitem"><b>{`${n.waiting} waiting`}</b>Waiting for verification</div>
                <div role="listitem"><b>{`${n.expiring} expiring`}</b>Send the renewal soon</div>
              </div>
            </section>
            {card('A', 'Section A: Required for All Members', secA, true)}
            {secB.length > 0 && card('B', `Section B: Mobile Kitchen Members Only${mobile === undefined ? ' (only for food trucks and trailers)' : ''}`, secB, mobile !== false,
              mobile === false ? 'Your plan is not a mobile kitchen, so these are not required. Send them only if Flavors Culinary Hub | Hyattsville asks.' : 'For food trucks, trailers and mobile food service operators, in addition to Section A.',
              'License plate number: enter it in your profile or include it in your vehicle registration document.')}
          </div>
        );
      })()}
      <ModuleCard title="Send a Document">
        <p className={styles.muted} style={{ margin: '0 0 16px' }}>Permits, licenses, insurance and certifications. {CLIENT_NAME} checks each one.</p>
        {sent && <div className={rx['dc-fresh']}><MessageBar messageBarType={MessageBarType.success} onDismiss={() => setSent(false)}>Document sent. Its status appears below.</MessageBar></div>}
        <form ref={formRef} onSubmit={submit} noValidate aria-label="Send a document" style={{ maxWidth: 640 }}>
          {staffUpload && (
            <label className={rx['modal-field']} htmlFor="avenue-doc-for">For member (their sign-in e-mail; leave empty for yourself)
              <input id="avenue-doc-for" type="email" value={forMember} onChange={e => setForMember(e.target.value)} />
            </label>
          )}
          <label className={rx['modal-field']} htmlFor="avenue-doc-type">Type
            <select id="avenue-doc-type" value={docType || ''} onChange={e => setDocType(e.target.value ? (e.target.value as DocType) : undefined)} required>
              <option value="">Choose a type</option>
              {/* The value is the SharePoint DocType choice; the text is the checklist's name for it (the COI is the choice "Liability insurance"). */}
              {typeChoices.map(t => <option key={t} value={t}>{docLabel(t)}</option>)}
            </select>
          </label>
          {!(defOf(docType) && defOf(docType)!.noExpiry) && <div className={rx['modal-row']}>
            <label className={rx['modal-field']} htmlFor="avenue-doc-issue">Issue date
              <input id="avenue-doc-issue" ref={issueInput} type="date" value={issueDate} max={today} onChange={e => setIssueDate(e.target.value)} required />
            </label>
            <label className={rx['modal-field']} htmlFor="avenue-doc-expiry">Expiry date
              <input id="avenue-doc-expiry" type="date" value={expiryDate} onChange={e => setExpiryDate(e.target.value)} required />
            </label>
          </div>}
          {numberLabel && <label className={rx['modal-field']} htmlFor="avenue-doc-number">{numberLabel}
            <input id="avenue-doc-number" type="text" value={docNumber} maxLength={100} autoComplete="off" onChange={e => setDocNumber(e.target.value)} required />
          </label>}
          <div className={rx['modal-field']} role="group" aria-label="File (PDF, JPEG or PNG, up to 10 MB)">File (PDF, JPEG or PNG, up to 10 MB)
            <PhotoPick id="avenue-doc-file" inputRef={fileInput} accept={ALLOWED_EXTENSIONS.map(x => `.${x}`).join(',')} fileName={file && file.name} onPick={list => setFile(list && list[0] ? list[0] : undefined)} />
          </div>
          <div style={{ marginBottom: 12 }}><ErrorBar error={errors.length ? errors.join(' ') : undefined} onDismiss={() => setErrors([])} /></div>
          <button type="submit" className={rx['primary-button']} disabled={sending}>{sending ? <><WaveLoader />Sending…</> : 'Send Document'}</button>
        </form>
      </ModuleCard>

 {haccpOpen && (
        <Sheet title="HACCP Questionnaire" onClose={() => setHaccpOpen(false)}>
          <HaccpForm source={source} today={today} business={membership.data && membership.data.businessName} onSent={() => { setHaccpOpen(false); docs.reload(); }} />
        </Sheet>
      )}
      <ModuleCard title="My Documents" actions={<button type="button" className={rx['secondary-button']} onClick={docs.reload}>Refresh</button>}>
        {staffUpload && <LoadError error={docs.error} what="your documents" onRetry={docs.reload} />}
        {docs.data && docs.data.length === 0 && <EmptyState icon="file-text" title="No Documents Sent Yet" />}
        {docs.data && docs.data.length > 0 && (() => {
          const { current, history } = documentCards(docs.data, today);
          return (
            <>
              <div className={rx['module-booking-list']}>
                {current.map(c => (
                  <ModuleRow key={c.submission.submissionId} avatar={c.submission.docType.charAt(0)} tone={c.dateState === 'current' ? 'teal' : c.dateState === 'expiring' ? 'gold' : 'slate'}
                    title={docLabel(c.submission.docType)}
                    sub={c.review === 'uploading' ? 'Uploading…'
                      : c.review === 'received' && c.submission.verified ? 'Verified by Flavors Culinary Hub | Hyattsville.'
                      : c.review === 'received' && c.submission.fromRecord ? 'On file with Flavors Culinary Hub | Hyattsville. Waiting for verification.'
                      : c.review === 'received' ? 'Uploaded. Waiting for Flavors Culinary Hub | Hyattsville to verify it.'
                      : c.review === 'not-accepted' ? (c.reviewNote || 'Not accepted. Please send it again.')
                      : 'Being processed.'}
                    time={c.submission.expiryDate.slice(0, 10) >= NO_EXPIRY ? undefined : `${c.dateState === 'expired' ? 'Expired' : 'Expires'} ${formatDate(c.submission.expiryDate)}`}
                    status={c.dateState === 'current' ? (c.submission.verified ? 'Current' : 'Waiting') : c.dateState === 'expiring' ? 'Expiring soon' : 'Expired'} statusTone={c.dateState === 'current' ? (c.submission.verified ? 'ok' : 'wait') : c.dateState === 'expiring' ? 'wait' : 'bad'}
                    extra={c.dateState === 'expired' || c.submission.docNumber ? <>
                      {c.submission.docNumber && <span>{`${docNumberLabel(c.submission.docType) || 'Number'}: ${c.submission.docNumber}`}</span>}
                      {c.dateState === 'expired' && <span>You cannot reserve until a current one is on file. Send a renewal above.</span>}
                    </> : undefined} />
                ))}
              </div>
              {history.length > 0 && (
                <details className={styles.history} style={{ marginTop: 16 }}>
                  <summary>Earlier Uploads ({history.length})</summary>
                  <div className={rx['module-booking-list']} style={{ marginTop: 8 }}>
                    {history.map(d => <ModuleRow key={d.submissionId} avatar={d.docType.charAt(0)} tone="slate" title={docLabel(d.docType)} sub={d.expiryDate.slice(0, 10) >= NO_EXPIRY ? `Issued ${formatDate(d.issueDate)}, replaced` : `Issued ${formatDate(d.issueDate)}, expired or replaced ${formatDate(d.expiryDate)}`} />)}
                  </div>
                </details>
              )}
            </>
          );
        })()}
      </ModuleCard>

      {!staffUpload && docs.data && flags.data && (
        <details className={s.dcGuide}>
          <summary>Step-by-Step Compliance Check</summary>
          <ComplianceWizard source={source} docs={docs.data} flags={flags.data} required={required.data && required.data.listed ? docDefs.map(d => d.type) : []} today={today} onSent={() => { docs.reload(); flags.reload(); }} />
        </details>
      )}
    </div>
  );
}
