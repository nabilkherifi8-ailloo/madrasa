// الصفحة الرئيسية: حلقات اليوم حسب يوم الأسبوع
import { db } from '../db.js';
import { currentUser, isAdmin, visibleHalaqat, visibleStudents } from '../session.js';
import { esc, todayISO, fmtDate, dayName, daysText, addDays } from '../utils.js';
import { holidayOn } from '../stats.js';
import { lastBackup } from './settings.js';
import { periodName, genderGroup } from '../constants.js';
import { icon, empty } from '../ui.js';
import { computeAlerts, alertsHtml } from './alerts.js';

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

  const card = (h, att) => {
    const n = countBy[h.id] || 0;
    let attLine;
    if (att) {
      const vals = Object.values(att.records);
      const pres = vals.filter((v) => v === 'present' || v === 'late').length;
      attLine = `<span class="pill ok">${icon('check')} الحضور مسجّل: ${pres}/${vals.length}</span>`;
    } else attLine = `<span class="pill warn">${icon('clock')} الحضور لم يُسجّل بعد</span>`;
    return `<article class="card halaqa-card">
      <div class="hc-top">
        <div>
          <h3>${esc(h.name)}</h3>
          <div class="muted small">${esc(tName[h.teacherId] || '—')} · ${periodName(h.period)} · ${genderGroup(h.gender)}</div>
        </div>
        <div class="count-badge"><b>${n}</b><small>طالب</small></div>
      </div>
      <div class="hc-mid">${attLine}</div>
      <div class="btn-row">
        <a class="btn" href="#/attendance?h=${h.id}">${icon('check')} الحضور</a>
        <a class="btn secondary" href="#/recite?h=${h.id}">${icon('book')} التسميع</a>
      </div>
    </article>`;
  };

  let stats = '';
  if (isAdmin()) {
    const [allStudents, allTeachers] = [await db.listStudents(), teachers];
    const act = allStudents.filter((s) => s.status === 'active').length;
    const takenToday = atts.filter(Boolean).length;
    stats = `<section class="stats">
      <a class="stat" href="#/students"><b>${act}</b><small>طالب نشط</small></a>
      <a class="stat" href="#/halaqat"><b>${halaqat.length}</b><small>حلقة</small></a>
      <a class="stat" href="#/teachers"><b>${allTeachers.length}</b><small>معلم</small></a>
      <div class="stat"><b>${takenToday}/${todays.length}</b><small>حضور اليوم</small></div>
    </section>`;
  }

  const others = halaqat.filter((h) => !todays.includes(h));
  const hName = Object.fromEntries(halaqat.map((h) => [h.id, h.name]));
  const alerts = alertsHtml(await computeAlerts(halaqat, students), hName);
  const settings = await db.getSettings();
  const hol = holidayOn(settings, today);
  const lb = lastBackup();
  const backupDue = isAdmin() && students.length > 0 && (!lb || lb <= addDays(today, -7));
  el.innerHTML = `
    ${settings.demo ? `<div class="demo-note">${icon('layers')} بيانات تجريبية وهمية للتجربة. يمكن مسحها من <a href="#/settings">الإعدادات</a>.</div>` : ''}
    <section class="hello">
      <div class="muted">السلام عليكم، ${esc(u?.name || '')}</div>
      <h1>${esc(fmtDate(today))}</h1>
    </section>
    ${hol ? `<div class="holiday-note">${icon('clock')} اليوم عطلة: <b>${esc(hol.name)}</b></div>` : ''}
    ${stats}
    ${backupDue ? `<div class="backup-note">${icon('download')} <span>${lb ? `آخر نسخة احتياطية قبل أكثر من أسبوع (${esc(fmtDate(lb, { day: 'numeric', month: 'long' }))}).` : 'لم تُصدَّر أي نسخة احتياطية من هذا الجهاز بعد.'}</span> <a class="btn small" href="#/settings">نسخ الآن</a></div>` : ''}
    ${alerts}
    <h2 class="section-title">حلقات اليوم <small>(${dayName(wd)})</small></h2>
    ${todays.length ? todays.map((h, i) => card(h, atts[i])).join('') : empty(isAdmin() ? 'لا توجد حلقات اليوم.' : 'ليست لديك حلقات اليوم.')}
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
}
