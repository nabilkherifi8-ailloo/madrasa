// الطلاب: قائمة مع بحث وتصفية، ونموذج إضافة/تعديل سريع
import { db } from '../db.js';
import { isAdmin, visibleHalaqat, visibleStudents, canSeeStudent, perms } from '../session.js';
import { esc, todayISO, normalizeAr, ageFrom } from '../utils.js';
import { GENDERS, STATUSES, statusName, LEAVE_REASONS } from '../constants.js';
import { icon, toast, pageHead, empty, options, confirmBox, buzz } from '../ui.js';
import { ringAvatar, hDot } from '../look.js';
import { bindLongPress } from './quick-menu.js';
import { navigate } from '../app.js';
import { capOf } from './org.js';
import { memorizedFor, amountText } from '../quran.js';

const FKEY = 'madrasa.studentFilter';

/** الحرف الأول للفهرس (توحيد الهمزات) */
const letterOf = (name) => {
  const c = String(name || '').trim().replace(/^ال(?=\S{3})/, '').charAt(0);
  return ({ 'أ': 'ا', 'إ': 'ا', 'آ': 'ا', 'ٱ': 'ا', 'ة': 'ه', 'ى': 'ي' })[c] || c || '؟';
};

export async function studentsView(el, { query = {} } = {}) {
  const [halaqat, students, recs] = await Promise.all([visibleHalaqat(), visibleStudents(), db.listRecitations()]);
  const hById = Object.fromEntries(halaqat.map((h) => [h.id, h]));
  const recBy = new Map();
  recs.forEach((r) => { if (!recBy.has(r.studentId)) recBy.set(r.studentId, []); recBy.get(r.studentId).push(r); });
  const mem = new Map(students.map((s) => [s.id, memorizedFor(s, recBy.get(s.id) || []).size]));

  const saved = JSON.parse(sessionStorage.getItem(FKEY) || '{}');
  const f = { q: saved.q || '', h: query.h ?? saved.h ?? '', st: saved.st ?? 'active' };
  const chip = (attr, v, label, on, extra = '') => `<button type="button" class="fchip ${on ? 'on' : ''}" data-${attr}="${esc(v)}" ${extra}>${label}</button>`;

  el.innerHTML = `${pageHead('الطلاب', { actions: `<a class="btn small" href="#/students/new${f.h ? `?h=${f.h}` : ''}" id="addBtn">${icon('plus')} إضافة</a>` })}
    <div class="card filters stu-filters">
      <label class="search">${icon('search')}<input id="q" type="search" placeholder="بحث بالاسم أو اسم الولي أو الهاتف…" value="${esc(f.q)}" autocomplete="off"></label>
      ${halaqat.length > 1 ? `<div class="fchips" id="hChips" role="group" aria-label="الحلقة">${chip('h', '', 'كل الحلقات', !f.h)}${halaqat.map((h) => chip('h', h.id, `${hDot(h)} ${esc(h.name)}`, f.h === h.id)).join('')}</div>` : ''}
      <div class="fchips" id="stChips" role="group" aria-label="الحالة">${STATUSES.map((x) => chip('st', x.v, esc(x.n), f.st === x.v)).join('')}${chip('st', '', 'الكل', !f.st)}</div>
    </div>
    <div class="muted small" id="count"></div>
    <div class="stu-wrap"><div class="list" id="list"></div><nav class="az" id="az" aria-label="الفهرس الأبجدي"></nav></div>`;

  const item = (s) => {
    const age = ageFrom(s.birthDate);
    const h = hById[s.halaqaId];
    const n = mem.get(s.id) || 0;
    return `<a class="list-item" href="#/students/${s.id}" data-sid="${s.id}">
      ${ringAvatar(s.fullName, (n / 480) * 100, { cls: s.gender === 'f' ? 'f' : '' })}
      <span class="li-main"><b>${esc(s.fullName)}</b>
        <small>${h ? `${hDot(h)} ${esc(h.name)}` : 'بدون حلقة'}${age != null ? ` · ${age} سنة` : ''}${s.status !== 'active' ? ` · <span class="warn-text">${statusName(s.status)}</span>` : ''}</small></span>
      <span class="li-side">${n ? amountText(n) : ''}</span>
    </a>`;
  };

  const draw = () => {
    sessionStorage.setItem(FKEY, JSON.stringify(f));
    const q = normalizeAr(f.q);
    const digits = f.q.replace(/\D/g, '');
    const match = (s) =>
      !q ||
      normalizeAr(`${s.fullName} ${s.guardianName}`).includes(q) ||
      (digits.length >= 3 && (s.guardianPhone || '').replace(/\D/g, '').includes(digits));
    const list = students.filter((s) => (!f.h || s.halaqaId === f.h) && (!f.st || s.status === f.st) && match(s));
    el.querySelector('#count').textContent = `${list.length} طالب`;
    const box = el.querySelector('#list');
    const az = el.querySelector('#az');
    // الفهرس الأبجدي: عند قائمة طويلة دون بحث
    const grouped = !f.q && list.length > 25;
    if (!list.length) {
      box.innerHTML = empty(students.length ? 'لا يوجد طلاب مطابقون للبحث.' : 'لا يوجد طلاب بعد.', students.length ? '' : '<a class="btn" href="#/students/new">إضافة أول طالب</a>', students.length ? 'search' : 'users');
      az.innerHTML = '';
    } else if (grouped) {
      const groups = new Map();
      list.forEach((s) => { const L = letterOf(s.fullName); if (!groups.has(L)) groups.set(L, []); groups.get(L).push(s); });
      const letters = [...groups.keys()].sort((a, b) => a.localeCompare(b, 'ar'));
      box.innerHTML = letters.map((L) => `<h4 class="az-head" id="az-${L}">${L}</h4>${groups.get(L).map(item).join('')}`).join('');
      az.innerHTML = letters.map((L) => `<button type="button" data-l="${L}">${L}</button>`).join('');
    } else {
      box.innerHTML = list.slice(0, 400).map(item).join('');
      az.innerHTML = '';
    }
    el.querySelector('#addBtn').href = `#/students/new${f.h ? `?h=${f.h}` : ''}`;
    const cur = location.hash.match(/^#\/students\/([\w-]+)$/)?.[1];
    if (cur) box.querySelector(`[data-sid="${cur}"]`)?.classList.add('selected');
  };
  const chips = (id, key) => el.querySelector(id)?.addEventListener('click', (e) => {
    const b = e.target.closest('.fchip'); if (!b) return;
    f[key] = b.dataset[key];
    el.querySelectorAll(`${id} .fchip`).forEach((x) => x.classList.toggle('on', x === b));
    draw();
  });
  chips('#hChips', 'h');
  chips('#stChips', 'st');
  el.querySelector('#q').oninput = (e) => { f.q = e.target.value; draw(); };
  el.querySelector('#az').addEventListener('click', (e) => {
    const b = e.target.closest('[data-l]'); if (!b) return;
    const head = el.querySelector(`#az-${CSS.escape(b.dataset.l)}`);
    if (!head) return;
    const top = head.getBoundingClientRect().top + scrollY - 70;
    const pane = head.closest('.split-list');
    if (pane) head.scrollIntoView({ block: 'start' }); else window.scrollTo({ top });
    buzz(6);
  });
  bindLongPress(el.querySelector('#list'));
  draw();
  if (query.focus) el.querySelector('#q').focus();
}

const GOALS = [1, 2, 4, 6, 8, 12, 16, 24, 32].map((n) => ({ v: n, n: amountText(n) }));

export async function studentFormView(el, { params, query }) {
  const id = params[0];
  const halaqat = await visibleHalaqat();
  let s = id ? await db.getStudent(id) : null;
  if (id && !(await canSeeStudent(s))) {
    el.innerHTML = pageHead('طالب', { back: '#/students' }) + empty('الطالب غير موجود أو ليس لديك صلاحية عليه.');
    return;
  }
  if (!id && !halaqat.length) {
    el.innerHTML = pageHead('إضافة طالب', { back: '#/students' }) + empty('يجب إنشاء حلقة أولًا.', isAdmin() ? '<a class="btn" href="#/halaqat/new">إنشاء حلقة</a>' : '');
    return;
  }
  const last = JSON.parse(sessionStorage.getItem('madrasa.lastStudentForm') || '{}');
  const defH = query.h || last.halaqaId || halaqat[0]?.id;
  const defHalaqa = halaqat.find((h) => h.id === defH);
  s = s || {
    fullName: '', birthDate: '', gender: last.gender || defHalaqa?.gender || 'm', guardianName: '', guardianPhone: '',
    halaqaId: defH, enrollDate: last.enrollDate || todayISO(), status: 'active', notes: '',
  };
  const canChangeHalaqa = !id || perms.changeStudentHalaqa();
  let hList = halaqat;
  if (id && !hList.find((h) => h.id === s.halaqaId)) {
    const cur = await db.getHalaqa(s.halaqaId);
    if (cur) hList = [cur, ...hList];
  }

  el.innerHTML = `${pageHead(id ? 'تعديل بيانات الطالب' : 'إضافة طالب', { back: id ? `#/students/${id}` : '#/students' })}
    <form data-guard class="card form" id="f" autocomplete="off">
      <label class="field"><span>الاسم الكامل *</span><input name="fullName" required value="${esc(s.fullName)}" autofocus></label>
      <div class="field-row">
        <label class="field grow"><span>الحلقة *</span>
          <select name="halaqaId" required ${canChangeHalaqa ? '' : 'disabled'}>${options(hList.map((h) => ({ v: h.id, n: h.name })), s.halaqaId)}</select>
          ${canChangeHalaqa ? '<small class="muted" id="capInfo"></small>' : '<small class="muted">تغيير الحلقة للمدير فقط</small>'}
        </label>
        <label class="field"><span>الجنس</span><select name="gender">${options(GENDERS, s.gender)}</select></label>
      </div>
      <div class="field-row">
        <label class="field grow"><span>تاريخ الميلاد</span><input type="date" name="birthDate" value="${esc(s.birthDate)}"></label>
        <label class="field grow"><span>تاريخ التسجيل</span><input type="date" name="enrollDate" value="${esc(s.enrollDate)}"></label>
      </div>
      <label class="field"><span>اسم الولي</span><input name="guardianName" value="${esc(s.guardianName)}"></label>
      <label class="field"><span>هاتف الولي</span><input name="guardianPhone" type="tel" inputmode="tel" dir="ltr" placeholder="0550 12 34 56" value="${esc(s.guardianPhone)}"></label>
      <div class="field-row">
        <label class="field grow"><span>خطة الحفظ الأسبوعية</span><select name="weeklyGoal">${options(GOALS, s.weeklyGoal || '', { empty: 'بدون خطة' })}</select></label>
        <label class="field grow"><span>هدف الحفظ الشهري</span><select name="monthlyGoal">${options(GOALS, s.monthlyGoal || '', { empty: 'بدون هدف' })}</select></label>
      </div>
      <label class="field"><span>الحالة</span><select name="status" id="stSel">${options(STATUSES, s.status)}</select></label>
      <div class="sub-fields" id="leaveBox" ${s.status === 'inactive' ? '' : 'hidden'}>
        <div class="field-row">
          <label class="field grow"><span>تاريخ الانقطاع</span><input type="date" name="leftAt" value="${esc(s.leftAt || todayISO())}"></label>
          <label class="field grow"><span>السبب</span><select name="leaveReason">${options(LEAVE_REASONS, s.leaveReason || 'unknown')}</select></label>
        </div>
        <label class="field"><span>تفصيل (اختياري)</span><input name="leaveNote" maxlength="120" value="${esc(s.leaveNote || '')}"></label>
      </div>
      <div class="sub-fields" id="gradBox" ${s.status === 'graduated' ? '' : 'hidden'}>
        <label class="field"><span>تاريخ الختم</span><input type="date" name="graduatedAt" value="${esc(s.graduatedAt || todayISO())}"></label>
      </div>
      <label class="field"><span>ملاحظات</span><textarea name="notes" rows="2">${esc(s.notes)}</textarea></label>
      <div class="form-actions">
        ${id ? '' : `<button class="btn secondary grow" type="submit" data-again="1">${icon('plus')} حفظ وإضافة آخر</button>`}
        <button class="btn grow" type="submit">${icon('check')} حفظ</button>
      </div>
      ${id && perms.deleteStudent() ? `<button class="btn danger ghost" type="button" id="del">${icon('trash')} حذف الطالب</button>` : ''}
    </form>`;

  const form = el.querySelector('#f');
  // الطاقة الاستيعابية: عدد الطلاب النشطين مقابل سعة الحلقة (أو قاعتها)
  const [allSt, rooms] = await Promise.all([db.listStudents(), db.listKind('school', 'room')]);
  const roomById = Object.fromEntries(rooms.map((r) => [r.id, r]));
  const capState = (hid) => {
    const h = hList.find((x) => x.id === hid);
    const cap = h ? capOf(h, roomById) : 0;
    const n = allSt.filter((x) => x.halaqaId === hid && x.status === 'active' && x.id !== s.id).length;
    return { cap, n, full: cap > 0 && n >= cap };
  };
  const showCap = () => {
    const box = form.querySelector('#capInfo');
    if (!box) return;
    const c = capState(form.halaqaId.value);
    box.textContent = c.cap ? `في الحلقة ${c.n} طالب من ${c.cap}${c.full ? ' — ممتلئة' : ''}` : '';
    box.className = c.full ? 'bad-text small' : 'muted';
  };
  form.halaqaId.addEventListener('change', showCap);
  showCap();
  form.querySelector('#stSel').onchange = (e) => {
    form.querySelector('#leaveBox').hidden = e.target.value !== 'inactive';
    form.querySelector('#gradBox').hidden = e.target.value !== 'graduated';
  };
  let again = false;
  form.querySelectorAll('[type=submit]').forEach((b) => b.addEventListener('click', () => (again = !!b.dataset.again)));
  form.onsubmit = async (e) => {
    e.preventDefault();
    const fd = Object.fromEntries(new FormData(form));
    const data = { ...s, ...fd, fullName: fd.fullName.trim().replace(/\s+/g, ' '), monthlyGoal: Number(fd.monthlyGoal) || 0, weeklyGoal: Number(fd.weeklyGoal) || 0 };
    if (data.status !== 'inactive') { delete data.leftAt; delete data.leaveReason; delete data.leaveNote; }
    if (data.status !== 'graduated') delete data.graduatedAt;
    if (!canChangeHalaqa) data.halaqaId = s.halaqaId;
    if (!data.fullName) return toast('اكتب الاسم', 'err');
    if (!data.halaqaId) return toast('اختر الحلقة', 'err');
    if ((!id || data.halaqaId !== s.halaqaId) && data.status === 'active' && capState(data.halaqaId).full) {
      if (!(await confirmBox('الحلقة بلغت سعتها القصوى. هل تريد إضافة الطالب رغم ذلك؟ (يمكن وضعه في قائمة الانتظار من شؤون المدرسة)'))) return;
    }
    const all = await db.listStudents({ halaqaId: data.halaqaId });
    if (all.some((x) => x.id !== data.id && normalizeAr(x.fullName) === normalizeAr(data.fullName))) {
      if (!(await confirmBox('يوجد طالب بالاسم نفسه في هذه الحلقة. هل تريد المتابعة؟'))) return;
    }
    let saved;
    if (id && data.halaqaId !== s.halaqaId) {
      if (!(await confirmBox('نقل الطالب إلى حلقة أخرى؟ ستنتقل معه سجلات التسميع والاختبارات.'))) return;
      saved = await db.moveStudent(data, data.halaqaId);
    } else saved = await db.saveStudent(data);
    if (!id) sessionStorage.setItem('madrasa.lastStudentForm', JSON.stringify({ halaqaId: data.halaqaId, gender: data.gender, enrollDate: data.enrollDate }));
    if (again) {
      toast(`أُضيف ${saved.fullName} ✔ — أدخل الطالب التالي`);
      navigate(`#/students/new?h=${data.halaqaId}&t=${Date.now()}`);
    } else {
      toast('تم الحفظ ✔');
      navigate(`#/students/${saved.id}`, { replace: !!id });
    }
  };
  el.querySelector('#del')?.addEventListener('click', async () => {
    if (!(await confirmBox(`حذف ${s.fullName} نهائيًا؟ (يُفضّل تغيير الحالة إلى «منقطع» بدل الحذف للحفاظ على السجل)`))) return;
    await db.deleteStudent(id);
    toast(`حُذف ${s.fullName}`, 'ok', { undo: async () => { await db.restore('students', s); navigate(`#/students/${s.id}`); } });
    navigate('#/students');
  });
}
