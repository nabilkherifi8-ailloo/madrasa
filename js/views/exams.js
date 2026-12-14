// الاختبارات الدورية
import { db } from '../db.js';
import { currentUser, visibleHalaqat, visibleStudents, canSeeStudent, isAdmin } from '../session.js';
import { esc, todayISO, fmtShort, normalizeAr } from '../utils.js';
import { RESULTS, resultName } from '../constants.js';
import { icon, toast, pageHead, empty, options, confirmBox } from '../ui.js';
import { navigate } from '../app.js';
import { HIZBS, THUMUNS, memorizedFor, hizbCounts } from '../quran.js';
import { hizbList } from './messages.js';

export async function examsView(el, { query }) {
  const [halaqat, students, exams, teachers, sessions, settings] = await Promise.all([visibleHalaqat(), visibleStudents(), db.listExams(), db.listTeachers(), db.listKind('school', 'examSession'), db.getSettings()]);
  const sMap = Object.fromEntries(students.map((s) => [s.id, s]));
  const tName = Object.fromEntries(teachers.map((t) => [t.id, t.name]));
  const visible = exams.filter((e) => sMap[e.studentId]);
  let fh = query.h || '', q = '';
  const every = Number(settings.examEvery) || 5;
  const today = todayISO();
  const upcoming = sessions.filter((x) => x.date >= today).sort((a, b) => a.date.localeCompare(b.date));
  const sessionsHtml = `<section class="card">
    <h3 class="card-title">${icon('clock')} مواعيد الاختبارات</h3>
    ${upcoming.length ? `<div class="list">${upcoming.map((x) => `<div class="list-item static"><span class="li-main"><b>${esc(x.title || 'اختبار')}</b><small>${esc(fmtShort(x.date))}${x.note ? ' · ' + esc(x.note) : ''}</small></span>
      ${isAdmin() ? `<button class="icon-btn" type="button" data-del-sess="${x.id}" aria-label="حذف">${icon('trash')}</button>` : ''}</div>`).join('')}</div>` : '<p class="muted small">لا مواعيد قادمة.</p>'}
    ${isAdmin() ? `<form class="field-row" id="sessForm"><input name="title" required maxlength="60" placeholder="العنوان: اختبار الفصل الأول"><input type="date" name="date" required min="${today}"><button class="btn small" type="submit">${icon('plus')}</button></form>` : ''}
  </section>`;

  el.innerHTML = `${pageHead('الاختبارات', { back: '#/more', actions: `<a class="btn small" href="#/exams/new">${icon('plus')} اختبار</a>` })}
    <div class="card filters">
      <label class="search">${icon('search')}<input id="q" type="search" placeholder="بحث باسم الطالب…"></label>
      <select id="h">${options(halaqat.map((h) => ({ v: h.id, n: h.name })), fh, { empty: 'كل الحلقات' })}</select>
    </div>
    ${sessionsHtml}
    <details class="card" id="eligBox"><summary><b>المؤهَّلون للاختبار</b> <small class="muted">(أتمّوا ${every} أحزاب فأكثر لم يُختبَروا فيها)</small></summary><div id="elig" class="list"></div></details>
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
            <span class="grade ${e.result === 'pass' ? 'g-excellent' : 'g-retake'}">${resultName(e.result)}<br>${e.mark}/${e.maxMark}${e.committee?.length > 1 ? `<br><small>لجنة ${e.committee.length}</small>` : ''}</span>
          </a>`
          )
          .join('')
      : empty('لا توجد اختبارات في هذه القائمة.', '<a class="btn" href="#/exams/new">تسجيل اختبار</a>', 'award');
  };
  // المؤهلون: أحزاب مكتملة لم يجتزها الطالب في اختبار ناجح
  el.querySelector('#eligBox').addEventListener('toggle', async (ev) => {
    if (!ev.target.open || ev.target.dataset.done) return;
    ev.target.dataset.done = '1';
    const rows = [];
    for (const s of students.filter((x) => x.status === 'active')) {
      const counts = hizbCounts(memorizedFor(s, await db.listRecitations({ studentId: s.id })));
      const passed = new Set(exams.filter((e) => e.studentId === s.id && e.result === 'pass').flatMap((e) => e.hizbs || []));
      const due = counts.map((c, i) => (c === THUMUNS && !passed.has(i + 1) ? i + 1 : 0)).filter(Boolean);
      if (due.length >= every) rows.push({ s, due });
    }
    rows.sort((a, b) => b.due.length - a.due.length);
    el.querySelector('#elig').innerHTML = rows.length ? rows.map(({ s, due }) => `<div class="list-item static">
      <span class="li-main"><b>${esc(s.fullName)}</b><small>${due.length} حزبًا: ${hizbList(due)}</small></span>
      <a class="btn small" href="#/exams/new?s=${s.id}&hz=${due.slice(0, every).join(",")}">اختبار</a></div>`).join('') : '<p class="muted small">لا يوجد طلاب مؤهلون حاليًا.</p>';
  });
  el.querySelector('#sessForm')?.addEventListener('submit', async (e) => {
    e.preventDefault();
    const fd = Object.fromEntries(new FormData(e.target));
    await db.saveItem('school', { kind: 'examSession', title: fd.title.trim(), date: fd.date });
    toast('أُضيف الموعد ✔');
    examsView(el, { query });
  });
  el.querySelectorAll('[data-del-sess]').forEach((b) => (b.onclick = async () => {
    if (!(await confirmBox('حذف هذا الموعد؟'))) return;
    await db.deleteItem('school', b.dataset.delSess);
    examsView(el, { query });
  }));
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
    <form data-guard class="card form" id="f">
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
      <fieldset class="field committee"><legend>لجنة الاختبار (اختياري)</legend>
        <div id="comm"></div>
        <button type="button" class="btn small ghost" id="addComm">${icon('plus')} عضو لجنة آخر</button>
        <small class="muted" id="avgLine">عند إضافة أعضاء، العلامة النهائية = متوسط علامات الممتحِن والأعضاء.</small>
      </fieldset>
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

  // اللجنة: الممتحن الأساسي علامته في حقل العلامة، والأعضاء الآخرون هنا
  const comm = (exam.committee || []).slice(1).map((c) => ({ ...c }));
  if (exam.committee?.length) el.querySelector('[name=mark]').value = exam.committee[0].mark;
  const drawComm = () => {
    el.querySelector('#comm').innerHTML = comm.map((c, i) => `<div class="field-row comm-row">
      <select data-i="${i}" data-k="examinerId">${options(teachers.map((t) => ({ v: t.id, n: t.name })), c.examinerId)}</select>
      <input data-i="${i}" data-k="mark" type="number" inputmode="decimal" step="0.5" min="0" max="${maxMark}" placeholder="العلامة" value="${esc(c.mark ?? '')}">
      <button type="button" class="icon-btn" data-rm="${i}" aria-label="حذف">${icon('trash')}</button></div>`).join('');
    drawCommAvg();
  };
  const avg = (list) => {
    const nums = list.filter((x) => x !== '' && x != null && !Number.isNaN(Number(x))).map(Number);
    return nums.length ? Math.round((nums.reduce((a, b) => a + b, 0) / nums.length) * 4) / 4 : null;
  };
  el.querySelector('#comm').addEventListener('input', (e) => {
    const t = e.target; if (t.dataset.i == null) return;
    comm[t.dataset.i][t.dataset.k] = t.value; drawCommAvg();
  });
  el.querySelector('#comm').addEventListener('change', (e) => {
    const t = e.target; if (t.dataset.i == null) return;
    comm[t.dataset.i][t.dataset.k] = t.value;
    drawCommAvg();
  });
  el.querySelector('#comm').addEventListener('click', (e) => {
    const b = e.target.closest('[data-rm]'); if (!b) return;
    comm.splice(Number(b.dataset.rm), 1); drawComm();
  });
  const drawCommAvg = () => {
    el.querySelector('#avgLine').textContent = comm.length ? `العلامة النهائية (المتوسط): ${avg([el.querySelector('[name=mark]').value, ...comm.map((c) => c.mark)]) ?? '—'}` : 'عند إضافة أعضاء، العلامة النهائية = متوسط علامات الممتحِن والأعضاء.';
  };
  el.querySelector('[name=mark]').addEventListener('input', drawCommAvg);
  el.querySelector('#addComm').onclick = () => {
    const used = new Set([el.querySelector('[name=examinerId]').value, ...comm.map((c) => c.examinerId)]);
    comm.push({ examinerId: teachers.find((t) => !used.has(t.id))?.id || teachers[0]?.id, mark: '' });
    drawComm();
  };
  drawComm();
  if (query.hz) query.hz.split(',').map(Number).filter((h) => h >= 1 && h <= 60).forEach((h) => selected.add(h));
  if (query.hz) drawMap();

  const form = el.querySelector('#f');
  form.onsubmit = async (e) => {
    e.preventDefault();
    const fd = Object.fromEntries(new FormData(form));
    if (!fd.studentId) return toast('اختر الطالب', 'err');
    if (!selected.size) return toast('اختر الأحزاب المختبَر فيها', 'err');
    let mark = Number(fd.mark);
    if (isNaN(mark) || mark < 0 || mark > maxMark) return toast(`العلامة بين 0 و${maxMark}`, 'err');
    let committee = [];
    if (comm.length) {
      if (comm.some((c) => c.mark === '' || Number(c.mark) < 0 || Number(c.mark) > maxMark)) return toast('أدخل علامة كل عضو في اللجنة', 'err');
      committee = [{ examinerId: fd.examinerId, mark }, ...comm.map((c) => ({ examinerId: c.examinerId, mark: Number(c.mark) }))];
      mark = avg(committee.map((c) => c.mark));
    }
    const stu = students.find((s) => s.id === fd.studentId);
    const saved = await db.saveExam({ ...exam, ...fd, mark, maxMark: exam.maxMark || maxMark, hizbs: [...selected].sort((a, b) => a - b), halaqaId: stu?.halaqaId || exam.halaqaId, committee });
    toast('تم حفظ الاختبار ✔');
    navigate(`#/students/${saved.studentId}?tab=exam`);
  };
  el.querySelector('#del')?.addEventListener('click', async () => {
    if (!(await confirmBox('حذف هذا الاختبار؟'))) return;
    await db.deleteExam(id);
    toast('تم حذف الاختبار', 'ok', { undo: async () => { await db.restore('exams', exam); navigate(`#/exams/${exam.id}`); } });
    navigate('#/exams');
  });
}
