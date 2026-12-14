// التقارير (المرحلة الرابعة): نظرة عامة، ترتيب الحلقات، الغياب، تقدّم الطلاب، التقرير الشهري
import { db } from '../db.js';
import { logoImg } from '../brand.js';
import { hDot, hColor } from '../look.js';
import { lastMonths, halaqaSeries, lineChart } from '../insights.js';
import { isAdmin, visibleHalaqat, visibleStudents } from '../session.js';
import { esc, fmtDate, fmtShort, todayISO, toCSV, download, downloadXlsx, addDays } from '../utils.js';
import { icon, pageHead, empty, options, toast } from '../ui.js';
import { gradeName, recTypeName, genderGroup, GRADES, BEHAVIOR } from '../constants.js';
import { memorizedFor, summarize, amountText, shortPos, thumunName, TOTAL } from '../quran.js';
import {
  PRESETS, resolvePeriod, newThumuns, attendanceBy, attRate, sumCounts, inRange,
  monthRange, thisMonth, prevMonth, monthName, goalStatus, goalStateName,
  setYears, yearPresets, getYears, currentYear, riskFor,
} from '../stats.js';

const TABS = [
  { v: 'overview', n: 'نظرة عامة', ic: 'chart' },
  { v: 'halaqat', n: 'ترتيب الحلقات', ic: 'award' },
  { v: 'absence', n: 'الغياب', ic: 'clock' },
  { v: 'progress', n: 'تقدّم الطلاب', ic: 'users' },
  { v: 'monthly', n: 'التقرير الشهري', ic: 'book' },
  { v: 'risk', n: 'مؤشر الخطر', ic: 'clock' },
  { v: 'compare', n: 'مقارنة الأشهر', ic: 'chart' },
  { v: 'trend', n: 'منحنى الحلقات', ic: 'chart' },
  { v: 'annual', n: 'التقرير السنوي', ic: 'award' },
];

const qs = (o) => '#/reports?' + new URLSearchParams(Object.entries(o).filter(([, v]) => v != null && v !== '')).toString();

/** يجمع كل البيانات اللازمة ضمن نطاق المستخدم */
async function loadScope(halaqaId) {
  let halaqat = await visibleHalaqat();
  let students = await visibleStudents();
  if (halaqaId) {
    halaqat = halaqat.filter((h) => h.id === halaqaId);
    students = students.filter((s) => s.halaqaId === halaqaId);
  }
  const ids = new Set(halaqat.map((h) => h.id));
  const [att, recs, exams, teachers, settings] = await Promise.all([
    db.listAttendance(), db.listRecitations(), db.listExams(), db.listTeachers(), db.getSettings(),
  ]);
  const sIds = new Set(students.map((s) => s.id));
  return {
    halaqat, students, teachers, settings,
    att: att.filter((a) => ids.has(a.halaqaId)),
    recs: recs.filter((r) => sIds.has(r.studentId)),
    exams: exams.filter((e) => sIds.has(e.studentId)),
  };
}

const byStudent = (list) => {
  const m = new Map();
  for (const x of list) {
    if (!m.has(x.studentId)) m.set(x.studentId, []);
    m.get(x.studentId).push(x);
  }
  return m;
};

const pct = (v) => (v == null ? '—' : `${v}%`);

function periodForm(q, per, halaqat, { withHalaqa = true } = {}) {
  return `<form class="card filters no-print" id="perForm">
    <div class="row2">
      <label class="field"><span>الفترة</span><select name="p">${options([...PRESETS, ...yearPresets()].map((x) => ({ v: x.v, n: x.n })), per.p)}</select></label>
      ${withHalaqa ? `<label class="field"><span>الحلقة</span><select name="h">${options(halaqat.map((h) => ({ v: h.id, n: h.name })), q.h || '', { empty: halaqat.length > 1 ? 'كل الحلقات' : null })}</select></label>` : ''}
    </div>
    <div class="row2 custom-dates" ${per.p === 'custom' ? '' : 'hidden'}>
      <label class="field"><span>من</span><input type="date" name="from" value="${per.from}" max="${todayISO()}"></label>
      <label class="field"><span>إلى</span><input type="date" name="to" value="${per.to}" max="${todayISO()}"></label>
    </div>
    <div class="muted small">من ${esc(fmtDate(per.from))} إلى ${esc(fmtDate(per.to))}</div>
  </form>`;
}

function bindPeriodForm(el, q) {
  const f = el.querySelector('#perForm');
  if (!f) return;
  f.onchange = () => {
    const d = Object.fromEntries(new FormData(f));
    if (d.p !== 'custom') { delete d.from; delete d.to; }
    location.hash = qs({ r: q.r, ...d });
  };
}

function exportBar(id) {
  return `<div class="btn-row wrap no-print">
    <button class="btn secondary" type="button" data-print>${icon('download')} طباعة / PDF</button>
    ${id ? `<button class="btn ghost" type="button" data-xlsx="${id}">${icon('download')} Excel</button>
      <button class="btn ghost" type="button" data-csv="${id}">${icon('download')} CSV</button>` : ''}
  </div>`;
}

/** يربط زرَّي التصدير (Excel منسّق و CSV) بالجدول نفسه */
function bindExport(box, name, rowsFn, sheet = 'التقرير') {
  const csv = box.querySelector('[data-csv]');
  const xl = box.querySelector('[data-xlsx]');
  if (csv) csv.onclick = () => download(`${name}.csv`, toCSV(rowsFn()), 'text/csv');
  if (xl) xl.onclick = async () => {
    xl.disabled = true;
    try { await downloadXlsx(`${name}.xlsx`, [{ name: sheet, rows: rowsFn() }]); } catch (e) { toast(e.message, 'err'); }
    xl.disabled = false;
  };
}

