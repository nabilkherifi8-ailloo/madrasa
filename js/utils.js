// أدوات عامة: تاريخ، تهريب HTML، واتساب، CSV
export const esc = (s) =>
  String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);

// ---------- التاريخ ----------
export function toISO(d) {
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}
export const todayISO = () => toISO(new Date());
export function parseISO(s) {
  const [y, m, d] = String(s).split('-').map(Number);
  return new Date(y, m - 1, d);
}
export function addDays(iso, n) {
  const d = parseISO(iso);
  d.setDate(d.getDate() + n);
  return toISO(d);
}

/** أيام الأسبوع من السبت إلى الجمعة. v = رقم اليوم في JavaScript (0 = الأحد) */
export const DAYS = [
  { v: 6, n: 'السبت' },
  { v: 0, n: 'الأحد' },
  { v: 1, n: 'الإثنين' },
  { v: 2, n: 'الثلاثاء' },
  { v: 3, n: 'الأربعاء' },
  { v: 4, n: 'الخميس' },
  { v: 5, n: 'الجمعة' },
];
export const dayName = (v) => DAYS.find((d) => d.v === v)?.n || '';
export const daysText = (days = []) =>
  DAYS.filter((d) => days.includes(d.v)).map((d) => d.n).join('، ') || '—';

