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
  return new Intl.DateTimeFormat('ar-DZ', { month: 'long', year: 'numeric' }).format(new Date(y, m - 1, 1));
}

/** يحوّل اختيار الفترة إلى تاريخَي بداية ونهاية */
export function resolvePeriod({ p = 'month', from, to } = {}) {
  const today = todayISO();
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
