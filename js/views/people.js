// صفحة المعلم، وجدول اليوم المباشر للمدير، ونماذج الطباعة السريعة
import { db } from '../db.js';
import { isAdmin, currentUser, visibleHalaqat, visibleStudents } from '../session.js';
import { esc, todayISO, addDays, parseISO, fmtDate, timeRange, waLink, daysText } from '../utils.js';
import { roleName, periodName } from '../constants.js';
import { icon, pageHead, empty, options } from '../ui.js';
import { hColor, hDot, ringAvatar } from '../look.js';
import { logoImg } from '../brand.js';
import { holidayOn, newThumuns, monthRange, thisMonth, monthName } from '../stats.js';
import { memorizedFor, amountText } from '../quran.js';
import { timeState } from './live.js';
import { lastMonths, halaqaSeries, lineChart } from '../insights.js';
import { todaysTeacherAbsences } from './org.js';

const pctOf = (a, b) => (b ? Math.round((a / b) * 100) : null);

/** الحصص المقرّرة لحلقة في فترة (دون العطل) */
function scheduledDays(h, from, to, settings) {
  const out = [];
  for (let d = from; d <= to; d = addDays(d, 1)) {
    if ((h.days || []).includes(parseISO(d).getDay()) && !holidayOn(settings, d)) out.push(d);
  }
  return out;
}

