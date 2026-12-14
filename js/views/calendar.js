// التقويم الدراسي: الفصول، العطل، المناسبات، مواعيد الاختبارات، الأنشطة — شهرًا بشهر
import { db } from '../db.js';
import { isAdmin } from '../session.js';
import { esc, fmtDate, todayISO, parseISO, addDays } from '../utils.js';
import { icon, pageHead } from '../ui.js';
import { monthRange, monthName, thisMonth, prevMonth } from '../stats.js';

const nextMonth = (ym) => {
  const [y, m] = ym.split('-').map(Number);
  const d = new Date(y, m, 1);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;
};

export const CAL_TYPES = {
  holiday: { n: 'عطلة', cls: 'c-hol' },
  term: { n: 'فصل دراسي', cls: 'c-term' },
  year: { n: 'سنة دراسية', cls: 'c-term' },
  event: { n: 'مناسبة', cls: 'c-ev' },
  examSession: { n: 'اختبارات', cls: 'c-exam' },
  activity: { n: 'نشاط', cls: 'c-act' },
};

/** كل عناصر التقويم: [{ type, title, from, to, href }] */
export async function calendarItems() {
  const [settings, school] = await Promise.all([db.getSettings(), db.listKind('school')]);
  const items = (settings.holidays || []).map((h) => ({ type: 'holiday', title: h.name, from: h.from, to: h.to || h.from }));
  for (const x of school) {
    if (x.kind === 'term' || x.kind === 'year') {
      items.push({ type: x.kind, title: `بداية ${x.name}`, from: x.from, to: x.from, href: `#/org/${x.kind}/${x.id}` });
      items.push({ type: x.kind, title: `نهاية ${x.name}`, from: x.to, to: x.to, href: `#/org/${x.kind}/${x.id}` });
    } else if (x.kind === 'event') items.push({ type: 'event', title: x.title, from: x.date, to: x.to || x.date, note: x.note, href: `#/org/event/${x.id}` });
    else if (x.kind === 'examSession') items.push({ type: 'examSession', title: x.title || 'اختبارات', from: x.date, to: x.date, href: '#/exams' });
    else if (x.kind === 'activity') items.push({ type: 'activity', title: x.title, from: x.date, to: x.date, note: x.place, href: `#/org/activity/${x.id}` });
  }
  return items.filter((i) => i.from);
}

export async function calendarView(el, { query: q = {} }) {
  const ym = /^\d{4}-\d{2}$/.test(q.m || '') ? q.m : thisMonth();
  const { from, to } = monthRange(ym);
  const items = (await calendarItems()).filter((i) => i.from <= to && (i.to || i.from) >= from);
  const today = todayISO();
  // شبكة الشهر (تبدأ بالسبت)
  const first = parseISO(from);
  const lead = (first.getDay() + 1) % 7;
  const cells = [];
  for (let i = 0; i < lead; i++) cells.push('<span class="cal-cell blank"></span>');
  for (let d = from; d <= to; d = addDays(d, 1)) {
    const on = items.filter((i) => i.from <= d && (i.to || i.from) >= d);
    const cls = [...new Set(on.map((i) => CAL_TYPES[i.type].cls))];
    cells.push(`<span class="cal-cell ${d === today ? 'today' : ''} ${cls.includes('c-hol') ? 'hol' : ''}"><b>${Number(d.slice(8))}</b><i>${cls.map((c) => `<em class="${c}"></em>`).join('')}</i></span>`);
  }
  const sorted = [...items].sort((a, b) => a.from.localeCompare(b.from));
  el.innerHTML = `${pageHead('التقويم الدراسي', { back: isAdmin() ? '#/school' : '#/more' })}
    <div class="cal-nav no-print">
      <a class="icon-btn" href="#/calendar?m=${prevMonth(ym)}" aria-label="الشهر السابق">${icon('back')}</a>
      <h2>${esc(monthName(ym))}</h2>
      <a class="icon-btn" href="#/calendar?m=${nextMonth(ym)}" aria-label="الشهر التالي">${icon('back', 'flip')}</a>
    </div>
    <div class="print-head only-print"><h2>التقويم الدراسي — ${esc(monthName(ym))}</h2></div>
    <section class="card">
      <div class="cal-grid">${['سبت', 'أحد', 'إثنين', 'ثلاثاء', 'أربعاء', 'خميس', 'جمعة'].map((d) => `<span class="cal-h">${d}</span>`).join('')}${cells.join('')}</div>
      <div class="cal-legend small">${Object.values(CAL_TYPES).filter((t, i, a) => a.findIndex((x) => x.cls === t.cls) === i).map((t) => `<span><em class="${t.cls}"></em>${t.n}</span>`).join('')}</div>
    </section>
    ${sorted.length ? `<div class="list">${sorted.map((i) => {
      const body = `<span class="cal-dot ${CAL_TYPES[i.type].cls}"></span><span class="li-main"><b>${esc(i.title)}</b>
        <small>${CAL_TYPES[i.type].n} · ${esc(fmtDate(i.from, { weekday: 'long', day: 'numeric', month: 'long' }))}${i.to && i.to !== i.from ? ` ← ${esc(fmtDate(i.to, { day: 'numeric', month: 'long' }))}` : ''}${i.note ? ` · ${esc(i.note)}` : ''}</small></span>`;
      return i.href && isAdmin() ? `<a class="list-item" href="${i.href}">${body}</a>` : `<div class="list-item static">${body}</div>`;
    }).join('')}</div>` : '<p class="muted center">لا شيء مسجّل في هذا الشهر.</p>'}
    <div class="btn-row wrap no-print">
      ${isAdmin() ? `<a class="btn small" href="#/org/event/new">${icon('plus')} مناسبة</a>
        <a class="btn small ghost" href="#/org/term/new">${icon('plus')} فصل</a>
        <a class="btn small ghost" href="#/settings">${icon('plus')} عطلة</a>
        <a class="btn small ghost" href="#/exams">${icon('plus')} موعد اختبار</a>` : ''}
      <button class="btn small secondary" type="button" id="prt">${icon('download')} طباعة</button>
    </div>`;
  el.querySelector('#prt').onclick = () => window.print();
}
