// أدوات حساب الحفظ بالأحزاب والأثمان (60 حزبًا × 8 أثمان = 480 ثمنًا)
import { HIZB_NAMES, THUMUN_NAMES, THUMUN_REFS, SURAH_NAMES, TO_VERIFY } from './quran-data.js';

export const HIZBS = 60;
export const THUMUNS = 8;
export const TOTAL = HIZBS * THUMUNS;

/** رقم الثمن الكلّي 0..479 */
export const idx = (h, t) => (h - 1) * THUMUNS + (t - 1);
export const fromIdx = (i) => ({ hizb: Math.floor(i / THUMUNS) + 1, thumun: (i % THUMUNS) + 1 });

export function hizbLabel(h) {
  const n = HIZB_NAMES[h];
  return n ? `الحزب ${h} (${n})` : `الحزب ${h}`;
}

export function thumunName(h, t) {
  return THUMUN_NAMES[h]?.[t - 1] || '';
}

/** موضع بداية الثمن: «البقرة 26» (العدّ الكوفي كما في مصحف الشاذلي) */
export function thumunRef(h, t) {
  const r = THUMUN_REFS[h]?.[t - 1];
  if (!r) return '';
  return `${SURAH_NAMES[r[0]]} ${r[1]}${r[4] ? ' (وسط الآية)' : ''}`;
}

/** صفحة الثمن في مصحف الشاذلي */
export const thumunPage = (h, t) => THUMUN_REFS[h]?.[t - 1]?.[2] ?? null;

/** هل موضع هذا الثمن مُعلَّم للمراجعة (اختلاف بين المصدرين) */
export const needsVerify = (h, t) => TO_VERIFY.includes(idx(h, t) + 1);

/** نص خيار الثمن في القوائم: «3 · إن الله لا يستحي» */
export function thumunOption(h, t) {
  const n = thumunName(h, t);
  return n ? `${t} · ${n}` : `الثمن ${t}`;
}

/** «الحزب 12 – الثمن 3» أو مع الاسم إن وُجد */
export function posLabel(p) {
  if (!p) return '';
  const n = thumunName(p.hizb, p.thumun);
  const base = `الحزب ${p.hizb} – الثمن ${p.thumun}`;
  return n ? `${n} (${base})` : base;
}

export function shortPos(p) {
  return p ? `ح${p.hizb} ث${p.thumun}` : '';
}

/**
 * الأثمان التي يغطيها تسميع «من … إلى …».
 * - إذا كان «من» قبل «إلى» في المصحف: كل الأثمان بينهما.
 * - إذا كان «من» بعد «إلى» وفي حزب مختلف (الحفظ من آخر المصحف):
 *   بقية حزب «من» ثم الأحزاب بينهما ثم بداية حزب «إلى».
 * - داخل الحزب نفسه: الأثمان بين الرقمين.
 */
export function rangeThumuns(from, to) {
  if (!from || !to) return [];
  const a = idx(from.hizb, from.thumun);
  const b = idx(to.hizb, to.thumun);
  const out = [];
  if (a <= b || from.hizb === to.hizb) {
    const [s, e] = a <= b ? [a, b] : [b, a];
    for (let i = s; i <= e; i++) out.push(i);
    return out;
  }
  // اتجاه تنازلي بالأحزاب
  for (let t = from.thumun; t <= THUMUNS; t++) out.push(idx(from.hizb, t));
  for (let h = from.hizb - 1; h > to.hizb; h--) for (let t = 1; t <= THUMUNS; t++) out.push(idx(h, t));
  for (let t = 1; t <= to.thumun; t++) out.push(idx(to.hizb, t));
  return out;
}

export const countRange = (from, to) => rangeThumuns(from, to).length;

/** الموضع التالي حسب اتجاه الطالب (desc = من آخر المصحف) */
export function nextPos(p, desc = false) {
  if (p.thumun < THUMUNS) return { hizb: p.hizb, thumun: p.thumun + 1 };
  const h = desc ? p.hizb - 1 : p.hizb + 1;
  if (h < 1 || h > HIZBS) return { ...p };
  return { hizb: h, thumun: 1 };
}

export function advance(p, n, desc = false) {
  let cur = { ...p };
  for (let i = 0; i < n; i++) cur = nextPos(cur, desc);
  return cur;
}

/** مجموعة الأثمان المحفوظة: تسميع «حفظ جديد» غير «يُعاد» */
export function memorizedSet(recitations) {
  const s = new Set();
  for (const r of recitations) {
    if (r.type !== 'hifz' || r.grade === 'retake') continue;
    for (const i of rangeThumuns(r.from, r.to)) s.add(i);
  }
  return s;
}

/** المحفوظ الكلّي = المحفوظ السابق (يصرّح به المعلم) + الحفظ الجديد المسجَّل */
export function memorizedFor(student, recitations) {
  const s = memorizedSet(recitations);
  for (const i of student?.priorThumuns || []) if (i >= 0 && i < TOTAL) s.add(i);
  return s;
}

/** عدد الأثمان المحفوظة في كل حزب (مصفوفة من 60 عنصرًا) */
export function hizbCounts(set) {
  const c = new Array(HIZBS).fill(0);
  for (const i of set) c[Math.floor(i / THUMUNS)]++;
  return c;
}

export function summarize(set) {
  const n = set.size;
  const counts = hizbCounts(set);
  return {
    thumuns: n,
    hizbEq: Math.floor(n / THUMUNS),        // ما يعادل أحزابًا كاملة
    restThumuns: n % THUMUNS,
    fullHizbs: counts.filter((x) => x === THUMUNS).length,
    percent: Math.round((n / TOTAL) * 1000) / 10,
    counts,
  };
}

/** نص مختصر: «12 حزبًا و3 أثمان» */
export function amountText(n) {
  const h = Math.floor(n / THUMUNS), t = n % THUMUNS;
  const parts = [];
  if (h) parts.push(hizbWord(h));
  if (t) parts.push(thumunWord(t));
  return parts.length ? parts.join(' و') : 'لا شيء بعد';
}

export function hizbWord(n) {
  if (n === 1) return 'حزب واحد';
  if (n === 2) return 'حزبان';
  if (n >= 3 && n <= 10) return `${n} أحزاب`;
  return `${n} حزبًا`;
}
export function thumunWord(n) {
  if (n === 1) return 'ثمن واحد';
  if (n === 2) return 'ثمنان';
  if (n >= 3 && n <= 10) return `${n} أثمان`;
  return `${n} ثمنًا`;
}

/** هل يحفظ الطالب من آخر المصحف؟ يُستنتج من ترتيب تسميعاته */
export function inferDesc(recitations) {
  const hifz = recitations
    .filter((r) => r.type === 'hifz')
    .sort((a, b) => (a.date + (a.createdAt || '')).localeCompare(b.date + (b.createdAt || '')));
  for (let i = hifz.length - 1; i > 0; i--) {
    const cur = hifz[i].to.hizb, prev = hifz[i - 1].to.hizb;
    if (cur !== prev) return cur < prev;
  }
  if (hifz.length) {
    const r = hifz[hifz.length - 1];
    if (r.from.hizb !== r.to.hizb) return r.from.hizb > r.to.hizb;
    return r.to.hizb > 30; // تخمين: من يبدأ من آخر المصحف يكون غالبًا في النصف الثاني
  }
  return null;
}
