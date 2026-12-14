// عناصر واجهة مشتركة: تنبيه، نافذة سفلية، أيقونات، قوائم اختيار
import { esc } from './utils.js';
import { art } from './look.js';

let toastTimer;
export function toast(msg, kind = 'ok', { undo } = {}) {
  const el = document.getElementById('toast');
  el.textContent = msg;
  el.className = `toast show ${kind}${undo ? ' has-action' : ''}`;
  if (undo) {
    const b = document.createElement('button');
    b.type = 'button';
    b.className = 'toast-btn';
    b.textContent = 'تراجع';
    b.onclick = async () => {
      el.className = 'toast';
      try { await undo(); toast('تم التراجع ↩'); } catch (e) { toast(e.message || 'تعذّر التراجع', 'err'); }
    };
    el.append(' ', b);
  }
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => (el.className = 'toast'), undo ? 7000 : 2600);
}

// زر الرجوع في أندرويد: فتح نافذة يضيف خطوة في السجل، فيغلقها الرجوع بدل مغادرة الصفحة
let sheetToken = 0;
let sheetClose = null;
window.addEventListener('popstate', () => {
  if (dlgCancel) { dlgCancel(); return; }
  if (sheetClose) { const c = sheetClose; sheetClose = null; c({ fromBack: true }); }
});

/** نافذة سفلية. تُرجع عنصر المحتوى ودالة الإغلاق */
export function openSheet(html, { onClose } = {}) {
  const sheet = document.getElementById('sheet');
  sheet.innerHTML = `<div class="sheet-backdrop" data-close></div>
    <div class="sheet-panel" role="dialog" aria-modal="true">
      <div class="sheet-handle"></div>
      <div class="sheet-body">${html}</div>
    </div>`;
  sheet.classList.remove('hidden');
  document.body.classList.add('no-scroll');
  const token = ++sheetToken;
  if (!history.state?.sheet) history.pushState({ sheet: 1 }, '');
  const hashAtOpen = location.hash;
  const close = ({ fromBack } = {}) => {
    if (token !== sheetToken || sheet.classList.contains('hidden')) return;
    sheet.classList.add('hidden');
    sheet.innerHTML = '';
    document.body.classList.remove('no-scroll');
    sheetClose = null;
    // إزالة خطوة السجل الإضافية، إلا إذا انتقلنا إلى صفحة أخرى أو فُتحت نافذة جديدة فورًا
    if (!fromBack) setTimeout(() => {
      if (token === sheetToken && history.state?.sheet && location.hash === hashAtOpen && document.getElementById('sheet').classList.contains('hidden')) history.back();
    }, 0);
    onClose?.();
  };
  sheetClose = close;
  sheet.querySelectorAll('[data-close]').forEach((b) => b.addEventListener('click', () => close()));
  return { el: sheet.querySelector('.sheet-body'), close };
}
export function closeSheet() {
  const sheet = document.getElementById('sheet');
  sheetClose = null;
  if (!sheet.classList.contains('hidden')) {
    sheet.classList.add('hidden');
    sheet.innerHTML = '';
    document.body.classList.remove('no-scroll');
  }
}

// نافذة حوار بتصميم التطبيق (تأكيد أو إدخال نص)
let dlgCancel = null;
function dialog({ title = '', msg, okText = 'موافق', cancelText = 'إلغاء', danger = false, input = null }) {
  if (window.__autoConfirm) return Promise.resolve(input ? input.value ?? '' : true);
  return new Promise((resolve) => {
    const box = document.createElement('div');
    box.className = 'dlg-wrap';
    box.innerHTML = `<div class="dlg" role="alertdialog" aria-modal="true" aria-labelledby="dlgMsg">
      <div class="dlg-ic ${danger ? 'bad' : ''}">${icon(danger ? 'trash' : input ? 'edit' : 'help')}</div>
      ${title ? `<h3>${esc(title)}</h3>` : ''}
      <p id="dlgMsg">${esc(msg)}</p>
      ${input ? `<input class="dlg-in" type="${input.type || 'text'}" dir="${input.dir || 'auto'}" value="${esc(input.value || '')}" placeholder="${esc(input.placeholder || '')}">` : ''}
      <div class="dlg-act"><button type="button" class="btn ghost" data-v="0">${esc(cancelText)}</button>
        <button type="button" class="btn ${danger ? 'danger' : ''}" data-v="1" id="dlgOk">${esc(okText)}</button></div></div>`;
    document.body.append(box);
    const inp = box.querySelector('.dlg-in');
    const prevFocus = document.activeElement;
    (inp || box.querySelector('#dlgOk')).focus();
    const done = (ok) => {
      dlgCancel = null;
      box.remove();
      document.removeEventListener('keydown', onKey, true);
      prevFocus?.focus?.({ preventScroll: true });
      resolve(input ? (ok ? inp.value.trim() : null) : ok);
    };
    const onKey = (e) => {
      if (e.key === 'Escape') { e.preventDefault(); done(false); }
      else if (e.key === 'Enter' && (inp || document.activeElement?.id === 'dlgOk')) { e.preventDefault(); done(true); }
    };
    document.addEventListener('keydown', onKey, true);
    dlgCancel = () => done(false);
    box.addEventListener('click', (e) => {
      const b = e.target.closest('[data-v]');
      if (b) done(b.dataset.v === '1');
      else if (e.target === box) done(false);
    });
  });
}