const LAST_REP = 'madrasa.lastReport';
export async function reportsView(el, { query: q = {} } = {}) {
  // تذكّر آخر تبويب وفترة وحلقة
  if (!Object.keys(q).length) { try { Object.assign(q, JSON.parse(localStorage.getItem(LAST_REP) || '{}')); } catch { /* */ } }
  localStorage.setItem(LAST_REP, JSON.stringify(Object.fromEntries(['r', 'p', 'h', 'from', 'to'].filter((k) => q[k]).map((k) => [k, q[k]]))));
  const tab = TABS.some((t) => t.v === q.r) ? q.r : 'overview';
  const halaqatAll = await visibleHalaqat();
  setYears(await db.listKind('school', 'year'));
  if (q.h && !halaqatAll.some((h) => h.id === q.h)) q.h = '';
  const tabs = `<nav class="tabs scroll no-print">${TABS.map((t) =>
    `<a class="tab ${t.v === tab ? 'on' : ''}" href="${qs({ r: t.v, p: q.p, h: q.h, from: q.from, to: q.to })}">${t.n}</a>`).join('')}</nav>`;
  el.innerHTML = `${pageHead('التقارير', { back: '#/more' })}${tabs}<div id="rep"><div class="loading">جارٍ الحساب…</div></div>`;
  const box = el.querySelector('#rep');
  if (!halaqatAll.length) { box.innerHTML = empty('لا توجد حلقات ضمن صلاحياتك.'); return; }
  const fn = { overview, halaqat: ranking, absence, progress, monthly, risk, compare, trend, annual }[tab];
  await fn(box, { ...q, r: tab }, halaqatAll);
  bindPeriodForm(box, { ...q, r: tab });
  box.querySelectorAll('[data-print]').forEach((b) => (b.onclick = () => window.print()));
}

// ---------------------------------------------------------------- نظرة عامة
async function overview(box, q, halaqatAll) {
  const per = resolvePeriod(q);
  const d = await loadScope(q.h);
  const active = d.students.filter((s) => s.status === 'active');
  const recsBy = byStudent(d.recs);
  const attP = d.att.filter((a) => inRange(a.date, per.from, per.to));
  const attTot = sumCounts([...attendanceBy(attP).values()]);
  const recsP = d.recs.filter((r) => inRange(r.date, per.from, per.to));
  const examsP = d.exams.filter((e) => inRange(e.date, per.from, per.to));
  const passed = examsP.filter((e) => e.result === 'pass').length;

  let newTotal = 0;
  const rows = active.map((s) => {
    const n = newThumuns(recsBy.get(s.id) || [], per.from, per.to).size;
    newTotal += n;
    const total = memorizedFor(s, recsBy.get(s.id) || []).size;
    return { s, n, total };
  });
  const top = rows.filter((r) => r.n > 0).sort((a, b) => b.n - a.n).slice(0, 10);

  const buckets = [
    { n: 'أقل من حزب', f: (t) => t < 8 },
    { n: 'من حزب إلى 5 أحزاب', f: (t) => t >= 8 && t < 40 },
    { n: 'من 5 إلى 10 أحزاب', f: (t) => t >= 40 && t < 80 },
    { n: 'من 10 إلى 30 حزبًا', f: (t) => t >= 80 && t < 240 },
    { n: 'من 30 إلى 59 حزبًا', f: (t) => t >= 240 && t < TOTAL },
    { n: 'ختم القرآن', f: (t) => t >= TOTAL },
  ].map((b) => ({ ...b, c: rows.filter((r) => b.f(r.total)).length }));
  const maxB = Math.max(1, ...buckets.map((b) => b.c));
  const hName = Object.fromEntries(d.halaqat.map((h) => [h.id, h.name]));
  const genders = {};
  active.forEach((s) => (genders[s.gender] = (genders[s.gender] || 0) + 1));

  box.innerHTML = `${periodForm(q, per, halaqatAll)}
    <div class="print-head only-print"><h2>${esc(d.settings.schoolName)} — إحصائيات عامة</h2><div>من ${esc(fmtDate(per.from))} إلى ${esc(fmtDate(per.to))}</div></div>
    <section class="stats">
      <div class="stat"><b>${active.length}</b><small>طالب نشط</small></div>
      <div class="stat"><b>${d.halaqat.length}</b><small>حلقة</small></div>
      ${isAdmin() && !q.h ? `<div class="stat"><b>${d.teachers.filter((t) => t.active !== false).length}</b><small>معلم</small></div>` : ''}
      <div class="stat"><b>${attP.length}</b><small>حصة مسجّلة</small></div>
      <div class="stat"><b>${pct(attRate(attTot))}</b><small>نسبة الحضور</small></div>
      <div class="stat"><b>${Math.round((newTotal / 8) * 10) / 10}</b><small>حزب حفظ جديد</small></div>
      <div class="stat"><b>${recsP.length}</b><small>تسميع (${recsP.filter((r) => r.type === 'review').length} مراجعة)</small></div>
      <div class="stat"><b>${examsP.length ? `${passed}/${examsP.length}` : '—'}</b><small>ناجح في الاختبارات</small></div>
    </section>
    <section class="card">
      <h3 class="card-title">الحضور في الفترة</h3>
      <div class="att-bars">
        ${[['present', 'حاضر', 'ok'], ['late', 'متأخر', 'info'], ['absent', 'غائب', 'bad'], ['excused', 'بعذر', 'warn']].map(([k, n, c]) =>
          `<div class="att-bar ${c}"><b>${attTot[k]}</b><small>${n}</small></div>`).join('')}
      </div>
      ${Object.keys(genders).length > 1 ? `<div class="muted small">${Object.entries(genders).map(([g, n]) => `${genderGroup(g)}: ${n}`).join(' · ')}</div>` : ''}
    </section>
    <section class="card">
      <h3 class="card-title">توزيع الطلاب حسب المحفوظ الكلّي</h3>
      <div class="hbars">${buckets.map((b) => `<div class="hbar"><span>${b.n}</span><i style="--w:${(b.c / maxB) * 100}%"></i><b>${b.c}</b></div>`).join('')}</div>
    </section>
    <section class="card">
      <h3 class="card-title">الأكثر حفظًا في الفترة</h3>
      ${top.length ? `<ol class="rank-list">${top.map((r) => `<li><a href="#/students/${r.s.id}">${esc(r.s.fullName)}</a> <small class="muted">${esc(hName[r.s.halaqaId] || '')}</small><b>${amountText(r.n)}</b></li>`).join('')}</ol>` : '<p class="muted">لا يوجد حفظ جديد مسجّل في هذه الفترة.</p>'}
    </section>
    ${exportBar()}`;
}

