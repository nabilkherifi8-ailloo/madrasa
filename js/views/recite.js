// التسميع: شاشة سريعة داخل الحلقة — اختيار الطالب ثم نموذج في نافذة سفلية
import { db } from '../db.js';
import { currentUser, visibleHalaqat, canSeeStudent } from '../session.js';
import { esc, todayISO, fmtShort, normalizeAr } from '../utils.js';
import { GRADES, REC_TYPES, gradeName, recTypeName, periodName } from '../constants.js';
import { icon, toast, pageHead, empty, options, numOptions, openSheet } from '../ui.js';
import { navigate } from '../app.js';
import {
  HIZBS, THUMUNS, memorizedSet, summarize, amountText, inferDesc, nextPos, advance,
  countRange, shortPos, posLabel, fromIdx, idx,
} from '../quran.js';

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

  if (!halaqa) {
    const sorted = [...halaqat].sort((a, b) => Number(b.days?.includes(wd)) - Number(a.days?.includes(wd)));
    el.innerHTML = `${pageHead('التسميع')}
      <p class="muted">اختر الحلقة:</p>
      <div class="list">${sorted
        .map(
          (h) => `<a class="list-item" href="#/recite?h=${h.id}">
            <span class="li-main"><b>${esc(h.name)}</b><small>${periodName(h.period)}</small></span>
            ${h.days?.includes(wd) ? '<span class="pill ok">اليوم</span>' : ''}
            ${icon('back', 'flip')}
          </a>`
        )
        .join('')}</div>`;
    return;
  }

  const settings = await db.getSettings();
  const maxMark = Number(settings.maxMark) || 20;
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
    const sum = memorizedSet(recs).size;
    const done = doneToday(s.id);
    const absent = att && ['absent', 'excused'].includes(att.records?.[s.id]);
    return `<button class="stu-tile ${done.length ? 'done' : ''} ${absent ? 'absent' : ''}" data-id="${s.id}" type="button">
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

  el.innerHTML = `${pageHead('التسميع')}
    <div class="card">
      <div class="field-row">
        <label class="field grow"><span>الحلقة</span>
          <select id="hSel">${options(halaqat.map((h) => ({ v: h.id, n: h.name })), halaqa.id)}</select>
        </label>
        <label class="field"><span>التاريخ</span><input type="date" id="dSel" value="${date}" max="${todayISO()}"></label>
      </div>
      <label class="search">${icon('search')}<input id="q" type="search" placeholder="بحث عن طالب…" autocomplete="off"></label>
      <div class="muted small" id="doneCount"></div>
    </div>
    <div class="stu-grid" id="grid"></div>`;

  el.querySelector('#hSel').onchange = (e) => navigate(`#/recite?h=${e.target.value}&d=${date}`);
  el.querySelector('#dSel').onchange = (e) => e.target.value && navigate(`#/recite?h=${halaqa.id}&d=${e.target.value}`);
  el.querySelector('#q').oninput = (e) => { filter = e.target.value; drawGrid(); };
  el.querySelector('#grid').addEventListener('click', (e) => {
    const b = e.target.closest('.stu-tile');
    if (b) openForm(students.find((s) => s.id === b.dataset.id));
  });
  drawGrid();
  if (directStudent) openForm(directStudent);

  // ---------- نموذج التسميع ----------
  function openForm(s) {
    const recs = recsBy.get(s.id) || [];
    const mem = memorizedSet(recs);
    const sum = summarize(mem);
    const inferred = inferDesc(recs);
    const desc = inferred ?? halaqaDesc;
    const lastOf = (type) => recs.find((r) => r.type === type);

    const defaults = (type) => {
      const last = lastOf(type);
      if (type === 'hifz') {
        if (last?.grade === 'retake') return { from: { ...last.from }, to: { ...last.to } };
        const from = last ? nextPos(last.to, desc) : { hizb: desc ? HIZBS : 1, thumun: 1 };
        return { from, to: { ...from } };
      }
      if (last) {
        const from = nextPos(last.to, desc);
        if (mem.has(idx(from.hizb, from.thumun))) return { from, to: { ...from } };
      }
      // بداية المحفوظ حسب اتجاه الطالب
      if (mem.size) {
        const arr = [...mem].sort((a, b) => a - b);
        let start;
        if (desc) {
          const topHizb = Math.floor(arr[arr.length - 1] / THUMUNS) + 1;
          start = { hizb: topHizb, thumun: 1 };
          if (!mem.has(idx(start.hizb, 1))) start = fromIdx(arr.find((i) => Math.floor(i / THUMUNS) + 1 === topHizb));
        } else start = fromIdx(arr[0]);
        return { from: start, to: { ...start } };
      }
      return defaults('hifz');
    };

    const state = { type: 'hifz', ...defaults('hifz'), grade: '', mark: '', markTouched: false, note: '' };
    const lastH = lastOf('hifz'), lastR = lastOf('review');

    const { el: box, close } = openSheet(`
      <div class="rf-head">
        <h2>${esc(s.fullName)}</h2>
        <div class="muted small">المحفوظ: <b>${amountText(sum.thumuns)}</b> (${sum.percent}%)${inferred == null ? '' : ` · ${desc ? 'يحفظ من آخر المصحف' : 'يحفظ من أول المصحف'}`}</div>
        <div class="muted small">${lastH ? `آخر حفظ: <span class="pos-tag">${shortPos(lastH.from)}</span> ← <span class="pos-tag">${shortPos(lastH.to)}</span> (${fmtShort(lastH.date)}، ${gradeName(lastH.grade)})` : 'لا يوجد حفظ مسجّل بعد'}</div>
        ${lastR ? `<div class="muted small">آخر مراجعة: <span class="pos-tag">${shortPos(lastR.from)}</span> ← <span class="pos-tag">${shortPos(lastR.to)}</span> (${fmtShort(lastR.date)})</div>` : ''}
      </div>
      <div class="seg" id="type">${REC_TYPES.map((t) => `<button type="button" data-v="${t.v}">${t.n}</button>`).join('')}</div>
      <div class="range">
        <div class="range-col"><span class="lbl">من</span>
          <div class="pos"><select id="fH" aria-label="من الحزب">${numOptions(1, HIZBS, 1, (n) => `الحزب ${n}`)}</select>
          <select id="fT" aria-label="من الثمن">${numOptions(1, THUMUNS, 1, (n) => `الثمن ${n}`)}</select></div>
        </div>
        <div class="range-col"><span class="lbl">إلى</span>
          <div class="pos"><select id="tH" aria-label="إلى الحزب">${numOptions(1, HIZBS, 1, (n) => `الحزب ${n}`)}</select>
          <select id="tT" aria-label="إلى الثمن">${numOptions(1, THUMUNS, 1, (n) => `الثمن ${n}`)}</select></div>
        </div>
      </div>
      <div class="quick" id="quick">
        <span class="muted small">المقدار:</span>
        <button type="button" data-n="1">ثمن</button>
        <button type="button" data-n="2">ربع حزب</button>
        <button type="button" data-n="4">نصف حزب</button>
        <button type="button" data-n="8">حزب</button>
        <b id="amount" class="amount"></b>
      </div>
      <div class="names" id="names"></div>
      <div class="grades" id="grades">${GRADES.map((g) => `<button type="button" data-v="${g.v}" class="g-${g.v}">${g.n}</button>`).join('')}</div>
      <div class="mark-row">
        <span class="lbl">العلامة</span>
        <button type="button" class="step" data-d="-1" aria-label="إنقاص">−</button>
        <input id="mark" type="number" inputmode="decimal" min="0" max="${maxMark}" step="0.5" placeholder="—">
        <button type="button" class="step" data-d="1" aria-label="زيادة">+</button>
        <span class="muted">/ ${maxMark}</span>
      </div>
      <label class="field"><span>ملاحظة (اختياري)</span><input id="note" type="text" maxlength="200"></label>
      <div class="sheet-actions">
        <button type="button" class="btn ghost" data-close>إلغاء</button>
        <button type="button" class="btn big grow" id="saveRec">${icon('check')} حفظ التسميع</button>
      </div>`);

    const $ = (sel) => box.querySelector(sel);
    const setPos = () => {
      $('#fH').value = state.from.hizb; $('#fT').value = state.from.thumun;
      $('#tH').value = state.to.hizb; $('#tT').value = state.to.thumun;
      const n = countRange(state.from, state.to);
      $('#amount').textContent = amountText(n);
      const nf = posLabel(state.from), nt = posLabel(state.to);
      $('#names').textContent = `من ${nf} إلى ${nt}`;
    };
    const setType = () => box.querySelectorAll('#type button').forEach((b) => b.classList.toggle('on', b.dataset.v === state.type));
    const setGrade = () => box.querySelectorAll('#grades button').forEach((b) => b.classList.toggle('on', b.dataset.v === state.grade));
    setType(); setPos(); setGrade();

    $('#type').onclick = (e) => {
      const b = e.target.closest('button'); if (!b) return;
      state.type = b.dataset.v;
      Object.assign(state, defaults(state.type));
      setType(); setPos();
    };
    const readPos = () => {
      state.from = { hizb: +$('#fH').value, thumun: +$('#fT').value };
      state.to = { hizb: +$('#tH').value, thumun: +$('#tT').value };
    };
    ['#fH', '#fT'].forEach((sel) => ($(sel).onchange = () => {
      readPos();
      state.to = { ...state.from }; // تغيير «من» يعيد «إلى» إليه، ثم يُضبط بالأزرار
      setPos();
    }));
    ['#tH', '#tT'].forEach((sel) => ($(sel).onchange = () => { readPos(); setPos(); }));
    $('#quick').onclick = (e) => {
      const b = e.target.closest('button[data-n]'); if (!b) return;
      state.to = advance(state.from, Number(b.dataset.n) - 1, desc);
      setPos();
    };
    $('#grades').onclick = (e) => {
      const b = e.target.closest('button'); if (!b) return;
      state.grade = b.dataset.v;
      setGrade();
      if (!state.markTouched) {
        const g = GRADES.find((x) => x.v === state.grade);
        $('#mark').value = Math.round(maxMark * g.ratio * 2) / 2;
      }
    };
    $('#mark').oninput = () => (state.markTouched = true);
    box.querySelectorAll('.step').forEach((b) => (b.onclick = () => {
      const v = Number($('#mark').value || 0) + Number(b.dataset.d);
      $('#mark').value = Math.max(0, Math.min(maxMark, v));
      state.markTouched = true;
    }));
    $('#saveRec').onclick = async () => {
      readPos();
      if (!state.grade) { toast('اختر التقدير أولًا', 'err'); return; }
      const markRaw = $('#mark').value;
      const mark = markRaw === '' ? null : Number(markRaw);
      if (mark != null && (isNaN(mark) || mark < 0 || mark > maxMark)) { toast(`العلامة بين 0 و${maxMark}`, 'err'); return; }
      const rec = await db.saveRecitation({
        studentId: s.id, halaqaId: s.halaqaId, date, type: state.type,
        from: state.from, to: state.to, grade: state.grade, mark, maxMark,
        note: $('#note').value.trim(), teacherId: currentUser()?.id,
      });
      recsBy.set(s.id, [rec, ...(recsBy.get(s.id) || [])]);
      close();
      toast(`حُفظ تسميع ${s.fullName} (${recTypeName(rec.type)} – ${gradeName(rec.grade)})`);
      drawGrid();
    };
  }
}
