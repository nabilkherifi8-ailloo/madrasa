// دفتر تحضير المعلم: ما سيُنجز في كل حصة (مقاطع، طلاب للاختبار، تذكيرات)
import { db } from '../db.js';
import { visibleHalaqat, isAdmin } from '../session.js';
import { esc, fmtDate, todayISO, addDays, parseISO } from '../utils.js';
import { icon, toast, pageHead, empty, options, confirmBox } from '../ui.js';

/** الحصة القادمة للحلقة (اليوم إن كان من أيامها) */
export function nextSession(h, from = todayISO()) {
  for (let i = 0; i < 8; i++) {
    const d = addDays(from, i);
    if ((h.days || []).includes(parseISO(d).getDay())) return d;
  }
  return from;
}

/** ملاحظات التحضير لحلقة في تاريخ معيّن */
export async function prepFor(halaqaId, date) {
  return (await db.listBy('hnotes', 'halaqaId', halaqaId)).filter((n) => n.kind === 'prep' && n.date === date);
}

export async function prepView(el, { query: q = {} }) {
  const halaqat = await visibleHalaqat();
  if (!halaqat.length) { el.innerHTML = pageHead('دفتر التحضير', { back: '#/more' }) + empty('لا توجد حلقات ضمن صلاحياتك.'); return; }
  const h = halaqat.find((x) => x.id === q.h) || halaqat[0];
  const notes = (await db.listBy('hnotes', 'halaqaId', h.id)).filter((n) => n.kind === 'prep');
  const today = todayISO();
  const upcoming = notes.filter((n) => n.date >= today).sort((a, b) => a.date.localeCompare(b.date));
  const past = notes.filter((n) => n.date < today).sort((a, b) => b.date.localeCompare(a.date)).slice(0, 30);
  const row = (n) => `<div class="list-item static prep-item ${n.done ? 'done' : ''}">
    <button type="button" class="prep-check" data-done="${n.id}" aria-label="${n.done ? 'إلغاء الإنجاز' : 'تم الإنجاز'}">${n.done ? '✔' : ''}</button>
    <span class="li-main"><small>${esc(fmtDate(n.date, { weekday: 'long', day: 'numeric', month: 'long' }))}</small><span class="prep-text">${esc(n.text)}</span></span>
    <button type="button" class="icon-btn" data-del="${n.id}" aria-label="حذف">${icon('trash')}</button></div>`;

  el.innerHTML = `${pageHead('دفتر التحضير', { back: '#/more' })}
    <form data-guard class="card form" id="pf">
      <label class="field"><span>الحلقة</span><select name="h" id="hs">${options(halaqat.map((x) => ({ v: x.id, n: x.name })), h.id)}</select></label>
      <label class="field"><span>تاريخ الحصة</span><input type="date" name="date" required value="${nextSession(h)}"></label>
      <label class="field"><span>ما سأنجزه في الحصة</span><textarea name="text" rows="3" required maxlength="1000" placeholder="مثال: تسميع حزب 5 لأحمد وعلي — اختبار مراد — مراجعة جماعية لسورة الملك"></textarea></label>
      <button class="btn" type="submit">${icon('plus')} إضافة إلى الدفتر</button>
    </form>
    <h2 class="section-title">القادم</h2>
    ${upcoming.length ? `<div class="list">${upcoming.map(row).join('')}</div>` : '<p class="muted small">لا شيء مخطط بعد.</p>'}
    ${past.length ? `<details class="card"><summary>السابق (${past.length})</summary><div class="list">${past.map(row).join('')}</div></details>` : ''}
    ${isAdmin() ? '<p class="muted small">يرى المدير دفاتر كل الحلقات، ويرى كل معلم دفاتر حلقاته فقط.</p>' : ''}`;

  const f = el.querySelector('#pf');
  f.querySelector('#hs').onchange = (e) => (location.hash = `#/prep?h=${e.target.value}`);
  f.onsubmit = async (e) => {
    e.preventDefault();
    const d = Object.fromEntries(new FormData(f));
    const saved = await db.saveItem('hnotes', { kind: 'prep', halaqaId: h.id, date: d.date, text: d.text.trim(), done: false });
    toast('أُضيف إلى الدفتر ✔', 'ok', { undo: () => db.restore('hnotes', null, saved.id) });
    prepView(el, { query: { h: h.id } });
  };
  el.querySelectorAll('[data-done]').forEach((b) => (b.onclick = async () => {
    const n = notes.find((x) => x.id === b.dataset.done);
    await db.saveItem('hnotes', { ...n, done: !n.done });
    prepView(el, { query: { h: h.id } });
  }));
  el.querySelectorAll('[data-del]').forEach((b) => (b.onclick = async () => {
    const n = notes.find((x) => x.id === b.dataset.del);
    if (!(await confirmBox('حذف هذه الملاحظة؟'))) return;
    await db.deleteItem('hnotes', n.id);
    toast('حُذفت', 'ok', { undo: () => db.restore('hnotes', n) });
    prepView(el, { query: { h: h.id } });
  }));
}
