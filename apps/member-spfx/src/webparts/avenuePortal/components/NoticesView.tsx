import * as React from 'react';
import s from './Site.module.scss';
import { NOTICE_CATEGORIES, type IFacility, type INotice, type NoticeCategory } from '../../../avenue/contracts';
import { type AvenueReadSource, sortNotices } from '../../../avenue/readSource';
import { displayTimeZone } from '../../../avenue/calendar';
import { NOTICE_GROUPS, isRecentNotice, noticeExpiryLabel, noticeGroup, noticeParagraphs, noticeWhen, type NoticeGroup } from '../../../avenue/ui-helpers';
import { useLoad, useReadIds } from './ui';
import { Skeleton } from './Loaders';
import { Sheet } from './Sheet';
import { rise, useReducedMotion } from './motion';
import r from './Ref.module.scss';
import { ReservationAlerts } from './ReservationAlerts';
import type { AlertAction, IReservationAlert } from '../../../avenue/reservationAlerts';
import { EmptyState, ModuleCard, PageHead, Tabs } from './RefUi';

export interface INoticesViewProps {
  source: AvenueReadSource;
  facility: IFacility;
  /** Notices already loaded by the shell (avoids a second read). */
  notices?: INotice[];
  onRead?: () => void;
  /** P2-172: the reservation alerts that apply now (own reservations), shown above the notices. */
  reservationAlerts?: IReservationAlert[];
  onAlertAction?: (alert: IReservationAlert, action: AlertAction) => void;
}

type Filter = NoticeCategory | 'All' | 'Unread';
const CAT: Record<NoticeCategory, string> = { General: s.ntGeneral, Maintenance: s.ntMaintenance, Schedule: s.ntSchedule, Urgent: s.ntUrgent };
const preview = (body: string): string => noticeParagraphs(body).join(' ');

/** One notice in full (inside the shared Sheet, whose title is the notice's): category, date and body as plain text. Home uses it too. */
export function NoticeDetail({ notice, facility }: { notice: INotice; facility: IFacility }): React.ReactElement {
  const longDate: string = new Intl.DateTimeFormat('en-US', { timeZone: displayTimeZone(facility), weekday: 'short', day: 'numeric', month: 'short', year: 'numeric', hour: 'numeric', minute: '2-digit', timeZoneName: 'short' }).format(new Date(notice.publishedUtc));
  return (
    <>
      <div className={s.ntMeta}>
        <span className={`${s.ntTag} ${CAT[notice.category]}`}><i aria-hidden="true" />{notice.category}</span>
        {notice.pinned && <span className={s.ntTag}>Pinned</span>}
        <time dateTime={notice.publishedUtc}>{longDate}</time>
      </div>
      <div className={s.ntBody}>{noticeParagraphs(notice.body).map((p, i) => <p key={i}>{p}</p>)}</div>
    </>
  );
}

