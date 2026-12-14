// نموذج التسميع (إضافة أو تعديل) في نافذة سفلية — مشترك بين شاشة التسميع وبطاقة الطالب
import { db } from '../db.js';
import { currentUser } from '../session.js';
import { esc, fmtShort, todayISO } from '../utils.js';
import { GRADES, REC_TYPES, MISTAKES, gradeName, recTypeName } from '../constants.js';
import { icon, toast, numOptions, openSheet, confirmBox, buzz } from '../ui.js';
import { celebrate } from '../look.js';
import {
  HIZBS, THUMUNS, memorizedFor, summarize, amountText, inferDesc, nextPos, advance,
  countRange, shortPos, posLabel, fromIdx, idx, thumunOption, hizbCounts,
} from '../quran.js';

/**
 * student: الطالب. recs: كل تسميعاته (الأحدث أولًا). existing: تسميع للتعديل (اختياري).
 * date: تاريخ التسميع الجديد. defaultDesc: اتجاه الحلقة لمن لا سجل له.
 * onSaved(rec, {deleted}) يُستدعى بعد الحفظ أو الحذف.
 */
export async function openRecitationForm({ student: s, recs, existing, date = todayISO(), defaultDesc = false, onSaved, initial, quick }) {
  const settings = await db.getSettings();
  const maxMark = existing?.maxMark || Number(settings.maxMark) || 20;
  const others = existing ? recs.filter((r) => r.id !== existing.id) : recs;
  const mem = memorizedFor(s, others);
  const sum = summarize(memorizedFor(s, recs));
  const inferred = inferDesc(others);
  const desc = inferred ?? defaultDesc;
  const lastOf = (type) => others.find((r) => r.type === type);

  const defaults = (type) => {
    const last = lastOf(type);
    if (type === 'hifz') {
      if (last?.grade === 'retake') return { from: { ...last.from }, to: { ...last.to } };
      let from = last ? nextPos(last.to, desc) : { hizb: desc ? HIZBS : 1, thumun: 1 };
      // تخطّي ما هو محفوظ سابقًا
      for (let k = 0; k < 480 && mem.has(idx(from.hizb, from.thumun)); k++) {
        const n = nextPos(from, desc);
        if (n.hizb === from.hizb && n.thumun === from.thumun) break;
        from = n;
      }
      return { from, to: { ...from } };
    }
    if (last) {
      const from = nextPos(last.to, desc);
      if (mem.has(idx(from.hizb, from.thumun))) return { from, to: { ...from } };
    }
    if (mem.size) {
      const arr = [...mem].sort((a, b) => a - b);
      let start;
      if (desc) {
        const topHizb = Math.floor(arr[arr.length - 1] / THUMUNS) + 1;
        start = mem.has(idx(topHizb, 1)) ? { hizb: topHizb, thumun: 1 } : fromIdx(arr.find((i) => Math.floor(i / THUMUNS) + 1 === topHizb));
      } else start = fromIdx(arr[0]);
      return { from: start, to: { ...start } };
    }
    return defaults('hifz');
  };

  const state = existing
    ? { type: existing.type, from: { ...existing.from }, to: { ...existing.to }, grade: existing.grade, markTouched: true }
    : initial
      ? { type: initial.type || 'hifz', from: initial.from || defaults(initial.type || 'hifz').from, to: initial.to || initial.from || defaults(initial.type || 'hifz').to, grade: '', markTouched: false }
      : { type: 'hifz', ...defaults('hifz'), grade: '', markTouched: false };
  const lastH = lastOf('hifz'), lastR = lastOf('review');
  const recDate = existing?.date || date;

  const { el: box, close } = openSheet(`${quick ? `<div class="quick-bar"><span>تسميع سريع: <b>${quick.pos}</b> من ${quick.total}</span>
      <button type="button" class="btn small ghost" id="qSkip">تخطٍّ ←</button><button type="button" class="btn small ghost" id="qStop">إنهاء</button></div>` : ''}
    <div class="rf-head">
      <h2>${existing ? 'تعديل تسميع: ' : ''}${esc(s.fullName)}</h2>
      <div class="muted small">المحفوظ: <b>${amountText(sum.thumuns)}</b> (${sum.percent}%)${inferred == null ? '' : ` · ${desc ? 'يحفظ من آخر المصحف' : 'يحفظ من أول المصحف'}`}</div>
      ${existing ? '' : `<div class="muted small">${lastH ? `آخر حفظ: <span class="pos-tag">${shortPos(lastH.from)}</span> ← <span class="pos-tag">${shortPos(lastH.to)}</span> (${fmtShort(lastH.date)}، ${gradeName(lastH.grade)})` : 'لا يوجد حفظ مسجّل بعد'}</div>
      ${lastR ? `<div class="muted small">آخر مراجعة: <span class="pos-tag">${shortPos(lastR.from)}</span> ← <span class="pos-tag">${shortPos(lastR.to)}</span> (${fmtShort(lastR.date)})</div>` : ''}`}
    </div>
    ${existing ? `<label class="field"><span>التاريخ</span><input type="date" id="rDate" value="${esc(recDate)}" max="${todayISO()}"></label>` : ''}
    <div class="seg" id="type">${REC_TYPES.map((t) => `<button type="button" data-v="${t.v}">${t.n}</button>`).join('')}</div>
    <div class="range">
      <div class="range-col"><span class="lbl">من</span>
        <div class="pos"><select id="fH" aria-label="من الحزب">${numOptions(1, HIZBS, 1, (n) => `الحزب ${n}`)}</select>
        <select id="fT" aria-label="من الثمن"></select></div>
      </div>
      <div class="range-col"><span class="lbl">إلى</span>
        <div class="pos"><select id="tH" aria-label="إلى الحزب">${numOptions(1, HIZBS, 1, (n) => `الحزب ${n}`)}</select>
        <select id="tT" aria-label="إلى الثمن"></select></div>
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
      <input id="mark" type="number" inputmode="decimal" min="0" max="${maxMark}" step="0.5" placeholder="—" value="${existing?.mark ?? ''}">
      <button type="button" class="step" data-d="1" aria-label="زيادة">+</button>
      <span class="muted">/ ${maxMark}</span>
    </div>
    <div class="mistakes"><span class="muted small">الأخطاء (اختياري):</span>
      <div class="chips" id="mist">${MISTAKES.map((m) => `<label class="chip sm"><input type="checkbox" value="${m.v}" ${(existing?.mistakes || []).includes(m.v) ? 'checked' : ''}><span>${m.n}</span></label>`).join('')}</div></div>
    <label class="field"><span>ملاحظة (اختياري)</span><input id="note" type="text" maxlength="200" value="${esc(existing?.note || '')}"></label>
    <div class="sheet-actions">
      ${existing ? `<button type="button" class="btn danger ghost" id="delRec" style="margin:0;width:auto">${icon('trash')}</button>` : '<button type="button" class="btn ghost" data-close>إلغاء</button>'}
      <button type="button" class="btn big grow" id="saveRec">${icon('check')} ${existing ? 'حفظ التعديل' : 'حفظ التسميع'}</button>
    </div>`);

  const $ = (sel) => box.querySelector(sel);
  const tOpts = (sel, h) => {
    if (sel.dataset.h === String(h)) return;
    sel.dataset.h = h;
    sel.innerHTML = numOptions(1, THUMUNS, 1, (n) => thumunOption(h, n));
  };
  const setPos = () => {
    tOpts($('#fT'), state.from.hizb); tOpts($('#tT'), state.to.hizb);
    $('#fH').value = state.from.hizb; $('#fT').value = state.from.thumun;
    $('#tH').value = state.to.hizb; $('#tT').value = state.to.thumun;
    $('#amount').textContent = amountText(countRange(state.from, state.to));
    $('#names').textContent = `من ${posLabel(state.from)} إلى ${posLabel(state.to)}`;
  };
  const setType = () => box.querySelectorAll('#type button').forEach((b) => b.classList.toggle('on', b.dataset.v === state.type));
  const setGrade = () => box.querySelectorAll('#grades button').forEach((b) => b.classList.toggle('on', b.dataset.v === state.grade));
  setType(); setPos(); setGrade();

  $('#type').onclick = (e) => {
    const b = e.target.closest('button'); if (!b) return;
    state.type = b.dataset.v;
    if (!existing) Object.assign(state, defaults(state.type));
    setType(); setPos();
  };
  const readPos = () => {
    state.from = { hizb: +$('#fH').value, thumun: +$('#fT').value };
    state.to = { hizb: +$('#tH').value, thumun: +$('#tT').value };
  };
  ['#fH', '#fT'].forEach((sel) => ($(sel).onchange = () => { readPos(); state.to = { ...state.from }; setPos(); }));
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
  $('#qSkip')?.addEventListener('click', () => { close(); quick.onSkip(); });
  $('#qStop')?.addEventListener('click', () => { close(); quick.onStop?.(); });
  $('#delRec')?.addEventListener('click', async () => {
    if (!(await confirmBox('حذف هذا التسميع؟'))) return;
    await db.deleteRecitation(existing.id);
    close();
    toast('تم حذف التسميع', 'ok', { undo: async () => { await db.restore('recitations', existing); onSaved?.(existing, {}); } });
    onSaved?.(existing, { deleted: true });
  });
  $('#saveRec').onclick = async () => {
    readPos();
    if (!state.grade) { toast('اختر التقدير أولًا', 'err'); return; }
    const markRaw = $('#mark').value;
    const mark = markRaw === '' ? null : Number(markRaw);
    if (mark != null && (isNaN(mark) || mark < 0 || mark > maxMark)) { toast(`العلامة بين 0 و${maxMark}`, 'err'); return; }
    const rec = await db.saveRecitation({
      ...(existing || { studentId: s.id, halaqaId: s.halaqaId, teacherId: currentUser()?.id }),
      date: $('#rDate')?.value || recDate,
      type: state.type, from: state.from, to: state.to, grade: state.grade, mark, maxMark,
      note: $('#note').value.trim(),
      mistakes: [...box.querySelectorAll('#mist input:checked')].map((i) => i.value),
    });
    close();
    // احتفال خفيف إذا أتمّ هذا التسميع حزبًا كاملًا
    const before = hizbCounts(memorizedFor(s, others));
    const after = hizbCounts(memorizedFor(s, [rec, ...others]));
    const doneHizb = after.findIndex((n, i) => n === THUMUNS && before[i] < THUMUNS);
    if (!existing && rec.type === 'hifz' && doneHizb >= 0) {
      celebrate();
      buzz(40);
      toast(`ما شاء الله! أتمّ ${s.fullName} حفظ الحزب ${doneHizb + 1} ✨`, 'ok', {
        undo: async () => { await db.restore('recitations', existing, rec.id); onSaved?.(rec, { deleted: true }); },
      });
      onSaved?.(rec, {});
      return;
    }
    toast(existing ? 'تم حفظ التعديل ✔' : `حُفظ تسميع ${s.fullName} (${recTypeName(rec.type)} – ${gradeName(rec.grade)})`, 'ok', {
      undo: async () => { await db.restore('recitations', existing, rec.id); onSaved?.(existing || rec, { deleted: !existing }); },
    });
    onSaved?.(rec, {});
  };
}
