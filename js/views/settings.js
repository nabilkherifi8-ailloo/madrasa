// الإعدادات: المدرسة، العلامة، النسخ الاحتياطي، استيراد الطلاب، البيانات التجريبية
import { db } from '../db.js';
import { isAdmin, visibleHalaqat, setUser, isDemo } from '../session.js';
import { esc, download, todayISO } from '../utils.js';
import { icon, toast, pageHead, options, confirmBox, empty } from '../ui.js';
import { navigate } from '../app.js';
import { seedDemo } from '../seed.js';
import { readRows, mapRows, templateCSV, COLUMNS } from '../importer.js';
import { genderName } from '../constants.js';

export const APP_VERSION = '0.3.0';

export async function settingsView(el) {
  if (!isAdmin()) {
    el.innerHTML = pageHead('الإعدادات', { back: '#/more' }) + empty('الإعدادات للمدير فقط.');
    return;
  }
  const s = await db.getSettings();
  const halaqat = await visibleHalaqat();

  el.innerHTML = `${pageHead('الإعدادات', { back: '#/more' })}
    <form class="card form" id="fs">
      <h3 class="card-title">المدرسة</h3>
      <label class="field"><span>اسم المدرسة</span><input name="schoolName" required value="${esc(s.schoolName)}"></label>
      <label class="field"><span>الحد الأقصى للعلامة</span><input name="maxMark" type="number" min="1" max="1000" step="1" required value="${esc(s.maxMark)}" inputmode="numeric">
        <small class="muted">يُطبَّق على التسميع والاختبارات الجديدة. السجلات القديمة تحتفظ بحدّها الأصلي.</small></label>
      <div class="form-actions"><button class="btn grow" type="submit">${icon('check')} حفظ</button></div>
    </form>

    <section class="card">
      <h3 class="card-title">النسخة الاحتياطية</h3>
      <p class="muted small">${isDemo() ? 'في وضع التجربة تُحفظ البيانات على هذا الجهاز فقط.' : 'البيانات محفوظة على خوادم Firebase وعلى الجهاز. التصدير نسخة إضافية للأمان، فاحفظه في مكان خاص (لا في المستودع).'}</p>
      <div class="btn-row wrap">
        <button class="btn" id="exp" type="button">${icon('download')} تصدير (JSON)</button>
        ${isDemo() ? `<label class="btn secondary file-btn">${icon('upload')} استيراد نسخة<input type="file" id="imp" accept=".json,application/json" hidden></label>` : ''}
      </div>
    </section>

    <section class="card">
      <h3 class="card-title">استيراد طلاب من CSV أو Excel</h3>
      <p class="muted small">السطر الأول عناوين الأعمدة: ${COLUMNS.map((c) => c.label).join('، ')}. عمود الاسم إلزامي.</p>
      <div class="btn-row wrap">
        <button class="btn ghost" id="tpl" type="button">${icon('download')} تنزيل نموذج CSV</button>
        <label class="btn secondary file-btn">${icon('upload')} اختيار ملف<input type="file" id="csv" accept=".csv,.txt,.xlsx,.xls,.ods" hidden></label>
      </div>
      <label class="field"><span>الحلقة الافتراضية (لمن لا حلقة له في الملف)</span>
        <select id="defH">${options(halaqat.map((h) => ({ v: h.id, n: h.name })), '', { empty: '— بدون —' })}</select></label>
      <div id="preview"></div>
    </section>

    ${isDemo() ? `<section class="card">
      <h3 class="card-title">البيانات التجريبية</h3>
      <p class="muted small">${s.demo ? 'البيانات الحالية تجريبية بأسماء وهمية.' : 'البيانات الحالية ليست تجريبية.'}</p>
      <div class="btn-row wrap">
        <button class="btn ghost" id="reseed" type="button">إعادة تحميل البيانات التجريبية</button>
        <button class="btn danger ghost" id="wipe" type="button">${icon('trash')} مسح كل البيانات والبدء من الصفر</button>
      </div>
    </section>` : `<section class="card">
      <h3 class="card-title">المزامنة</h3>
      <p class="muted small">التطبيق يزامن تلقائيًا. استعمل هذا الزر فقط إن لاحظت بيانات ناقصة على هذا الجهاز: يعيد تحميل كل البيانات من الخادم.</p>
      <button class="btn ghost" id="resync" type="button">إعادة المزامنة الكاملة</button>
    </section>`}
    <p class="muted small center">الإصدار ${APP_VERSION} · التخزين: ${db.isCloud ? 'Firebase (مع نسخة على الجهاز للعمل دون اتصال)' : 'محلي على هذا الجهاز — وضع التجربة'}</p>`;

  el.querySelector('#fs').onsubmit = async (e) => {
    e.preventDefault();
    const fd = Object.fromEntries(new FormData(e.target));
    const maxMark = Number(fd.maxMark);
    if (!(maxMark > 0)) return toast('الحد الأقصى غير صالح', 'err');
    await db.saveSettings({ ...s, schoolName: fd.schoolName.trim(), maxMark });
    toast('تم حفظ الإعدادات ✔');
  };

  el.querySelector('#exp').onclick = async () => {
    const dump = await db.exportAll();
    download(`madrasa-backup-${todayISO()}.json`, JSON.stringify(dump), 'application/json');
    toast('تم تصدير النسخة الاحتياطية');
  };
  el.querySelector('#resync')?.addEventListener('click', async () => {
    if (!navigator.onLine) return toast('يحتاج اتصالًا بالإنترنت', 'err');
    if (!(await confirmBox('إعادة تحميل كل البيانات من الخادم؟'))) return;
    await db.clearAll({ silent: true });
    location.reload();
  });
  el.querySelector('#imp')?.addEventListener('change', async (e) => {
    const f = e.target.files[0];
    e.target.value = '';
    if (!f) return;
    try {
      const dump = JSON.parse(await f.text());
      const n = dump?.data?.students?.length ?? 0;
      if (!(await confirmBox(`سيتم استبدال كل البيانات الحالية بمحتوى النسخة (${n} طالب، بتاريخ ${dump.exportedAt?.slice(0, 10) || '؟'}). متابعة؟`))) return;
      await db.importAll(dump);
      toast('تم استيراد النسخة الاحتياطية ✔');
      navigate('#/');
    } catch (err) {
      toast(err.message || 'ملف غير صالح', 'err');
    }
  });

  el.querySelector('#tpl').onclick = () => download('students-template.csv', templateCSV(), 'text/csv;charset=utf-8');

  let parsedRows = null;
  const renderPreview = () => {
    if (!parsedRows) return;
    const { students, errors } = mapRows(parsedRows, halaqat, el.querySelector('#defH').value);
    const hName = Object.fromEntries(halaqat.map((h) => [h.id, h.name]));
    const ok = students.filter((x) => x.halaqaId);
    el.querySelector('#preview').innerHTML = `
      ${errors.length ? `<div class="alert">${errors.map((x) => `<div>${esc(x)}</div>`).join('')}</div>` : ''}
      <p><b>${students.length}</b> طالب في الملف، منهم <b>${ok.length}</b> جاهز للاستيراد.</p>
      <div class="table-wrap"><table><thead><tr><th>الاسم</th><th>الحلقة</th><th>الجنس</th><th>الميلاد</th><th>الولي</th><th>الهاتف</th></tr></thead>
      <tbody>${students.slice(0, 15).map((x) => `<tr><td>${esc(x.fullName)}</td><td>${esc(hName[x.halaqaId] || '⚠️')}</td><td>${genderName(x.gender)}</td><td>${esc(x.birthDate)}</td><td>${esc(x.guardianName)}</td><td dir="ltr">${esc(x.guardianPhone)}</td></tr>`).join('')}</tbody></table></div>
      ${students.length > 15 ? `<p class="muted small">… و${students.length - 15} آخرين</p>` : ''}
      ${ok.length ? `<button class="btn big" id="doImport" type="button">${icon('upload')} استيراد ${ok.length} طالب</button>` : ''}`;
    el.querySelector('#doImport')?.addEventListener('click', async () => {
      await db.saveStudents(ok);
      toast(`تم استيراد ${ok.length} طالب ✔`);
      parsedRows = null;
      el.querySelector('#preview').innerHTML = '';
    });
  };
  el.querySelector('#csv').onchange = async (e) => {
    const f = e.target.files[0];
    e.target.value = '';
    if (!f) return;
    try {
      parsedRows = await readRows(f);
      renderPreview();
    } catch (err) {
      toast(err.message, 'err');
    }
  };
  el.querySelector('#defH').onchange = renderPreview;

  if (!isDemo()) return;
  el.querySelector('#reseed').onclick = async () => {
    if (!(await confirmBox('سيتم حذف كل البيانات الحالية وتحميل بيانات تجريبية جديدة. متابعة؟'))) return;
    await db.clearAll({ silent: true });
    await seedDemo();
    localStorage.removeItem('madrasa.userId');
    toast('تم تحميل البيانات التجريبية');
    navigate('#/');
  };
  el.querySelector('#wipe').onclick = async () => {
    if (!(await confirmBox('سيتم حذف كل البيانات نهائيًا من هذا الجهاز (المعلمين والحلقات والطلاب والسجلات). هل صدّرت نسخة احتياطية؟ متابعة؟'))) return;
    const name = window.prompt('اسم المدير (أول مستخدم):', 'المدير');
    if (name === null) return;
    await db.clearAll({ silent: true });
    const admin = await db.saveTeacher({ name: name.trim() || 'المدير', phone: '', role: 'admin' });
    await db.saveSettings({ schoolName: s.schoolName.replace(/\s*\(تجريبي\)/, ''), maxMark: s.maxMark, demo: false });
    setUser(admin.id);
    toast('تم مسح البيانات. ابدأ بإضافة المعلمين والحلقات.');
    navigate('#/more');
  };
}
