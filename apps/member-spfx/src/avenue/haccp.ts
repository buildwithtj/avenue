// HACCP intake questionnaire (client document "HACCP Questionnaire", English and Spanish, 29 Nov 2026).
// The member fills it in the portal; it is sent as a document submission of type "HACCP questionnaire" with the answers as a
// generated plain-text file (haccpToText), which the existing document intake and flow already carry. The menu file itself is sent
// as the "Menu" document in the same step when the member attaches one.

export type Lang = 'en' | 'es';
export type Process = '1' | '2' | '3';

export interface IHaccpItem { name: string; ingredients: string; process: Process | '' }
export interface IHaccpAnswers { items: IHaccpItem[]; packaging: string; supplier: string; shelfLife: string; storage: string[]; storageNote: string; lang: Lang }

export const MAX_ITEMS: number = 60;
export const STORAGE_KEYS: string[] = ['chilled', 'frozen', 'room'];

export const COPY: Record<Lang, { title: string; menu: string; menuHelp: string; item: string; ingredients: string; process: string; p1: string; p2: string; p3: string; add: string; remove: string; packaging: string; supplier: string; shelf: string; storage: string; chilled: string; frozen: string; room: string; note: string; menuFile: string; send: string; sending: string; need: string }> = {
  en: {
    title: 'HACCP questionnaire', menu: 'Your menu', menuHelp: 'Name the raw ingredients and label each menu item with one process.',
    item: 'Menu item', ingredients: 'Raw ingredients', process: 'Process', p1: 'Process 1: no cook items', p2: 'Process 2: cooked and served items', p3: 'Process 3: cook, cool and reheat items',
    add: 'Add a menu item', remove: 'Remove', packaging: 'Packaging materials you use', supplier: 'Where you buy the packaging', shelf: 'Shelf life of your finished products',
    storage: 'How you store raw and finished items', chilled: 'Chilled', frozen: 'Frozen', room: 'Room temperature', note: 'Details (optional)', menuFile: 'A copy of your full menu (PDF, JPEG or PNG)', send: 'Send questionnaire', sending: 'Sending…',
    need: 'Add at least one menu item and choose its process.'
  },
  es: {
    title: 'Cuestionario HACCP', menu: 'Su menú', menuHelp: 'Indique los ingredientes crudos y clasifique cada producto del menú en un proceso.',
    item: 'Producto del menú', ingredients: 'Ingredientes crudos', process: 'Proceso', p1: 'Proceso 1: productos que no requieren cocción', p2: 'Proceso 2: productos que se cocinan y se sirven inmediatamente', p3: 'Proceso 3: productos que se cocinan, se enfrían y después se vuelven a calentar',
    add: 'Agregar un producto', remove: 'Quitar', packaging: 'Materiales o envases que usa para empacar', supplier: 'Dónde compra los envases', shelf: 'Vida útil de sus productos terminados',
    storage: 'Cómo almacena los ingredientes crudos y los productos terminados', chilled: 'Refrigerados', frozen: 'Congelados', room: 'A temperatura ambiente', note: 'Detalles (opcional)', menuFile: 'Una copia completa de su menú (PDF, JPEG o PNG)', send: 'Enviar cuestionario', sending: 'Enviando…',
    need: 'Agregue al menos un producto y elija su proceso.'
  }
};

export const emptyHaccp = (lang: Lang = 'en'): IHaccpAnswers => ({ items: [{ name: '', ingredients: '', process: '' }], packaging: '', supplier: '', shelfLife: '', storage: [], storageNote: '', lang });

export function validateHaccp(a: IHaccpAnswers): string[] {
  const e: string[] = [];
  const items: IHaccpItem[] = a.items.filter(i => i.name.trim() || i.ingredients.trim());
  if (items.length === 0 || items.some(i => !i.name.trim() || !i.process)) { e.push('Add at least one menu item, and choose process 1, 2 or 3 for each.'); }
  if (a.items.length > MAX_ITEMS) { e.push(`Up to ${MAX_ITEMS} menu items.`); }
  if (!a.packaging.trim()) { e.push('Name your packaging materials.'); }
  if (!a.supplier.trim()) { e.push('Say where you buy the packaging.'); }
  if (!a.shelfLife.trim()) { e.push('Give the shelf life of your finished products.'); }
  if (a.storage.length === 0) { e.push('Choose how items are stored.'); }
  if ([a.packaging, a.supplier, a.shelfLife, a.storageNote].some(x => x.length > 600) || a.items.some(i => i.name.length > 120 || i.ingredients.length > 600)) { e.push('An answer is too long.'); }
  return e;
}

const PROCESS_NAME: Record<Process, string> = { '1': 'Process 1 (no cook)', '2': 'Process 2 (cook and serve)', '3': 'Process 3 (cook, cool and reheat)' };
const STORAGE_NAME: Record<string, string> = { chilled: 'Chilled', frozen: 'Frozen', room: 'Room temperature' };

/** Plain text staff can read; always English labels, with the language the member answered in. */
export function haccpToText(a: IHaccpAnswers, business?: string): string {
  const lines: string[] = ['HACCP questionnaire', business ? `Business: ${business}` : '', `Answered in: ${a.lang === 'es' ? 'Spanish' : 'English'}`, '', 'MENU ITEMS'];
  a.items.filter(i => i.name.trim()).forEach((i, n) => lines.push(`${n + 1}. ${i.name.trim()} | ${i.process ? PROCESS_NAME[i.process] : 'no process'} | Raw ingredients: ${i.ingredients.trim() || '-'}`));
  lines.push('', `Packaging materials: ${a.packaging.trim()}`, `Packaging bought from: ${a.supplier.trim()}`, `Shelf life of finished products: ${a.shelfLife.trim()}`,
    `Storage: ${a.storage.map(k => STORAGE_NAME[k] || k).join(', ')}${a.storageNote.trim() ? ` (${a.storageNote.trim()})` : ''}`);
  return lines.filter((l, i) => l !== '' || i > 0).join('\n') + '\n';
}
