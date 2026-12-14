// قائمة «المزيد» وصفحة التقارير (المرحلة الرابعة)
import { isAdmin, currentUser, isDemo } from '../session.js';
import { db } from '../db.js';
import { APP_VERSION } from './settings.js';
import { esc } from '../utils.js';
import { icon, pageHead } from '../ui.js';
import { orn } from '../look.js';
import { roleName } from '../constants.js';
import { THEMES, FONT_SIZES, getTheme, getFontSize, setTheme, setFontSize } from '../prefs.js';

export async function moreView(el) {
  const admin = isAdmin();
  const u = currentUser();
  const tile = (href, ic, title, sub, tone = '', badge = '') =>
    `<a class="tile" href="${href}"><span class="tile-ic ${tone}">${icon(ic)}</span><b>${title}</b><small>${sub}</small>${badge ? `<span class="badge">${badge}</span>` : ''}</a>`;
  const group = (title, tiles) => `<section class="menu-group"><h3>${title}</h3><div class="tiles">${tiles.filter(Boolean).join('')}</div></section>`;
  const wl = admin ? (await db.listKind('office', 'waitlist')).filter((w) => !w.enrolledAt).length : 0;
  el.innerHTML = `${pageHead('المزيد')}
    <a class="card me-card" href="#/teachers/${u?.id || ''}">
      <span class="avatar big ${admin ? 'admin' : ''}">${esc((u?.name || '؟').replace(/^(الأستاذة?|الشيخ)\s+/, '').slice(0, 1))}</span>
      <span class="grow"><b>${esc(u?.name || '')}</b><small class="muted">${roleName(u?.role)}${isDemo() ? ' · وضع التجربة' : ''}</small></span>
    </a>
    ${group('العمل اليومي', [
      admin ? tile('#/live', 'play', 'وضع الحلقة', 'الحضور والتسميع في شاشة واحدة', 't-ok') : tile('#/attendance', 'check', 'الحضور', 'شاشة الحضور الكاملة', 't-ok'),
      admin && tile('#/recite', 'book', 'التسميع', 'تسجيل تسميع الطلاب'),
      tile('#/exams', 'award', 'الاختبارات', 'النتائج والمواعيد والمؤهَّلون', 't-gold'),
      tile('#/prep', 'clipboard', 'دفتر التحضير', 'خطة الحصص القادمة'),
      tile('#/broadcast', 'whatsapp', 'رسالة جماعية', 'واتساب لأولياء حلقة', 't-ok'),
      tile('#/reports', 'chart', 'التقارير', 'الحضور، التقدّم، الشهري، السنوي', 't-info'),
      admin && tile('#/today', 'clock', 'جدول اليوم', 'الجارية والقادمة والمنتهية', 't-warn'),
    ])}
    ${group('الطلاب والوثائق', [
      tile('#/archive', 'cap', 'الخاتمون والمنقطعون', 'الأرشيف والتواصل مع الأولياء', 't-gold'),
      tile('#/docs', 'archive', 'أرشيف الوثائق', 'الوثائق الصادرة برقمها', 't-info'),
      tile('#/idcards', 'idcard', 'بطاقات الطلاب', 'طباعة بطاقات حلقة كاملة'),
      tile('#/print', 'clipboard', 'نماذج الطباعة', 'قائمة الحلقة، ورقة اللجنة، كشف التوقيع'),
    ])}
    ${group('التنظيم', [
      admin && tile('#/school', 'flag', 'شؤون المدرسة', 'الإعلانات، القاعات، الغياب، الانتظار', 't-gold', wl ? `${wl} ينتظر` : ''),
      tile('#/calendar', 'calendar', 'التقويم الدراسي', 'العطل والفصول والمناسبات', 't-info'),
      tile('#/timetable', 'grid', 'جدول الحصص', 'الحلقات حسب الأيام والقاعات'),
      tile('#/halaqat', 'layers', admin ? 'الحلقات' : 'حلقاتي', admin ? 'إضافة الحلقات وتعديلها' : 'الحلقات التي تدرّسها'),
      admin && tile('#/teachers', 'users', 'المعلمون', 'الحسابات والأدوار'),
    ])}
    ${group('النظام', [
      admin && tile('#/settings', 'settings', 'الإعدادات', 'المدرسة، العطل، النسخ الاحتياطي'),
      tile('#/guide', 'help', 'دليل الاستخدام', 'شرح مختصر لكل شاشة', 't-info'),
    ])}
    ${orn()}
    <section class="card">
      <h3 class="card-title">${icon('sun')} العرض على هذا الجهاز</h3>
      <div class="muted small">المظهر</div>
      <div class="seg-pref" id="themeSeg">${THEMES.map((t) => `<button type="button" data-v="${t.v}" class="${getTheme() === t.v ? 'on' : ''}">${t.n}</button>`).join('')}</div>
      <div class="muted small" style="margin-top:8px">حجم الخط</div>
      <div class="seg-pref" id="fsSeg">${FONT_SIZES.map((t) => `<button type="button" data-v="${t.v}" class="${getFontSize() === t.v ? 'on' : ''}">${t.n}</button>`).join('')}</div>
    </section>
    <p class="muted small center">${isDemo() ? 'وضع التجربة: بيانات وهمية على هذا الجهاز فقط.' : 'البيانات تُزامَن تلقائيًا مع الخادم، وتعمل دون اتصال.'} · الإصدار ${APP_VERSION}</p>`;
  const seg = (id, fn) => {
    const box = el.querySelector(id);
    box.onclick = (e) => {
      const b = e.target.closest('button'); if (!b) return;
      fn(b.dataset.v);
      box.querySelectorAll('button').forEach((x) => x.classList.toggle('on', x === b));
    };
  };
  seg('#themeSeg', setTheme);
  seg('#fsSeg', setFontSize);
}
