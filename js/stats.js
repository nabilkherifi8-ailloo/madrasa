// حسابات مشتركة للتقارير والإحصائيات
import { todayISO, addDays, toISO, parseISO } from './utils.js';
import { rangeThumuns, hizbWord } from './quran.js';

/** فترات جاهزة */
export const PRESETS = [
  { v: 'week', n: 'آخر 7 أيام' },
  { v: 'month', n: 'هذا الشهر' },
  { v: 'last-month', n: 'الشهر الماضي' },
  { v: '3months', n: 'آخر 3 أشهر' },
  { v: 'custom', n: 'فترة مخصّصة' },
];

export function monthRange(ym) {
  const [y, m] = ym.split('-').map(Number);
  const from = `${ym}-01`;
  const to = toISO(new Date(y, m, 0)); // آخر يوم في الشهر
  return { from, to };
}

export const thisMonth = () => todayISO().slice(0, 7);
export function prevMonth(ym = thisMonth()) {
  const [y, m] = ym.split('-').map(Number);
  const d = new Date(y, m - 2, 1);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;
}

export function monthName(ym) {
  const [y, m] = ym.split('-').map(Number);
  return new Intl.DateTimeFormat('ar-DZ-u-nu-latn', { month: 'long', year: 'numeric' }).format(new Date(y, m - 1, 1));
}

// السنوات الدراسية (من شؤون المدرسة) تظهر فتراتٍ جاهزة في التقارير
let YEARS = [];
export function setYears(list = []) { YEARS = [...list].sort((a, b) => (b.from || '').localeCompare(a.from || '')); }
export const getYears = () => YEARS;
export const currentYear = () => YEARS.find((y) => y.current) || null;
export const yearPresets = () => YEARS.map((y) => ({ v: `y:${y.id}`, n: `السنة ${y.name}${y.current ? ' (الحالية)' : ''}` }));

/** يحوّل اختيار الفترة إلى تاريخَي بداية ونهاية */
export function resolvePeriod({ p = 'month', from, to } = {}) {
  const today = todayISO();
  if (String(p).startsWith('y:')) {
    const y = YEARS.find((x) => `y:${x.id}` === p);
    if (y) return { p, from: y.from, to: y.to < today ? y.to : today, year: y };
  }
  switch (p) {
    case 'week': return { p, from: addDays(today, -6), to: today };
    case 'last-month': return { p, ...monthRange(prevMonth()) };
    case '3months': return { p, from: addDays(today, -90), to: today };
    case 'custom': {
      const f = from || addDays(today, -30);
      const t = to || today;
      return f <= t ? { p, from: f, to: t } : { p, from: t, to: f };
    }
    default: return { p: 'month', from: `${thisMonth()}-01`, to: today };
  }
}

export const inRange = (d, from, to) => d >= from && d <= to;

/** الأثمان التي حُفظت (حفظ جديد غير «يُعاد») خلال فترة */
export function newThumuns(recs, from, to) {
  const set = new Set();
  for (const r of recs) {
    if (r.type !== 'hifz' || r.grade === 'retake' || !inRange(r.date, from, to)) continue;
    rangeThumuns(r.from, r.to).forEach((i) => set.add(i));
  }
  return set;
}

/** تجميع الحضور لكل طالب: Map(studentId → عدّادات) */
export function attendanceBy(attDocs) {
  const map = new Map();
  for (const a of attDocs) {
    for (const [sid, st] of Object.entries(a.records || {})) {
      let c = map.get(sid);
      if (!c) map.set(sid, (c = { present: 0, absent: 0, excused: 0, late: 0 }));
      if (st in c) c[st]++;
    }
  }
  return map;
}

/** نسبة الحضور = (حاضر + متأخر) ÷ (المجموع − الغياب بعذر) */
export function attRate(c) {
  if (!c) return null;
  const denom = c.present + c.late + c.absent;
  return denom > 0 ? Math.round(((c.present + c.late) / denom) * 100) : null;
}

export function sumCounts(list) {
  const t = { present: 0, absent: 0, excused: 0, late: 0 };
  for (const c of list) if (c) for (const k in t) t[k] += c[k] || 0;
  return t;
}

/** هدف الشهر: هل الطالب على المسار؟ */
export function goalStatus(goal, doneThisMonth, ym = thisMonth()) {
  if (!goal) return null;
  const { from, to } = monthRange(ym);
  const today = todayISO();
  const days = parseISO(to).getDate();
  const elapsed = today > to ? days : today < from ? 0 : parseISO(today).getDate();
  const expected = (goal * elapsed) / days;
  const pct = Math.min(100, Math.round((doneThisMonth / goal) * 100));
  let state = 'on';
  if (doneThisMonth >= goal) state = 'done';
  else if (doneThisMonth + 0.001 < expected * 0.75) state = 'behind';
  return { goal, done: doneThisMonth, pct, state, expected: Math.round(expected * 10) / 10 };
}

export const goalStateName = (s) => ({ done: 'حقّق الهدف', on: 'على المسار', behind: 'متأخر عن الهدف' })[s] || '';

/** المعالم التي تستحق شهادة: كل 5 أحزاب، ونصف القرآن، والختمة */
export function milestones(totalThumuns) {
  const hizbs = Math.floor(totalThumuns / 8);
  const out = [];
  for (let h = 5; h <= hizbs && h < 60; h += 5) out.push({ hizbs: h, label: h === 30 ? 'نصف القرآن الكريم (30 حزبًا)' : hizbWord(h) });
  if (totalThumuns >= 480) out.push({ hizbs: 60, label: 'القرآن الكريم كاملًا (ختمة)' });
  return out.reverse();
}

