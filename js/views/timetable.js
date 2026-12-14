// جدول الحصص الأسبوعي: الحلقات حسب الأيام، مع كشف تعارض القاعات والمعلمين وتجاوز السعة
import { db } from '../db.js';
import { hColor } from '../look.js';
import { isAdmin, visibleHalaqat } from '../session.js';
import { esc, DAYS } from '../utils.js';
import { icon, pageHead, empty, options } from '../ui.js';
import { periodName } from '../constants.js';
import { capOf } from './org.js';

const overlap = (a, b) => {
  if (a.startTime && a.endTime && b.startTime && b.endTime) return a.startTime < b.endTime && b.startTime < a.endTime;
  // دون أوقات: الفترة نفسها تُعدّ تداخلًا محتملًا
  return !a.startTime && !b.startTime && a.period === b.period;
};

/** يكشف التعارضات: [{ day, a, b, why }] */
export function findConflicts(halaqat) {
  const out = [];
  for (const d of DAYS) {
    const list = halaqat.filter((h) => (h.days || []).includes(d.v));
    for (let i = 0; i < list.length; i++) {
      for (let j = i + 1; j < list.length; j++) {
        const a = list[i], b = list[j];
        if (!overlap(a, b)) continue;
        if (a.roomId && a.roomId === b.roomId) out.push({ day: d.v, a, b, why: 'room' });
        if (a.teacherId && a.teacherId === b.teacherId) out.push({ day: d.v, a, b, why: 'teacher' });
      }
    }
  }
  return out;
}

export async function timetableView(el, { query: q = {} }) {
  const [halaqat, teachers, rooms, students] = await Promise.all([visibleHalaqat(), db.listTeachers(), db.listKind('school', 'room'), db.listStudents()]);
  const tName = Object.fromEntries(teachers.map((t) => [t.id, t.name]));
  const room = Object.fromEntries(rooms.map((r) => [r.id, r]));
  const count = {};
  students.filter((s) => s.status === 'active').forEach((s) => (count[s.halaqaId] = (count[s.halaqaId] || 0) + 1));
  const conflicts = findConflicts(halaqat);
  const bad = new Set(conflicts.flatMap((c) => [`${c.day}_${c.a.id}`, `${c.day}_${c.b.id}`]));
  const shown = halaqat.filter((h) => (!q.t || h.teacherId === q.t) && (!q.room || h.roomId === q.room));
  const sortKey = (h) => `${h.startTime || (h.period === 'morning' ? '08:00' : '14:00')}${h.name}`;

  el.innerHTML = `${pageHead('جدول الحصص', { back: isAdmin() ? '#/school' : '#/more' })}
    <form class="card filters no-print" id="tf"><div class="row2">
      ${isAdmin() ? `<label class="field"><span>المعلم</span><select name="t">${options(teachers.map((t) => ({ v: t.id, n: t.name })), q.t || '', { empty: 'الكل' })}</select></label>` : ''}
      <label class="field"><span>القاعة</span><select name="room">${options(rooms.map((r) => ({ v: r.id, n: r.name })), q.room || '', { empty: 'الكل' })}</select></label>
    </div></form>
    ${conflicts.length ? `<section class="card alerts"><h3 class="card-title bad-text">${icon('clock')} تعارضات (${conflicts.length})</h3>
      <ul class="small">${conflicts.map((c) => `<li>${DAYS.find((d) => d.v === c.day).n}: «${esc(c.a.name)}» و«${esc(c.b.name)}» — ${c.why === 'room' ? `القاعة نفسها (${esc(room[c.a.roomId]?.name || '')})` : `المعلم نفسه (${esc(tName[c.a.teacherId] || '')})`}</li>`).join('')}</ul>
      <p class="muted small">التداخل يُحسب بالساعات إن حُدّدت، وإلا بالفترة (صباحية/مسائية).</p></section>` : halaqat.length ? `<p class="ok-text small no-print">لا تعارض في القاعات ولا المعلمين ✔</p>` : ''}
    <div class="print-head only-print"><h2>جدول الحصص الأسبوعي</h2></div>
    ${shown.length ? DAYS.map((d) => {
      const list = shown.filter((h) => (h.days || []).includes(d.v)).sort((a, b) => sortKey(a).localeCompare(sortKey(b)));
      if (!list.length) return '';
      return `<section class="card tt-day"><h3 class="card-title">${d.n} <small class="muted">(${list.length})</small></h3>
        ${list.map((h) => {
          const cap = capOf(h, room);
          const rc = Number(room[h.roomId]?.capacity) || 0;
          const n = count[h.id] || 0;
          return `<div class="tt-row ${bad.has(`${d.v}_${h.id}`) ? 'conflict' : ''}" style="--hc:${hColor(h)}">
            <span class="tt-time">${h.startTime ? `${esc(h.startTime)}<small>${esc(h.endTime || '')}</small>` : `<small>${periodName(h.period)}</small>`}</span>
            <span class="li-main"><b>${esc(h.name)}</b><small>${esc(tName[h.teacherId] || '—')} · ${room[h.roomId] ? esc(room[h.roomId].name) : 'بدون قاعة'} · ${n}${cap ? `/${cap}` : ''} طالب
              ${rc && n > rc ? ' · <b class="bad-text">العدد أكبر من سعة القاعة</b>' : cap && n > cap ? ' · <b class="bad-text">تجاوز السعة</b>' : ''}</small></span>
          </div>`;
        }).join('')}</section>`;
    }).join('') : empty('لا توجد حلقات.')}
    <div class="btn-row no-print"><button class="btn secondary" type="button" id="prt">${icon('download')} طباعة الجدول</button>
      ${isAdmin() ? '<a class="btn ghost" href="#/halaqat">تعديل أوقات الحلقات وقاعاتها</a>' : ''}</div>`;
  const f = el.querySelector('#tf');
  f.onchange = () => (location.hash = '#/timetable?' + new URLSearchParams(Object.entries(Object.fromEntries(new FormData(f))).filter(([, v]) => v)));
  el.querySelector('#prt').onclick = () => window.print();
}