// ---------------- صفحة المعلم ----------------
export async function teacherPageView(el, { params }) {
  const t = await db.getTeacher(params[0]);
  const me = currentUser();
  if (!t || !(isAdmin() || t.id === me?.id)) {
    el.innerHTML = pageHead('المعلم', { back: '#/more' }) + empty('هذه الصفحة للمدير فقط.');
    return;
  }
  const today = todayISO();
  const from30 = addDays(today, -29);
  const [halaqatAll, settings] = await Promise.all([db.listHalaqat(), db.getSettings()]);
  const halaqat = halaqatAll.filter((h) => h.teacherId === t.id);
  const ids = new Set(halaqat.map((h) => h.id));
  const [studentsAll, recsAll, attAll] = await Promise.all([db.listStudents(), db.listRecitations(), db.listAttendance({ from: from30 })]);
  const students = studentsAll.filter((s) => ids.has(s.halaqaId) && s.status === 'active');
  const sIds = new Set(students.map((s) => s.id));
  const recs = recsAll.filter((r) => sIds.has(r.studentId));
  const att = attAll.filter((a) => ids.has(a.halaqaId));

  // انتظام تسجيل الحضور: الحصص المسجّلة من المقرّرة في آخر 30 يومًا
  const expected = halaqat.flatMap((h) => scheduledDays(h, from30, today, settings).map((d) => `${h.id}_${d}`));
  const recorded = new Set(att.map((a) => `${a.halaqaId}_${a.date}`));
  const compliance = pctOf(expected.filter((k) => recorded.has(k)).length, expected.length);
  // نسبة حضور الطلاب
  let pres = 0, den = 0;
  for (const a of att) for (const st of Object.values(a.records || {})) { if (st === 'excused') continue; den++; if (st === 'present' || st === 'late') pres++; }
  const attRate = pctOf(pres, den);
  const newT = newThumuns(recs, from30, today).size;
  const recs30 = recs.filter((r) => r.date >= from30).length;

  const recBy = new Map();
  recs.forEach((r) => { if (!recBy.has(r.studentId)) recBy.set(r.studentId, []); recBy.get(r.studentId).push(r); });
  const { from: mFrom } = monthRange(thisMonth());
  const rows = students.map((s) => {
    const rr = recBy.get(s.id) || [];
    return { s, mem: memorizedFor(s, rr).size, month: newThumuns(rr, mFrom, today).size, last: rr[0]?.date || '' };
  }).sort((a, b) => b.month - a.month || b.mem - a.mem);
  const months = lastMonths(6);
  const series = halaqaSeries(halaqat, students, recs, months);
  const wa = waLink(t.phone, `السلام عليكم ${t.name}، `);
  const stat = (v, label, tone = '') => `<div class="stat ${tone}"><b>${v ?? '—'}</b><small>${label}</small></div>`;

  el.innerHTML = `${pageHead('صفحة المعلم', { back: isAdmin() ? '#/teachers' : '#/more', actions: isAdmin() ? `<a class="icon-btn" href="#/teachers/${t.id}/edit" aria-label="تعديل">${icon('edit')}</a>` : '' })}
    <section class="profile-hero">
      <div class="profile-top">
        ${ringAvatar(t.name, compliance ?? 0, { cls: `big ${t.role === 'admin' ? 'admin' : ''}`, size: 'big' })}
        <div class="grow"><h2>${esc(t.name)}</h2>
          <div class="ph-sub">${roleName(t.role)}${t.active === false ? ' · معطَّل' : ''} · ${halaqat.length} ${halaqat.length === 1 ? 'حلقة' : 'حلقات'} · ${students.length} طالب</div></div>
      </div>
      <div class="ph-actions">
        ${t.phone ? `<a class="ph-act" href="tel:${esc(t.phone.replace(/[^\d+]/g, ''))}">${icon('user')}<span>اتصال</span></a>` : ''}
        ${wa ? `<a class="ph-act" href="${esc(wa)}" target="_blank" rel="noopener">${icon('whatsapp')}<span>واتساب</span></a>` : ''}
        ${halaqat[0] ? `<a class="ph-act" href="#/reports?r=halaqat">${icon('chart')}<span>التقارير</span></a>` : ''}
        ${isAdmin() ? `<a class="ph-act" href="#/teachers/${t.id}/edit">${icon('edit')}<span>تعديل</span></a>` : ''}
      </div>
    </section>
    <h2 class="section-title">آخر 30 يومًا</h2>
    <div class="stats">
      ${stat(compliance == null ? '—' : `${compliance}%`, 'تسجيل الحضور في وقته', compliance != null && compliance < 80 ? 'warn' : '')}
      ${stat(attRate == null ? '—' : `${attRate}%`, 'حضور الطلاب')}
      ${stat(amountText(newT) || '0', 'حفظ جديد')}
      ${stat(recs30, 'تسميع مسجّل')}
    </div>
    <p class="muted small">«تسجيل الحضور»: الحصص التي سُجّل حضورها من ${expected.length} حصة مقرّرة (دون العطل). الحلقة الخارجية حول الصورة تمثّل هذه النسبة.</p>
    ${halaqat.length ? `<section class="card"><h3 class="card-title">${icon('layers')} الحلقات</h3><div class="list">${halaqat.map((h) => {
      const n = students.filter((s) => s.halaqaId === h.id).length;
      return `<a class="list-item hc-stripe" style="--hc:${hColor(h)}" href="#/students?h=${h.id}"><span class="li-main"><b>${esc(h.name)}</b><small>${daysText(h.days)} · ${h.startTime ? timeRange(h) : periodName(h.period)}</small></span><span class="count-badge"><b>${n}</b><small>طالب</small></span></a>`;
    }).join('')}</div></section>` : ''}
    ${series.length && series.some((x) => x.vals.some(Boolean)) ? `<section class="card"><h3 class="card-title">${icon('chart')} متوسط الحفظ الشهري للطالب <small class="muted">(ثمن)</small></h3>
      ${lineChart(months, series, hColor)}
      <div class="legend">${series.map((x) => `<span>${hDot(x.h)} ${esc(x.h.name)}</span>`).join('')}</div></section>` : ''}
    ${rows.length ? `<section class="card"><h3 class="card-title">${icon('users')} الطلاب <small class="muted">(حفظ ${esc(monthName(thisMonth()))})</small></h3>
      <div class="list">${rows.map((r) => `<a class="list-item" href="#/students/${r.s.id}" data-sid="${r.s.id}">${ringAvatar(r.s.fullName, (r.mem / 480) * 100, { cls: r.s.gender === 'f' ? 'f' : '' })}
        <span class="li-main"><b>${esc(r.s.fullName)}</b><small>${r.mem ? amountText(r.mem) : 'لم يبدأ'}${r.last ? ` · آخر تسميع ${esc(fmtDate(r.last, { day: 'numeric', month: 'short' }))}` : ''}</small></span>
        <span class="li-side ${r.month ? 'ok-text' : 'muted'}">${r.month ? `+${amountText(r.month)}` : '—'}</span></a>`).join('')}</div></section>` : ''}`;
}

