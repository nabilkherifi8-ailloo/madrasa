// وضع الحلقة: شاشة واحدة أثناء الدرس — الحضور والسلوك والتسميع لكل طالب بترتيب الدور
import { db } from '../db.js';
import { hColor, ringAvatar } from '../look.js';
import { currentUser, visibleHalaqat } from '../session.js';
import { esc, todayISO, fmtDate, addDays, timeRange } from '../utils.js';
import { ATT, BEHAVIOR, behaviorName, nextBehavior, periodName, gradeName } from '../constants.js';
import { icon, toast, pageHead, empty, buzz } from '../ui.js';
import { memorizedFor, amountText, inferDesc, shortPos } from '../quran.js';
import { holidayOn } from '../stats.js';
import { getLastHalaqa, setLastHalaqa } from '../memory.js';
import { navigate } from '../app.js';
import { openRecitationForm } from './recite-form.js';
import { bindLongPress } from './quick-menu.js';

const SHORT = { present: 'ح', absent: 'غ', excused: 'ع', late: 'م' };
const toMin = (t) => (t && /^\d{1,2}:\d{2}$/.test(t) ? Number(t.split(':')[0]) * 60 + Number(t.split(':')[1]) : null);
const nowMin = () => { const d = new Date(); return d.getHours() * 60 + d.getMinutes(); };

/** نص «منذ كم يوم» لآخر تسميع */
function sinceText(date, today) {
  if (!date) return 'لم يسمّع بعد';
  let n = 0;
  for (let d = date; d < today && n < 400; d = addDays(d, 1)) n++;
  return n === 0 ? 'اليوم' : n === 1 ? 'أمس' : n === 2 ? 'منذ يومين' : n <= 10 ? `منذ ${n} أيام` : `منذ ${n} يومًا`;
}

/** حالة الوقت: قبل البداية، أثناءها، بعد النهاية */
export function timeState(h, m = nowMin()) {
  const s = toMin(h.startTime), e = toMin(h.endTime);
  if (s == null) return null;
  if (m < s) return { state: 'before', text: `تبدأ بعد ${s - m} دقيقة` };
  if (e != null && m <= e) return { state: 'during', text: `بقي ${e - m} دقيقة` };
  return { state: 'after', text: e != null ? 'انتهى وقت الحلقة' : `بدأت منذ ${m - s} دقيقة` };
}

