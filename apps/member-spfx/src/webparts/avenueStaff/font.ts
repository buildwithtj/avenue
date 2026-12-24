export const STAFF_FONT_URL: string = 'https://fonts.googleapis.com/css2?family=Figtree:wght@400;500;600;700&display=swap';
/** One link per page. If it is blocked, the stack falls back to the system face. */
export function ensureStaffFont(doc: Document): void {
  if (doc.getElementById('avenue-staff-font')) { return; }
  const l: HTMLLinkElement = doc.createElement('link');
  l.id = 'avenue-staff-font'; l.rel = 'stylesheet'; l.href = STAFF_FONT_URL;
  doc.head.appendChild(l);
}
