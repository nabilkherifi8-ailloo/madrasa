// بطاقة الطالب: المحفوظ، خريطة الأحزاب، الحضور، السجلات، مراسلة الولي
import { db } from '../db.js';
import { canSeeStudent } from '../session.js';
import { esc, fmtShort, fmtDate, ageFrom, waLink, toIntlPhone } from '../utils.js';
import { gradeName, recTypeName, attName, genderName, statusName, resultName, ATT } from '../constants.js';
import { icon, toast, pageHead, empty, openSheet, confirmBox } from '../ui.js';
import { memorizedSet, summarize, amountText, THUMUNS, idx, shortPos, posLabel, hizbLabel, countRange, rangeThumuns } from '../quran.js';
import { absenceMessage, progressMessage, examMessage, hizbList } from './messages.js';

/** نسبة الحضور: (حاضر + متأخر) ÷ (كل الحصص − الغياب بعذر) */
export function attendanceStats(attDocs, studentId) {
  const c = { present: 0, absent: 0, excused: 0, late: 0 };
  const absences = [];
  for (const a of attDocs) {
    const st = a.records?.[studentId];
    if (!st) continue;
    c[st]++;
    if (st === 'absent' || st === 'excused') absences.push({ date: a.date, st, halaqaId: a.halaqaId });
  }
  const total = c.present + c.absent + c.excused + c.late;
  const denom = total - c.excused;
  const rate = denom > 0 ? Math.round(((c.present + c.late) / denom) * 100) : null;
  return { c, total, rate, absences };
}

