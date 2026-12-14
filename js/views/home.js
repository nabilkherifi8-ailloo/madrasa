// الصفحة الرئيسية: حلقات اليوم حسب يوم الأسبوع
import { db } from '../db.js';
import { currentUser, isAdmin, visibleHalaqat, visibleStudents } from '../session.js';
import { esc, todayISO, fmtDate, dayName, daysText, addDays, timeRange } from '../utils.js';
import { holidayOn } from '../stats.js';
import { lastBackup } from './settings.js';
import { periodName, genderGroup } from '../constants.js';
import { icon, empty } from '../ui.js';
import { computeAlerts, alertsHtml } from './alerts.js';
import { activeAnnouncements, todaysTeacherAbsences } from './org.js';
import { prepFor } from './prep.js';
import { timeState } from './live.js';
import { getRecent } from '../memory.js';
import { hColor, sparkBars } from '../look.js';

const READ_KEY = 'madrasa.readAnn';

/** التاريخ الهجري (تقويم أم القرى) إن كان المتصفح يدعمه */
function hijri(iso) {
  try {
    const [y, m, d] = iso.split('-').map(Number);
    return new Intl.DateTimeFormat('ar-SA-u-ca-islamic-umalqura-nu-latn', { day: 'numeric', month: 'long', year: 'numeric' }).format(new Date(y, m - 1, d));
  } catch { return ''; }
}

