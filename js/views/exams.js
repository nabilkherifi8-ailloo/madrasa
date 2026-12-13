// الاختبارات الدورية
import { db } from '../db.js';
import { currentUser, visibleHalaqat, visibleStudents, canSeeStudent } from '../session.js';
import { esc, todayISO, fmtShort, normalizeAr } from '../utils.js';
import { RESULTS, resultName } from '../constants.js';
import { icon, toast, pageHead, empty, options, confirmBox } from '../ui.js';
import { navigate } from '../app.js';
import { HIZBS, THUMUNS, memorizedFor, hizbCounts } from '../quran.js';
import { hizbList } from './messages.js';

export async function examsView(el, { query }) {
  const [halaqat, students, exams, teachers] = await Promise.all([visibleHalaqat(), visibleStudents(), db.listExams(), db.listTeachers()]);
  const sMap = Object.fromEntries(students.map((s) => [s.id, s]));
  const tName = Object.fromEntries(teachers.map((t) => [t.id, t.name]));
  const visible = exams.filter((e) => sMap[e.studentId]);
  let fh = query.h || '', q = '';

  el.innerHTML = `${pageHead('الاختبارات', { back: '#/more', actions: `<a class="btn small" href="#/exams/new">${icon('plus')} اختبار</a>` })}
    <div class="card filters">
      <label class="search">${icon('search')}<input id="q" type="search" placeholder="بحث باسم الطالب…"></label>
      <select id="h">${options(halaqat.map((h) => ({ v: h.id, n: h.name })), fh, { empty: 'كل الحلقات' })}</select>
    </div>
    <div class="muted small" id="count"></div>
    <div class="list" id="list"></div>`;

  const draw = () => {
    const nq = normalizeAr(q);
    const list = visible.filter((e) => (!fh || sMap[e.studentId].halaqaId === fh) && (!nq || normalizeAr(sMap[e.studentId].fullName).includes(nq)));
    el.querySelector('#count').textContent = `${list.length} اختبار`;
    el.querySelector('#list').innerHTML = list.length
      ? list
          .slice(0, 300)
          .map(
            (e) => `<a class="list-item" href="#/exams/${e.id}">
            <span class="li-main"><b>${esc(sMap[e.studentId].fullName)}</b>
              <small>الأحزاب: ${hizbList(e.hizbs)} · ${fmtShort(e.date)} · ${esc(tName[e.examinerId] || '')}</small></span>
            <span class="grade ${e.result === 'pass' ? 'g-excellent' : 'g-retake'}">${resultName(e.result)}<br>${e.mark}/${e.maxMark}</span>
          </a>`
          )
          .join('')
      : empty('لا توجد اختبارات.');
  };
  el.querySelector('#q').oninput = (e) => { q = e.target.value; draw(); };
  el.querySelector('#h').onchange = (e) => { fh = e.target.value; draw(); };
  draw();
}