export async function studentCardView(el, { params, query }) {
  const s = await db.getStudent(params[0]);
  if (!(await canSeeStudent(s))) {
    el.innerHTML = pageHead('بطاقة الطالب', { back: '#/students' }) + empty('الطالب غير موجود أو ليس لديك صلاحية عليه.');
    return;
  }
  const [halaqa, recs, exams, attDocs, settings, teachers] = await Promise.all([
    db.getHalaqa(s.halaqaId), db.listRecitations({ studentId: s.id }), db.listExams({ studentId: s.id }),
    db.listAttendance({ studentId: s.id }), db.getSettings(), db.listTeachers(),
  ]);
  const tName = Object.fromEntries(teachers.map((t) => [t.id, t.name]));
  const mem = memorizedSet(recs);
  const sum = summarize(mem);
  const att = attendanceStats(attDocs, s.id);
  const age = ageFrom(s.birthDate);
  const tab = query.tab || 'rec';

  const phoneOk = !!toIntlPhone(s.guardianPhone);
  const lastAbs = att.absences.find((a) => a.st === 'absent') || att.absences[0];
  const lastExam = exams[0];
  const waBtn = (label, text, ok, why) =>
    ok && phoneOk
      ? `<a class="btn wa" href="${esc(waLink(s.guardianPhone, text))}" target="_blank" rel="noopener">${icon('whatsapp')} ${label}</a>`
      : `<button class="btn wa" disabled title="${esc(phoneOk ? why : 'لا يوجد رقم هاتف صالح للولي')}">${icon('whatsapp')} ${label}</button>`;

  const mapCells = sum.counts
    .map((n, i) => {
      const h = i + 1;
      const cls = n === THUMUNS ? 'full' : n ? 'part' : '';
      return `<button type="button" class="hz ${cls}" data-h="${h}" style="--p:${(n / THUMUNS) * 100}%" aria-label="${hizbLabel(h)}: ${n} من 8">${h}</button>`;
    })
    .join('');

  const recRows = recs.length
    ? recs
        .map(
          (r) => `<div class="rec-row">
          <div class="rec-main">
            <b>${recTypeName(r.type)}</b> · <span class="pos-tag">${shortPos(r.from)}</span> ← <span class="pos-tag">${shortPos(r.to)}</span> <span class="muted">(${amountText(countRange(r.from, r.to))})</span>
            <div class="muted small">${fmtShort(r.date)}${r.note ? ` · ${esc(r.note)}` : ''}${r.teacherId && tName[r.teacherId] ? ` · ${esc(tName[r.teacherId])}` : ''}</div>
          </div>
          <span class="grade g-${r.grade}">${gradeName(r.grade)}${r.mark != null ? ` · ${r.mark}/${r.maxMark}` : ''}</span>
          <button class="icon-btn small" data-del-rec="${r.id}" aria-label="حذف">${icon('trash')}</button>
        </div>`
        )
        .join('')
    : empty('لا يوجد تسميع مسجّل.');

  const examRows = exams.length
    ? exams
        .map(
          (e) => `<a class="rec-row" href="#/exams/${e.id}">
          <div class="rec-main"><b>الأحزاب: ${hizbList(e.hizbs)}</b>
            <div class="muted small">${fmtShort(e.date)} · الممتحِن: ${esc(tName[e.examinerId] || '—')}${e.note ? ` · ${esc(e.note)}` : ''}</div></div>
          <span class="grade ${e.result === 'pass' ? 'g-excellent' : 'g-retake'}">${resultName(e.result)} · ${e.mark}/${e.maxMark}</span>
        </a>`
        )
        .join('')
    : empty('لا توجد اختبارات.');

  const attRows = attDocs.length
    ? attDocs
        .slice(0, 60)
        .map((a) => `<div class="rec-row"><div class="rec-main">${esc(fmtDate(a.date))}</div><span class="pill st-${a.records[s.id]}">${attName(a.records[s.id])}</span></div>`)
        .join('')
    : empty('لا يوجد حضور مسجّل.');

  el.innerHTML = `${pageHead('بطاقة الطالب', { back: '#/students', actions: `<a class="icon-btn" href="#/students/${s.id}/edit" aria-label="تعديل">${icon('edit')}</a>` })}
    <section class="card profile">
      <div class="profile-top">
        <span class="avatar big ${s.gender === 'f' ? 'f' : ''}">${esc(s.fullName.slice(0, 1))}</span>
        <div>
          <h2>${esc(s.fullName)}</h2>
          <div class="muted small">${esc(halaqa?.name || 'بدون حلقة')} · ${genderName(s.gender)}${age != null ? ` · ${age} سنة` : ''}</div>
          ${s.status !== 'active' ? `<span class="pill warn">${statusName(s.status)}</span>` : ''}
        </div>
      </div>
      <div class="btn-row">
        <a class="btn" href="#/recite?s=${s.id}">${icon('book')} تسميع</a>
        <a class="btn secondary" href="#/exams/new?s=${s.id}">${icon('award')} اختبار</a>
      </div>
    </section>

    <section class="card">
      <h3 class="card-title">المحفوظ</h3>
      <div class="big-num">${amountText(sum.thumuns)}</div>
      <div class="muted small">${sum.thumuns} ثمنًا من 480 · أحزاب مكتملة: ${sum.fullHizbs}</div>
      <div class="progress" role="progressbar" aria-valuemin="0" aria-valuemax="60" aria-valuenow="${(sum.thumuns / 8).toFixed(1)}">
        <div style="width:${sum.percent}%"></div><span>${sum.percent}%</span>
      </div>
      <div class="progress-scale"><span>0</span><span>30 حزبًا</span><span>60 حزبًا</span></div>
      <h4 class="sub-title">خريطة الأحزاب <small class="muted">(انقر على الحزب لعرض أثمانه)</small></h4>
      <div class="hizb-map" id="hmap">${mapCells}</div>
      <div class="legend"><span><i class="hz full"></i>مكتمل</span><span><i class="hz part" style="--p:50%"></i>جزئي</span><span><i class="hz"></i>لم يُحفظ</span></div>
    </section>

    <section class="card">
      <h3 class="card-title">الحضور</h3>
      <div class="att-rate">
        <div class="rate-circle" style="--r:${att.rate ?? 0}"><b>${att.rate == null ? '—' : att.rate + '%'}</b></div>
        <div class="att-counts">${ATT.map((a) => `<span class="sum st-${a.v}">${a.n}: <b>${att.c[a.v]}</b></span>`).join('')}
          <div class="muted small">من ${att.total} حصة مسجّلة. الغياب بعذر لا يُحتسب في النسبة.</div></div>
      </div>
    </section>

    <section class="card">
      <h3 class="card-title">مراسلة الولي عبر واتساب</h3>
      <div class="muted small">${esc(s.guardianName || 'الولي')}: ${s.guardianPhone ? `<a href="tel:${esc(s.guardianPhone.replace(/\s/g, ''))}" dir="ltr">${esc(s.guardianPhone)}</a>` : 'لا يوجد رقم'}</div>
      <div class="btn-row wrap">
        ${waBtn('غياب', lastAbs ? absenceMessage(s, halaqa, lastAbs.date, settings) : '', !!lastAbs, 'لا يوجد غياب مسجّل')}
        ${waBtn('تقدّم', progressMessage(s, sum, recs[0], att.rate, settings), true, '')}
        ${waBtn('اختبار', lastExam ? examMessage(s, lastExam, settings) : '', !!lastExam, 'لا يوجد اختبار مسجّل')}
      </div>
      ${lastAbs ? `<div class="muted small">رسالة الغياب عن آخر غياب: ${esc(fmtShort(lastAbs.date))}</div>` : ''}
    </section>

    <section class="card">
      <div class="tabs" id="tabs">
        <button data-t="rec" class="${tab === 'rec' ? 'on' : ''}">التسميع (${recs.length})</button>
        <button data-t="exam" class="${tab === 'exam' ? 'on' : ''}">الاختبارات (${exams.length})</button>
        <button data-t="att" class="${tab === 'att' ? 'on' : ''}">الحضور (${attDocs.length})</button>
      </div>
      <div class="tab-body" data-b="rec" ${tab === 'rec' ? '' : 'hidden'}>${recRows}</div>
      <div class="tab-body" data-b="exam" ${tab === 'exam' ? '' : 'hidden'}>${examRows}</div>
      <div class="tab-body" data-b="att" ${tab === 'att' ? '' : 'hidden'}>${attRows}</div>
    </section>

    <section class="card info">
      <h3 class="card-title">معلومات</h3>
      <dl>
        <dt>تاريخ الميلاد</dt><dd>${esc(s.birthDate ? fmtShort(s.birthDate) : '—')}</dd>
        <dt>تاريخ التسجيل</dt><dd>${esc(s.enrollDate ? fmtShort(s.enrollDate) : '—')}</dd>
        <dt>اسم الولي</dt><dd>${esc(s.guardianName || '—')}</dd>
        <dt>الحالة</dt><dd>${statusName(s.status)}</dd>
        <dt>ملاحظات</dt><dd>${esc(s.notes || '—')}</dd>
      </dl>
    </section>`;

  el.querySelector('#tabs').onclick = (e) => {
    const b = e.target.closest('button'); if (!b) return;
    el.querySelectorAll('#tabs button').forEach((x) => x.classList.toggle('on', x === b));
    el.querySelectorAll('.tab-body').forEach((x) => (x.hidden = x.dataset.b !== b.dataset.t));
    history.replaceState(null, '', `#/students/${s.id}?tab=${b.dataset.t}`);
  };

  el.querySelector('#hmap').onclick = (e) => {
    const b = e.target.closest('.hz'); if (!b) return;
    const h = Number(b.dataset.h);
    const rows = [];
    for (let t = 1; t <= THUMUNS; t++) {
      const ok = mem.has(idx(h, t));
      const last = recs.find((r) => r.type === 'hifz' && r.grade !== 'retake' && rangeThumuns(r.from, r.to).includes(idx(h, t)));
      rows.push(`<div class="thumun-row ${ok ? 'ok' : ''}">
        <span>${ok ? icon('check') : '<span class="dot"></span>'}</span>
        <span class="grow">${esc(posLabel({ hizb: h, thumun: t }))}</span>
        <small class="muted">${last ? fmtShort(last.date) : ''}</small></div>`);
    }
    openSheet(`<h2>${hizbLabel(h)}</h2><div class="muted small">${sum.counts[h - 1]} من 8 أثمان محفوظة</div><div class="list">${rows.join('')}</div>
      <div class="sheet-actions"><button class="btn grow" data-close>إغلاق</button></div>`);
  };

  el.querySelectorAll('[data-del-rec]').forEach((b) =>
    b.addEventListener('click', async () => {
      if (!(await confirmBox('حذف هذا التسميع؟'))) return;
      await db.deleteRecitation(b.dataset.delRec);
      toast('تم الحذف');
      studentCardView(el, { params, query: { tab: 'rec' } });
    })
  );
}