/** تأكيد بتصميم التطبيق. الحذف يظهر بالأحمر تلقائيًا */
export function confirmBox(msg, opts = {}) {
  const danger = opts.danger ?? /حذف|استبدال|نهائي/.test(msg);
  return dialog({ msg, danger, okText: opts.okText || (danger ? 'نعم، متابعة' : 'موافق'), cancelText: opts.cancelText });
}

/** إدخال نص بتصميم التطبيق: يُرجع النص أو null عند الإلغاء */
export function promptBox(msg, { value = '', type, dir, placeholder, okText } = {}) {
  return dialog({ msg, input: { value, type, dir, placeholder }, okText: okText || 'موافق' });
}


export function options(list, selected, { empty } = {}) {
  const sel = selected == null ? '' : String(selected);
  return (
    (empty != null ? `<option value="">${esc(empty)}</option>` : '') +
    list.map((o) => `<option value="${esc(o.v)}" ${String(o.v) === sel ? 'selected' : ''}>${esc(o.n)}</option>`).join('')
  );
}

export function numOptions(from, to, selected, fmt = (n) => n) {
  let s = '';
  for (let i = from; i <= to; i++) s += `<option value="${i}" ${i === Number(selected) ? 'selected' : ''}>${fmt(i)}</option>`;
  return s;
}

/** حالة فارغة: أيقونة تناسب المعنى، ونص، وزر للخطوة التالية إن وُجد */
export function empty(text, actionHtml = '', ic) {
  let tone = '';
  if (!ic) {
    if (/للمدير فقط|صلاحية/.test(text)) ic = 'lock';
    else if (/غير موجود|لا نتائج|مطابق|بهذا الرقم/.test(text)) ic = 'search';
    else if (/✔|الحمد لله|ما شاء الله/.test(text)) { ic = 'check'; tone = 'ok'; }
    else ic = 'book';
  }
  const pic = { search: 'lamp', lock: 'geo', check: 'star', award: 'star', calendar: 'star' }[ic] || 'rahl';
  return `<div class="empty ${tone}"><div class="empty-icon">${art(pic)}</div><p>${esc(text)}</p>${actionHtml ? `<div class="empty-act">${actionHtml}</div>` : ''}</div>`;
}

/** اهتزاز خفيف (إن دعمه الجهاز) */
export function buzz(ms = 12) {
  try { navigator.vibrate?.(ms); } catch { /* غير مدعوم */ }
}

/** هيكل مبدئي أثناء تحميل الصفحة */
export const skeleton = () => `<div class="skel" aria-busy="true" aria-label="جارٍ التحميل">
  <div class="sk sk-title"></div><div class="sk sk-card"></div><div class="sk sk-row"></div><div class="sk sk-row"></div><div class="sk sk-row short"></div></div>`;

export function pageHead(title, { back, actions = '' } = {}) {
  return `<div class="page-head">
    ${back ? `<a class="icon-btn" href="${esc(back)}" aria-label="رجوع">${icon('back')}</a>` : ''}
    <h1>${esc(title)}</h1>
    <div class="page-actions">${actions}</div>
  </div>`;
}

