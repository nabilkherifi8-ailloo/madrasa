// شهادة إتمام حفظ (للطباعة أو PDF)
import { db } from '../db.js';
import { logoImg } from '../brand.js';
import { canSeeStudent } from '../session.js';
import { esc, fmtDate, todayISO } from '../utils.js';
import { icon, pageHead, empty, options } from '../ui.js';
import { memorizedFor, amountText } from '../quran.js';
import { milestones } from '../stats.js';
import { issueDoc } from './docs.js';

export async function certificateView(el, { params, query }) {
  const s = await db.getStudent(params[0]);
  if (!(await canSeeStudent(s))) {
    el.innerHTML = pageHead('شهادة', { back: '#/students' }) + empty('الطالب غير موجود أو ليس لديك صلاحية عليه.');
    return;
  }
  const [recs, settings, halaqa, teachers] = await Promise.all([
    db.listRecitations({ studentId: s.id }), db.getSettings(), db.getHalaqa(s.halaqaId), db.listTeachers(),
  ]);
  const teacher = teachers.find((t) => t.id === halaqa?.teacherId);
  const total = memorizedFor(s, recs).size;
  const ms = milestones(total);
  const choices = [
    ...ms.map((m) => ({ v: String(m.hizbs), n: m.label })),
    { v: 'total', n: `كل المحفوظ حاليًا: ${amountText(total)}` },
  ];
  const sel = choices.some((c) => c.v === query.m) ? query.m : choices[0].v;
  const f = s.gender === 'f';
  const amount = sel === 'total' ? amountText(total)
    : sel === '60' ? 'القرآن الكريم كاملًا'
    : sel === '30' ? 'نصف القرآن الكريم (30 حزبًا)'
    : `${ms.find((m) => String(m.hizbs) === sel)?.label} من القرآن الكريم`;
  const date = query.d || todayISO();

  el.innerHTML = `${pageHead('شهادة تقدير', { back: `#/students/${s.id}` })}
    <form class="card filters no-print" id="cf">
      <label class="field"><span>المناسبة</span><select name="m">${options(choices, sel)}</select></label>
      <label class="field"><span>تاريخ الشهادة</span><input type="date" name="d" value="${esc(date)}"></label>
      <p class="muted small">المحفوظ يشمل «المحفوظ السابق» الذي صرّح به المعلم. للحفظ PDF: «طباعة» ثم «حفظ بتنسيق PDF» (يُفضَّل الوضع الأفقي).</p>
      <div class="btn-row wrap">
        <button class="btn" type="button" id="issue">${icon('check')} إصدار برقم تسلسلي وطباعة</button>
        <button class="btn ghost" type="button" data-print>${icon('download')} طباعة دون أرشفة</button>
      </div>
      ${query.serial ? `<p class="ok-text small">سُجّلت في أرشيف الوثائق برقم <b dir="ltr">${esc(query.serial)}</b></p>` : ''}
    </form>
    <div class="print-area">
      <article class="certificate">
        <div class="cert-in">
          ${logoImg(settings, 64)}
          <div class="cert-school">${esc(settings.schoolName)}</div>
          <h2 class="cert-title">شهادة تقدير</h2>
          <p class="cert-text">تشهد إدارة ${esc(settings.schoolName)} بأنّ ${f ? 'الطالبة' : 'الطالب'}</p>
          <div class="cert-name">${esc(s.fullName)}</div>
          <p class="cert-text">${f ? 'قد أتمّت' : 'قد أتمّ'} حفظ <b>${esc(amount)}</b><br>برواية ورش عن نافع${halaqa ? `، في ${esc(halaqa.name)}` : ''}.</p>
          <p class="cert-dua">نسأل الله أن ${f ? 'يجعلها' : 'يجعله'} من أهل القرآن الذين هم أهل الله وخاصّته.</p>
          <div class="cert-date">${esc(fmtDate(date, { day: 'numeric', month: 'long', year: 'numeric' }))}</div>
          ${query.serial ? `<div class="cert-serial">رقم الشهادة: <span dir="ltr">${esc(query.serial)}</span></div>` : ''}
          <footer class="cert-sign"><div>المعلم<br><small>${esc(teacher?.name || '')}</small></div><div>المدير</div></footer>
        </div>
      </article>
    </div>`;
  const form = el.querySelector('#cf');
  form.onchange = () => (location.hash = `#/certificate/${s.id}?${new URLSearchParams(new FormData(form))}`);
  el.querySelector('[data-print]').onclick = () => window.print();
  el.querySelector('#issue').onclick = async () => {
    const d = await issueDoc({ type: 'hifz', student: s, title: amount, data: { m: sel, d: date } });
    location.hash = `#/certificate/${s.id}?${new URLSearchParams({ m: sel, d: date, serial: d.serial })}`;
    setTimeout(() => window.print(), 500);
  };
}
