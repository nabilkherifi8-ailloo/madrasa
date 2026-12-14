// الإعدادات: المدرسة، العلامة، النسخ الاحتياطي، استيراد الطلاب، البيانات التجريبية
import { db } from '../db.js';
import { isAdmin, visibleHalaqat, setUser, isDemo } from '../session.js';
import { esc, download, todayISO, fmtShort } from '../utils.js';
import { icon, toast, pageHead, options, confirmBox, promptBox, empty } from '../ui.js';
import { navigate } from '../app.js';
import { seedDemo } from '../seed.js';
import { readRows, mapRows, templateCSV, COLUMNS } from '../importer.js';
import { genderName } from '../constants.js';
import { PALETTES, paletteOf, logoImg, resizeLogo } from '../brand.js';

export const APP_VERSION = '0.7.0';
export const BACKUP_KEY = 'madrasa.lastBackup';
export const lastBackup = () => localStorage.getItem(BACKUP_KEY) || '';

export async function settingsView(el) {
  if (!isAdmin()) {
    el.innerHTML = pageHead('الإعدادات', { back: '#/more' }) + empty('الإعدادات للمدير فقط.');
    return;
  }
  const s = await db.getSettings();
  const halaqat = await visibleHalaqat();

  el.innerHTML = `${pageHead('الإعدادات', { back: '#/more' })}
    <form data-guard class="card form" id="fs">
      <h3 class="card-title">المدرسة</h3>
      <label class="field"><span>اسم المدرسة</span><input name="schoolName" required value="${esc(s.schoolName)}"></label>
      <label class="field"><span>الحد الأقصى للعلامة</span><input name="maxMark" type="number" min="1" max="1000" step="1" required value="${esc(s.maxMark)}" inputmode="numeric">
        <small class="muted">يُطبَّق على التسميع والاختبارات الجديدة. السجلات القديمة تحتفظ بحدّها الأصلي.</small></label>
      <div class="field-row">
        <label class="field grow"><span>دورة المراجعة (يوم)</span><input name="reviewCycleDays" type="number" min="7" max="365" value="${esc(s.reviewCycleDays || 30)}" inputmode="numeric"></label>
        <label class="field grow"><span>الاختبار كل (حزب)</span><input name="examEvery" type="number" min="1" max="60" value="${esc(s.examEvery || 5)}" inputmode="numeric"></label>
      </div>
      <small class="muted">دورة المراجعة: الحزب الذي لم يُراجَع خلالها يظهر «متأخرًا». الاختبار: يصبح الطالب مؤهَّلًا بعد حفظ هذا العدد من الأحزاب غير المختبَرة.</small>
      <label class="field"><span>اسم المدير (للوثائق الرسمية)</span><input name="directorName" maxlength="80" value="${esc(s.directorName || '')}"></label>
      <label class="field"><span>العنوان (للوثائق الرسمية)</span><input name="address" maxlength="120" value="${esc(s.address || '')}"></label>
      <label class="field"><span>الجهة المشرفة</span><input name="supervisor" maxlength="120" value="${esc(s.supervisor || '')}" placeholder="مثال: مديرية الشؤون الدينية"></label>
      <div class="form-actions"><button class="btn grow" type="submit">${icon('check')} حفظ</button></div>
    </form>

    <section class="card" id="idCard">
      <h3 class="card-title">${icon('star')} هوية المدرسة</h3>
      <div class="muted small">اللون الرئيسي للتطبيق (يظهر عند كل المستخدمين)</div>
      <div class="swatches" id="swatches">${PALETTES.map((p) => `<button type="button" class="swatch ${paletteOf(s.brandColor).v === p.v ? 'on' : ''}" data-v="${p.v}" style="--c:${p.light[0]};--c2:${p.light[1]}" aria-label="${p.n}"><i></i><span>${p.n}</span></button>`).join('')}</div>
      <div class="logo-row">
        <span class="logo-prev">${logoImg(s, 64)}</span>
        <div class="grow"><b>شعار المدرسة</b><div class="muted small">يظهر في الشريط العلوي، وشاشة الدخول، والوثائق والتقارير المطبوعة. صورة مربعة يُفضَّل أن تكون خلفيتها شفافة.</div>
          <div class="btn-row"><label class="btn small secondary">${icon('upload')} رفع شعار<input type="file" accept="image/*" id="logoIn" hidden></label>
          ${s.logo ? `<button type="button" class="btn small ghost" id="logoDel">إعادة الشعار الافتراضي</button>` : ''}</div></div>
      </div>
    </section>

    <section class="card">
      <h3 class="card-title">العطل وأيام التوقف</h3>
      <p class="muted small">أيام العطل لا تظهر فيها تنبيهات «حصة دون حضور»، وتظهر علامة العطلة في الرئيسية وشاشة الحضور.</p>
      <div class="list" id="holList">${(s.holidays || []).length ? [...s.holidays].sort((a, b) => b.from.localeCompare(a.from)).map((h) => `<div class="list-item static">
        <span class="li-main"><b>${esc(h.name)}</b><small>${esc(fmtShort(h.from))}${h.to && h.to !== h.from ? ` ← ${esc(fmtShort(h.to))}` : ''}</small></span>
        <button class="icon-btn" type="button" data-del-hol="${esc(h.id)}" aria-label="حذف">${icon('trash')}</button></div>`).join('') : '<p class="muted small">لا توجد عطل مسجّلة.</p>'}</div>
      <form class="form" id="holForm">
        <label class="field"><span>اسم العطلة</span><input name="name" required maxlength="60" placeholder="مثال: عطلة الربيع"></label>
        <div class="field-row">
          <label class="field grow"><span>من</span><input type="date" name="from" required></label>
          <label class="field grow"><span>إلى</span><input type="date" name="to"></label>
        </div>
        <button class="btn secondary" type="submit">${icon('plus')} إضافة عطلة</button>
      </form>
    </section>

    <section class="card">
      <h3 class="card-title">النسخة الاحتياطية</h3>
      <p class="muted small">آخر نسخة من هذا الجهاز: <b>${lastBackup() ? esc(fmtShort(lastBackup())) : 'لم تُصدَّر بعد'}</b>. يُستحسن التصدير مرة كل أسبوع.</p>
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

  el.querySelector('#swatches').onclick = async (e) => {
    const b = e.target.closest('.swatch'); if (!b) return;
    await db.saveSettings({ ...(await db.getSettings()), brandColor: b.dataset.v });
    el.querySelectorAll('.swatch').forEach((x) => x.classList.toggle('on', x === b));
    toast('تم تغيير لون المدرسة ✔');
  };
  el.querySelector('#logoIn').onchange = async (e) => {
    const f = e.target.files?.[0]; if (!f) return;
    try {
      const logo = await resizeLogo(f);
      await db.saveSettings({ ...(await db.getSettings()), logo });
      toast('تم حفظ الشعار ✔');
      navigate('#/settings', { replace: true });
    } catch (err) { toast(err.message, 'err'); }
  };
  el.querySelector('#logoDel')?.addEventListener('click', async () => {
    const cur = await db.getSettings();
    delete cur.logo;
    await db.saveSettings({ ...cur, logo: '' });
    toast('أُعيد الشعار الافتراضي');
    navigate('#/settings', { replace: true });
  });
  el.querySelector('#fs').onsubmit = async (e) => {
    e.preventDefault();
    const fd = Object.fromEntries(new FormData(e.target));
    const maxMark = Number(fd.maxMark);
    if (!(maxMark > 0)) return toast('الحد الأقصى غير صالح', 'err');
    const num = (v, d, lo, hi) => { const n = Math.round(Number(v)); return n >= lo && n <= hi ? n : d; };
    await db.saveSettings({
      ...(await db.getSettings()), schoolName: fd.schoolName.trim(), maxMark,
      reviewCycleDays: num(fd.reviewCycleDays, 30, 7, 365), examEvery: num(fd.examEvery, 5, 1, 60),
      directorName: fd.directorName.trim(), address: fd.address.trim(), supervisor: fd.supervisor.trim(),
    });
    toast('تم حفظ الإعدادات ✔');
  };

  el.querySelector('#exp').onclick = async () => {
    const dump = await db.exportAll();
    download(`madrasa-backup-${todayISO()}.json`, JSON.stringify(dump), 'application/json');
    localStorage.setItem(BACKUP_KEY, todayISO());
    toast('تم تصدير النسخة الاحتياطية');
  };
  el.querySelector('#holForm').onsubmit = async (e) => {
    e.preventDefault();
    const fd = Object.fromEntries(new FormData(e.target));
    const to = fd.to && fd.to >= fd.from ? fd.to : fd.from;
    const holidays = [...(s.holidays || []), { id: Date.now().toString(36), name: fd.name.trim(), from: fd.from, to }];
    await db.saveSettings({ ...(await db.getSettings()), holidays });
    toast('أُضيفت العطلة ✔');
    settingsView(el);
  };
  el.querySelectorAll('[data-del-hol]').forEach((b) => (b.onclick = async () => {
    if (!(await confirmBox('حذف هذه العطلة؟'))) return;
    await db.saveSettings({ ...(await db.getSettings()), holidays: (s.holidays || []).filter((h) => h.id !== b.dataset.delHol) });
    settingsView(el);
  }));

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
    const name = await promptBox('اسم المدير (أول مستخدم):', { value: 'المدير' });
    if (name === null) return;
    await db.clearAll({ silent: true });
    const admin = await db.saveTeacher({ name: name.trim() || 'المدير', phone: '', role: 'admin' });
    await db.saveSettings({ schoolName: s.schoolName.replace(/\s*\(تجريبي\)/, ''), maxMark: s.maxMark, demo: false });
    setUser(admin.id);
    toast('تم مسح البيانات. ابدأ بإضافة المعلمين والحلقات.');
    navigate('#/more');
  };
}