// ---------------- جدول اليوم المباشر ----------------
export async function todayView(el, { isCurrent }) {
  if (!isAdmin()) { el.innerHTML = pageHead('جدول اليوم', { back: '#/' }) + empty('هذه الصفحة للمدير فقط.'); return; }
  const today = todayISO();
  const wd = new Date().getDay();
  const [halaqat, teachers, settings, students, absences] = await Promise.all([db.listHalaqat(), db.listTeachers(), db.getSettings(), db.listStudents(), todaysTeacherAbsences()]);
  const tName = Object.fromEntries(teachers.map((t) => [t.id, t.name]));
  const hol = holidayOn(settings, today);
  const todays = halaqat.filter((h) => (h.days || []).includes(wd))
    .sort((a, b) => (a.startTime || (a.period === 'morning' ? '08:00' : '14:00')).localeCompare(b.startTime || (b.period === 'morning' ? '08:00' : '14:00')));
  const atts = await Promise.all(todays.map((h) => db.getAttendance(h.id, today)));
  const absentT = new Map(absences.map((a) => [a.teacherId, a]));
  const count = (hid) => students.filter((s) => s.halaqaId === hid && s.status === 'active').length;

  const draw = () => {
    const now = new Date();
    const nowTxt = now.toLocaleTimeString('ar-DZ-u-nu-latn', { hour: '2-digit', minute: '2-digit' });
    const groups = { during: [], before: [], after: [], none: [] };
    todays.forEach((h, i) => { const ts = timeState(h); groups[ts ? ts.state : 'none'].push({ h, ts, att: atts[i] }); });
    const row = ({ h, ts, att }) => {
      const vals = att ? Object.values(att.records || {}) : [];
      const p = vals.filter((v) => v === 'present' || v === 'late').length;
      const ab = absentT.get(h.teacherId);
      const attTxt = att ? `<span class="pill ok">${icon('check')} ${p}/${vals.length}</span>` : ts?.state === 'before' ? '<span class="pill">لم تبدأ</span>' : `<span class="pill warn">${icon('clock')} الحضور لم يُسجَّل</span>`;
      return `<a class="tl-row st-${ts?.state || 'none'}" href="#/live?h=${h.id}" style="--hc:${hColor(h)}">
        <span class="tl-time">${h.startTime ? `<b>${esc(h.startTime)}</b><small>${esc(h.endTime || '')}</small>` : `<small>${periodName(h.period)}</small>`}</span>
        <span class="tl-dot"></span>
        <span class="tl-main"><b>${esc(h.name)}</b><small>${esc(tName[h.teacherId] || '—')}${ab ? ` · <span class="warn-text">غائب${ab.substituteId ? `، البديل: ${esc(tName[ab.substituteId] || '')}` : ' دون بديل'}</span>` : ''} · ${count(h.id)} طالب</small>
          <span class="tl-tags">${ts ? `<span class="pill ${ts.state === 'during' ? 'live' : ''}">${esc(ts.text)}</span>` : ''}${attTxt}</span></span>
      </a>`;
    };
    const sec = (title, list, cls = '') => list.length ? `<h3 class="section-title ${cls}">${title} <small>(${list.length})</small></h3><div class="timeline">${list.map(row).join('')}</div>` : '';
    const missing = todays.filter((h, i) => !atts[i] && timeState(h)?.state === 'after').length;
    el.innerHTML = `${pageHead('جدول اليوم', { back: '#/' })}
      <section class="live-head"><div class="lh-top"><div><h2>${esc(fmtDate(today))}</h2><div class="lh-sub">الساعة الآن ${esc(nowTxt)}${hol ? ` · عطلة: ${esc(hol.name)}` : ''}</div></div></div>
        <div class="lh-stats"><div><b>${groups.during.length}</b><small>جارية الآن</small></div><div><b>${groups.before.length}</b><small>قادمة</small></div><div><b>${missing}</b><small>انتهت دون حضور</small></div></div></section>
      ${todays.length ? `${sec('جارية الآن', groups.during, 'live-t')}${sec('القادمة', groups.before)}${sec('المنتهية', groups.after)}${sec('دون وقت محدد', groups.none)}` : empty(hol ? 'اليوم عطلة.' : 'لا توجد حلقات اليوم.', '<a class="btn ghost" href="#/timetable">الجدول الأسبوعي</a>', 'calendar')}`;
  };
  draw();
  const tick = setInterval(() => { if (!isCurrent() || !el.querySelector('.timeline, .empty')) { clearInterval(tick); return; } draw(); }, 60000);
}

