// أرشيف الخاتمين وسجل المنقطعين (مع تذكير التواصل مع الولي)
import { db } from '../db.js';
import { visibleStudents } from '../session.js';
import { esc, fmtShort, todayISO, addDays, waLink } from '../utils.js';
import { icon, toast, pageHead, empty } from '../ui.js';
import { LEAVE_REASONS, leaveReasonName } from '../constants.js';
import { memorizedFor, amountText } from '../quran.js';

/** المنقطعون خلال 60 يومًا دون تواصل مسجّل */
export const needsContact = (s, today = todayISO()) =>
  s.status === 'inactive' && !s.contactedAt && (s.leftAt || '') >= addDays(today, -60);

export function contactMessage(s, settings) {
  const f = s.gender === 'f';
  return `السلام عليكم ورحمة الله وبركاته،
افتقدنا ${f ? 'ابنتكم' : 'ابنكم'} ${s.fullName} في ${settings.schoolName}، ونرجو أن يكون المانع خيرًا.
يسعدنا ${f ? 'عودتها' : 'عودته'} لمواصلة حفظ كتاب الله، ونحن مستعدّون لأي ترتيب يناسبكم.
${settings.schoolName}`;
}

export async function archiveView(el, { query: q = {} }) {
  const tab = q.t === 'left' ? 'left' : 'grad';
  const [students, settings] = await Promise.all([visibleStudents(), db.getSettings()]);
  const hName = Object.fromEntries((await db.listHalaqat()).map((h) => [h.id, h.name]));
  const tabs = `<nav class="tabs no-print"><a class="tab ${tab === 'grad' ? 'on' : ''}" href="#/archive?t=grad">الخاتمون</a><a class="tab ${tab === 'left' ? 'on' : ''}" href="#/archive?t=left">المنقطعون</a></nav>`;

  if (tab === 'grad') {
    const list = students.filter((s) => s.status === 'graduated').sort((a, b) => (b.graduatedAt || '').localeCompare(a.graduatedAt || ''));
    const recs = await db.listRecitations();
    const by = {};
    recs.forEach((r) => (by[r.studentId] ||= []).push(r));
    const years = {};
    list.forEach((s) => { const y = (s.graduatedAt || '').slice(0, 4) || '—'; years[y] = (years[y] || 0) + 1; });
    el.innerHTML = `${pageHead('الأرشيف', { back: '#/more' })}${tabs}
      <p class="muted small">الطلاب الذين حالتهم «خاتم (متخرّج)». تُغيَّر الحالة من «تعديل بيانات الطالب».</p>
      ${list.length ? `<div class="chips small">${Object.entries(years).sort((a, b) => b[0].localeCompare(a[0])).map(([y, n]) => `<span class="pill">${esc(y)}: ${n}</span>`).join(' ')}</div>
      <div class="list">${list.map((s) => `<div class="list-item static">
        <span class="avatar soft">${icon('award')}</span>
        <span class="li-main"><a href="#/students/${s.id}"><b>${esc(s.fullName)}</b></a><small>${esc(hName[s.halaqaId] || '')} · خُتم ${s.graduatedAt ? esc(fmtShort(s.graduatedAt)) : '—'} · ${amountText(memorizedFor(s, by[s.id] || []).size)}</small></span>
        <a class="btn small ghost" href="#/certificate/${s.id}?m=60">الشهادة</a></div>`).join('')}</div>` : empty('لا يوجد خاتمون بعد. نسأل الله أن يكثرهم.')}`;
    return;
  }

  const list = students.filter((s) => s.status === 'inactive').sort((a, b) => (b.leftAt || '').localeCompare(a.leftAt || ''));
  const pending = q.p === '1';
  const shown = pending ? list.filter((s) => needsContact(s)) : list;
  const reasons = LEAVE_REASONS.map((r) => ({ r, n: list.filter((s) => (s.leaveReason || 'unknown') === r.v).length })).filter((x) => x.n);
  el.innerHTML = `${pageHead('الأرشيف', { back: '#/more' })}${tabs}
    ${reasons.length ? `<section class="card"><h3 class="card-title">أسباب الانقطاع (${list.length})</h3>
      ${reasons.sort((a, b) => b.n - a.n).map((x) => `<div class="bar-row"><span>${esc(x.r.n)}</span><span class="bar"><i style="width:${Math.round((x.n / list.length) * 100)}%"></i></span><b>${x.n}</b></div>`).join('')}</section>` : ''}
    <label class="check-line no-print"><input type="checkbox" id="pend" ${pending ? 'checked' : ''}> من لم يُتواصل معه بعد (آخر 60 يومًا)</label>
    ${shown.length ? `<div class="list">${shown.map((s) => `<div class="list-item static">
      <span class="li-main"><a href="#/students/${s.id}"><b>${esc(s.fullName)}</b></a>
        <small>${esc(hName[s.halaqaId] || '')} · انقطع ${s.leftAt ? esc(fmtShort(s.leftAt)) : '—'} · ${esc(leaveReasonName(s.leaveReason || 'unknown'))}${s.leaveNote ? ` (${esc(s.leaveNote)})` : ''}</small>
        <small>${s.contactedAt ? `<span class="ok-text">تُوُصِّل مع الولي ${esc(fmtShort(s.contactedAt))}</span>` : '<span class="warn-text">لم يُتواصل مع الولي</span>'}</small></span>
      ${s.guardianPhone ? `<a class="icon-btn" target="_blank" rel="noopener" href="${waLink(s.guardianPhone, contactMessage(s, settings))}" aria-label="مراسلة الولي">${icon('whatsapp')}</a>` : ''}
      ${s.contactedAt ? '' : `<button class="btn small ghost" type="button" data-contact="${s.id}">تم التواصل</button>`}
    </div>`).join('')}</div>` : empty(pending ? 'لا أحد ينتظر التواصل ✔' : 'لا يوجد منقطعون.')}
    <p class="muted small">لإعادة طالب: افتح بطاقته ← تعديل ← الحالة «نشط».</p>`;
  el.querySelector('#pend').onchange = (e) => (location.hash = `#/archive?t=left${e.target.checked ? '&p=1' : ''}`);
  el.querySelectorAll('[data-contact]').forEach((b) => (b.onclick = async () => {
    const s = list.find((x) => x.id === b.dataset.contact);
    await db.saveStudent({ ...s, contactedAt: todayISO() });
    toast('سُجّل التواصل ✔', 'ok', { undo: () => db.restore('students', s) });
    archiveView(el, { query: q });
  }));
}