// Notices from Flavors as a notification list (plan phase 2): dense rows grouped Pinned / Today / This week / Earlier,
// unread dot, category icon, one-line preview, short time; the full notice opens in the drawer and is marked read.
// Tabs: Recent (published in the last 7 days) and All; read notices stay listed, dimmed. Bodies are plain text: React renders
// them as text, so markup in a notice is shown, never run. Read state: this browser plus [PROPOSED] AvenueNoticeReads.
export default function NoticesView(props: INoticesViewProps): React.ReactElement {
  const { source, facility } = props;
  const reduced: boolean = useReducedMotion();
  const notices = useLoad<INotice[]>(() => (props.notices ? Promise.resolve(props.notices) : source.listNotices()), [source, props.notices]);
  const [filter, setFilter] = React.useState<Filter>('All');
  // Opens on Recent when it has anything, else All, so the page never opens on an empty tab.
  const [tab, setTab] = React.useState<'Recent' | 'All' | undefined>(undefined);
  const [read, markRead] = useReadIds(source);
  const [openId, setOpenId] = React.useState<number | undefined>(undefined);
  const close = React.useCallback(() => setOpenId(undefined), []);
  const nowMs: number = Date.now();

  if (notices.error) {
    return <div className={s.container}><PageHead eyebrow={props.facility.title} title="Notices" /><div className={s.errorPanel} role="alert"><strong>We could not load notices.</strong><span>Check your connection and try again.</span><button type="button" className={s.btn} onClick={notices.reload}>Try Again</button></div></div>;
  }
  if (!notices.data) { return <div className={s.container}><Skeleton label="Loading notices" shape="rows" /></div>; }
  const recent: INotice[] = sortNotices(notices.data).filter(n => isRecentNotice(n, nowMs));
  const shown: 'Recent' | 'All' = tab || (recent.length > 0 ? 'Recent' : 'All');
  const all: INotice[] = shown === 'Recent' ? recent : sortNotices(notices.data);
  const unread = (n: INotice): boolean => read.indexOf(n.id) < 0;
  const unreadCount: number = all.filter(unread).length;
  const totalUnread: INotice[] = notices.data.filter(unread);
  const countOf = (c: Filter): number => (c === 'All' ? all.length : c === 'Unread' ? unreadCount : all.filter(n => n.category === c).length);
  // 9 Dec 2026: only chips that would show something. Categories only when two or more have notices; Unread only when it is not
  // the whole list (it stays while chosen, so "You are all caught up" shows). A chip that disappears clears its filter.
  const cats: Filter[] = NOTICE_CATEGORIES.filter(c => countOf(c) > 0);
  const chips: Filter[] = ((unreadCount > 0 && unreadCount < all.length) || filter === 'Unread' ? ['Unread'] as Filter[] : []).concat(cats.length > 1 ? cats : []);
  const on: Filter = chips.indexOf(filter) >= 0 ? filter : 'All';
  const list: INotice[] = on === 'All' ? all : on === 'Unread' ? all.filter(unread) : all.filter(n => n.category === on);
  const mark = (ids: number[]): void => { markRead(ids); if (props.onRead) { props.onRead(); } };
  const open = (n: INotice): void => { setOpenId(n.id); if (unread(n)) { mark([n.id]); } };
  const groups: { g: NoticeGroup; items: INotice[] }[] = NOTICE_GROUPS
    .map(g => ({ g, items: list.filter(n => noticeGroup(n, nowMs, displayTimeZone(facility)) === g) }))
    .filter(x => x.items.length > 0);
  const opened: INotice | undefined = all.filter(n => n.id === openId)[0];
  let index: number = 0;

  return (
    <section aria-label="Notices" className={s.nt}>
      <PageHead
        eyebrow={props.facility.title}
        title="Notices"
        lede="News and schedule changes."
        action={totalUnread.length > 0 ? <button type="button" className={r['secondary-button']} onClick={() => mark(totalUnread.map(n => n.id))}>Mark All as Read ({totalUnread.length})</button> : undefined}
      />
      {props.reservationAlerts && props.onAlertAction && <ReservationAlerts alerts={props.reservationAlerts} onAction={props.onAlertAction} />}
      <ModuleCard title="All Notices" count={`${all.length} ${shown === 'Recent' ? 'in the last 7 days' : 'total'}`}>
        <Tabs<'Recent' | 'All'> label="Show notices" value={shown} items={[{ key: 'Recent', label: 'Recent' }, { key: 'All', label: 'All' }]} onChange={setTab} />
        {chips.length > 0 && (
          <div className={s.ntFilters} role="group" aria-label="Filter notices">
            {/* The Recent/All toggle is the only "All"; a chip filters, and tapping it again clears the filter. */}
            {chips.map(c => (
              <button key={c} type="button" className={on === c ? s.ntFilterOn : ''} aria-pressed={on === c} onClick={() => setFilter(on === c ? 'All' : c)}>
                {c}<b>{countOf(c)}</b>
              </button>
            ))}
          </div>
        )}
        {groups.length === 0 ? (
          <EmptyState icon="bell" title={on === 'All' ? (shown === 'Recent' ? 'No notices in the last 7 days.' : 'No notices right now.') : on === 'Unread' ? 'You are all caught up.' : `No ${on.toLowerCase()} notices.`} sub={shown === 'Recent' ? 'Older notices are under All.' : 'Flavors Culinary Hub | Hyattsville posts news and schedule changes here.'} />
        ) : groups.map(({ g, items }) => (
          <div key={`${shown}-${g}`} className={`${s.ntGroup} ${s.pane}`} data-dir={shown === 'All' ? 'fwd' : 'back'}>
            <h3 className={r['module-sub']}>{g}</h3>
            <ul className={`${s.ntRows} ${r['module-booking-list']}`}>
              {items.map(n => (
                <li key={n.id} data-notice={n.id} {...rise(index++, reduced, `${unread(n) ? '' : s.ntRead} ${n.category === 'Urgent' ? s.ntRowUrgent : ''}`)}>
                  <button type="button" className={`${r['module-row']} ${r['module-row-btn']}`} onClick={() => open(n)} aria-haspopup="dialog">
                    <span className={r['module-row-copy']}>
                      <strong>{unread(n) && <span className={s.ntDot} data-testid="unread-dot" role="img" aria-label="Unread" />}{n.title}</strong>
                      <span>{preview(n.body)}</span>
                    </span>
                    <time className={r['module-row-time']} dateTime={n.publishedUtc}>{noticeWhen(n.publishedUtc, nowMs, displayTimeZone(facility))}</time>
                    {n.category === 'Urgent' && <span className={`${r['module-status']} ${r['is-bad']}`}>Urgent</span>}
                    {noticeExpiryLabel(n, nowMs) && <span className={`${r['module-status']} ${r['is-pending']}`}>{noticeExpiryLabel(n, nowMs)}</span>}
                  </button>
                </li>
              ))}
            </ul>
          </div>
        ))}
      </ModuleCard>
      {opened && (
        <Sheet title={opened.title} onClose={close}>
          <NoticeDetail notice={opened} facility={facility} />
        </Sheet>
      )}
    </section>
  );
}
