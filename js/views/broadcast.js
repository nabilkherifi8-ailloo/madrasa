// رسالة واتساب جماعية لأولياء حلقة: تُفتح المحادثات واحدةً تلو الأخرى (واتساب لا يسمح بالإرسال الآلي)
import { db } from '../db.js';
import { visibleHalaqat, visibleStudents } from '../session.js';
import { esc, waLink } from '../utils.js';
import { icon, pageHead, empty, options, toast } from '../ui.js';
import { memorizedFor, summarize } from '../quran.js';
import { attendanceBy, attRate, monthRange, prevMonth, monthName, newThumuns } from '../stats.js';
import { amountText } from '../quran.js';

const TPLS = [
  { v: 'free', n: 'إعلان أو تنبيه (نص حر)' },
  { v: 'progress', n: 'ملخّص الشهر الماضي لكل طالب' },
];

export async function broadcastView(el, { query: q = {} }) {
  const halaqat = await visibleHalaqat();
  if (!halaqat.length) { el.innerHTML = pageHead('رسالة جماعية', { back: '#/more' }) + empty('لا توجد حلقات ضمن صلاحياتك.'); return; }
  const h = halaqat.find((x) => x.id === q.h) || halaqat[0];
  const tpl = TPLS.some((t) => t.v === q.tpl) ? q.tpl : 'free';
  const settings = await db.getSettings();
  const students = (await visibleStudents({ halaqaId: h.id })).filter((s) => s.status === 'active').sort((a, b) => a.fullName.localeCompare(b.fullName, 'ar'));
  const key = `madrasa.bc.${h.id}.${tpl}`;
  const draftKey = 'madrasa.bc.text';
  let sent = new Set(JSON.parse(sessionStorage.getItem(key) || '[]'));
  let text = sessionStorage.getItem(draftKey) || `السلام عليكم ورحمة الله وبركاته،
نُعلم أولياء طلاب ${h.name} بأنّ …

${settings.schoolName}`;

  let msgFor;
  if (tpl === 'progress') {
    const ym = prevMonth();
    const { from, to } = monthRange(ym);
    const [recs, att] = await Promise.all([db.listRecitations({ halaqaId: h.id }), db.listAttendance({ halaqaId: h.id, from, to })]);
    const ab = attendanceBy(att);
    const by = {};
    recs.forEach((r) => (by[r.studentId] ||= []).push(r));
    msgFor = (s) => {
      const r = by[s.id] || [];
      const n = newThumuns(r, from, to).size;
      const sum = summarize(memorizedFor(s, r));
      const rate = attRate(ab.get(s.id));
      const f = s.gender === 'f';
      return `السلام عليكم ورحمة الله وبركاته،
ملخّص ${monthName(ym)} لـ${f ? 'ابنتكم' : 'ابنكم'} ${s.fullName}:
- الحفظ الجديد: ${n ? amountText(n) : 'لا شيء'}.
- المحفوظ الكلّي: ${amountText(sum.thumuns)} (${sum.percent}%).
- نسبة الحضور: ${rate == null ? '—' : rate + '%'}.
${settings.schoolName}`;
    };
  } else msgFor = (s) => text.replaceAll('{الاسم}', s.fullName);

  const withPhone = students.filter((s) => s.guardianPhone);
  const noPhone = students.filter((s) => !s.guardianPhone);
  const draw = () => {
    const next = withPhone.find((s) => !sent.has(s.id));
    el.querySelector('#bcList').innerHTML = `
      <div class="bc-progress"><b>${sent.size}</b> / ${withPhone.length} أُرسل
        ${next ? `<a class="btn" id="nextBtn" target="_blank" rel="noopener" href="${waLink(next.guardianPhone, msgFor(next))}" data-sid="${next.id}">${icon('whatsapp')} التالي: ${esc(next.fullName)}</a>` : '<span class="ok-text">اكتمل الإرسال ✔</span>'}
        ${sent.size ? '<button class="btn small ghost" type="button" id="reset">بدء من جديد</button>' : ''}</div>
      <div class="list">${withPhone.map((s) => `<div class="list-item static ${sent.has(s.id) ? 'sent' : ''}">
        <span class="li-main"><b>${esc(s.fullName)}</b><small dir="ltr">${esc(s.guardianPhone)}</small></span>
        ${sent.has(s.id) ? '<span class="pill ok">أُرسل</span>' : ''}
        <a class="icon-btn" target="_blank" rel="noopener" href="${waLink(s.guardianPhone, msgFor(s))}" data-sid="${s.id}" aria-label="فتح المحادثة">${icon('whatsapp')}</a></div>`).join('')}</div>
      ${noPhone.length ? `<p class="muted small">دون رقم هاتف (${noPhone.length}): ${noPhone.map((s) => esc(s.fullName)).join('، ')}</p>` : ''}`;
    el.querySelectorAll('#bcList [data-sid]').forEach((a) => a.addEventListener('click', () => {
      sent.add(a.dataset.sid);
      sessionStorage.setItem(key, JSON.stringify([...sent]));
      setTimeout(draw, 300);
    }));
    el.querySelector('#reset')?.addEventListener('click', () => { sent = new Set(); sessionStorage.removeItem(key); draw(); });
  };

  el.innerHTML = `${pageHead('رسالة جماعية للأولياء', { back: '#/more' })}
    <form class="card form" id="bf">
      <div class="row2">
        <label class="field"><span>الحلقة</span><select name="h">${options(halaqat.map((x) => ({ v: x.id, n: x.name })), h.id)}</select></label>
        <label class="field"><span>الرسالة</span><select name="tpl">${options(TPLS, tpl)}</select></label>
      </div>
      ${tpl === 'free' ? `<label class="field"><span>النص (اكتب {الاسم} ليُستبدل باسم الطالب)</span><textarea id="txt" rows="6">${esc(text)}</textarea></label>`
        : `<p class="muted small">رسالة خاصة بكل طالب: حفظه وحضوره في ${esc(monthName(prevMonth()))}.</p>`}
      <p class="muted small">يفتح كل زر محادثة الولي في واتساب والرسالة جاهزة؛ اضغط «إرسال» هناك ثم ارجع إلى التطبيق للتالي.</p>
    </form>
    <div id="bcList"></div>`;
  const f = el.querySelector('#bf');
  f.onchange = (e) => { if (e.target.id !== 'txt') location.hash = `#/broadcast?${new URLSearchParams({ h: f.h.value, tpl: f.tpl.value })}`; };
  el.querySelector('#txt')?.addEventListener('input', (e) => {
    text = e.target.value;
    sessionStorage.setItem(draftKey, text);
    clearTimeout(draw.t);
    draw.t = setTimeout(draw, 400);
  });
  draw();
  if (!withPhone.length) toast('لا توجد أرقام أولياء في هذه الحلقة', 'err');
}
