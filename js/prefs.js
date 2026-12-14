// تفضيلات العرض الخاصة بهذا الجهاز: المظهر (فاتح/ليلي/تلقائي) وحجم الخط
const THEME_KEY = 'madrasa.theme';
const FS_KEY = 'madrasa.fontSize';

export const THEMES = [
  { v: 'auto', n: 'تلقائي' },
  { v: 'light', n: 'فاتح' },
  { v: 'dark', n: 'ليلي' },
];
export const FONT_SIZES = [
  { v: 's', n: 'صغير' },
  { v: 'm', n: 'عادي' },
  { v: 'l', n: 'كبير' },
  { v: 'xl', n: 'كبير جدًا' },
];

export const getTheme = () => localStorage.getItem(THEME_KEY) || 'auto';
export const getFontSize = () => localStorage.getItem(FS_KEY) || 'm';

const mq = window.matchMedia?.('(prefers-color-scheme: dark)');

export function applyPrefs() {
  const t = getTheme();
  const dark = t === 'dark' || (t === 'auto' && mq?.matches);
  const root = document.documentElement;
  root.dataset.theme = dark ? 'dark' : 'light';
  const fs = getFontSize();
  if (fs === 'm') delete root.dataset.fs; else root.dataset.fs = fs;
  const cs = getComputedStyle(root);
  const c = (dark ? cs.getPropertyValue('--top-dark') : cs.getPropertyValue('--theme-light')).trim();
  document.querySelector('meta[name="theme-color"]')?.setAttribute('content', c || (dark ? '#082f28' : '#0a4a3e'));
}

export function setTheme(v) { localStorage.setItem(THEME_KEY, v); applyPrefs(); }
export function setFontSize(v) { localStorage.setItem(FS_KEY, v); applyPrefs(); }

mq?.addEventListener?.('change', applyPrefs);
