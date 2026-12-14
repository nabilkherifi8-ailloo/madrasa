// الوثائق الرسمية (شهادة تسجيل، شهادة مواظبة) وأرشيف الوثائق الصادرة برقم تسلسلي، وبطاقة الطالب
import { db } from '../db.js';
import { canSeeStudent, visibleHalaqat, visibleStudents } from '../session.js';
import { esc, fmtDate, fmtShort, todayISO, addDays, normalizeAr, daysText } from '../utils.js';
import { icon, toast, pageHead, empty, options } from '../ui.js';
import { attendanceBy, attRate } from '../stats.js';
import { periodName } from '../constants.js';
import { navigate } from '../app.js';

export const DOC_TYPES = [
  { v: 'enroll', n: 'شهادة تسجيل' },
  { v: 'attend', n: 'شهادة مواظبة' },
  { v: 'hifz', n: 'شهادة تقدير (حفظ)' },
];
export const docTypeName = (v) => DOC_TYPES.find((t) => t.v === v)?.n || v;

/** رقم تسلسلي يعمل دون اتصال: السنة + 6 رموز عشوائية (لا تتكرر عمليًا ولا تحتاج عدّادًا مركزيًا) */
export function newSerial(date = todayISO()) {
  const A = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789';
  const r = crypto.getRandomValues(new Uint8Array(6));
  return `${date.slice(0, 4)}-${[...r].map((x) => A[x % A.length]).join('')}`;
}

/** تسجيل وثيقة صادرة في الأرشيف */
export async function issueDoc({ type, student, title, data }) {
  return db.saveItem('docs', {
    serial: newSerial(), type, studentId: student.id, halaqaId: student.halaqaId,
    studentName: student.fullName, date: todayISO(), title, data,
  });
}

function docBody(d, settings) {
  const x = d.data || {};
  const f = x.gender === 'f';
  const who = `${f ? 'الطالبة' : 'الطالب'} <b>${esc(d.studentName)}</b>${x.birthDate ? `، ${f ? 'المولودة' : 'المولود'} بتاريخ ${esc(fmtDate(x.birthDate, { day: 'numeric', month: 'long', year: 'numeric' }))}` : ''}`;
  let text = '';
  if (d.type === 'enroll') {
    text = `يشهد مدير ${esc(settings.schoolName)} بأنّ ${who}،
      ${f ? 'مسجّلة' : 'مسجّل'} في المدرسة منذ ${esc(fmtDate(x.enrollDate, { day: 'numeric', month: 'long', year: 'numeric' }))}
      في ${esc(x.halaqaName || '')}${x.schedule ? ` (${esc(x.schedule)})` : ''}، ${f ? 'ولا تزال تتابع' : 'ولا يزال يتابع'} دروس تحفيظ القرآن الكريم برواية ورش عن نافع إلى تاريخ تحرير هذه الشهادة.`;
  } else if (d.type === 'attend') {
    text = `يشهد مدير ${esc(settings.schoolName)} بأنّ ${who}،
      ${f ? 'المسجّلة' : 'المسجّل'} في ${esc(x.halaqaName || '')}، قد ${f ? 'واظبت' : 'واظب'} على الحضور في الفترة من
      ${esc(fmtDate(x.from, { day: 'numeric', month: 'long', year: 'numeric' }))} إلى ${esc(fmtDate(x.to, { day: 'numeric', month: 'long', year: 'numeric' }))}
      بنسبة حضور <b>${esc(x.rate ?? '—')}%</b> (${esc(x.sessions)} حصة).`;
  } else text = esc(d.title);
  return `<article class="official-doc">
    <header class="od-head">
      <div><b>${esc(settings.schoolName)}</b>${settings.address ? `<br><small>${esc(settings.address)}</small>` : ''}${settings.supervisor ? `<br><small>تحت إشراف: ${esc(settings.supervisor)}</small>` : ''}</div>
      <img src="icons/icon.svg" alt="" width="56" height="56">
      <div class="od-serial">رقم: <b dir="ltr">${esc(d.serial)}</b><br><small>${esc(fmtShort(d.date))}</small></div>
    </header>
    <h2 class="od-title">${esc(docTypeName(d.type))}</h2>
    <p class="od-text">${text}</p>
    <p class="od-text">${x.purpose ? `سُلّمت هذه الشهادة ${f ? 'للمعنية' : 'للمعني'} بطلب ${f ? 'منها' : 'منه'} لتقديمها إلى: ${esc(x.purpose)}.` : `سُلّمت هذه الشهادة ${f ? 'للمعنية' : 'للمعني'} بطلب ${f ? 'منها' : 'منه'} للاستعمال في حدود ما يسمح به القانون.`}</p>
    <footer class="od-sign"><div>حُرِّر بتاريخ ${esc(fmtDate(d.date, { day: 'numeric', month: 'long', year: 'numeric' }))}</div><div>المدير<br><small>${esc(settings.directorName || '')}</small><div class="od-stamp">الختم والتوقيع</div></div></footer>
  </article>`;
}

