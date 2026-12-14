// التسميع: شاشة سريعة داخل الحلقة — اختيار الطالب ثم نموذج في نافذة سفلية
import { db } from '../db.js';
import { hColor } from '../look.js';
import { visibleHalaqat, canSeeStudent } from '../session.js';
import { esc, todayISO, normalizeAr } from '../utils.js';
import { periodName } from '../constants.js';
import { icon, pageHead, empty, options, toast } from '../ui.js';
import { navigate } from '../app.js';
import { getLastHalaqa, setLastHalaqa } from '../memory.js';
import { memorizedFor, amountText, inferDesc } from '../quran.js';
import { openRecitationForm } from './recite-form.js';
import { bindLongPress } from './quick-menu.js';

export async function reciteView(el, { query }) {
  const halaqat = await visibleHalaqat();
  if (!halaqat.length) {
    el.innerHTML = pageHead('التسميع') + empty('لا توجد حلقات متاحة لك.');
    return;
  }
  const wd = new Date().getDay();
  const date = query.d || todayISO();

  // فتح مباشر لطالب من بطاقته
  let directStudent = null;
  if (query.s) {
    directStudent = await db.getStudent(query.s);
    if (!(await canSeeStudent(directStudent))) directStudent = null;
  }
  let halaqa = halaqat.find((h) => h.id === (query.h || directStudent?.halaqaId));
  if (!halaqa && !query.pick) {
    const last = halaqat.find((h) => h.id === getLastHalaqa()) || (halaqat.length === 1 ? halaqat[0] : null);
    if (last) { navigate(`#/recite?h=${last.id}${query.d ? `&d=${query.d}` : ''}`, { replace: true }); return; }
  }
  if (halaqa && !directStudent) setLastHalaqa(halaqa.id);

  if (!halaqa) {
    const sorted = [...halaqat].sort((a, b) => Number(b.days?.includes(wd)) - Number(a.days?.includes(wd)));
    el.innerHTML = `${pageHead('التسميع')}
      <p class="muted">اختر الحلقة:</p>
      <div class="list">${sorted
        .map(
          (h) => `<a class="list-item hc-stripe" style="--hc:${hColor(h)}" href="#/recite?h=${h.id}">
            <span class="li-main"><b>${esc(h.name)}</b><small>${periodName(h.period)}</small></span>
            ${h.days?.includes(wd) ? '<span class="pill ok">اليوم</span>' : ''}
            ${icon('back', 'flip')}
          </a>`
        )
        .join('')}</div>`;
    return;
  }

  const students = (await db.listStudents({ halaqaId: halaqa.id })).filter((s) => s.status === 'active');
  if (directStudent && !students.find((s) => s.id === directStudent.id)) students.unshift(directStudent);
  const att = await db.getAttendance(halaqa.id, date);

  // كل تسميعات طلاب الحلقة (قد تكون لهم تسميعات في حلقة سابقة)
  const recsBy = new Map();
  await Promise.all(students.map(async (s) => recsBy.set(s.id, await db.listRecitations({ studentId: s.id }))));

  // الاتجاه الغالب في الحلقة لمن لا سجل له
  let descVotes = 0, ascVotes = 0;
  for (const s of students) {
    const d = inferDesc(recsBy.get(s.id));
    if (d === true) descVotes++;
    else if (d === false) ascVotes++;
  }
  const halaqaDesc = descVotes > ascVotes;

  let filter = '';
  const doneToday = (sid) => (recsBy.get(sid) || []).filter((r) => r.date === date);

  const tile = (s) => {
    const recs = recsBy.get(s.id) || [];
    const sum = memorizedFor(s, recs).size;
    const done = doneToday(s.id);
    const absent = att && ['absent', 'excused'].includes(att.records?.[s.id]);
    return `<button class="stu-tile ${done.length ? 'done' : ''} ${absent ? 'absent' : ''}" data-id="${s.id}" data-sid="${s.id}" type="button">
      <b>${esc(s.fullName)}</b>
      <small>${sum ? amountText(sum) : 'لم يبدأ'}</small>
      ${done.length ? `<span class="tile-badge">${icon('check')} ${done.map((r) => (r.type === 'hifz' ? 'حفظ' : 'مراجعة')).join(' + ')}</span>` : ''}
      ${absent ? '<span class="tile-badge gray">غائب</span>' : ''}
    </button>`;
  };

  const drawGrid = () => {
    const f = normalizeAr(filter);
    const list = students.filter((s) => !f || normalizeAr(s.fullName).includes(f));
    el.querySelector('#grid').innerHTML = list.length ? list.map(tile).join('') : empty('لا نتائج');
    const n = students.filter((s) => doneToday(s.id).length).length;
    el.querySelector('#doneCount').textContent = `سمّع اليوم: ${n} من ${students.length}`;
  };

  el.innerHTML = `${pageHead('التسميع', { back: '#/recite?pick=1' })}
    <div class="card">
      <div class="field-row">
        <label class="field grow"><span>الحلقة</span>
          <select id="hSel">${options(halaqat.map((h) => ({ v: h.id, n: h.name })), halaqa.id)}</select>
        </label>
        <label class="field"><span>التاريخ</span><input type="date" id="dSel" value="${date}" max="${todayISO()}"></label>
      </div>
      <label class="search">${icon('search')}<input id="q" type="search" placeholder="بحث عن طالب…" autocomplete="off"></label>
      <div class="muted small" id="doneCount"></div>
      <button class="btn secondary" id="quickBtn" type="button">${icon('book')} تسميع سريع بالترتيب</button>
    </div>
    <div class="stu-grid" id="grid"></div>`;

  el.querySelector('#hSel').onchange = (e) => navigate(`#/recite?h=${e.target.value}&d=${date}`);
  el.querySelector('#dSel').onchange = (e) => e.target.value && navigate(`#/recite?h=${halaqa.id}&d=${e.target.value}`);
  el.querySelector('#q').oninput = (e) => { filter = e.target.value; drawGrid(); };
  el.querySelector('#grid').addEventListener('click', (e) => {
    const b = e.target.closest('.stu-tile');
    if (b) openForm(students.find((s) => s.id === b.dataset.id));
  });
  bindLongPress(el.querySelector('#grid'));
  drawGrid();
  const initial = query.type === 'review' && Number(query.h2) >= 1 && Number(query.h2) <= 60
    ? { type: 'review', from: { hizb: Number(query.h2), thumun: 1 }, to: { hizb: Number(query.h2), thumun: 8 } }
    : null;
  if (directStudent) openForm(directStudent, { initial });

  // التسميع السريع: المرور على الطلاب بالترتيب (الحاضرون ومن لم يسمّع اليوم)
  el.querySelector('#quickBtn').onclick = () => {
    const queue = students.filter((s) => !doneToday(s.id).length && !(att && ['absent', 'excused'].includes(att.records?.[s.id])));
    if (!queue.length) { toast('كل الطلاب الحاضرين سمّعوا اليوم ✔'); return; }
    let i = 0;
    const next = () => {
      if (i >= queue.length) { toast(`انتهى التسميع السريع: ${queue.length} طالب`); return; }
      const s = queue[i++];
      openForm(s, { quick: { pos: i, total: queue.length, onSkip: next, onStop: () => {} }, after: next });
    };
    next();
  };

  function openForm(s, { initial: init, quick, after } = {}) {
    openRecitationForm({
      student: s, recs: recsBy.get(s.id) || [], date, defaultDesc: halaqaDesc, initial: init, quick,
      onSaved: (rec, { deleted }) => {
        const list = (recsBy.get(s.id) || []).filter((r) => r.id !== rec.id);
        recsBy.set(s.id, deleted ? list : [rec, ...list]);
        drawGrid();
        if (after && !deleted) setTimeout(after, 250);
      },
    });
  }
}