// ---------------------------------------------------------------- ترتيب الحلقات
async function ranking(box, q, halaqatAll) {
  const per = resolvePeriod(q);
  const d = await loadScope();
  const sort = q.sort === 'att' ? 'att' : q.sort === 'total' ? 'total' : 'hifz';
  const tName = Object.fromEntries(d.teachers.map((t) => [t.id, t.name]));
  const recsBy = byStudent(d.recs);
  const attP = d.att.filter((a) => inRange(a.date, per.from, per.to));
  const rows = d.halaqat.map((h) => {
    const st = d.students.filter((s) => s.halaqaId === h.id && s.status === 'active');
    let newT = 0, total = 0;
    for (const s of st) {
      const r = recsBy.get(s.id) || [];
      newT += newThumuns(r, per.from, per.to).size;
      total += memorizedFor(s, r).size;
    }
    const ab = attendanceBy(attP.filter((a) => a.halaqaId === h.id));
    const c = sumCounts([...ab.values()]);
    const sessions = attP.filter((a) => a.halaqaId === h.id).length;
    const n = st.length || 1;
    return {
      h, count: st.length, sessions, newT,
      avgNew: Math.round((newT / n) * 10) / 10,
      avgTotal: Math.round((total / n / 8) * 10) / 10,
      rate: attRate(c),
    };
  });
  const key = { hifz: (r) => r.avgNew, att: (r) => r.rate ?? -1, total: (r) => r.avgTotal }[sort];
  rows.sort((a, b) => key(b) - key(a));
  const medal = (i) => ['🥇', '🥈', '🥉'][i] || i + 1;
  const sortLink = (v, n) => `<a class="chip-link ${sort === v ? 'on' : ''}" href="${qs({ ...q, sort: v })}">${n}</a>`;
  box.innerHTML = `${periodForm(q, per, halaqatAll, { withHalaqa: false })}
    <div class="sort-row no-print"><span class="muted small">الترتيب حسب:</span>
      ${sortLink('hifz', 'الحفظ الجديد')} ${sortLink('att', 'الحضور')} ${sortLink('total', 'المحفوظ الكلّي')}</div>
    <div class="print-head only-print"><h2>${esc(d.settings.schoolName)} — ترتيب الحلقات</h2><div>من ${esc(fmtDate(per.from))} إلى ${esc(fmtDate(per.to))}</div></div>
    <div class="table-wrap"><table class="tbl" id="tblRank">
      <thead><tr><th>#</th><th>الحلقة</th><th>الطلاب</th><th>حفظ جديد (ثمن)</th><th>معدّل/طالب</th><th>الحضور</th><th>معدّل المحفوظ (حزب)</th></tr></thead>
      <tbody>${rows.map((r, i) => `<tr>
        <td class="rank">${medal(i)}</td>
        <td><b>${hDot(r.h)} ${esc(r.h.name)}</b><small class="muted d-block">${esc(tName[r.h.teacherId] || '')}</small></td>
        <td>${r.count}</td><td>${r.newT}</td><td>${r.avgNew}</td>
        <td>${pct(r.rate)}<small class="muted d-block">${r.sessions} حصة</small></td><td>${r.avgTotal}</td></tr>`).join('')}</tbody>
    </table></div>
    <p class="muted small">معدّل/طالب = الأثمان المحفوظة حفظًا جديدًا في الفترة ÷ عدد الطلاب النشطين. الحضور = (حاضر + متأخر) ÷ (الحصص دون الغياب بعذر).</p>
    ${exportBar('rank')}`;
  bindExport(box, `ترتيب-الحلقات-${per.from}_${per.to}`, () => [
      ['الترتيب', 'الحلقة', 'المعلم', 'الطلاب', 'حفظ جديد (ثمن)', 'معدل لكل طالب', 'نسبة الحضور', 'الحصص', 'معدل المحفوظ (حزب)'],
      ...rows.map((r, i) => [i + 1, r.h.name, tName[r.h.teacherId] || '', r.count, r.newT, r.avgNew, r.rate ?? '', r.sessions, r.avgTotal]),
  ]);
}