/** نموذج إصدار وثيقة: #/doc/new?s=&t= */
export async function docNewView(el, { query: q = {} }) {
  const s = await db.getStudent(q.s);
  if (!(await canSeeStudent(s))) { el.innerHTML = pageHead('وثيقة', { back: '#/students' }) + empty('الطالب غير موجود أو ليس لديك صلاحية عليه.'); return; }
  const t = ['enroll', 'attend'].includes(q.t) ? q.t : 'enroll';
  const [settings, halaqa] = await Promise.all([db.getSettings(), db.getHalaqa(s.halaqaId)]);
  const from = q.from || s.enrollDate || addDays(todayISO(), -90);
  const to = q.to || todayISO();
  const att = await db.listAttendance({ studentId: s.id, from, to });
  const c = attendanceBy(att).get(s.id);
  const data = {
    gender: s.gender, birthDate: s.birthDate || '', enrollDate: s.enrollDate || '', halaqaName: halaqa?.name || '',
    schedule: halaqa ? `${daysText(halaqa.days)}، ${periodName(halaqa.period)}${halaqa.startTime ? ` ${halaqa.startTime}–${halaqa.endTime || ''}` : ''}` : '',
    from, to, rate: attRate(c), sessions: att.length, purpose: q.purpose || '',
  };
  const preview = { type: t, studentName: s.fullName, serial: '————', date: todayISO(), data };
  el.innerHTML = `${pageHead('إصدار وثيقة', { back: `#/students/${s.id}` })}
    <form class="card form no-print" id="df">
      <label class="field"><span>نوع الوثيقة</span><select name="t">${options(DOC_TYPES.filter((x) => x.v !== 'hifz'), t)}</select></label>
      ${t === 'attend' ? `<div class="field-row"><label class="field grow"><span>من</span><input type="date" name="from" value="${esc(from)}"></label>
        <label class="field grow"><span>إلى</span><input type="date" name="to" value="${esc(to)}"></label></div>` : ''}
      <label class="field"><span>الجهة المقدَّمة إليها (اختياري)</span><input name="purpose" maxlength="100" value="${esc(q.purpose || '')}" placeholder="مثال: المدرسة الابتدائية"></label>
      ${!s.enrollDate && t === 'enroll' ? '<p class="warn-text small">تاريخ التسجيل غير مسجّل في بطاقة الطالب.</p>' : ''}
      ${t === 'attend' && !att.length ? '<p class="warn-text small">لا حضور مسجّل في هذه الفترة.</p>' : ''}
      <button class="btn" type="button" id="issue">${icon('check')} إصدار برقم تسلسلي وطباعة</button>
      <p class="muted small">تُحفظ كل وثيقة صادرة في «أرشيف الوثائق» برقمها، ويمكن إعادة طباعتها أو التحقق منها لاحقًا.</p>
    </form>
    <div class="print-area">${docBody(preview, settings)}</div>`;
  const f = el.querySelector('#df');
  f.onchange = () => (location.hash = `#/doc/new?${new URLSearchParams({ s: s.id, ...Object.fromEntries(new FormData(f)) })}`);
  el.querySelector('#issue').onclick = async () => {
    const d = await issueDoc({ type: t, student: s, title: docTypeName(t), data: { ...data, purpose: f.purpose.value.trim() } });
    toast(`صدرت الوثيقة رقم ${d.serial} ✔`);
    navigate(`#/doc/${d.id}?print=1`);
  };
}

/** عرض وثيقة صادرة: #/doc/:id */
export async function docView(el, { params, query: q = {} }) {
  const d = await db.getItem('docs', params[0]);
  if (!d) { el.innerHTML = pageHead('وثيقة', { back: '#/docs' }) + empty('الوثيقة غير موجودة.'); return; }
  const settings = await db.getSettings();
  if (d.type === 'hifz') {
    el.innerHTML = `${pageHead(`وثيقة ${d.serial}`, { back: '#/docs' })}<section class="card"><p>${esc(docTypeName(d.type))} — ${esc(d.studentName)}: ${esc(d.title)}</p><p class="muted small">صدرت بتاريخ ${esc(fmtShort(d.date))}.</p>
      <a class="btn" href="#/certificate/${d.studentId}?${new URLSearchParams(d.data || {})}">إعادة عرض الشهادة</a></section>`;
    return;
  }
  el.innerHTML = `${pageHead(`وثيقة ${d.serial}`, { back: '#/docs' })}
    <div class="btn-row no-print"><button class="btn" type="button" id="prt">${icon('download')} طباعة / PDF</button><a class="btn ghost" href="#/students/${d.studentId}">بطاقة الطالب</a></div>
    <div class="print-area">${docBody(d, settings)}</div>`;
  el.querySelector('#prt').onclick = () => window.print();
  if (q.print === '1') setTimeout(() => window.print(), 300);
}