export async function homeView(el) {
  const u = currentUser();
  const today = todayISO();
  const wd = new Date().getDay();
  const [halaqat, students, teachers] = await Promise.all([visibleHalaqat(), visibleStudents(), db.listTeachers()]);
  const tName = Object.fromEntries(teachers.map((t) => [t.id, t.name]));
  const active = students.filter((s) => s.status === 'active');
  const countBy = {};
  active.forEach((s) => (countBy[s.halaqaId] = (countBy[s.halaqaId] || 0) + 1));

  const todays = halaqat
    .filter((h) => (h.days || []).includes(wd))
    .sort((a, b) => (a.period === b.period ? a.name.localeCompare(b.name, 'ar') : a.period === 'morning' ? -1 : 1));
  const atts = await Promise.all(todays.map((h) => db.getAttendance(h.id, today)));
  const preps = await Promise.all(todays.map((h) => prepFor(h.id, today)));
  // آخر 7 حصص لكل حلقة: نسبة الحضور (حاضر + متأخر)
  const sparks = await Promise.all(todays.map(async (h) => (await db.listAttendance({ halaqaId: h.id })).slice(0, 7).reverse()
    .map((a) => { const v = Object.values(a.records || {}); return v.length ? Math.round((v.filter((x) => x === 'present' || x === 'late').length / v.length) * 100) : 0; })));
  const prepIdx = {};
  todays.forEach((h, i) => (prepIdx[h.id] = preps[i]));

  const card = (h, att) => {
    const n = countBy[h.id] || 0;
    let attLine;
    if (att) {
      const vals = Object.values(att.records);
      const pres = vals.filter((v) => v === 'present' || v === 'late').length;
      attLine = `<span class="pill ok">${icon('check')} الحضور مسجّل: ${pres}/${vals.length}</span>`;
    } else attLine = `<span class="pill warn">${icon('clock')} الحضور لم يُسجّل بعد</span>`;
    return `<article class="card halaqa-card" style="--hc:${hColor(h)}">
      <div class="hc-top">
        <div>
          <h3>${esc(h.name)}</h3>
          <div class="muted small">${esc(tName[h.teacherId] || '—')} · ${periodName(h.period)} · ${genderGroup(h.gender)}</div>
        </div>
        <div class="count-badge"><b>${n}</b><small>طالب</small></div>
      </div>
      ${sparks[todays.indexOf(h)]?.length > 1 ? `<div class="hc-spark">${sparkBars(sparks[todays.indexOf(h)], { label: 'الحضور في آخر الحصص' })}<small>الحضور في آخر ${sparks[todays.indexOf(h)].length} حصص</small></div>` : ''}
      <div class="hc-mid">${h.startTime ? `<span class="hc-time">${icon('clock')} ${timeRange(h)}</span> ` : ''}${attLine}</div>
      ${(prepIdx[h.id] || []).map((n) => `<a class="prep-line ${n.done ? 'done' : ''}" href="#/prep?h=${h.id}">${icon('book')} ${esc(n.text)}</a>`).join('')}
      <a class="btn live-btn" href="#/live?h=${h.id}">${icon('play')} وضع الحلقة</a>
      <div class="btn-row">
        <a class="btn secondary" href="#/attendance?h=${h.id}">${icon('check')} الحضور</a>
        <a class="btn secondary" href="#/recite?h=${h.id}">${icon('book')} التسميع</a>
      </div>
    </article>`;
  };

  let stats = '';
  if (isAdmin()) {
    const [allStudents, allTeachers] = [await db.listStudents(), teachers];
    const act = allStudents.filter((s) => s.status === 'active').length;
    const takenToday = atts.filter(Boolean).length;
    stats = `<div class="hero-stats">
      <a href="#/students"><b>${act}</b><small>طالب نشط</small></a>
      <a href="#/halaqat"><b>${halaqat.length}</b><small>حلقة</small></a>
      <a href="#/teachers"><b>${allTeachers.length}</b><small>معلم</small></a>
      <div><b>${takenToday}/${todays.length}</b><small>حضور اليوم</small></div>
    </div>`;
  }

  const others = halaqat.filter((h) => !todays.includes(h));
  const hName = Object.fromEntries(halaqat.map((h) => [h.id, h.name]));
  const alerts = alertsHtml(await computeAlerts(halaqat, students), hName);
  const settings = await db.getSettings();
  const hol = holidayOn(settings, today);
  const lb = lastBackup();
  // الإعلانات السارية (يمكن إخفاء المقروء على هذا الجهاز)
  const readAnn = new Set(JSON.parse(localStorage.getItem(READ_KEY) || '[]'));
  const anns = (await activeAnnouncements()).filter((a) => !readAnn.has(a.id));
  // غياب المعلمين اليوم: للمدير كلهم، وللمعلم البديل ما يخصّه
  const tabs = (await todaysTeacherAbsences()).filter((a) => (a.halaqat || []).some((h) => (h.days || []).includes(wd)) || !(a.halaqat || []).length);
  const myTabs = isAdmin() ? tabs : tabs.filter((a) => a.substituteId === u?.id);
  const tabsHtml = myTabs.length ? `<section class="card tabs-note"><h3 class="card-title">${icon('user')} ${isAdmin() ? 'معلمون غائبون اليوم' : 'أنت معلم بديل اليوم'}</h3>
    ${myTabs.map((a) => {
      const hs = (a.halaqat || []).filter((h) => (h.days || []).includes(wd));
      return `<div class="small"><b>${esc(tName[a.teacherId] || '—')}</b>${hs.length ? ` — ${hs.map((h) => esc(h.name)).join('، ')}` : ''} · ${a.substituteId ? `البديل: ${esc(tName[a.substituteId] || '')}` : '<span class="warn-text">دون بديل</span>'}</div>`;
    }).join('')}
    ${!isAdmin() ? '<p class="muted small">يسجّل المدير الحضور والتسميع لهذه الحلقات، أو ينقلها إليك مؤقتًا.</p>' : '<a class="btn small ghost" href="#/org/tabsence">إدارة الغياب</a>'}</section>` : '';
  const annHtml = anns.map((a) => `<section class="card ann"><div class="ann-head"><b>${icon('megaphone')} ${esc(a.title)}</b><button type="button" class="icon-btn" data-read="${a.id}" aria-label="إخفاء">✕</button></div>
    <p>${esc(a.text).replace(/\n/g, '<br>')}</p><small class="muted">${esc(fmtDate(a.date, { day: 'numeric', month: 'long' }))}</small></section>`).join('');
  // تذكير: حلقات حان وقتها اليوم ولم يُسجَّل حضورها
  const late = hol ? [] : todays.map((h, i) => ({ h, att: atts[i], ts: timeState(h) }))
    .filter((x) => !x.att && x.ts && x.ts.state !== 'before' && (isAdmin() || x.h.teacherId === u?.id));
  const remindHtml = late.length ? `<section class="card remind">
      <h3 class="card-title">${icon('bell')} ${late.length === 1 ? 'لم يُسجَّل حضور هذه الحلقة بعد' : `لم يُسجَّل حضور ${late.length} حلقات بعد`}</h3>
      ${late.slice(0, 3).map((x) => `<div class="remind-row"><span><b>${esc(x.h.name)}</b><small>${timeRange(x.h)} · ${esc(x.ts.text)}${isAdmin() ? ` · ${esc(tName[x.h.teacherId] || '')}` : ''}</small></span>
        <a class="btn small" href="#/live?h=${x.h.id}">${icon('play')} ابدأ</a></div>`).join('')}
      ${late.length > 3 ? `<p class="muted small">و${late.length - 3} ${late.length - 3 === 1 ? 'حلقة أخرى' : 'حلقات أخرى'} — انظر بطاقات الحلقات أدناه.</p>` : ''}
    </section>` : '';
  // نظرة المدير على اليوم: جارية / قادمة
  const tsAll = hol ? [] : todays.map((h) => timeState(h)).filter(Boolean);
  const nowN = tsAll.filter((t) => t.state === 'during').length, nextN = tsAll.filter((t) => t.state === 'before').length;
  const todayLink = isAdmin() && todays.length && !hol ? `<a class="card today-link" href="#/today">${icon('clock')}
      <span><b>جدول اليوم</b><small>${nowN ? `${nowN} ${nowN === 1 ? 'حلقة جارية' : 'حلقات جارية'} الآن` : 'لا حلقة جارية الآن'}${nextN ? ` · ${nextN} قادمة` : ''}</small></span><i class="tl-arr">‹</i></a>` : '';
  const recent = getRecent(u?.id);
  const recentHtml = recent.length ? `<section class="recent"><h3>${icon('clock')} آخر ما فتحت</h3><div class="recent-row">${recent
    .map((r) => `<a class="recent-chip" href="${esc(r.hash)}">${icon(r.icon || 'user')}<span>${esc(r.title)}</span></a>`).join('')}</div></section>` : '';
  const backupDue = isAdmin() && students.length > 0 && (!lb || lb <= addDays(today, -7));
  el.innerHTML = `
    ${settings.demo ? `<div class="demo-note">${icon('info')} <span>بيانات تجريبية وهمية — <a href="#/settings">مسحها من الإعدادات</a></span></div>` : ''}
    <section class="hero">
      <div class="hero-greet">السلام عليكم، ${esc(u?.name || '')}</div>
      <h1>${esc(fmtDate(today))}</h1>
      <div class="hero-meta">
        ${hijri(today) ? `<span class="hero-chip">${icon('calendar')} ${esc(hijri(today))}</span>` : ''}
        ${hol ? `<span class="hero-chip gold">${icon('star')} عطلة: ${esc(hol.name)}</span>` : `<span class="hero-chip">${icon('layers')} ${todays.length} ${todays.length === 1 ? 'حلقة' : 'حلقات'} اليوم</span>`}
      </div>
      ${stats}
    </section>
    ${remindHtml}
    ${todayLink}
    ${recentHtml}
    ${annHtml}
    ${tabsHtml}
    ${backupDue ? `<div class="backup-note">${icon('download')} <span>${lb ? `آخر نسخة احتياطية قبل أكثر من أسبوع (${esc(fmtDate(lb, { day: 'numeric', month: 'long' }))}).` : 'لم تُصدَّر أي نسخة احتياطية من هذا الجهاز بعد.'}</span> <a class="btn small" href="#/settings">نسخ الآن</a></div>` : ''}
    ${alerts}
    <h2 class="section-title">حلقات اليوم <small>(${dayName(wd)})</small></h2>
    ${todays.length ? todays.map((h, i) => card(h, atts[i])).join('') : empty(hol ? 'اليوم عطلة، لا حلقات.' : isAdmin() ? 'لا توجد حلقات اليوم.' : 'ليست لديك حلقات اليوم.', isAdmin() ? '<a class="btn ghost" href="#/timetable">عرض الجدول الأسبوعي</a>' : '', 'calendar')}
    ${
      others.length
        ? `<details class="card others"><summary>${isAdmin() ? 'بقية الحلقات' : 'حلقاتي الأخرى'} (${others.length})</summary>
          <div class="list">${others
            .map(
              (h) => `<div class="list-item static">
                <span class="li-main"><b>${esc(h.name)}</b><small>${daysText(h.days)} · ${periodName(h.period)}</small></span>
                <a class="btn small ghost" href="#/attendance?h=${h.id}">الحضور</a>
                <a class="btn small ghost" href="#/recite?h=${h.id}">التسميع</a>
              </div>`
            )
            .join('')}</div></details>`
        : ''
    }`;
  el.querySelectorAll('[data-read]').forEach((b) => (b.onclick = () => {
    readAnn.add(b.dataset.read);
    localStorage.setItem(READ_KEY, JSON.stringify([...readAnn].slice(-200)));
    b.closest('.ann').remove();
  }));
}