export async function liveView(el, { query, isCurrent }) {
  const halaqat = await visibleHalaqat();
  if (!halaqat.length) { el.innerHTML = pageHead('وضع الحلقة') + empty('لا توجد حلقات متاحة لك.'); return; }
  const today = todayISO();
  const wd = new Date().getDay();
  const halaqa = halaqat.find((h) => h.id === query.h);
  if (!halaqa && !query.pick) {
    const last = halaqat.find((h) => h.id === getLastHalaqa()) || (halaqat.length === 1 ? halaqat[0] : null);
    if (last) { navigate(`#/live?h=${last.id}`, { replace: true }); return; }
  }
  if (halaqa) setLastHalaqa(halaqa.id);

  if (!halaqa) {
    const sorted = [...halaqat].sort((a, b) => Number(b.days?.includes(wd)) - Number(a.days?.includes(wd)) || (a.startTime || '').localeCompare(b.startTime || ''));
    el.innerHTML = `${pageHead('وضع الحلقة', { back: '#/' })}
      <p class="muted">شاشة واحدة أثناء الدرس: الحضور والسلوك والتسميع لكل طالب. اختر الحلقة:</p>
      <div class="list">${sorted.map((h) => `<a class="list-item hc-stripe" style="--hc:${hColor(h)}" href="#/live?h=${h.id}">
          <span class="li-main"><b>${esc(h.name)}</b><small>${periodName(h.period)}${h.startTime ? ` · ${timeRange(h)}` : ''}</small></span>
          ${h.days?.includes(wd) ? '<span class="pill ok">اليوم</span>' : ''}${icon('back', 'flip')}</a>`).join('')}</div>`;
    return;
  }

  const settings = await db.getSettings();
  const hol = holidayOn(settings, today);
  const students = (await db.listStudents({ halaqaId: halaqa.id })).filter((s) => s.status === 'active');
  let existing = await db.getAttendance(halaqa.id, today);
  const records = {};
  students.forEach((s) => (records[s.id] = existing?.records?.[s.id] || 'present'));
  const behavior = { ...(existing?.behavior || {}) };
  let attSaved = !!existing;

  const recsBy = new Map();
  await Promise.all(students.map(async (s) => recsBy.set(s.id, await db.listRecitations({ studentId: s.id }))));
  let dv = 0, av = 0;
  students.forEach((s) => { const d = inferDesc(recsBy.get(s.id)); if (d === true) dv++; else if (d === false) av++; });
  const halaqaDesc = dv > av;

  const doneToday = (sid) => (recsBy.get(sid) || []).filter((r) => r.date === today);
  const lastDate = (sid) => (recsBy.get(sid) || [])[0]?.date || '';
  const isOut = (sid) => ['absent', 'excused'].includes(records[sid]);
  /** ترتيب الدور: من لم يسمّع منذ أطول مدة أولًا، ثم من سمّع اليوم، ثم الغائبون */
  const ordered = () => {
    const rank = (s) => (isOut(s.id) ? 2 : doneToday(s.id).length ? 1 : 0);
    return [...students].sort((a, b) => rank(a) - rank(b) || lastDate(a.id).localeCompare(lastDate(b.id)) || a.fullName.localeCompare(b.fullName, 'ar'));
  };
  const queue = () => ordered().filter((s) => !isOut(s.id) && !doneToday(s.id).length);

  // الحفظ التلقائي للحضور بعد التأكيد الأول
  let saveT = null;
  const persist = async () => {
    const beh = Object.fromEntries(Object.entries(behavior).filter(([, v]) => v));
    existing = await db.saveAttendance({ halaqaId: halaqa.id, date: today, records: { ...records }, behavior: beh, takenBy: currentUser()?.id });
    attSaved = true;
    const st = el.querySelector('#saveState');
    if (st) st.innerHTML = `${icon('check')} محفوظ تلقائيًا`;
  };
  const changed = () => {
    if (!attSaved) { drawHead(); return; }
    const st = el.querySelector('#saveState');
    if (st) st.textContent = 'جارٍ الحفظ…';
    clearTimeout(saveT);
    saveT = setTimeout(persist, 700);
  };

  const row = (s) => {
    const recs = recsBy.get(s.id) || [];
    const done = doneToday(s.id);
    const st = records[s.id];
    const bh = behavior[s.id];
    const sum = memorizedFor(s, recs).size;
    const last = recs[0];
    return `<article class="live-row st-${st} ${done.length ? 'done' : ''}" data-id="${s.id}">
      <div class="lr-top">
        ${ringAvatar(s.fullName, (sum / 480) * 100, { cls: 'soft' })}
        <button class="lr-main" type="button" data-act="recite" data-sid="${s.id}">
          <b>${esc(s.fullName)}</b>
          <small>${sum ? amountText(sum) : 'لم يبدأ'} · ${done.length ? `<span class="ok-text">${icon('check')} ${done.map((r) => `${r.type === 'hifz' ? 'حفظ' : 'مراجعة'} ${gradeName(r.grade)}`).join(' + ')}</span>` : `آخر تسميع: ${sinceText(last?.date, today)}${last ? ` (${esc(shortPos(last.to))})` : ''}`}</small>
        </button>
        <button class="btn small ${done.length ? 'ghost' : ''} lr-go" type="button" data-act="recite" ${isOut(s.id) ? 'disabled' : ''}>${icon('book')} ${done.length ? 'تسميع آخر' : 'تسميع'}</button>
      </div>
      <div class="lr-ctl">
        <div class="att-seg" role="group" aria-label="الحضور">${ATT.map((a) => `<button type="button" data-att="${a.v}" class="${st === a.v ? `on st-${a.v}` : ''}" title="${a.n}" aria-pressed="${st === a.v}">${SHORT[a.v]}<span>${a.n}</span></button>`).join('')}</div>
        <button type="button" class="beh-btn ${bh ? `b-${bh}` : ''}" data-act="beh" title="السلوك">${bh ? `${BEHAVIOR.find((b) => b.v === bh).short} ${behaviorName(bh)}` : 'السلوك'}</button>
      </div>
    </article>`;
  };

  const counts = () => {
    const vals = Object.values(records);
    const pres = vals.filter((v) => v === 'present' || v === 'late').length;
    const done = students.filter((s) => doneToday(s.id).length).length;
    return { pres, done };
  };

  const drawHead = () => {
    const box = el.querySelector('#liveHead');
    if (!box) return;
    const { pres, done } = counts();
    const ts = timeState(halaqa);
    const q = queue();
    box.innerHTML = `
      <div class="lh-top">
        <div><h2>${esc(halaqa.name)}</h2><div class="lh-sub">${esc(fmtDate(today, { weekday: 'long', day: 'numeric', month: 'long' }))}${halaqa.startTime ? ` · ${timeRange(halaqa)}` : ''}</div></div>
        ${ts ? `<span class="hero-chip ${ts.state === 'after' ? 'gold' : ''}" id="clock">${icon('clock')} ${esc(ts.text)}</span>` : ''}
      </div>
      <div class="lh-stats">
        <div><b>${pres}/${students.length}</b><small>حاضر</small></div>
        <div><b>${done}</b><small>سمّع اليوم</small></div>
        <div><b>${q.length}</b><small>في الانتظار</small></div>
      </div>
      ${hol ? `<div class="lh-note">${icon('star')} اليوم عطلة: ${esc(hol.name)}</div>` : ''}
      ${attSaved
        ? `<div class="lh-save" id="saveState">${icon('check')} الحضور محفوظ — التعديلات تُحفظ تلقائيًا</div>`
        : `<div class="lh-confirm"><span>الجميع «حاضر» افتراضيًا. عدّل الغائبين ثم أكّد.</span><button class="btn gold small" id="confirmAtt" type="button">${icon('check')} تأكيد الحضور</button></div>`}
      ${q.length ? `<button class="btn big lh-next" id="nextBtn" type="button">${icon('play')} التالي في الدور: ${esc(q[0].fullName)}</button>` : students.length ? `<div class="lh-save">${icon('check')} سمّع كل الحاضرين اليوم. بارك الله فيكم.</div>` : ''}`;
    box.querySelector('#confirmAtt')?.addEventListener('click', async () => {
      await persist();
      buzz(30);
      toast('تم حفظ الحضور ✔');
      drawHead();
    });
    box.querySelector('#nextBtn')?.addEventListener('click', runQueue);
  };

  const drawList = () => {
    const box = el.querySelector('#liveList');
    const list = ordered();
    const inn = list.filter((s) => !isOut(s.id));
    const out = list.filter((s) => isOut(s.id));
    box.innerHTML = students.length
      ? `${inn.map(row).join('')}${out.length ? `<h3 class="section-title">الغائبون (${out.length})</h3>${out.map(row).join('')}` : ''}`
      : empty('لا يوجد طلاب نشطون في هذه الحلقة.', `<a class="btn" href="#/students/new?h=${halaqa.id}">${icon('plus')} إضافة طالب</a>`, 'users');
  };
  const redraw = () => { drawHead(); drawList(); };

  function openForm(s, { quick, after } = {}) {
    openRecitationForm({
      student: s, recs: recsBy.get(s.id) || [], date: today, defaultDesc: halaqaDesc, quick,
      onSaved: (rec, { deleted }) => {
        const list = (recsBy.get(s.id) || []).filter((r) => r.id !== rec.id);
        recsBy.set(s.id, deleted ? list : [rec, ...list]);
        if (!deleted && isOut(s.id)) { records[s.id] = 'present'; changed(); }
        if (isCurrent()) redraw();
        if (after && !deleted) setTimeout(after, 250);
      },
    });
  }

  function runQueue() {
    const q = queue();
    if (!q.length) return;
    let i = 0;
    const next = () => {
      if (!isCurrent()) return;
      if (i >= q.length) { toast(`انتهى الدور: ${q.length} طالب`); return; }
      const s = q[i++];
      if (doneToday(s.id).length || isOut(s.id)) return next();
      openForm(s, { quick: { pos: i, total: q.length, onSkip: next, onStop: () => {} }, after: next });
    };
    next();
  }

  el.innerHTML = `${pageHead('وضع الحلقة', { back: '#/live?pick=1', actions: `<a class="icon-btn" href="#/attendance?h=${halaqa.id}" aria-label="شاشة الحضور الكاملة" title="شاشة الحضور الكاملة">${icon('check')}</a>` })}
    <section class="live-head" id="liveHead"></section>
    <div id="liveList" class="live-list"></div>`;
  redraw();
  bindLongPress(el.querySelector('#liveList'));

  el.querySelector('#liveList').addEventListener('click', (e) => {
    const card = e.target.closest('.live-row');
    if (!card) return;
    const s = students.find((x) => x.id === card.dataset.id);
    const a = e.target.closest('[data-att]');
    if (a) {
      if (records[s.id] === a.dataset.att) return;
      const wasOut = isOut(s.id);
      records[s.id] = a.dataset.att;
      buzz();
      changed();
      if (wasOut !== isOut(s.id)) redraw();
      else { card.outerHTML = row(s); drawHead(); }
      return;
    }
    if (e.target.closest('[data-act="beh"]')) {
      behavior[s.id] = nextBehavior(behavior[s.id]);
      buzz();
      changed();
      card.outerHTML = row(s);
      return;
    }
    if (e.target.closest('[data-act="recite"]') && !isOut(s.id)) openForm(s);
  });

  // تحديث عدّاد الوقت كل نصف دقيقة ما دامت الشاشة مفتوحة
  const tick = setInterval(() => {
    if (!isCurrent() || !el.querySelector('#liveHead')) { clearInterval(tick); clearTimeout(saveT); return; }
    const c = el.querySelector('#clock');
    const ts = timeState(halaqa);
    if (c && ts) c.innerHTML = `${icon('clock')} ${esc(ts.text)}`;
  }, 30000);
  // حفظ أي تعديل معلّق عند مغادرة الشاشة
  window.addEventListener('hashchange', () => { if (saveT) { clearTimeout(saveT); saveT = null; persist(); } }, { once: true });
  if (query.go === '1') runQueue();
}