export async function examFormView(el, { params, query }) {
  const id = params[0];
  const [halaqat, students, teachers, settings] = await Promise.all([visibleHalaqat(), visibleStudents(), db.listTeachers(), db.getSettings()]);
  let exam = id ? await db.getExam(id) : null;
  if (id && (!exam || !(await canSeeStudent(await db.getStudent(exam.studentId))))) {
    el.innerHTML = pageHead('اختبار', { back: '#/exams' }) + empty('الاختبار غير موجود أو ليس لديك صلاحية عليه.');
    return;
  }
  const maxMark = Number(settings.maxMark) || 20;
  exam = exam || { studentId: query.s || '', date: todayISO(), hizbs: [], mark: '', maxMark, result: 'pass', examinerId: currentUser()?.id, note: '' };
  const selected = new Set(exam.hizbs);
  const active = students.filter((s) => s.status === 'active' || s.id === exam.studentId);
  const groups = halaqat
    .map((h) => {
      const list = active.filter((s) => s.halaqaId === h.id);
      return list.length ? `<optgroup label="${esc(h.name)}">${list.map((s) => `<option value="${s.id}" ${s.id === exam.studentId ? 'selected' : ''}>${esc(s.fullName)}</option>`).join('')}</optgroup>` : '';
    })
    .join('');

  el.innerHTML = `${pageHead(id ? 'تعديل اختبار' : 'اختبار جديد', { back: query.s ? `#/students/${query.s}?tab=exam` : '#/exams' })}
    <form class="card form" id="f">
      <label class="field"><span>الطالب *</span><select name="studentId" required id="stu"><option value="">— اختر الطالب —</option>${groups}</select></label>
      <label class="field"><span>التاريخ</span><input type="date" name="date" value="${esc(exam.date)}" max="${todayISO()}"></label>
      <fieldset class="field"><legend>الأحزاب المختبَر فيها * <small class="muted" id="selCount"></small></legend>
        <div class="field-row range-pick">
          <span>من</span><select id="rA">${Array.from({ length: HIZBS }, (_, i) => `<option>${i + 1}</option>`).join('')}</select>
          <span>إلى</span><select id="rB">${Array.from({ length: HIZBS }, (_, i) => `<option>${i + 1}</option>`).join('')}</select>
          <button type="button" class="btn small secondary" id="rSet">تحديد</button>
          <button type="button" class="btn small ghost" id="rClear">مسح</button>
        </div>
        <div class="hizb-map pick" id="hmap"></div>
        <div class="legend"><span><i class="hz sel"></i>مختار</span><span><i class="hz memo"></i>محفوظ كاملًا عند الطالب</span></div>
      </fieldset>
      <div class="field-row">
        <label class="field grow"><span>العلامة * (من ${maxMark})</span><input name="mark" type="number" inputmode="decimal" step="0.5" min="0" max="${maxMark}" required value="${esc(exam.mark)}"></label>
        <label class="field grow"><span>النتيجة</span><select name="result">${options(RESULTS, exam.result)}</select></label>
      </div>
      <label class="field"><span>الممتحِن</span><select name="examinerId">${options(teachers.map((t) => ({ v: t.id, n: t.name })), exam.examinerId)}</select></label>
      <label class="field"><span>ملاحظة</span><input name="note" value="${esc(exam.note)}"></label>
      <div class="form-actions"><button class="btn grow big" type="submit">${icon('check')} حفظ الاختبار</button></div>
      ${id ? `<button class="btn danger ghost" type="button" id="del">${icon('trash')} حذف الاختبار</button>` : ''}
    </form>`;

  let memo = new Array(HIZBS).fill(0);
  const drawMap = () => {
    el.querySelector('#hmap').innerHTML = Array.from({ length: HIZBS }, (_, i) => {
      const h = i + 1;
      return `<button type="button" class="hz ${selected.has(h) ? 'sel' : ''} ${memo[i] === THUMUNS ? 'memo' : ''}" data-h="${h}">${h}</button>`;
    }).join('');
    el.querySelector('#selCount').textContent = selected.size ? `(${selected.size}: ${hizbList([...selected])})` : '';
  };
  const loadMemo = async (sid) => {
    memo = sid ? hizbCounts(memorizedFor(await db.getStudent(sid), await db.listRecitations({ studentId: sid }))) : new Array(HIZBS).fill(0);
    drawMap();
  };
  await loadMemo(exam.studentId);
  el.querySelector('#stu').onchange = (e) => loadMemo(e.target.value);
  el.querySelector('#hmap').onclick = (e) => {
    const b = e.target.closest('.hz'); if (!b) return;
    const h = Number(b.dataset.h);
    selected.has(h) ? selected.delete(h) : selected.add(h);
    drawMap();
  };
  el.querySelector('#rSet').onclick = () => {
    let a = +el.querySelector('#rA').value, b = +el.querySelector('#rB').value;
    if (a > b) [a, b] = [b, a];
    for (let h = a; h <= b; h++) selected.add(h);
    drawMap();
  };
  el.querySelector('#rClear').onclick = () => { selected.clear(); drawMap(); };

  const form = el.querySelector('#f');
  form.onsubmit = async (e) => {
    e.preventDefault();
    const fd = Object.fromEntries(new FormData(form));
    if (!fd.studentId) return toast('اختر الطالب', 'err');
    if (!selected.size) return toast('اختر الأحزاب المختبَر فيها', 'err');
    const mark = Number(fd.mark);
    if (isNaN(mark) || mark < 0 || mark > maxMark) return toast(`العلامة بين 0 و${maxMark}`, 'err');
    const stu = students.find((s) => s.id === fd.studentId);
    const saved = await db.saveExam({ ...exam, ...fd, mark, maxMark: exam.maxMark || maxMark, hizbs: [...selected].sort((a, b) => a - b), halaqaId: stu?.halaqaId || exam.halaqaId });
    toast('تم حفظ الاختبار ✔');
    navigate(`#/students/${saved.studentId}?tab=exam`);
  };
  el.querySelector('#del')?.addEventListener('click', async () => {
    if (!(await confirmBox('حذف هذا الاختبار؟'))) return;
    await db.deleteExam(id);
    toast('تم الحذف');
    navigate('#/exams');
  });
}
