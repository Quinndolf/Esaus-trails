// The app's look: one attribute on <html> (data-look) that the CSS keys off.
// Only colors and surfaces change between looks, never how anything works.
export const LOOKS = ['glass', 'night', 'journal'] as const;
export type Look = (typeof LOOKS)[number];
export const DEFAULT_LOOK: Look = 'glass';
export const LOOK_LABELS: Record<Look, string> = { glass: 'Glass', night: 'Night Vision', journal: 'Field Journal' };
const KEY = 'esau.look';

export function getLook(): Look {
  try {
    const v = localStorage.getItem(KEY);
    if ((LOOKS as readonly string[]).includes(v ?? '')) return v as Look;
  } catch { /* private mode: fall through to the default */ }
  return DEFAULT_LOOK;
}

export function applyLook(look: Look = getLook()): void {
  document.documentElement.dataset.look = look;
}

export function setLook(look: Look): void {
  try { localStorage.setItem(KEY, look); } catch { /* not saved, still applied */ }
  applyLook(look);
}