// ---------------------------------------------------------------- الغياب
async function absence(box, q, halaqatAll) {
  const per = resolvePeriod(q);
  const d = await loadScope(q.h);
  const hName = Object.fromEntries(d.halaqat.map((h) => [h.id, h.name]));
  const attP = d.att.filter((a) => inRange(a.date, per.from, per.to));
  const ab = attendanceBy(attP);
  const all = q.all === '1';
  const rows = d.students
    .map((s) => ({ s, c: ab.get(s.id) || { present: 0, absent: 0, excused: 0, late: 0 } }))
    .filter((r) => all || r.c.absent + r.c.excused > 0)
    .map((r) => ({ ...r, rate: attRate(r.c), dates: attP.filter((a) => a.records?.[r.s.id] === 'absent').map((a) => a.date).sort() }))
    .sort((a, b) => b.c.absent - a.c.absent || b.c.excused - a.c.excused || a.s.fullName.localeCompare(b.s.fullName, 'ar'));
  box.innerHTML = `${periodForm(q, per, halaqatAll)}
    <label class="check-line no-print"><input type="checkbox" id="allSt" ${all ? 'checked' : ''}> عرض كل الطلاب (حتى من لم يغب)</label>
    <div class="print-head only-print"><h2>${esc(d.settings.schoolName)} — تقرير الغياب</h2><div>${q.h ? esc(hName[q.h] || '') + ' · ' : ''}من ${esc(fmtDate(per.from))} إلى ${esc(fmtDate(per.to))}</div></div>
    ${rows.length ? `<div class="table-wrap"><table class="tbl" id="tblAbs">
      <thead><tr><th>الطالب</th><th>غائب</th><th>بعذر</th><th>متأخر</th><th>حاضر</th><th>النسبة</th></tr></thead>
      <tbody>${rows.map((r) => `<tr class="${r.c.absent >= 3 ? 'hl-bad' : ''}">
        <td><a href="#/students/${r.s.id}">${esc(r.s.fullName)}</a>${q.h ? '' : `<small class="muted d-block">${esc(hName[r.s.halaqaId] || '')}</small>`}
          ${r.dates.length ? `<small class="muted d-block">${r.dates.map((x) => fmtDate(x, { day: 'numeric', month: 'numeric' })).join('، ')}</small>` : ''}</td>
        <td><b>${r.c.absent}</b></td><td>${r.c.excused}</td><td>${r.c.late}</td><td>${r.c.present}</td><td>${pct(r.rate)}</td></tr>`).join('')}</tbody>
    </table></div>` : empty('لا غيابات في هذه الفترة. ما شاء الله!')}
    <p class="muted small">عدد الحصص المسجّلة في الفترة: ${attP.length}</p>
    ${exportBar('abs')}`;
  box.querySelector('#allSt').onchange = (e) => (location.hash = qs({ ...q, all: e.target.checked ? '1' : '' }));
  bindExport(box, `الغياب-${per.from}_${per.to}`, () => [
      ['الطالب', 'الحلقة', 'غائب', 'بعذر', 'متأخر', 'حاضر', 'نسبة الحضور', 'تواريخ الغياب'],
      ...rows.map((r) => [r.s.fullName, hName[r.s.halaqaId] || '', r.c.absent, r.c.excused, r.c.late, r.c.present, r.rate ?? '', r.dates.join(' ')]),
  ]);
}

// ---------------------------------------------------------------- تقدّم الطلاب
async function progress(box, q, halaqatAll) {
  const per = resolvePeriod(q);
  const d = await loadScope(q.h);
  const hName = Object.fromEntries(d.halaqat.map((h) => [h.id, h.name]));
  const recsBy = byStudent(d.recs);
  const ab = attendanceBy(d.att.filter((a) => inRange(a.date, per.from, per.to)));
  const { from: mFrom, to: mTo } = monthRange(thisMonth());
  const rows = d.students.filter((s) => s.status === 'active').map((s) => {
    const r = recsBy.get(s.id) || [];
    const total = memorizedFor(s, r).size;
    const n = newThumuns(r, per.from, per.to).size;
    const lastH = r.find((x) => x.type === 'hifz');
    const goal = goalStatus(Number(s.monthlyGoal) || 0, newThumuns(r, mFrom, mTo).size);
    return { s, total, n, lastH, rate: attRate(ab.get(s.id)), goal };
  });
  const sort = q.sort || 'new';
  const sorters = {
    new: (a, b) => b.n - a.n,
    total: (a, b) => b.total - a.total,
    att: (a, b) => (b.rate ?? -1) - (a.rate ?? -1),
    name: (a, b) => a.s.fullName.localeCompare(b.s.fullName, 'ar'),
  };
  rows.sort(sorters[sort] || sorters.new);
  const sortLink = (v, n) => `<a class="chip-link ${sort === v ? 'on' : ''}" href="${qs({ ...q, sort: v })}">${n}</a>`;
  box.innerHTML = `${periodForm(q, per, halaqatAll)}
    <div class="sort-row no-print"><span class="muted small">الترتيب:</span>
      ${sortLink('new', 'الحفظ في الفترة')} ${sortLink('total', 'المحفوظ الكلّي')} ${sortLink('att', 'الحضور')} ${sortLink('name', 'الاسم')}</div>
    <div class="print-head only-print"><h2>${esc(d.settings.schoolName)} — تقدّم الطلاب</h2><div>${q.h ? esc(hName[q.h] || '') + ' · ' : ''}من ${esc(fmtDate(per.from))} إلى ${esc(fmtDate(per.to))}</div></div>
    ${rows.length ? `<div class="table-wrap"><table class="tbl" id="tblProg">
      <thead><tr><th>الطالب</th><th>حفظ في الفترة</th><th>المحفوظ الكلّي</th><th>آخر موضع</th><th>الحضور</th><th>هدف الشهر</th></tr></thead>
      <tbody>${rows.map((r) => `<tr>
        <td><a href="#/students/${r.s.id}">${esc(r.s.fullName)}</a>${q.h ? '' : `<small class="muted d-block">${esc(hName[r.s.halaqaId] || '')}</small>`}</td>
        <td>${r.n ? amountText(r.n) : '—'}</td>
        <td>${amountText(r.total)}<small class="muted d-block">${Math.round((r.total / TOTAL) * 1000) / 10}%</small></td>
        <td>${r.lastH ? `<span class="pos-tag">${shortPos(r.lastH.to)}</span>` : '—'}</td>
        <td>${pct(r.rate)}</td>
        <td>${r.goal ? `<span class="goal-pill g-${r.goal.state}">${r.goal.done}/${r.goal.goal}</span>` : '—'}</td></tr>`).join('')}</tbody>
    </table></div>` : empty('لا يوجد طلاب نشطون.')}
    ${exportBar('prog')}`;
  bindExport(box, `تقدم-الطلاب-${per.from}_${per.to}`, () => [
      ['الطالب', 'الحلقة', 'حفظ في الفترة (ثمن)', 'المحفوظ الكلي (ثمن)', 'النسبة من القرآن', 'آخر موضع', 'نسبة الحضور', 'هدف الشهر', 'المنجز هذا الشهر'],
      ...rows.map((r) => [r.s.fullName, hName[r.s.halaqaId] || '', r.n, r.total, Math.round((r.total / TOTAL) * 1000) / 10,
        r.lastH ? `ح${r.lastH.to.hizb} ث${r.lastH.to.thumun}` : '', r.rate ?? '', r.goal?.goal ?? '', r.goal?.done ?? '']),
  ]);
}