/** أرشيف الوثائق الصادرة: #/docs */
export async function docsView(el, { query: q = {} }) {
  const all = await db.listKind('docs');
  const s = normalizeAr(q.q || '').trim();
  const list = s ? all.filter((d) => normalizeAr(`${d.serial} ${d.studentName}`).toLowerCase().includes(s.toLowerCase())) : all;
  el.innerHTML = `${pageHead('أرشيف الوثائق', { back: '#/more' })}
    <form class="search no-print" id="sf"><input name="q" type="search" placeholder="ابحث بالرقم التسلسلي أو الاسم" value="${esc(q.q || '')}">${icon('search')}</form>
    <p class="muted small">${all.length} وثيقة صادرة. للتحقق من وثيقة مطبوعة: ابحث برقمها.</p>
    ${list.length ? `<div class="list">${list.map((d) => `<a class="list-item" href="#/doc/${d.id}"><span class="li-main"><b>${esc(d.studentName)}</b>
      <small>${esc(docTypeName(d.type))}${d.type === 'hifz' ? ` — ${esc(d.title)}` : ''} · ${esc(fmtShort(d.date))}</small></span><span class="pos-tag" dir="ltr">${esc(d.serial)}</span></a>`).join('')}</div>`
      : empty(s ? 'لا توجد وثيقة بهذا الرقم أو الاسم.' : 'لم تصدر أي وثيقة بعد. تُصدر الوثائق من بطاقة الطالب.')}`;
  el.querySelector('#sf').onsubmit = (e) => { e.preventDefault(); location.hash = `#/docs?q=${encodeURIComponent(e.target.q.value.trim())}`; };
}

/** بطاقات الطلاب للطباعة: #/idcards?h=&s= */
export async function idCardsView(el, { query: q = {} }) {
  const halaqat = await visibleHalaqat();
  const settings = await db.getSettings();
  let students;
  let h = null;
  if (q.s) {
    const st = await db.getStudent(q.s);
    students = (await canSeeStudent(st)) ? [st] : [];
    h = st && halaqat.find((x) => x.id === st.halaqaId);
  } else {
    h = halaqat.find((x) => x.id === q.h) || halaqat[0];
    students = h ? (await visibleStudents({ halaqaId: h.id })).filter((s) => s.status === 'active').sort((a, b) => a.fullName.localeCompare(b.fullName, 'ar')) : [];
  }
  const hById = Object.fromEntries(halaqat.map((x) => [x.id, x]));
  const card = (s) => {
    const hh = hById[s.halaqaId];
    return `<div class="id-card">
      <div class="idc-top"><img src="icons/icon.svg" alt="" width="30" height="30"><b>${esc(settings.schoolName)}</b></div>
      <div class="idc-name">${esc(s.fullName)}</div>
      <div class="idc-row"><span>الحلقة</span><b>${esc(hh?.name || '')}</b></div>
      <div class="idc-row"><span>الأيام</span><b>${esc(hh ? daysText(hh.days) : '')}</b></div>
      <div class="idc-row"><span>التوقيت</span><b>${esc(hh ? (hh.startTime ? `${hh.startTime}–${hh.endTime || ''}` : periodName(hh.period)) : '')}</b></div>
      <div class="idc-row"><span>الرقم</span><b dir="ltr">${esc(s.id.slice(-6).toUpperCase())}</b></div>
      <div class="idc-foot">العام الدراسي ${esc(q.y || yearLabel())}</div>
    </div>`;
  };
  el.innerHTML = `${pageHead('بطاقات الطلاب', { back: q.s ? `#/students/${q.s}` : '#/more' })}
    <form class="card filters no-print" id="cf">
      ${q.s ? '' : `<label class="field"><span>الحلقة</span><select name="h">${options(halaqat.map((x) => ({ v: x.id, n: x.name })), h?.id)}</select></label>`}
      <label class="field"><span>العام الدراسي المكتوب على البطاقة</span><input name="y" value="${esc(q.y || yearLabel())}"></label>
      <button class="btn" type="button" id="prt">${icon('download')} طباعة (${students.length})</button>
      <p class="muted small">مقاس البطاقة 85×54 مم (مقاس بطاقة البنك)، 8 بطاقات في صفحة A4. للقصّ: اتبع الحواف المنقّطة.</p>
    </form>
    ${students.length ? `<div class="id-sheet print-area">${students.map(card).join('')}</div>` : empty('لا يوجد طلاب.')}`;
  const f = el.querySelector('#cf');
  f.onchange = () => (location.hash = `#/idcards?${new URLSearchParams({ ...(q.s ? { s: q.s } : {}), ...Object.fromEntries(new FormData(f)) })}`);
  el.querySelector('#prt').onclick = () => window.print();
}

function yearLabel(d = todayISO()) {
  const y = Number(d.slice(0, 4));
  return Number(d.slice(5, 7)) >= 9 ? `${y}/${y + 1}` : `${y - 1}/${y}`;
}
