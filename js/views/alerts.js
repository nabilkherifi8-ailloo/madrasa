// تنبيهات المتابعة في الصفحة الرئيسية
import { db } from '../db.js';
import { esc, todayISO, addDays, parseISO, fmtDate } from '../utils.js';
import { icon } from '../ui.js';
import { holidayOn, riskFor } from '../stats.js';
import { needsContact } from './archive.js';

const NO_REC_DAYS = 14;
const ABSENT_STREAK = 3;

/** يحسب التنبيهات للحلقات والطلاب الظاهرين للمستخدم */
export async function computeAlerts(halaqat, students) {
  const today = todayISO();
  const settings = await db.getSettings();
  const ids = new Set(halaqat.map((h) => h.id));
  const [att, recs] = await Promise.all([db.listAttendance({ from: addDays(today, -60) }), db.listRecitations()]);
  const myAtt = att.filter((a) => ids.has(a.halaqaId)); // الأحدث أولًا

  // 1) حصص فائتة دون حضور (آخر 7 أيام، دون اليوم)
  const missing = [];
  const attKey = new Set(myAtt.map((a) => a.id));
  for (const h of halaqat) {
    const since = (h.createdAt || '').slice(0, 10);
    for (let d = 1; d <= 7; d++) {
      const date = addDays(today, -d);
      if (since && date < since) continue;
      if (!(h.days || []).includes(parseISO(date).getDay())) continue;
      if (holidayOn(settings, date)) continue;
      if (!attKey.has(`${h.id}_${date}`)) missing.push({ h, date });
    }
  }

  // 2) غياب متتالٍ (الغياب بعذر لا يقطع العدّ ولا يُحسب)
  const active = students.filter((s) => s.status === 'active');
  const streaks = [];
  for (const s of active) {
    let n = 0;
    for (const a of myAtt) {
      const st = a.records?.[s.id];
      if (!st || st === 'excused') continue;
      if (st === 'absent') n++;
      else break;
    }
    if (n >= ABSENT_STREAK) streaks.push({ s, n });
  }

  // 3) حضر في آخر 14 يومًا ولم يسمّع شيئًا
  const lastRec = new Map();
  for (const r of recs) if (!lastRec.has(r.studentId) || lastRec.get(r.studentId) < r.date) lastRec.set(r.studentId, r.date);
  const cutoff = addDays(today, -NO_REC_DAYS);
  const presentRecently = new Set();
  for (const a of myAtt) {
    if (a.date < cutoff) continue;
    for (const [sid, st] of Object.entries(a.records || {})) if (st === 'present' || st === 'late') presentRecently.add(sid);
  }
  const noRec = active.filter((s) => presentRecently.has(s.id) && !((lastRec.get(s.id) || '') >= cutoff));

  // 4) مؤشر الخطر المرتفع
  const recsBy = {};
  recs.forEach((r) => (recsBy[r.studentId] ||= []).push(r));
  const risky = active.map((s) => ({ s, ...riskFor(s, recsBy[s.id] || [], myAtt) })).filter((r) => r.level === 'high').sort((a, b) => b.score - a.score);

  // 5) منقطعون لم يُتواصل مع أوليائهم
  const contact = students.filter((s) => needsContact(s, today));

  return { missing, streaks: streaks.sort((a, b) => b.n - a.n), noRec, risky, contact };
}

export function alertsHtml({ missing, streaks, noRec, risky = [], contact = [] }, hName) {
  if (!missing.length && !streaks.length && !noRec.length && !risky.length && !contact.length) return '';
  const block = (title, count, items, cls = '') => `
    <details class="alert-item ${cls}"><summary><b>${count}</b> ${title}</summary><div class="list">${items}</div></details>`;
  return `<section class="card alerts">
    <h3 class="card-title">${icon('clock')} تنبيهات</h3>
    ${missing.length ? block('حصة دون تسجيل حضور (آخر 7 أيام)', missing.length, missing.slice(0, 30).map(({ h, date }) =>
      `<a class="list-item static" href="#/attendance?h=${h.id}&d=${date}"><span class="li-main"><b>${esc(h.name)}</b><small>${esc(fmtDate(date))}</small></span><span class="btn small ghost">تسجيل</span></a>`).join(''), 'warn') : ''}
    ${streaks.length ? block(`طالب غاب ${ABSENT_STREAK} حصص متتالية أو أكثر`, streaks.length, streaks.slice(0, 30).map(({ s, n }) =>
      `<a class="list-item static" href="#/students/${s.id}"><span class="li-main"><b>${esc(s.fullName)}</b><small>${esc(hName[s.halaqaId] || '')}</small></span><span class="pill st-absent">${n} غيابات</span></a>`).join(''), 'bad') : ''}
    ${noRec.length ? block(`طالب حضر ولم يسمّع منذ ${NO_REC_DAYS} يومًا`, noRec.length, noRec.slice(0, 30).map((s) =>
      `<a class="list-item static" href="#/students/${s.id}"><span class="li-main"><b>${esc(s.fullName)}</b><small>${esc(hName[s.halaqaId] || '')}</small></span></a>`).join('')) : ''}
    ${risky.length ? block('طالب في خطر الانقطاع', risky.length, risky.slice(0, 30).map((r) =>
      `<a class="list-item static" href="#/students/${r.s.id}"><span class="risk-score r-high">${r.score}</span><span class="li-main"><b>${esc(r.s.fullName)}</b><small>${r.reasons.map(esc).join(' · ')}</small></span></a>`).join('') +
      '<a class="btn small ghost" href="#/reports?r=risk">التفاصيل</a>', 'bad') : ''}
    ${contact.length ? block('منقطع لم يُتواصل مع وليّه', contact.length, contact.slice(0, 30).map((s) =>
      `<a class="list-item static" href="#/archive?t=left&p=1"><span class="li-main"><b>${esc(s.fullName)}</b><small>${esc(hName[s.halaqaId] || '')}${s.leftAt ? ` · منذ ${esc(fmtDate(s.leftAt, { day: 'numeric', month: 'long' }))}` : ''}</small></span></a>`).join(''), 'warn') : ''}
  </section>`;
}