// ---------------------------------------------------------------- التقرير الشهري (للولي)
async function monthly(box, q, halaqatAll) {
  const hId = q.h || halaqatAll[0].id;
  const ym = /^\d{4}-\d{2}$/.test(q.m || '') ? q.m : prevMonth();
  const d = await loadScope(hId);
  const studentsH = d.students.filter((s) => s.status === 'active').sort((a, b) => a.fullName.localeCompare(b.fullName, 'ar'));
  const sel = q.s === 'all' ? 'all' : studentsH.some((s) => s.id === q.s) ? q.s : '';
  const months = [];
  for (let m = thisMonth(), i = 0; i < 12; i++, m = prevMonth(m)) months.push(m);

  box.innerHTML = `<form class="card filters no-print" id="mForm">
      <div class="row2">
        <label class="field"><span>الحلقة</span><select name="h">${options(halaqatAll.map((h) => ({ v: h.id, n: h.name })), hId)}</select></label>
        <label class="field"><span>الشهر</span><select name="m">${options(months.map((m) => ({ v: m, n: monthName(m) })), ym)}</select></label>
      </div>
      <label class="field"><span>الطالب</span><select name="s">${options([{ v: 'all', n: `كل طلاب الحلقة (${studentsH.length})` }, ...studentsH.map((s) => ({ v: s.id, n: s.fullName }))], sel, { empty: '— اختر —' })}</select></label>
      <p class="muted small">يمكن كتابة ملاحظة المعلم مباشرة على التقرير قبل الطباعة. للحفظ PDF: اختر «طباعة» ثم «حفظ بتنسيق PDF».</p>
    </form>
    <div id="mOut"></div>`;
  const f = box.querySelector('#mForm');
  f.onchange = () => (location.hash = qs({ r: 'monthly', ...Object.fromEntries(new FormData(f)) }));
  if (!sel) return;

  const halaqa = d.halaqat[0];
  const teacher = d.teachers.find((t) => t.id === halaqa?.teacherId);
  const { from, to } = monthRange(ym);
  const recsBy = byStudent(d.recs);
  const examsBy = byStudent(d.exams);
  const attM = d.att.filter((a) => inRange(a.date, from, to));
  const ab = attendanceBy(attM);
  const list = sel === 'all' ? studentsH : studentsH.filter((s) => s.id === sel);
  const maxMark = d.settings.maxMark || 20;

  const page = (s) => {
    const recs = recsBy.get(s.id) || [];
    const mRecs = recs.filter((r) => inRange(r.date, from, to)).sort((a, b) => a.date.localeCompare(b.date));
    const mem = memorizedFor(s, recs.filter((r) => r.date <= to));
    const sum = summarize(mem);
    const n = newThumuns(recs, from, to).size;
    const c = ab.get(s.id) || { present: 0, absent: 0, excused: 0, late: 0 };
    const goal = goalStatus(Number(s.monthlyGoal) || 0, n, ym);
    const ex = (examsBy.get(s.id) || []).filter((e) => inRange(e.date, from, to));
    const grades = GRADES.map((g) => ({ g, n: mRecs.filter((r) => r.grade === g.v).length })).filter((x) => x.n);
    const marks = mRecs.map((r) => Number(r.mark)).filter((x) => !Number.isNaN(x) && x > 0);
    const avgMark = marks.length ? Math.round((marks.reduce((a, b) => a + b, 0) / marks.length) * 10) / 10 : null;
    const nameOf = (p) => thumunName(p.hizb, p.thumun);
    const beh = BEHAVIOR.map((b) => ({ b, n: attM.filter((a) => a.behavior?.[s.id] === b.v).length })).filter((x) => x.n);
    return `<article class="report-page">
      <header class="rp-head">
        ${logoImg(d.settings, 46)}
        <div><h2>${esc(d.settings.schoolName)}</h2><div>التقرير الشهري لولي الأمر — ${esc(monthName(ym))}</div></div>
      </header>
      <table class="rp-info"><tr><th>الطالب</th><td>${esc(s.fullName)}</td><th>الحلقة</th><td>${esc(halaqa?.name || '')}</td></tr>
        <tr><th>المعلم</th><td>${esc(teacher?.name || '')}</td><th>الرواية</th><td>ورش عن نافع</td></tr></table>
      <section class="rp-grid">
        <div class="rp-box"><small>الحفظ الجديد هذا الشهر</small><b>${n ? amountText(n) : 'لا شيء'}</b>${goal ? `<small>الهدف: ${amountText(goal.goal)} — ${goalStateName(goal.state)}</small>` : ''}</div>
        <div class="rp-box"><small>المحفوظ الكلّي</small><b>${amountText(sum.thumuns)}</b><small>${sum.percent}% من القرآن</small></div>
        <div class="rp-box"><small>نسبة الحضور</small><b>${pct(attRate(c))}</b><small>حاضر ${c.present} · متأخر ${c.late} · غائب ${c.absent} · بعذر ${c.excused}</small></div>
        <div class="rp-box"><small>معدّل العلامات</small><b>${avgMark == null ? '—' : `${avgMark} / ${maxMark}`}</b><small>${grades.map((x) => `${x.g.n}: ${x.n}`).join(' · ') || 'لا تقديرات'}</small></div>
      </section>
      ${beh.length ? `<div class="rp-beh"><b>السلوك والمواظبة:</b> ${beh.map((x) => `${x.b.short} ${x.b.n}: ${x.n}`).join(' · ')}</div>` : ''}
      <div class="progress rp-progress"><div style="width:${Math.min(100, sum.percent)}%"></div><span>${sum.percent}%</span></div>
      <h3>سجل التسميع</h3>
      ${mRecs.length ? `<table class="tbl rp-tbl"><thead><tr><th>التاريخ</th><th>النوع</th><th>من</th><th>إلى</th><th>التقدير</th></tr></thead><tbody>
        ${mRecs.map((r) => `<tr><td>${esc(fmtDate(r.date, { day: 'numeric', month: 'numeric' }))}</td><td>${recTypeName(r.type)}</td>
          <td><span class="pos-tag">${shortPos(r.from)}</span><small class="d-block q-text">${esc(nameOf(r.from))}</small></td>
          <td><span class="pos-tag">${shortPos(r.to)}</span><small class="d-block q-text">${esc(nameOf(r.to))}</small></td>
          <td>${gradeName(r.grade)}${r.mark ? ` (${r.mark})` : ''}</td></tr>`).join('')}</tbody></table>` : '<p class="muted">لا توجد تسميعات مسجّلة هذا الشهر.</p>'}
      ${ex.length ? `<h3>الاختبارات</h3><ul>${ex.map((e) => `<li>${esc(fmtShort(e.date))}: اختبار ${e.hizbs?.length ? `الأحزاب ${esc(e.hizbs.join('، '))}` : ''} — ${e.result === 'pass' ? 'ناجح' : 'يعيد'} (${esc(e.mark)}/${esc(e.maxMark || maxMark)})</li>`).join('')}</ul>` : ''}
      <h3>ملاحظة المعلم</h3>
      <div class="rp-note" contenteditable="true" aria-label="ملاحظة المعلم"></div>
      <footer class="rp-sign"><div>توقيع المعلم</div><div>توقيع المدير</div><div>توقيع الولي</div></footer>
      <div class="rp-date muted small">حُرِّر بتاريخ ${esc(fmtDate(todayISO(), { day: 'numeric', month: 'long', year: 'numeric' }))}</div>
    </article>`;
  };

  box.querySelector('#mOut').innerHTML = `${exportBar()}<div class="print-area">${list.map(page).join('')}</div>`;
  box.querySelector('#mOut [data-print]').onclick = () => window.print();
}

