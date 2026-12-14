// قائمة «المزيد» وصفحة التقارير (المرحلة الرابعة)
import { isAdmin, currentUser, isDemo } from '../session.js';
import { esc } from '../utils.js';
import { icon, pageHead } from '../ui.js';
import { roleName } from '../constants.js';
import { THEMES, FONT_SIZES, getTheme, getFontSize, setTheme, setFontSize } from '../prefs.js';

export async function moreView(el) {
  const admin = isAdmin();
  const u = currentUser();
  const item = (href, ic, title, sub) =>
    `<a class="list-item" href="${href}"><span class="avatar soft">${icon(ic)}</span><span class="li-main"><b>${title}</b><small>${sub}</small></span>${icon('back', 'flip')}</a>`;
  el.innerHTML = `${pageHead('المزيد')}
    <div class="muted small">المستخدم الحالي: <b>${esc(u?.name || '')}</b> (${roleName(u?.role)})</div>
    <div class="list">
      ${admin ? item('#/school', 'home', 'شؤون المدرسة', 'الإعلانات، القاعات، غياب المعلمين، الأنشطة، قائمة الانتظار') : ''}
      ${item('#/exams', 'award', 'الاختبارات', 'تسجيل الاختبارات الدورية ونتائجها ومواعيدها')}
      ${item('#/prep', 'book', 'دفتر التحضير', 'ما سأنجزه في الحصص القادمة')}
      ${item('#/broadcast', 'whatsapp', 'رسالة جماعية للأولياء', 'واتساب لأولياء حلقة كاملة')}
      ${item('#/calendar', 'clock', 'التقويم الدراسي', 'العطل والفصول والمناسبات والاختبارات')}
      ${item('#/timetable', 'layers', 'جدول الحصص', 'الحلقات حسب الأيام والقاعات')}
      ${item('#/halaqat', 'layers', admin ? 'الحلقات' : 'حلقاتي', admin ? 'إضافة الحلقات وتعديلها' : 'الحلقات التي تدرّسها')}
      ${admin ? item('#/teachers', 'users', 'المعلمون', 'إضافة المعلمين وأدوارهم') : ''}
      ${item('#/reports', 'chart', 'التقارير', 'الحضور والغياب، ترتيب الحلقات، التقرير الشهري للولي')}
      ${item('#/archive', 'award', 'الخاتمون والمنقطعون', 'أرشيف الخاتمين وسجل المنقطعين والتواصل معهم')}
      ${item('#/docs', 'download', 'أرشيف الوثائق', 'الوثائق الصادرة برقمها التسلسلي')}
      ${item('#/idcards', 'user', 'بطاقات الطلاب', 'طباعة بطاقات حلقة كاملة')}
      ${admin ? item('#/settings', 'settings', 'الإعدادات', 'المدرسة، العطل، النسخ الاحتياطي، الاستيراد') : ''}
      ${item('#/guide', 'book', 'دليل الاستخدام', 'شرح مختصر لكل شاشة')}
    </div>
    <section class="card">
      <h3 class="card-title">العرض على هذا الجهاز</h3>
      <div class="muted small">المظهر</div>
      <div class="seg-pref" id="themeSeg">${THEMES.map((t) => `<button type="button" data-v="${t.v}" class="${getTheme() === t.v ? 'on' : ''}">${t.n}</button>`).join('')}</div>
      <div class="muted small" style="margin-top:8px">حجم الخط</div>
      <div class="seg-pref" id="fsSeg">${FONT_SIZES.map((t) => `<button type="button" data-v="${t.v}" class="${getFontSize() === t.v ? 'on' : ''}">${t.n}</button>`).join('')}</div>
    </section>
    <p class="muted small center">${isDemo() ? 'وضع التجربة: بيانات وهمية على هذا الجهاز فقط.' : 'البيانات تُزامَن تلقائيًا مع الخادم، وتعمل دون اتصال.'}</p>`;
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