// ---------------- نماذج الطباعة السريعة ----------------
const FORMS = [
  { v: 'roster', n: 'قائمة الحلقة', sub: 'أسماء الطلاب وأولياؤهم وهواتفهم والمحفوظ' },
  { v: 'marks', n: 'ورقة علامات لجنة الاختبار', sub: 'خانات فارغة لكل عضو والمتوسط والتوقيع' },
  { v: 'sign', n: 'كشف توقيع الحضور', sub: 'خانة لكل حصة في الشهر (احتياط ليوم دون هاتف)' },
];

export async function printFormsView(el, { query }) {
  const halaqat = await visibleHalaqat();
  if (!halaqat.length) { el.innerHTML = pageHead('نماذج الطباعة', { back: '#/more' }) + empty('لا توجد حلقات ضمن صلاحياتك.'); return; }
  const type = FORMS.some((f) => f.v === query.f) ? query.f : 'roster';
  const h = halaqat.find((x) => x.id === query.h) || halaqat[0];
  const ym = /^\d{4}-\d{2}$/.test(query.m || '') ? query.m : thisMonth();
  const [settings, teachers, studentsAll, recs] = await Promise.all([db.getSettings(), db.listTeachers(), visibleStudents(), db.listRecitations()]);
  const students = studentsAll.filter((s) => s.halaqaId === h.id && s.status === 'active').sort((a, b) => a.fullName.localeCompare(b.fullName, 'ar'));
  const tName = teachers.find((t) => t.id === h.teacherId)?.name || '';
  const recBy = new Map();
  recs.forEach((r) => { if (!recBy.has(r.studentId)) recBy.set(r.studentId, []); recBy.get(r.studentId).push(r); });
  const form = FORMS.find((f) => f.v === type);

  const head = (title, extra = '') => `<header class="pf-head">${logoImg(settings, 52)}<div><b>${esc(settings.schoolName)}</b><h2>${esc(title)}</h2>
    <div class="pf-meta">${hDot(h)} ${esc(h.name)} · المعلم: ${esc(tName || '—')}${extra}</div></div></header>`;
  let body = '';
  if (type === 'roster') {
    body = `${head('قائمة الحلقة', ` · ${daysText(h.days)}${h.startTime ? ` · ${timeRange(h)}` : ''} · ${students.length} طالب`)}
      <table class="pf-tbl"><thead><tr><th>#</th><th>الطالب</th><th>الولي</th><th>الهاتف</th><th>المحفوظ</th><th>ملاحظات</th></tr></thead><tbody>
      ${students.map((s, i) => `<tr><td>${i + 1}</td><td>${esc(s.fullName)}</td><td>${esc(s.guardianName || '')}</td><td dir="ltr">${esc(s.guardianPhone || '')}</td><td>${esc(amountText(memorizedFor(s, recBy.get(s.id) || []).size) || '—')}</td><td></td></tr>`).join('')}
      </tbody></table>`;
  } else if (type === 'marks') {
    const max = Number(settings.maxMark) || 20;
    body = `${head('ورقة علامات لجنة الاختبار', ` · التاريخ: ........................ · العلامة من ${max}`)}
      <table class="pf-tbl marks"><thead><tr><th>#</th><th>الطالب</th><th>الأحزاب المختبَرة</th><th>العضو 1</th><th>العضو 2</th><th>العضو 3</th><th>المتوسط</th><th>النتيجة</th></tr></thead><tbody>
      ${students.map((s, i) => `<tr><td>${i + 1}</td><td>${esc(s.fullName)}</td><td></td><td></td><td></td><td></td><td></td><td></td></tr>`).join('')}
      </tbody></table>
      <div class="pf-sign"><span>العضو 1: ....................</span><span>العضو 2: ....................</span><span>العضو 3: ....................</span><span>المدير: ....................</span></div>`;
  } else {
    const { from, to } = monthRange(ym);
    const days = scheduledDays(h, from, to, settings);
    body = `${head(`كشف توقيع الحضور — ${monthName(ym)}`, ` · ${days.length} حصة`)}
      <table class="pf-tbl sign"><thead><tr><th>#</th><th>الطالب</th>${days.map((d) => `<th>${Number(d.slice(8))}</th>`).join('')}</tr></thead><tbody>
      ${students.map((s, i) => `<tr><td>${i + 1}</td><td>${esc(s.fullName)}</td>${days.map(() => '<td></td>').join('')}</tr>`).join('')}
      </tbody></table>
      <p class="pf-note">الرموز: ✓ حاضر · غ غائب · ع غائب بعذر · م متأخر. تُدخَل البيانات في التطبيق لاحقًا من شاشة الحضور (بتغيير التاريخ).</p>
      <div class="pf-sign"><span>توقيع المعلم: ....................</span></div>`;
  }

  el.innerHTML = `${pageHead('نماذج الطباعة', { back: '#/more' })}
    <form class="card filters no-print" id="pf">
      <div class="pf-types">${FORMS.map((f) => `<label class="pf-type ${f.v === type ? 'on' : ''}"><input type="radio" name="f" value="${f.v}" ${f.v === type ? 'checked' : ''}><b>${f.n}</b><small>${f.sub}</small></label>`).join('')}</div>
      <div class="row2">
        <label class="field"><span>الحلقة</span><select name="h">${options(halaqat.map((x) => ({ v: x.id, n: x.name })), h.id)}</select></label>
        ${type === 'sign' ? `<label class="field"><span>الشهر</span><select name="m">${options(lastMonths(3, thisMonth()).concat([(() => { const [y, m] = thisMonth().split('-').map(Number); return m === 12 ? `${y + 1}-01` : `${y}-${String(m + 1).padStart(2, '0')}`; })()]).reverse().map((x) => ({ v: x, n: monthName(x) })), ym)}</select></label>` : ''}
      </div>
      <button class="btn" type="button" id="doPrint">${icon('download')} طباعة / PDF (${esc(form.n)})</button>
    </form>
    <article class="print-form ${type === 'sign' ? 'landscape' : ''}">${students.length ? body : empty('لا يوجد طلاب نشطون في هذه الحلقة.')}</article>`;
  const f = el.querySelector('#pf');
  f.onchange = () => { location.hash = `#/print?${new URLSearchParams(Object.fromEntries(new FormData(f)))}`; };
  el.querySelector('#doPrint').onclick = () => window.print();
}