// ---------------------------------------------------------------- مؤشر الخطر
async function risk(box, q, halaqatAll) {
  const d = await loadScope(q.h);
  const hName = Object.fromEntries(d.halaqat.map((h) => [h.id, h.name]));
  const recsBy = byStudent(d.recs);
  const since = addDays(todayISO(), -60);
  const att = d.att.filter((a) => a.date >= since);
  const rows = d.students.filter((s) => s.status === 'active')
    .map((s) => ({ s, ...riskFor(s, recsBy.get(s.id) || [], att) }))
    .filter((r) => r.level !== 'low')
    .sort((a, b) => b.score - a.score);
  box.innerHTML = `<form class="card filters no-print" id="rf">
      <label class="field"><span>الحلقة</span><select name="h">${options(halaqatAll.map((h) => ({ v: h.id, n: h.name })), q.h || '', { empty: halaqatAll.length > 1 ? 'كل الحلقات' : null })}</select></label>
    </form>
    <p class="muted small">يقارن آخر 4 أسابيع بالأربعة قبلها: نسبة الغياب وتزايده، الغياب المتتالي، تراجع الحفظ، والسلوك. الهدف التدخّل المبكر قبل الانقطاع، لا الحكم على الطالب.</p>
    <div class="print-head only-print"><h2>${esc(d.settings.schoolName)} — طلاب يحتاجون متابعة</h2><div>${esc(fmtDate(todayISO()))}</div></div>
    ${rows.length ? `<div class="list">${rows.map((r) => `<a class="list-item" href="#/students/${r.s.id}">
      <span class="risk-score r-${r.level}">${r.score}</span>
      <span class="li-main"><b>${esc(r.s.fullName)}</b><small>${esc(hName[r.s.halaqaId] || '')}</small><small>${r.reasons.map(esc).join(' · ')}</small></span></a>`).join('')}</div>`
      : empty('لا يوجد طلاب في دائرة الخطر حاليًا. الحمد لله.')}
    ${exportBar(rows.length ? 'risk' : '')}`;
  box.querySelector('#rf').onchange = (e) => (location.hash = qs({ r: 'risk', h: e.target.value }));
  bindExport(box, `مؤشر-الخطر-${todayISO()}`, () => [
    ['الطالب', 'الحلقة', 'الدرجة', 'المستوى', 'الأسباب'],
    ...rows.map((r) => [r.s.fullName, hName[r.s.halaqaId] || '', r.score, r.level === 'high' ? 'مرتفع' : 'متوسط', r.reasons.join('، ')]),
  ]);
}

/** إحصاءات فترة واحدة (تُستعمل في المقارنة والتقرير السنوي) */
function periodStats(d, from, to) {
  const recsBy = byStudent(d.recs);
  const att = d.att.filter((a) => inRange(a.date, from, to));
  const c = sumCounts([...attendanceBy(att).values()]);
  let newT = 0;
  for (const s of d.students) newT += newThumuns(recsBy.get(s.id) || [], from, to).size;
  const ex = d.exams.filter((e) => inRange(e.date, from, to));
  return {
    sessions: att.length, rate: attRate(c), newT,
    recs: d.recs.filter((r) => inRange(r.date, from, to)).length,
    exams: ex.length, passed: ex.filter((e) => e.result === 'pass').length,
    enrolled: d.students.filter((s) => s.enrollDate && inRange(s.enrollDate, from, to)).length,
    left: d.students.filter((s) => s.status === 'inactive' && s.leftAt && inRange(s.leftAt, from, to)).length,
    graduated: d.students.filter((s) => s.status === 'graduated' && s.graduatedAt && inRange(s.graduatedAt, from, to)).length,
  };
}

const bar = (v, max) => `<span class="bar"><i style="width:${max ? Math.round((v / max) * 100) : 0}%"></i></span>`;
const delta = (a, b) => (b == null || a == null ? '' : a > b ? `<small class="ok-text">▲${Math.round((a - b) * 10) / 10}</small>` : a < b ? `<small class="bad-text">▼${Math.round((b - a) * 10) / 10}</small>` : '');