/** العطلة التي يقع فيها التاريخ (إن وُجدت) — settings.holidays = [{ id, name, from, to }] */
export function holidayOn(settings, date) {
  return (settings?.holidays || []).find((h) => h.from <= date && date <= (h.to || h.from)) || null;
}

// ---------------------------------------------------------------- المراجعة
/**
 * حالة مراجعة الأحزاب المحفوظة: آخر مرة سُمِّع فيها كل حزب (حفظًا أو مراجعةً بتقدير غير «يُعاد»).
 * تُرجع قائمة مرتّبة من الأقدم: [{ hizb, last, days }] — last فارغ إن لم يُسمَّع قط (محفوظ سابق).
 */
export function reviewState(memSet, recs, today = todayISO()) {
  const memHizbs = new Set([...memSet].map((i) => Math.floor(i / 8) + 1));
  const last = new Map();
  for (const r of recs) {
    if (r.grade === 'retake') continue;
    for (const i of rangeThumuns(r.from, r.to)) {
      const h = Math.floor(i / 8) + 1;
      if (!last.has(h) || last.get(h) < r.date) last.set(h, r.date);
    }
  }
  const t = parseISO(today);
  return [...memHizbs].map((h) => {
    const d = last.get(h) || '';
    return { hizb: h, last: d, days: d ? Math.round((t - parseISO(d)) / 86400000) : Infinity };
  }).sort((a, b) => b.days - a.days || a.hizb - b.hizb);
}

/** بداية الأسبوع الدراسي (السبت) */
export function weekStart(iso = todayISO()) {
  const d = parseISO(iso);
  const back = (d.getDay() + 1) % 7; // السبت = 6
  return addDays(iso, -back);
}

/** حالة الخطة الأسبوعية: المطلوب والمنجز منذ السبت */
export function weekPlanStatus(goal, recs, today = todayISO()) {
  if (!goal) return null;
  const from = weekStart(today);
  const done = newThumuns(recs, from, today).size;
  return { goal, done, pct: Math.min(100, Math.round((done / goal) * 100)), from, state: done >= goal ? 'done' : 'on' };
}

/** عدّ الأخطاء حسب النوع، وأكثر الأحزاب تعثّرًا (أخطاء + «يُعاد») */
export function mistakeStats(recs, sinceIso) {
  const byType = {};
  const byHizb = {};
  for (const r of recs) {
    if (sinceIso && r.date < sinceIso) continue;
    const bad = (r.mistakes || []).length + (r.grade === 'retake' ? 2 : 0);
    (r.mistakes || []).forEach((m) => (byType[m] = (byType[m] || 0) + 1));
    if (bad) {
      const hs = new Set(rangeThumuns(r.from, r.to).map((i) => Math.floor(i / 8) + 1));
      hs.forEach((h) => (byHizb[h] = (byHizb[h] || 0) + bad));
    }
  }
  return {
    byType: Object.entries(byType).sort((a, b) => b[1] - a[1]),
    hardHizbs: Object.entries(byHizb).sort((a, b) => b[1] - a[1]).slice(0, 5).map(([h, n]) => ({ hizb: Number(h), n })),
  };
}

// ---------------------------------------------------------------- مؤشر الخطر
/**
 * يجمع إشارات الخطر في آخر 4 أسابيع مقارنة بالأربعة قبلها:
 * غياب متزايد، حفظ متراجع، سلوك يحتاج متابعة، غياب متتالٍ.
 * score من 0 إلى 100؛ 40 فأكثر = يحتاج متابعة، 70 فأكثر = خطر مرتفع.
 */
export function riskFor(student, recs, attDocs, today = todayISO()) {
  const a = addDays(today, -27), b = addDays(today, -55);
  const cur = attDocs.filter((x) => x.date >= a && x.records?.[student.id]);
  const prev = attDocs.filter((x) => x.date >= b && x.date < a && x.records?.[student.id]);
  const absRate = (list) => {
    const n = list.filter((x) => x.records[student.id] !== 'excused').length;
    return n ? list.filter((x) => x.records[student.id] === 'absent').length / n : 0;
  };
  const rc = absRate(cur), rp = absRate(prev);
  const nowNew = newThumuns(recs, a, today).size;
  const prevNew = newThumuns(recs, b, addDays(a, -1)).size;
  let streak = 0;
  for (const x of [...cur].sort((p, q) => q.date.localeCompare(p.date))) {
    const st = x.records[student.id];
    if (st === 'excused') continue;
    if (st === 'absent') streak++; else break;
  }
  const weakBeh = cur.filter((x) => x.behavior?.[student.id] === 'weak').length;
  const reasons = [];
  let score = 0;
  if (rc >= 0.25) { score += 30; reasons.push(`غياب ${Math.round(rc * 100)}% في الشهر الأخير`); }
  if (rc - rp >= 0.15) { score += 20; reasons.push('الغياب في ازدياد'); }
  if (streak >= 3) { score += 25; reasons.push(`${streak} غيابات متتالية`); }
  if (prevNew >= 2 && nowNew <= prevNew / 2) { score += 20; reasons.push('الحفظ تراجع إلى النصف أو أقل'); }
  if (cur.length >= 4 && nowNew === 0) { score += 15; reasons.push('لا حفظ جديد منذ 4 أسابيع'); }
  if (weakBeh >= 2) { score += 10; reasons.push('سلوك يحتاج متابعة'); }
  return { score: Math.min(100, score), reasons, level: score >= 70 ? 'high' : score >= 40 ? 'mid' : 'low' };
}
