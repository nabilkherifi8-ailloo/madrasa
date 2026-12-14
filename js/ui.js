// عناصر واجهة مشتركة: تنبيه، نافذة سفلية، أيقونات، قوائم اختيار
import { esc } from './utils.js';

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
  const close = () => {
    sheet.classList.add('hidden');
    sheet.innerHTML = '';
    document.body.classList.remove('no-scroll');
    onClose?.();
  };
  sheet.querySelectorAll('[data-close]').forEach((b) => b.addEventListener('click', close));
  return { el: sheet.querySelector('.sheet-body'), close };
}
export function closeSheet() {
  const sheet = document.getElementById('sheet');
  if (!sheet.classList.contains('hidden')) {
    sheet.classList.add('hidden');
    sheet.innerHTML = '';
    document.body.classList.remove('no-scroll');
  }
}

export function confirmBox(msg) {
  return Promise.resolve(window.confirm(msg));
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

export function empty(text, actionHtml = '') {
  return `<div class="empty"><div class="empty-icon">${icon('book')}</div><p>${esc(text)}</p>${actionHtml}</div>`;
}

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
};
export function icon(name, cls = '') {
  return `<svg class="ic ${cls}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="${PATHS[name] || ''}"/></svg>`;
}