// ---------------------------------------------------------------- مقارنة الأشهر
async function compare(box, q, halaqatAll) {
  const n = q.n === '12' ? 12 : 6;
  const d = await loadScope(q.h);
  const months = [];
  for (let m = thisMonth(), i = 0; i < n; i++, m = prevMonth(m)) months.unshift(m);
  const rows = months.map((m) => { const r = monthRange(m); return { m, ...periodStats(d, r.from, r.to > todayISO() ? todayISO() : r.to) }; });
  const maxN = Math.max(1, ...rows.map((r) => r.newT));
  const mLabel = (m) => monthName(m) + (m === thisMonth() ? ' (حتى اليوم)' : '');
  box.innerHTML = `<form class="card filters no-print" id="cf"><div class="row2">
      <label class="field"><span>الحلقة</span><select name="h">${options(halaqatAll.map((h) => ({ v: h.id, n: h.name })), q.h || '', { empty: halaqatAll.length > 1 ? 'كل الحلقات' : null })}</select></label>
      <label class="field"><span>المدة</span><select name="n">${options([{ v: '6', n: 'آخر 6 أشهر' }, { v: '12', n: 'آخر 12 شهرًا' }], String(n))}</select></label>
    </div></form>
    <div class="print-head only-print"><h2>${esc(d.settings.schoolName)} — مقارنة الأشهر</h2></div>
    <section class="card"><h3 class="card-title">الحفظ الجديد (ثمن)</h3>
      ${rows.map((r, i) => `<div class="bar-row"><span>${esc(mLabel(r.m))}</span>${bar(r.newT, maxN)}<b>${r.newT}</b>${delta(r.newT, rows[i - 1]?.newT)}</div>`).join('')}</section>
    <section class="card"><h3 class="card-title">نسبة الحضور</h3>
      ${rows.map((r, i) => `<div class="bar-row"><span>${esc(mLabel(r.m))}</span>${bar(r.rate || 0, 100)}<b>${pct(r.rate)}</b>${delta(r.rate, rows[i - 1]?.rate)}</div>`).join('')}</section>
    <div class="table-wrap"><table class="tbl"><thead><tr><th>الشهر</th><th>الحصص</th><th>التسميعات</th><th>اختبارات (نجاح)</th><th>تسجيل جديد</th><th>انقطاع</th></tr></thead>
      <tbody>${rows.map((r) => `<tr><td>${esc(mLabel(r.m))}</td><td>${r.sessions}</td><td>${r.recs}</td><td>${r.exams} (${r.passed})</td><td>${r.enrolled}</td><td>${r.left}</td></tr>`).join('')}</tbody></table></div>
    ${exportBar('cmp')}`;
  const f = box.querySelector('#cf');
  f.onchange = () => (location.hash = qs({ r: 'compare', ...Object.fromEntries(new FormData(f)) }));
  bindExport(box, `مقارنة-الأشهر-${todayISO()}`, () => [
    ['الشهر', 'حفظ جديد (ثمن)', 'نسبة الحضور', 'الحصص', 'التسميعات', 'الاختبارات', 'الناجحون', 'تسجيل جديد', 'انقطاع', 'ختم'],
    ...rows.map((r) => [mLabel(r.m), r.newT, r.rate ?? '', r.sessions, r.recs, r.exams, r.passed, r.enrolled, r.left, r.graduated]),
  ]);
}

// ---------------------------------------------------------------- منحنى تقدّم الحلقات
async function trend(box, q) {
  const n = q.n === '12' ? 12 : 6;
  const d = await loadScope('');
  const months = lastMonths(n);
  const series = halaqaSeries(d.halaqat, d.students, d.recs, months);
  const ranked = series.map((x) => ({ ...x, cur: x.vals[x.vals.length - 1], prev: x.vals[x.vals.length - 2], avg: Math.round((x.vals.reduce((a, b) => a + b, 0) / months.length) * 10) / 10 }))
    .sort((a, b) => b.avg - a.avg);
  box.innerHTML = `<form class="card filters no-print" id="tf"><label class="field"><span>المدة</span><select name="n">${options([{ v: '6', n: 'آخر 6 أشهر' }, { v: '12', n: 'آخر 12 شهرًا' }], String(n))}</select></label></form>
    <div class="print-head only-print"><h2>${esc(d.settings.schoolName)} — منحنى تقدّم الحلقات</h2></div>
    <section class="card"><h3 class="card-title">${icon('chart')} متوسط الحفظ الجديد لكل طالب (ثمن/شهر)</h3>
      ${lineChart(months, series, hColor)}
      <div class="legend">${series.map((x) => `<span>${hDot(x.h)} ${esc(x.h.name)}</span>`).join('')}</div>
      <p class="muted small">الشهر الحالي محسوب حتى اليوم. يُحسب لكل حلقة: مجموع الأثمان الجديدة ÷ عدد طلابها النشطين.</p></section>
    <div class="table-wrap"><table class="tbl"><thead><tr><th>الحلقة</th><th>المتوسط</th><th>الشهر الماضي</th><th>هذا الشهر</th></tr></thead>
      <tbody>${ranked.map((r) => `<tr><td>${hDot(r.h)} ${esc(r.h.name)}</td><td><b>${r.avg}</b></td><td>${r.prev ?? '—'}</td><td>${r.cur}${delta(r.cur, r.prev)}</td></tr>`).join('')}</tbody></table></div>
    ${exportBar('trend')}`;
  const f = box.querySelector('#tf');
  f.onchange = () => (location.hash = qs({ r: 'trend', ...Object.fromEntries(new FormData(f)) }));
  bindExport(box, `منحنى-الحلقات-${todayISO()}`, () => [
    ['الحلقة', ...months.map(monthName)],
    ...series.map((x) => [x.h.name, ...x.vals]),
  ]);
}

