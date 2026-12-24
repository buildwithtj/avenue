import * as React from 'react';
import * as ReactDOM from 'react-dom';
import root from './AvenuePortal.module.scss';
import s from './Site.module.scss';
import { anim, useReducedMotion, useSize } from './motion';

export type SheetSide = 'auto' | 'center';

const FOCUSABLE: string = 'a[href],button:not([disabled]),input:not([disabled]),select:not([disabled]),textarea:not([disabled]),[tabindex]:not([tabindex="-1"])';

/**
 * Drawer on desktop (right), slide-up sheet on phones, or a centred dialog. Rendered in document.body so no page transform
 * can break position:fixed. Escape and the scrim close it; focus moves in and returns to what opened it; Tab stays inside.
 */
/** Keyboard users keep their place: when the button that had the focus is gone (sent, removed, disabled), the page heading gets it. */
export function keepFocus(): void {
  [0, 300, 900, 2000].forEach(ms => window.setTimeout(() => {
    if (document.activeElement && document.activeElement !== document.body) { return; }
    // An open sheet keeps the focus inside itself; else the page heading takes it.
    const h: HTMLElement | undefined = Array.from(document.querySelectorAll<HTMLElement>(`.${root.avenuePortal} [role="dialog"][aria-modal="true"]`)).pop()
      || Array.from(document.querySelectorAll<HTMLElement>(`.${root.avenuePortal} h1`)).filter(x => !x.closest('[hidden]'))[0];
    if (h) { h.tabIndex = -1; h.focus({ preventScroll: true }); }
  }, ms));
}

export function Sheet(props: { title: string; onClose: () => void; children: React.ReactNode; side?: SheetSide; footer?: React.ReactNode; motion?: 'css' | 'external'; /** Phone: a bottom sheet about 60% of the screen high, not full screen. */ peek?: boolean }): React.ReactElement {
  // 'external': the caller animates the sheet (GSAP, gsapMotion.ts), so no CSS entry/exit and closing is immediate.
  const userReduced: boolean = useReducedMotion();
  const reduced: boolean = userReduced || props.motion === 'external';
  const size = useSize();
  const panel: React.RefObject<HTMLDivElement> = React.useRef<HTMLDivElement>(null);
  // Closing plays the exit animation first (200 ms), then tells the parent; with reduced motion it closes at once.
  const [closing, setClosing] = React.useState<boolean>(false);
  // The parent's onClose is usually a new arrow on every render. Read it through a ref so onClose stays stable: otherwise the
  // focus effect below re-ran on each keystroke in a sheet with a controlled input, moved focus to the panel, and only the
  // first character reached the field ("gaptest cancel" was sent as "g").
  const parentClose: React.MutableRefObject<() => void> = React.useRef(props.onClose);
  parentClose.current = props.onClose;
  const onClose = React.useCallback((): void => {
    if (reduced) { parentClose.current(); return; }
    setClosing(true);
    window.setTimeout(() => parentClose.current(), 200);
  }, [reduced]);
  // Modal: the page behind does not scroll while a sheet is open.
  React.useEffect(() => {
    const h: HTMLElement = document.documentElement; const b: HTMLElement = document.body;
    const ph: string = h.style.overflow; const pb: string = b.style.overflow;
    h.style.overflow = 'hidden'; b.style.overflow = 'hidden';
    return () => { h.style.overflow = ph; b.style.overflow = pb; };
  }, []);
  React.useEffect(() => {
    const opener: Element | null = document.activeElement;
    const el: HTMLDivElement | null = panel.current;
    if (el) { el.focus(); }
    const key = (e: KeyboardEvent): void => {
      if (e.key === 'Escape') { onClose(); return; }
      if (e.key !== 'Tab' || !el) { return; }
      const items: HTMLElement[] = Array.from(el.querySelectorAll<HTMLElement>(FOCUSABLE));
      if (items.length === 0) { return; }
      const first: HTMLElement = items[0];
      const last: HTMLElement = items[items.length - 1];
      if (e.shiftKey && (document.activeElement === first || document.activeElement === el)) { e.preventDefault(); last.focus(); }
      else if (!e.shiftKey && document.activeElement === last) { e.preventDefault(); first.focus(); }
    };
    document.addEventListener('keydown', key);
    return () => { document.removeEventListener('keydown', key); if (opener && (opener as HTMLElement).focus) { (opener as HTMLElement).focus(); } keepFocus(); };
  }, [onClose]);
  const variant: string = props.side === 'center' ? s.sheetCenter : size === 'phone' ? `${s.sheetBottom} ${props.peek ? s.sheetPeek : ''}` : s.sheetRight;
  return ReactDOM.createPortal(
    <div className={`${root.avenuePortal} ${s.artScope}`} data-motion={userReduced ? 'reduce' : 'full'} data-size={size}>
      <div className={`${s.scrim} ${anim(reduced, closing ? s.scrimOut : s.scrimIn)}`} onClick={onClose} data-testid="sheet-scrim" />
      <div ref={panel} tabIndex={-1} role="dialog" data-lenis-prevent="" aria-modal="true" aria-label={props.title} className={`${s.sheet} ${variant} ${anim(reduced, closing ? s.sheetOut : s.sheetIn)}`}>
        <div className={s.sheetHead}>
          <h2 className={s.sheetTitle}>{props.title}</h2>
          <button type="button" className={s.iconBtn} aria-label="Close" onClick={onClose}>×</button>
        </div>
        <div className={s.sheetBody}>{props.children}</div>
        {props.footer && <div className={s.sheetFoot}>{props.footer}</div>}
      </div>
    </div>,
    document.body
  );
}
