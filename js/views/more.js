// قائمة «المزيد» وصفحة التقارير (المرحلة الرابعة)
import { isAdmin, currentUser, isDemo } from '../session.js';
import { esc } from '../utils.js';
import { icon, pageHead } from '../ui.js';
import { roleName } from '../constants.js';

export async function moreView(el) {
  const admin = isAdmin();
  const u = currentUser();
  const item = (href, ic, title, sub) =>
    `<a class="list-item" href="${href}"><span class="avatar soft">${icon(ic)}</span><span class="li-main"><b>${title}</b><small>${sub}</small></span>${icon('back', 'flip')}</a>`;
  el.innerHTML = `${pageHead('المزيد')}
    <div class="muted small">المستخدم الحالي: <b>${esc(u?.name || '')}</b> (${roleName(u?.role)})</div>
    <div class="list">
      ${item('#/exams', 'award', 'الاختبارات', 'تسجيل الاختبارات الدورية ونتائجها')}
      ${item('#/halaqat', 'layers', admin ? 'الحلقات' : 'حلقاتي', admin ? 'إضافة الحلقات وتعديلها' : 'الحلقات التي تدرّسها')}
      ${admin ? item('#/teachers', 'users', 'المعلمون', 'إضافة المعلمين وأدوارهم') : ''}
      ${item('#/reports', 'chart', 'التقارير', 'في المرحلة الرابعة')}
      ${admin ? item('#/settings', 'settings', 'الإعدادات', 'المدرسة، العلامة، النسخ الاحتياطي، الاستيراد') : ''}
    </div>
    <p class="muted small center">${isDemo() ? 'وضع التجربة: بيانات وهمية على هذا الجهاز فقط.' : 'البيانات تُزامَن تلقائيًا مع الخادم، وتعمل دون اتصال.'}</p>`;
}

export async function reportsView(el) {
  el.innerHTML = `${pageHead('التقارير', { back: '#/more' })}
    <div class="card">
      <p>التقارير مبرمجة للمرحلة الرابعة، وتشمل:</p>
      <ul>
        <li>تقدّم كل طالب.</li>
        <li>ترتيب الحلقات حسب الحفظ والحضور.</li>
        <li>تقرير الغيابات لفترة يحددها المستخدم.</li>
        <li>تقرير شهري لكل طالب للطباعة أو PDF.</li>
        <li>إحصائيات عامة للمدير.</li>
      </ul>
      <p class="muted small">في الوقت الحالي: بطاقة كل طالب تعرض المحفوظ ونسبة الحضور والسجلات.</p>
    </div>`;
}