const PATHS = {
  home: 'M3 11.5 12 4l9 7.5V20a1 1 0 0 1-1 1h-5v-6h-6v6H4a1 1 0 0 1-1-1z',
  check: 'M4 12.5 9 17.5 20 6.5',
  book: 'M4 5a2 2 0 0 1 2-2h13v16H6a2 2 0 0 0-2 2zM4 21V5M8 7h7',
  users: 'M16 19v-1.5a3.5 3.5 0 0 0-3.5-3.5h-5A3.5 3.5 0 0 0 4 17.5V19M10 10.5a3.5 3.5 0 1 0 0-7 3.5 3.5 0 0 0 0 7ZM20 19v-1.5a3.5 3.5 0 0 0-2.5-3.35M15.5 3.65a3.5 3.5 0 0 1 0 6.7',
  menu: 'M4 6h16M4 12h16M4 18h16',
  back: 'M9 5l7 7-7 7',
  plus: 'M12 5v14M5 12h14',
  search: 'M11 18a7 7 0 1 0 0-14 7 7 0 0 0 0 14ZM20 20l-4-4',
  edit: 'M4 20h4L19 9l-4-4L4 16zM14 6l4 4',
  trash: 'M5 7h14M10 11v6M14 11v6M6 7l1 13h10l1-13M9 7V4h6v3',
  whatsapp: 'M4 20l1.3-3.9A8 8 0 1 1 8 19zM9 9.5c0 3 2.5 5.5 5.5 5.5l1-1.5-2-1-1 .8a4 4 0 0 1-2.3-2.3l.8-1-1-2z',
  award: 'M12 15a6 6 0 1 0 0-12 6 6 0 0 0 0 12ZM8.5 14 7 21l5-3 5 3-1.5-7',
  layers: 'M12 3 2 8l10 5 10-5zM2 13l10 5 10-5',
  settings: 'M12 15a3 3 0 1 0 0-6 3 3 0 0 0 0 6ZM19.4 15a1.7 1.7 0 0 0 .3 1.8l.1.1a2 2 0 1 1-2.8 2.8l-.1-.1a1.7 1.7 0 0 0-1.8-.3 1.7 1.7 0 0 0-1 1.5V21a2 2 0 1 1-4 0v-.1a1.7 1.7 0 0 0-1.1-1.5 1.7 1.7 0 0 0-1.8.3l-.1.1a2 2 0 1 1-2.8-2.8l.1-.1a1.7 1.7 0 0 0 .3-1.8 1.7 1.7 0 0 0-1.5-1H3a2 2 0 1 1 0-4h.1a1.7 1.7 0 0 0 1.5-1.1 1.7 1.7 0 0 0-.3-1.8l-.1-.1a2 2 0 1 1 2.8-2.8l.1.1a1.7 1.7 0 0 0 1.8.3H9a1.7 1.7 0 0 0 1-1.5V3a2 2 0 1 1 4 0v.1a1.7 1.7 0 0 0 1 1.5 1.7 1.7 0 0 0 1.8-.3l.1-.1a2 2 0 1 1 2.8 2.8l-.1.1a1.7 1.7 0 0 0-.3 1.8V9a1.7 1.7 0 0 0 1.5 1H21a2 2 0 1 1 0 4h-.1a1.7 1.7 0 0 0-1.5 1Z',
  chart: 'M4 20V10M10 20V4M16 20v-7M22 20H2',
  user: 'M20 21v-2a4 4 0 0 0-4-4H8a4 4 0 0 0-4 4v2M12 11a4 4 0 1 0 0-8 4 4 0 0 0 0 8Z',
  clock: 'M12 21a9 9 0 1 0 0-18 9 9 0 0 0 0 18ZM12 7v5l3 2',
  swap: 'M7 4 3 8l4 4M3 8h14M17 20l4-4-4-4M21 16H7',
  upload: 'M12 16V4M7 9l5-5 5 5M4 20h16',
  download: 'M12 4v12M7 11l5 5 5-5M4 20h16',
  calendar: 'M4 6h16v14H4zM4 10h16M8 3v4M16 3v4M8 14h2M14 14h2M8 17h2',
  megaphone: 'M3 10v4h3l7 5V5l-7 5zM16.5 9a4 4 0 0 1 0 6M19 6.5a8 8 0 0 1 0 11',
  door: 'M6 21V3h12v18M3 21h18M14 12h.01',
  file: 'M6 3h9l4 4v14H6zM14 3v5h5M9 13h7M9 17h5',
  idcard: 'M3 6h18v12H3zM7.2 10.5a1.8 1.8 0 1 0 3.6 0 1.8 1.8 0 0 0-3.6 0M5.5 15.5c.6-1.4 1.7-2 3.5-2s2.9.6 3.5 2M14.5 10h4M14.5 13h4',
  archive: 'M3 4h18v4H3zM5 8v12h14V8M10 12h4',
  clipboard: 'M9 3h6v3H9zM7 4.5H5V21h14V4.5h-2M8 11h8M8 15h8M8 19h4',
  grid: 'M4 4h16v16H4zM4 9.5h16M4 15h16M10 4v16',
  userx: 'M15 19v-1.5a3.5 3.5 0 0 0-3.5-3.5h-4A3.5 3.5 0 0 0 4 17.5V19M9.5 10.5a3.5 3.5 0 1 0 0-7 3.5 3.5 0 0 0 0 7ZM17 8l4 4M21 8l-4 4',
  flag: 'M5 21V4M5 4h12l-2.5 4L17 12H5',
  hourglass: 'M7 3h10M7 21h10M8 3c0 5.5 8 4.5 8 9s-8 3.5-8 9M16 3c0 5.5-8 4.5-8 9s8 3.5 8 9',
  bell: 'M6 16v-5a6 6 0 0 1 12 0v5l2 2H4zM10 21h4',
  alert: 'M12 4 2.5 20h19zM12 10v4.5M12 17.5h.01',
  star: 'M12 3l2.6 5.6 6.1.7-4.5 4.2 1.2 6L12 16.6l-5.4 2.9 1.2-6-4.5-4.2 6.1-.7z',
  info: 'M12 21a9 9 0 1 0 0-18 9 9 0 0 0 0 18ZM12 11v5M12 8h.01',
  target: 'M12 21a9 9 0 1 0 0-18 9 9 0 0 0 0 18ZM12 16.5a4.5 4.5 0 1 0 0-9 4.5 4.5 0 0 0 0 9ZM12 12h.01',
  down: 'M6 9l6 6 6-6',
  cap: 'M2 9.5 12 4.5l10 5-10 5zM6 11.5v5c2.5 2.2 9.5 2.2 12 0v-5M22 9.5V15',
  logout: 'M14 4h5v16h-5M10 8l-4 4 4 4M6 12h10',
  sun: 'M12 16a4 4 0 1 0 0-8 4 4 0 0 0 0 8ZM12 2v2M12 20v2M4.9 4.9l1.4 1.4M17.7 17.7l1.4 1.4M2 12h2M20 12h2M4.9 19.1l1.4-1.4M17.7 6.3l1.4-1.4',
  lock: 'M6 11h12v10H6zM8.5 11V7.5a3.5 3.5 0 0 1 7 0V11M12 15v2',
  cloud: 'M7 18a4.5 4.5 0 0 1-.6-8.96A6 6 0 0 1 18 8.5a4.75 4.75 0 0 1-.5 9.5z',
  cloudoff: 'M3 3l18 18M8.5 6.2A6 6 0 0 1 18 8.5a4.75 4.75 0 0 1 2.3 8.4M17 18H7a4.5 4.5 0 0 1-.6-8.96',
  sync: 'M20 11a8 8 0 0 0-14.3-4.3L4 9M4 4v5h5M4 13a8 8 0 0 0 14.3 4.3L20 15M20 20v-5h-5',
  play: 'M8 5v14l11-7z',
  zap: 'M13 2 4 14h7l-1 8 9-12h-7z',
  help: 'M12 21a9 9 0 1 0 0-18 9 9 0 0 0 0 18ZM9.5 9.5a2.5 2.5 0 1 1 3.5 2.3c-.6.3-1 .9-1 1.6v.6M12 17h.01',
};
export function icon(name, cls = '') {
  return `<svg class="ic ${cls}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="${PATHS[name] || ''}"/></svg>`;
}

// تعديلات غير محفوظة: النماذج ذات data-guard، أو ما تعلنه الشاشة بنفسها
let dirty = false;
export const setDirty = (v = true) => { dirty = !!v; };
export const isDirty = () => dirty;
document.addEventListener('input', (e) => { if (e.target.closest?.('form[data-guard]')) dirty = true; }, true);
document.addEventListener('submit', (e) => { if (e.target.closest?.('form[data-guard]')) dirty = false; }, true);
window.addEventListener('beforeunload', (e) => { if (dirty) { e.preventDefault(); e.returnValue = ''; } });