export function fmtDate(iso, opts = { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' }) {
  if (!iso) return '—';
  try {
    return parseISO(iso).toLocaleDateString('ar-DZ-u-nu-latn', opts);
  } catch {
    return iso;
  }
}
export const fmtShort = (iso) => fmtDate(iso, { day: 'numeric', month: 'short', year: 'numeric' });

export function ageFrom(birthDate) {
  if (!birthDate) return null;
  const b = parseISO(birthDate), n = new Date();
  let a = n.getFullYear() - b.getFullYear();
  if (n.getMonth() < b.getMonth() || (n.getMonth() === b.getMonth() && n.getDate() < b.getDate())) a--;
  return a >= 0 && a < 120 ? a : null;
}

/** تحويل تاريخ مكتوب بصيغ مختلفة إلى YYYY-MM-DD */
export function normalizeDate(v) {
  if (v == null || v === '') return '';
  if (typeof v === 'number') {
    // رقم تسلسلي من Excel
    const d = new Date(Math.round((v - 25569) * 86400 * 1000));
    return toISO(new Date(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate()));
  }
  const s = String(v).trim();
  let m = s.match(/^(\d{4})[-/.](\d{1,2})[-/.](\d{1,2})/);
  if (m) return `${m[1]}-${m[2].padStart(2, '0')}-${m[3].padStart(2, '0')}`;
  m = s.match(/^(\d{1,2})[-/.](\d{1,2})[-/.](\d{4})/);
  if (m) return `${m[3]}-${m[2].padStart(2, '0')}-${m[1].padStart(2, '0')}`;
  if (/^\d{4}$/.test(s)) return `${s}-01-01`;
  return '';
}

// ---------- الهاتف وواتساب ----------
/** تحويل الرقم الجزائري إلى صيغة دولية بدون + : 0550123456 → 213550123456 */
export function toIntlPhone(phone) {
  let p = String(phone || '').replace(/[^\d+]/g, '');
  if (!p) return '';
  if (p.startsWith('+')) p = p.slice(1);
  else if (p.startsWith('00')) p = p.slice(2);
  else if (p.startsWith('0')) p = '213' + p.slice(1);
  else if (p.length === 9) p = '213' + p;
  return /^\d{8,15}$/.test(p) ? p : '';
}
export function waLink(phone, text) {
  const p = toIntlPhone(phone);
  if (!p) return '';
  return `https://wa.me/${p}?text=${encodeURIComponent(text)}`;
}

// ---------- CSV ----------
export function parseCSV(text) {
  text = String(text).replace(/^﻿/, '');
  const firstLine = text.split(/\r?\n/)[0] || '';
  const counts = { ',': 0, ';': 0, '\t': 0 };
  for (const ch of firstLine) if (ch in counts) counts[ch]++;
  const delim = Object.entries(counts).sort((a, b) => b[1] - a[1])[0][0];
  const rows = [];
  let row = [], field = '', q = false;
  for (let i = 0; i < text.length; i++) {
    const c = text[i];
    if (q) {
      if (c === '"') {
        if (text[i + 1] === '"') { field += '"'; i++; } else q = false;
      } else field += c;
    } else if (c === '"') q = true;
    else if (c === delim) { row.push(field); field = ''; }
    else if (c === '\n' || c === '\r') {
      if (c === '\r' && text[i + 1] === '\n') i++;
      row.push(field); rows.push(row); row = []; field = '';
    } else field += c;
  }
  if (field !== '' || row.length) { row.push(field); rows.push(row); }
  return rows.filter((r) => r.some((x) => String(x).trim() !== ''));
}

export function toCSV(rows) {
  const cell = (v) => {
    const s = String(v ?? '');
    return /[",\n\r;]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
  };
  return '﻿' + rows.map((r) => r.map(cell).join(',')).join('\r\n');
}

export function download(filename, content, type = 'text/plain') {
  const blob = content instanceof Blob ? content : new Blob([content], { type });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 2000);
}

export function loadScript(src) {
  return new Promise((resolve, reject) => {
    const s = document.createElement('script');
    s.src = src;
    s.onload = resolve;
    s.onerror = () => reject(new Error('تعذّر تحميل المكتبة. تحقّق من الاتصال بالإنترنت.'));
    document.head.appendChild(s);
  });
}

export const groupBy = (list, key) => {
  const m = new Map();
  for (const x of list) {
    const k = typeof key === 'function' ? key(x) : x[key];
    if (!m.has(k)) m.set(k, []);
    m.get(k).push(x);
  }
  return m;
};

/** مطابقة بحث عربي تتجاهل الهمزات والتشكيل والتاء المربوطة */
export function normalizeAr(s) {
  return String(s || '')
    .replace(/[ً-ٰٟ]/g, '')
    .replace(/[أإآٱ]/g, 'ا')
    .replace(/ى/g, 'ي')
    .replace(/ة/g, 'ه')
    .replace(/ؤ/g, 'و')
    .replace(/ئ/g, 'ي')
    .toLowerCase()
    .trim();
}

// مكتبة SheetJS (إصدار محدد) تُحمَّل عند الحاجة فقط
export const SHEETJS = 'https://cdn.sheetjs.com/xlsx-0.20.3/package/dist/xlsx.full.min.js';

/**
 * تصدير Excel منسّق: ورقة من اليمين إلى اليسار، عرض أعمدة مناسب، وتصفية على سطر العناوين.
 * sheets: [{ name, rows }] — rows: مصفوفة أسطر، أولها العناوين.
 */
export async function downloadXlsx(filename, sheets) {
  if (!window.XLSX) await loadScript(SHEETJS);
  const X = window.XLSX;
  const wb = X.utils.book_new();
  for (const { name, rows } of sheets) {
    const ws = X.utils.aoa_to_sheet(rows);
    const n = Math.max(...rows.map((r) => r.length));
    ws['!cols'] = Array.from({ length: n }, (_, c) => ({
      wch: Math.min(50, Math.max(6, ...rows.map((r) => String(r[c] ?? '').length + 2))),
    }));
    if (rows.length > 1) ws['!autofilter'] = { ref: X.utils.encode_range({ s: { r: 0, c: 0 }, e: { r: rows.length - 1, c: n - 1 } }) };
    X.utils.book_append_sheet(wb, ws, String(name).replace(/[\\/?*[\]:]/g, ' ').slice(0, 31));
  }
  wb.Workbook = { Views: [{ RTL: true }] };
  const data = X.write(wb, { type: 'array', bookType: 'xlsx', compression: true });
  download(filename, new Blob([data], { type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' }));
}

/** نطاق وقت الحلقة معزولًا باتجاه يسار-يمين حتى لا ينقلب في النص العربي */
export const timeRange = (h) => (h?.startTime ? `<bdi dir="ltr">${esc(h.startTime)}${h.endTime ? `–${esc(h.endTime)}` : ''}</bdi>` : '');
/** النسخة النصية (للوثائق) بعلامات العزل */
export const timeRangeText = (h) => (h?.startTime ? `\u2066${h.startTime}${h.endTime ? `–${h.endTime}` : ''}\u2069` : '');
