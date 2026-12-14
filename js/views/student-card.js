// بطاقة الطالب: المحفوظ، خريطة الأحزاب، الحضور، السجلات، مراسلة الولي
import { db } from '../db.js';
import { ringAvatar, orn } from '../look.js';
import { studentSummary, monthlySeries, barChart, attCalendar } from '../insights.js';
import { canSeeStudent, currentUser } from '../session.js';
import { esc, fmtShort, fmtDate, ageFrom, waLink, toIntlPhone, todayISO, addDays } from '../utils.js';
import { gradeName, recTypeName, attName, genderName, statusName, resultName, ATT, mistakeName, leaveReasonName, behaviorName } from '../constants.js';
import { icon, toast, pageHead, empty, openSheet, numOptions } from '../ui.js';
import { goalStatus, goalStateName, newThumuns, monthRange, thisMonth, prevMonth, monthName, reviewState, weekPlanStatus, mistakeStats } from '../stats.js';
import { memorizedSet, memorizedFor, summarize, amountText, THUMUNS, HIZBS, TOTAL, idx, shortPos, posLabel, hizbLabel, countRange, rangeThumuns, thumunName, thumunRef, needsVerify } from '../quran.js';
import { openRecitationForm } from './recite-form.js';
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
  const mem = memorizedFor(s, recs);
  const prior = new Set(s.priorThumuns || []);
  const recMem = memorizedSet(recs);
  const sum = summarize(mem);
  const att = attendanceStats(attDocs, s.id);
  const { from: mFrom, to: mTo } = monthRange(thisMonth());
  const goal = goalStatus(Number(s.monthlyGoal) || 0, newThumuns(recs, mFrom, mTo).size);
  const week = weekPlanStatus(Number(s.weeklyGoal) || 0, recs);
  const cycle = Number(settings.reviewCycleDays) || 30;
  const rev = reviewState(memorizedFor(s, recs), recs);
  const stale = rev.filter((r) => r.days > cycle);
  const mst = mistakeStats(recs, addDays(todayISO(), -90));
  const summary = studentSummary(s, recs, attDocs, { staleCount: stale.length });
  const series = monthlySeries(recs);
  let calYm = thisMonth();
  const behCount = {};
  attDocs.slice(0, 30).forEach((a) => { const b = a.behavior?.[s.id]; if (b) behCount[b] = (behCount[b] || 0) + 1; });
  const age = ageFrom(s.birthDate);
  const tab = query.tab || 'rec';

  const phoneOk = !!toIntlPhone(s.guardianPhone);
  const lastAbs = att.absences.find((a) => a.st === 'absent') || att.absences[0];
  const lastExam = exams[0];
  const waBtn = (label, text, ok, why) =>
    ok && phoneOk
      ? `<a class="btn wa" href="${esc(waLink(s.guardianPhone, text))}" target="_blank" rel="noopener">${icon('whatsapp')} ${label}</a>`
      : `<button class="btn wa" disabled title="${esc(phoneOk ? why : 'لا يوجد رقم هاتف صالح للولي')}">${icon('whatsapp')} ${label}</button>`;

  const revDays = new Map(rev.map((r) => [r.hizb, r.days]));
  const mapCells = sum.counts
    .map((n, i) => {
      const h = i + 1;
      // المكتمل: داكن إن رُوجع ضمن الدورة، وفاتح بإطار ذهبي إن تأخرت مراجعته
      const stale = n === THUMUNS && !(revDays.get(h) <= cycle);
      const cls = n === THUMUNS ? (stale ? 'full stale' : 'full') : n ? 'part' : '';
      return `<button type="button" class="hz ${cls}" data-h="${h}" style="--p:${(n / THUMUNS) * 100}%" aria-label="${hizbLabel(h)}: ${n} من 8${stale ? '، يحتاج مراجعة' : ''}">${h}</button>`;
    })
    .join('');

  const recRows = recs.length
    ? recs
        .map(
          (r) => `<div class="rec-row" data-edit-rec="${r.id}" role="button" tabindex="0">
          <div class="rec-main">
            <b>${recTypeName(r.type)}</b> · <span class="pos-tag">${shortPos(r.from)}</span> ← <span class="pos-tag">${shortPos(r.to)}</span> <span class="muted">(${amountText(countRange(r.from, r.to))})</span>
            <div class="muted small">${fmtShort(r.date)}${r.note ? ` · ${esc(r.note)}` : ''}${r.teacherId && tName[r.teacherId] ? ` · ${esc(tName[r.teacherId])}` : ''}</div>
          </div>
          <span class="grade g-${r.grade}">${gradeName(r.grade)}${r.mark != null ? ` · ${r.mark}/${r.maxMark}` : ''}</span>
          <span class="icon-btn small" aria-hidden="true">${icon('edit')}</span>
        </div>`
        )
        .join('')
    : empty('لا يوجد تسميع مسجّل بعد.', s.status === 'active' ? `<a class="btn" href="#/recite?s=${s.id}">تسجيل أول تسميع</a>` : '');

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
    : empty('لا توجد اختبارات بعد.', '', 'award');

  const attRows = attDocs.length
    ? attDocs
        .slice(0, 60)
        .map((a) => `<div class="rec-row"><div class="rec-main">${esc(fmtDate(a.date))}</div><span class="pill st-${a.records[s.id]}">${attName(a.records[s.id])}</span></div>`)
        .join('')
    : empty('لا يوجد حضور مسجّل بعد.', '', 'check');

  el.innerHTML = `${pageHead('بطاقة الطالب', { back: '#/students', actions: `<a class="icon-btn" href="#/students/${s.id}/edit" aria-label="تعديل">${icon('edit')}</a>` })}
    <section class="profile-hero">
      <div class="profile-top">
        ${ringAvatar(s.fullName, (mem.size / 480) * 100, { cls: `big ${s.gender === 'f' ? 'f' : ''}`, size: 'big' })}
        <div class="grow">
          <h2>${esc(s.fullName)}</h2>
          <div class="ph-sub">${esc(halaqa?.name || 'بدون حلقة')} · ${genderName(s.gender)}${age != null ? ` · ${age} سنة` : ''}</div>
          <div class="ph-chips">
            <span class="ph-chip">${icon('book')} ${sum.percent}% من القرآن</span>
            ${s.status !== 'active' ? `<span class="ph-chip warn">${statusName(s.status)}</span>` : ''}
          </div>
        </div>
      </div>
      <div class="ph-actions">
        <a class="ph-act" href="#/recite?s=${s.id}">${icon('book')}<span>تسميع</span></a>
        <a class="ph-act" href="#/exams/new?s=${s.id}">${icon('award')}<span>اختبار</span></a>
        <a class="ph-act" href="#/reports?r=monthly&h=${s.halaqaId}&s=${s.id}">${icon('chart')}<span>التقرير الشهري</span></a>
        <button class="ph-act" type="button" id="docsBtn">${icon('file')}<span>الوثائق</span></button>
      </div>
    </section>
    ${summary ? `<p class="summary-line">${icon('info')} <span>${esc(summary)}</span></p>` : ''}

    <section class="card">
      <h3 class="card-title">المحفوظ</h3>
      <div class="big-num">${amountText(sum.thumuns)}</div>
      <div class="muted small">${sum.thumuns} ثمنًا من 480 · أحزاب مكتملة: ${sum.fullHizbs}${prior.size ? ` · منه محفوظ سابق: ${amountText(prior.size)}` : ''}</div>
      <div class="progress" role="progressbar" aria-valuemin="0" aria-valuemax="60" aria-valuenow="${(sum.thumuns / 8).toFixed(1)}">
        <div style="width:${sum.percent}%"></div><span>${sum.percent}%</span>
      </div>
      <div class="progress-scale"><span>0</span><span>30 حزبًا</span><span>60 حزبًا</span></div>
      ${goal ? `<div class="goal-box g-${goal.state}"><b>هدف هذا الشهر: ${amountText(goal.goal)}</b>
        <span>أنجز ${goal.done ? amountText(goal.done) : 'لا شيء بعد'} — ${goalStateName(goal.state)}</span>
        <div class="progress thin"><div style="width:${goal.pct}%"></div></div></div>` : ''}
      ${week ? `<div class="goal-box g-${week.state}"><b>خطة هذا الأسبوع: ${amountText(week.goal)}</b>
        <span>أنجز منذ السبت: ${week.done ? amountText(week.done) : 'لا شيء بعد'}</span>
        <div class="progress thin"><div style="width:${week.pct}%"></div></div></div>` : ''}
      <h4 class="sub-title">خريطة الأحزاب <small class="muted">(انقر على الحزب لعرض أثمانه)</small></h4>
      <div class="hizb-map" id="hmap">${mapCells}</div>
      <div class="legend"><span><i class="hz full"></i>مكتمل ومُراجَع</span><span><i class="hz full stale"></i>مكتمل، تأخرت مراجعته</span><span><i class="hz part" style="--p:50%"></i>جزئي</span><span><i class="hz"></i>لم يُحفظ</span></div>
      <button class="btn ghost small prior-btn" id="priorBtn" type="button">${icon('edit')} المحفوظ السابق (قبل التسجيل)${prior.size ? `: ${amountText(prior.size)}` : ''}</button>
    </section>

    ${rev.length ? `<section class="card">
      <h3 class="card-title">المراجعة <small class="muted">(دورة ${cycle} يومًا)</small></h3>
      ${stale.length ? `<div class="warn-text small"><b>${stale.length}</b> ${stale.length === 1 ? 'حزب لم يُراجَع' : 'أحزاب لم تُراجَع'} منذ أكثر من ${cycle} يومًا</div>` : '<div class="ok-text small">كل المحفوظ رُوجع ضمن الدورة ✔</div>'}
      <div class="rev-list">${rev.slice(0, 8).map((r) => `<span class="rev-chip ${r.days > cycle ? 'stale' : ''}">ح${r.hizb} <small>${r.last ? (r.days === 0 ? 'اليوم' : `${r.days} يومًا`) : 'لم يُسمَّع'}</small></span>`).join('')}</div>
      <a class="btn ghost small" href="#/recite?s=${s.id}&type=review&h2=${rev[0].hizb}">${icon('book')} مراجعة الحزب ${rev[0].hizb} الآن</a>
    </section>` : ''}

    ${mst.byType.length || mst.hardHizbs.length || Object.keys(behCount).length ? `<section class="card">
      <h3 class="card-title">نقاط تحتاج عناية <small class="muted">(آخر 3 أشهر)</small></h3>
      ${mst.byType.length ? `<div class="small">الأخطاء: ${mst.byType.map(([k, n]) => `<span class="pill">${mistakeName(k)} ${n}</span>`).join(' ')}</div>` : ''}
      ${mst.hardHizbs.length ? `<div class="small">الأحزاب الأصعب عليه: ${mst.hardHizbs.map((x) => `<b>ح${x.hizb}</b>`).join('، ')}</div>` : ''}
      ${Object.keys(behCount).length ? `<div class="small">السلوك (آخر 30 حصة): ${Object.entries(behCount).map(([k, n]) => `${behaviorName(k)} ${n}`).join(' · ')}</div>` : ''}
    </section>` : ''}

    ${series.some((x) => x.n) ? `<section class="card">
      <h3 class="card-title">الحفظ الجديد شهريًا <small class="muted">(بالأثمان، آخر 6 أشهر)</small></h3>
      ${barChart(series)}
    </section>` : ''}

    <section class="card">
      <h3 class="card-title">الحضور</h3>
      <div class="att-rate">
        <div class="rate-circle" style="--r:${att.rate ?? 0}"><b>${att.rate == null ? '—' : att.rate + '%'}</b></div>
        <div class="att-counts">${ATT.map((a) => `<span class="sum st-${a.v}">${a.n}: <b>${att.c[a.v]}</b></span>`).join('')}
          <div class="muted small">من ${att.total} حصة مسجّلة. الغياب بعذر لا يُحتسب في النسبة.</div></div>
      </div>
      ${att.total ? `<div class="cal-nav"><button type="button" class="icon-btn" id="calPrev" aria-label="الشهر السابق">${icon('back')}</button><b id="calTitle">${esc(monthName(calYm))}</b><button type="button" class="icon-btn" id="calNext" aria-label="الشهر التالي" disabled>${icon('back', 'flip')}</button></div>
      <div id="cal">${attCalendar(attDocs, s.id, calYm)}</div>
      <div class="legend cal-legend">${ATT.map((a) => `<span><i class="cal-c st-${a.v}"></i>${a.n}</span>`).join('')}</div>` : ''}
    </section>

    ${orn()}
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
        <dt>الحالة</dt><dd>${statusName(s.status)}${s.status === 'inactive' && s.leftAt ? ` منذ ${esc(fmtShort(s.leftAt))}` : ''}${s.status === 'graduated' && s.graduatedAt ? ` — ختم في ${esc(fmtShort(s.graduatedAt))}` : ''}</dd>
        ${s.status === 'inactive' && s.leaveReason ? `<dt>سبب الانقطاع</dt><dd>${leaveReasonName(s.leaveReason)}${s.leaveNote ? ` — ${esc(s.leaveNote)}` : ''}</dd>` : ''}
        <dt>ملاحظات</dt><dd>${esc(s.notes || '—')}</dd>
        ${s.updatedBy ? `<dt>آخر تعديل</dt><dd>${esc(tName[s.updatedBy] || '—')} · ${esc(fmtShort((s.updatedAt || '').slice(0, 10)))}</dd>` : ''}
        ${s.priorBy ? `<dt>المحفوظ السابق</dt><dd>صرّح به ${esc(tName[s.priorBy] || '—')} · ${esc(fmtShort(s.priorAt))}</dd>` : ''}
      </dl>
    </section>`;

  const calGo = (ym) => {
    calYm = ym;
    el.querySelector('#cal').innerHTML = attCalendar(attDocs, s.id, ym);
    el.querySelector('#calTitle').textContent = monthName(ym);
    el.querySelector('#calNext').disabled = ym >= thisMonth();
  };
  el.querySelector('#calPrev')?.addEventListener('click', () => calGo(prevMonth(calYm)));
  el.querySelector('#calNext')?.addEventListener('click', () => {
    const [y, m] = calYm.split('-').map(Number);
    calGo(m === 12 ? `${y + 1}-01` : `${y}-${String(m + 1).padStart(2, '0')}`);
  });
  el.querySelector('#docsBtn').onclick = () => {
    const it = (href, ic, t, sub) => `<a class="list-item" href="${href}" data-close><span class="avatar soft">${icon(ic)}</span><span class="li-main"><b>${t}</b><small>${sub}</small></span>${icon('back', 'flip')}</a>`;
    openSheet(`<h2>الوثائق</h2><p class="muted small">${esc(s.fullName)}</p><div class="list">
      ${it(`#/certificate/${s.id}`, 'award', 'شهادة تقدير', 'عند إتمام كل 5 أحزاب أو الختمة')}
      ${it(`#/doc/new?s=${s.id}&t=enroll`, 'file', 'شهادة تسجيل', 'تثبت أنه مسجّل في المدرسة')}
      ${it(`#/doc/new?s=${s.id}&t=attend`, 'file', 'شهادة مواظبة', 'نسبة الحضور في فترة تختارها')}
      ${it(`#/idcards?s=${s.id}`, 'idcard', 'بطاقة الطالب', 'للطباعة بمقاس البطاقة البنكية')}
    </div>`);
  };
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
      const isPrior = !last && prior.has(idx(h, t));
      rows.push(`<div class="thumun-row ${ok ? 'ok' : ''}">
        <span>${ok ? icon('check') : '<span class="dot"></span>'}</span>
        <span class="grow"><b class="t-no">${t}</b> <span class="q-text">${esc(thumunName(h, t) || `الثمن ${t}`)}</span><small class="muted t-ref">${esc(thumunRef(h, t))}${needsVerify(h, t) ? ' · للمراجعة' : ''}</small></span>
        <small class="muted">${last ? fmtShort(last.date) : isPrior ? 'محفوظ سابق' : ''}</small></div>`);
    }
    openSheet(`<h2>${hizbLabel(h)}</h2><div class="muted small">${sum.counts[h - 1]} من 8 أثمان محفوظة</div><div class="list">${rows.join('')}</div>
      <div class="sheet-actions"><button class="btn grow" data-close>إغلاق</button></div>`);
  };

  const reload = () => studentCardView(el, { params, query: { tab: 'rec' } });
  el.querySelectorAll('[data-edit-rec]').forEach((row) =>
    row.addEventListener('click', () => {
      const r = recs.find((x) => x.id === row.dataset.editRec);
      if (r) openRecitationForm({ student: s, recs, existing: r, onSaved: reload });
    })
  );
  el.querySelector('#priorBtn').onclick = () => openPriorEditor(s, recMem, reload);
}

/** المحفوظ السابق: يحدّده المعلم بالنقر على الأحزاب والأثمان */
function openPriorEditor(s, recMem, onSaved) {
  const sel = new Set(s.priorThumuns || []);
  let cur = 0; // الحزب المفتوح للتفصيل
  const { el: box, close } = openSheet(`
    <h2>المحفوظ السابق: ${esc(s.fullName)}</h2>
    <p class="muted small">ما كان الطالب يحفظه قبل التسجيل في المدرسة، بتصريح المعلم. انقر على الحزب لتحديده كاملًا أو لإلغائه، أو افتح أثمانه لتحديد جزء منه.</p>
    <div class="field-row range-pick">
      <span>من</span><select id="pA">${numOptions(1, HIZBS, 1)}</select>
      <span>إلى</span><select id="pB">${numOptions(1, HIZBS, 1)}</select>
      <button type="button" class="btn small secondary" id="pAdd">إضافة</button>
      <button type="button" class="btn small ghost" id="pDel">إزالة</button>
    </div>
    <div class="hizb-map" id="pmap"></div>
    <div class="legend"><span><i class="hz full"></i>محفوظ سابق</span><span><i class="hz memo-rec"></i>مسجَّل في التسميع</span></div>
    <div id="pdetail"></div>
    <div class="muted small" id="pcount"></div>
    <div class="sheet-actions">
      <button type="button" class="btn ghost" data-close>إلغاء</button>
      <button type="button" class="btn big grow" id="pSave">${icon('check')} حفظ</button>
    </div>`);
  const $ = (q) => box.querySelector(q);
  const cnt = (h) => { let n = 0; for (let t = 1; t <= THUMUNS; t++) if (sel.has(idx(h, t))) n++; return n; };
  const recCnt = (h) => { let n = 0; for (let t = 1; t <= THUMUNS; t++) if (recMem.has(idx(h, t))) n++; return n; };
  const setHizb = (h, on) => { for (let t = 1; t <= THUMUNS; t++) on ? sel.add(idx(h, t)) : sel.delete(idx(h, t)); };
  const draw = () => {
    $('#pmap').innerHTML = Array.from({ length: HIZBS }, (_, i) => {
      const h = i + 1, n = cnt(h);
      return `<button type="button" class="hz ${n === THUMUNS ? 'full' : n ? 'part' : ''} ${recCnt(h) === THUMUNS ? 'memo-rec' : ''} ${cur === h ? 'cur' : ''}" data-h="${h}" style="--p:${(n / THUMUNS) * 100}%">${h}</button>`;
    }).join('');
    $('#pdetail').innerHTML = cur
      ? `<div class="card prior-detail"><b>أثمان الحزب ${cur}</b>
          <div class="chips">${Array.from({ length: THUMUNS }, (_, k) => `<label class="chip"><input type="checkbox" data-t="${k + 1}" ${sel.has(idx(cur, k + 1)) ? 'checked' : ''}><span>الثمن ${k + 1}</span></label>`).join('')}</div>
          <button type="button" class="btn ghost small" id="pClose">إغلاق التفصيل</button></div>`
      : '';
    $('#pcount').textContent = `المجموع: ${amountText(sel.size)}`;
  };
  draw();
  $('#pmap').addEventListener('click', (e) => {
    const b = e.target.closest('.hz'); if (!b) return;
    const h = Number(b.dataset.h);
    const n = cnt(h);
    if (cur === h || n === 0 || n === THUMUNS) setHizb(h, n !== THUMUNS);
    cur = h;
    draw();
  });
  $('#pdetail').addEventListener('change', (e) => {
    const t = Number(e.target.dataset.t); if (!t) return;
    e.target.checked ? sel.add(idx(cur, t)) : sel.delete(idx(cur, t));
    draw();
  });
  $('#pdetail').addEventListener('click', (e) => { if (e.target.id === 'pClose') { cur = 0; draw(); } });
  const range = (on) => {
    let a = +$('#pA').value, b = +$('#pB').value;
    if (a > b) [a, b] = [b, a];
    for (let h = a; h <= b; h++) setHizb(h, on);
    draw();
  };
  $('#pAdd').onclick = () => range(true);
  $('#pDel').onclick = () => range(false);
  $('#pSave').onclick = async () => {
    const priorThumuns = [...sel].filter((i) => i >= 0 && i < TOTAL).sort((a, b) => a - b);
    await db.saveStudent({ ...s, priorThumuns, priorBy: currentUser()?.id || '', priorAt: todayISO() });
    close();
    toast('تم حفظ المحفوظ السابق ✔');
    onSaved();
  };
}
