// الحضور: نقرة على الطالب تبدّل حالته، والحفظ دفعة واحدة
import { db } from '../db.js';
import { hColor } from '../look.js';
import { currentUser, visibleHalaqat } from '../session.js';
import { esc, todayISO, fmtDate, waLink, parseISO } from '../utils.js';
import { ATT, attName, nextAtt, periodName, BEHAVIOR, behaviorName, nextBehavior } from '../constants.js';
import { icon, toast, pageHead, empty, options, buzz, setDirty } from '../ui.js';
import { navigate } from '../app.js';
import { getLastHalaqa, setLastHalaqa } from '../memory.js';
import { absenceMessage } from './messages.js';
import { holidayOn } from '../stats.js';

export async function attendanceView(el, { query }) {
  const halaqat = await visibleHalaqat();
  if (!halaqat.length) {
    el.innerHTML = pageHead('الحضور') + empty('لا توجد حلقات متاحة لك.');
    return;
  }
  const wd = new Date().getDay();
  const date = query.d || todayISO();
  let halaqa = halaqat.find((h) => h.id === query.h);
  // تذكّر آخر حلقة: نفتحها مباشرة (ويبقى اختيار غيرها من القائمة أعلى الصفحة)
  if (!halaqa && !query.pick) {
    const last = halaqat.find((h) => h.id === getLastHalaqa()) || (halaqat.length === 1 ? halaqat[0] : null);
    if (last) { navigate(`#/attendance?h=${last.id}${query.d ? `&d=${query.d}` : ''}`, { replace: true }); return; }
  }
  if (halaqa) setLastHalaqa(halaqa.id);

  if (!halaqa) {
    // اختيار الحلقة: حلقات اليوم أولًا
    const sorted = [...halaqat].sort((a, b) => Number(b.days?.includes(wd)) - Number(a.days?.includes(wd)));
    el.innerHTML = `${pageHead('الحضور')}
      <p class="muted">اختر الحلقة:</p>
      <div class="list">${sorted
        .map(
          (h) => `<a class="list-item hc-stripe" style="--hc:${hColor(h)}" href="#/attendance?h=${h.id}">
            <span class="li-main"><b>${esc(h.name)}</b><small>${periodName(h.period)}</small></span>
            ${h.days?.includes(wd) ? '<span class="pill ok">اليوم</span>' : ''}
            ${icon('back', 'flip')}
          </a>`
        )
        .join('')}</div>`;
    return;
  }

  const settings = await db.getSettings();
  const hol = holidayOn(settings, date);
  const allStudents = await db.listStudents({ halaqaId: halaqa.id });
  const existing = await db.getAttendance(halaqa.id, date);
  const students = allStudents.filter((s) => s.status === 'active' || (existing && s.id in existing.records));
  const records = {};
  students.forEach((s) => (records[s.id] = existing?.records?.[s.id] || 'present'));
  const behavior = { ...(existing?.behavior || {}) };
  let mode = 'att'; // att | beh
  const markDirty = () => {
    setDirty(true);
    const line = el.querySelector('.state-line');
    if (line) line.innerHTML = '<b class="warn-text">تعديلات غير محفوظة — اضغط «حفظ الحضور»</b>';
  };
  const isScheduled = (halaqa.days || []).includes(parseISO(date).getDay());
  const teachers = await db.listTeachers();
  const tName = (id) => teachers.find((t) => t.id === id)?.name || '';
  const savedAbsent = existing ? students.filter((s) => existing.records?.[s.id] === 'absent') : [];
  const absentBox = savedAbsent.length
    ? `<details class="card absent-box" open><summary>${icon('whatsapp')} مراسلة أولياء الغائبين (${savedAbsent.length})</summary>
        <div class="list">${savedAbsent
          .map((s) => {
            const link = waLink(s.guardianPhone, absenceMessage(s, halaqa, date, settings));
            return `<div class="list-item static"><span class="li-main"><b>${esc(s.fullName)}</b><small>${esc(s.guardianName || '')}</small></span>
              ${link ? `<a class="btn small wa" href="${esc(link)}" target="_blank" rel="noopener" data-sent="${s.id}">${icon('whatsapp')} إرسال</a>` : '<span class="muted small">لا يوجد رقم</span>'}</div>`;
          })
          .join('')}</div>
        <p class="muted small">يفتح واتساب برسالة جاهزة لكل ولي، ثم ارجع إلى التطبيق للتالي.</p></details>`
    : '';

  const rowHtml = (s) => {
    const st = records[s.id];
    const wa = st === 'absent' && existing?.records?.[s.id] === 'absent' && s.guardianPhone
      ? `<a class="wa-mini" href="${esc(waLink(s.guardianPhone, absenceMessage(s, halaqa, date, settings)))}" target="_blank" rel="noopener" data-stop aria-label="مراسلة الولي">${icon('whatsapp')}</a>`
      : '';
    const bh = behavior[s.id];
    return `<button class="att-row st-${st} ${mode === 'beh' ? 'beh-mode' : ''}" data-id="${s.id}" type="button">
      <span class="att-name">${esc(s.fullName)}</span>
      ${wa}
      ${bh ? `<span class="beh-badge b-${bh}" title="${behaviorName(bh)}">${BEHAVIOR.find((b) => b.v === bh).short} ${mode === 'beh' ? behaviorName(bh) : ''}</span>` : mode === 'beh' ? '<span class="beh-badge">— السلوك</span>' : ''}
      <span class="att-status">${attName(st)}</span>
    </button>`;
  };

  const summary = () => {
    const c = {};
    ATT.forEach((a) => (c[a.v] = 0));
    Object.values(records).forEach((v) => c[v]++);
    return ATT.map((a) => `<span class="sum st-${a.v}">${a.n}: <b>${c[a.v]}</b></span>`).join('');
  };

  const draw = () => {
    el.innerHTML = `${pageHead('الحضور', { back: '#/attendance?pick=1' })}
      <div class="card att-head">
        <div class="field-row">
          <label class="field grow"><span>الحلقة</span>
            <select id="hSel">${options(halaqat.map((h) => ({ v: h.id, n: h.name })), halaqa.id)}</select>
          </label>
          <label class="field"><span>التاريخ</span>
            <input type="date" id="dSel" value="${date}" max="${todayISO()}">
          </label>
        </div>
        <div class="muted small">${esc(fmtDate(date))}${isScheduled ? '' : ' — <b class="warn-text">ليس من أيام هذه الحلقة</b>'}${hol ? ` — <b class="warn-text">عطلة: ${esc(hol.name)}</b>` : ''}</div>
        <div class="att-summary" id="sum">${summary()}</div>
        <div class="state-line">${existing ? `${icon('check')} محفوظ${existing.updatedBy || existing.takenBy ? ` — سجّله ${esc(tName(existing.updatedBy || existing.takenBy))}` : ''} · يمكنك التعديل ثم الحفظ` : 'لم يُحفظ بعد'}</div>
      </div>
      ${absentBox}
      <div class="seg-pref mode-seg" id="modeSeg"><button type="button" data-v="att" class="${mode === 'att' ? 'on' : ''}">الحضور</button><button type="button" data-v="beh" class="${mode === 'beh' ? 'on' : ''}">السلوك والمواظبة</button></div>
      <p class="hint">${mode === 'att' ? 'انقر على الاسم لتبديل الحالة (حاضر ← غائب ← بعذر ← متأخر)، أو اسحبه: يمينًا حاضر · يسارًا غائب' : 'انقر لتبديل السلوك: ممتاز ← حسن ← يحتاج متابعة ← بدون (اختياري)'}</p>
      ${students.length ? `<div class="att-list" id="attList">${students.map(rowHtml).join('')}</div>` : empty('لا يوجد طلاب نشطون في هذه الحلقة.', `<a class="btn" href="#/students/new?h=${halaqa.id}">إضافة طالب</a>`)}
      <div class="sticky-actions">
        <button class="btn ghost" id="allPresent" type="button">الكل حاضر</button>
        <button class="btn big grow" id="saveAtt" type="button" ${students.length ? '' : 'disabled'}>${icon('check')} حفظ الحضور (${students.length})</button>
      </div>`;

    el.querySelectorAll('[data-sent]').forEach((a) => a.addEventListener('click', () => {
      a.classList.add('sent');
      a.innerHTML = `${icon('check')} أُرسل`;
    }));
    el.querySelector('#hSel').onchange = (e) => navigate(`#/attendance?h=${e.target.value}&d=${date}`);
    el.querySelector('#dSel').onchange = (e) => e.target.value && navigate(`#/attendance?h=${halaqa.id}&d=${e.target.value}`);
    const list = el.querySelector('#attList');
    let swallowUntil = 0;
    const setRow = (sid) => {
      const row = list.querySelector(`.att-row[data-id="${sid}"]`);
      if (row) row.outerHTML = rowHtml(students.find((x) => x.id === sid));
      el.querySelector('#sum').innerHTML = summary();
      markDirty();
    };
    // السحب: يمينًا = حاضر، يسارًا = غائب
    if (list) {
      let sw = null;
      const reset = () => {
        if (!sw) return;
        sw.b.style.transform = '';
        sw.b.classList.remove('swiping', 'sw-arm');
        delete sw.b.dataset.swipe;
        sw = null;
      };
      list.addEventListener('pointerdown', (e) => {
        const b = e.target.closest('.att-row');
        if (!b || mode !== 'att' || e.target.closest('[data-stop]')) return;
        sw = { b, x: e.clientX, y: e.clientY, dx: 0, on: false };
      });
      list.addEventListener('pointermove', (e) => {
        if (!sw) return;
        const dx = e.clientX - sw.x, dy = e.clientY - sw.y;
        if (!sw.on) {
          if (Math.abs(dy) > 10 && Math.abs(dy) > Math.abs(dx)) { sw = null; return; }
          if (Math.abs(dx) < 12) return;
          sw.on = true;
          sw.b.classList.add('swiping');
          try { sw.b.setPointerCapture(e.pointerId); } catch { /* */ }
        }
        sw.dx = dx;
        sw.b.style.transform = `translateX(${Math.max(-120, Math.min(120, dx))}px)`;
        sw.b.dataset.swipe = dx > 0 ? 'present' : 'absent';
        const arm = Math.abs(dx) > 70;
        if (arm && !sw.b.classList.contains('sw-arm')) buzz(8);
        sw.b.classList.toggle('sw-arm', arm);
      });
      list.addEventListener('pointerup', () => {
        if (!sw) return;
        if (sw.on) {
          swallowUntil = Date.now() + 400;
          const { dx, b } = sw;
          reset();
          if (Math.abs(dx) > 70) {
            records[b.dataset.id] = dx > 0 ? 'present' : 'absent';
            buzz(20);
            setRow(b.dataset.id);
          }
        } else sw = null;
      });
      list.addEventListener('pointercancel', reset);
    }
    list?.addEventListener('click', (e) => {
      if (Date.now() < swallowUntil) return;
      if (e.target.closest('[data-stop]')) return;
      const b = e.target.closest('.att-row');
      if (!b) return;
      const sid = b.dataset.id;
      if (mode === 'beh') behavior[sid] = nextBehavior(behavior[sid]);
      else records[sid] = nextAtt(records[sid]);
      buzz();
      markDirty();
      const s = students.find((x) => x.id === sid);
      b.outerHTML = rowHtml(s);
      el.querySelector('#sum').innerHTML = summary();
    });
    el.querySelector('#allPresent').onclick = () => {
      students.forEach((s) => (records[s.id] = 'present'));
      markDirty();
      el.querySelector('#attList').innerHTML = students.map(rowHtml).join('');
      el.querySelector('#sum').innerHTML = summary();
    };
    el.querySelector('#modeSeg').onclick = (e) => {
      const b = e.target.closest('button'); if (!b) return;
      mode = b.dataset.v;
      el.querySelectorAll('#modeSeg button').forEach((x) => x.classList.toggle('on', x === b));
      el.querySelector('.hint').textContent = mode === 'att' ? 'انقر على الاسم لتبديل الحالة (حاضر ← غائب ← بعذر ← متأخر)، أو اسحبه: يمينًا حاضر · يسارًا غائب' : 'انقر لتبديل السلوك: ممتاز ← حسن ← يحتاج متابعة ← بدون (اختياري)';
      const list = el.querySelector('#attList');
      if (list) list.innerHTML = students.map(rowHtml).join('');
    };
    el.querySelector('#saveAtt').onclick = async () => {
      const before = existing ? { ...existing } : null;
      const beh = Object.fromEntries(Object.entries(behavior).filter(([, v]) => v));
      setDirty(false);
      const saved = await db.saveAttendance({ halaqaId: halaqa.id, date, records: { ...records }, behavior: beh, takenBy: currentUser()?.id });
      buzz(30);
      toast('تم حفظ الحضور ✔', 'ok', {
        undo: async () => {
          await db.restore('attendance', before, saved.id);
          navigate(`#/attendance?h=${halaqa.id}&d=${date}`, { replace: true });
        },
      });
      navigate(`#/attendance?h=${halaqa.id}&d=${date}`, { replace: true });
    };
  };
  draw();
}