// ---------------------------------------------------------------- التقرير السنوي / تقرير الجهة المشرفة
async function annual(box, q, halaqatAll) {
  const years = getYears();
  const today = todayISO();
  const y = years.find((x) => x.id === q.y) || currentYear() || years[0];
  const from = y ? y.from : addDays(today, -364);
  const to = y ? (y.to < today ? y.to : today) : today;
  const d = await loadScope();
  const [activities, docs] = await Promise.all([db.listKind('school', 'activity'), db.listKind('docs')]);
  const tName = Object.fromEntries(d.teachers.map((t) => [t.id, t.name]));
  const all = periodStats(d, from, to);
  const recsBy = byStudent(d.recs);
  const memNow = d.students.filter((s) => s.status !== 'inactive').reduce((a, s) => a + memorizedFor(s, (recsBy.get(s.id) || []).filter((r) => r.date <= to)).size, 0);
  const activeEnd = d.students.filter((s) => s.status === 'active' && (!s.enrollDate || s.enrollDate <= to)).length;
  const girls = d.students.filter((s) => s.status === 'active' && s.gender === 'f').length;
  const perH = d.halaqat.map((h) => {
    const sub = { ...d, students: d.students.filter((s) => s.halaqaId === h.id), att: d.att.filter((a) => a.halaqaId === h.id) };
    sub.recs = d.recs.filter((r) => sub.students.some((s) => s.id === r.studentId));
    sub.exams = d.exams.filter((e) => sub.students.some((s) => s.id === e.studentId));
    return { h, n: sub.students.filter((s) => s.status === 'active').length, ...periodStats(sub, from, to) };
  });
  const s = d.settings;
  box.innerHTML = `<form class="card filters no-print" id="af">
      ${years.length ? `<label class="field"><span>السنة الدراسية</span><select name="y">${options(years.map((x) => ({ v: x.id, n: x.name + (x.current ? ' (الحالية)' : '') })), y?.id)}</select></label>`
        : `<p class="muted small">لم تُسجَّل سنوات دراسية بعد، فالتقرير يغطي آخر 12 شهرًا. ${isAdmin() ? '<a href="#/org/year/new">إضافة سنة دراسية</a>' : ''}</p>`}
      <p class="muted small">صالح للطباعة كتقرير للجهة المشرفة: عنوان المدرسة والجهة المشرفة واسم المدير من الإعدادات.</p>
    </form>
    <article class="annual-report">
      <header class="od-head"><div><b>${esc(s.schoolName)}</b>${s.address ? `<br><small>${esc(s.address)}</small>` : ''}</div>
        ${logoImg(s, 48)}<div>${s.supervisor ? `إلى: ${esc(s.supervisor)}` : ''}</div></header>
      <h2 class="od-title">التقرير السنوي ${y ? esc(y.name) : ''}</h2>
      <p class="muted small center">من ${esc(fmtDate(from))} إلى ${esc(fmtDate(to))}</p>
      <section class="stats">
        <div class="stat"><b>${activeEnd}</b><small>طالب نشط (${girls} طالبة)</small></div>
        <div class="stat"><b>${d.halaqat.length}</b><small>حلقة</small></div>
        <div class="stat"><b>${d.teachers.length}</b><small>معلم</small></div>
        <div class="stat"><b>${pct(all.rate)}</b><small>نسبة الحضور</small></div>
        <div class="stat"><b>${Math.round((all.newT / 8) * 10) / 10}</b><small>حزبًا حُفظت حفظًا جديدًا</small></div>
        <div class="stat"><b>${Math.round((memNow / 8) * 10) / 10}</b><small>حزبًا مجموع محفوظ الطلاب</small></div>
        <div class="stat"><b>${all.graduated}</b><small>خاتم للقرآن</small></div>
        <div class="stat"><b>${all.exams ? Math.round((all.passed / all.exams) * 100) : 0}%</b><small>نجاح في ${all.exams} اختبار</small></div>
      </section>
      <table class="tbl"><tbody>
        <tr><th>تسجيلات جديدة</th><td>${all.enrolled}</td><th>انقطاعات</th><td>${all.left}</td></tr>
        <tr><th>الحصص المسجّلة</th><td>${all.sessions}</td><th>التسميعات</th><td>${all.recs}</td></tr>
        <tr><th>الأنشطة والرحلات</th><td>${activities.filter((a) => inRange(a.date, from, to)).length}</td><th>الوثائق الصادرة</th><td>${docs.filter((x) => inRange(x.date, from, to)).length}</td></tr>
      </tbody></table>
      <h3>حسب الحلقات</h3>
      <div class="table-wrap"><table class="tbl"><thead><tr><th>الحلقة</th><th>المعلم</th><th>الطلاب</th><th>الحضور</th><th>حفظ جديد (حزب)</th><th>اختبارات (نجاح)</th><th>ختم</th></tr></thead>
        <tbody>${perH.map((r) => `<tr><td>${esc(r.h.name)}</td><td>${esc(tName[r.h.teacherId] || '')}</td><td>${r.n}</td><td>${pct(r.rate)}</td><td>${Math.round((r.newT / 8) * 10) / 10}</td><td>${r.exams} (${r.passed})</td><td>${r.graduated}</td></tr>`).join('')}</tbody></table></div>
      <footer class="od-sign"><div>حُرِّر بتاريخ ${esc(fmtDate(today, { day: 'numeric', month: 'long', year: 'numeric' }))}</div><div>المدير<br><small>${esc(s.directorName || '')}</small><div class="od-stamp">الختم والتوقيع</div></div></footer>
    </article>
    ${exportBar('annual')}`;
  box.querySelector('#af').onchange = (e) => (location.hash = qs({ r: 'annual', y: e.target.value }));
  bindExport(box, `التقرير-السنوي-${from}_${to}`, () => [
    ['الحلقة', 'المعلم', 'الطلاب', 'نسبة الحضور', 'حفظ جديد (ثمن)', 'الاختبارات', 'الناجحون', 'تسجيل جديد', 'انقطاع', 'ختم'],
    ...perH.map((r) => [r.h.name, tName[r.h.teacherId] || '', r.n, r.rate ?? '', r.newT, r.exams, r.passed, r.enrolled, r.left, r.graduated]),
    ['المجموع', '', activeEnd, all.rate ?? '', all.newT, all.exams, all.passed, all.enrolled, all.left, all.graduated],
  ]);
}
