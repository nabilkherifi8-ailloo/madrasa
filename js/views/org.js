// شؤون المدرسة (للمدير): إعلانات، مناسبات، فصول، سنوات دراسية، قاعات، غياب المعلمين،
// أنشطة ورحلات، قائمة انتظار التسجيل — قوائم بسيطة بنموذج إضافة/تعديل موحّد.
import { db } from '../db.js';
import { isAdmin, currentUser } from '../session.js';
import { esc, fmtShort, todayISO, parseISO, waLink, DAYS } from '../utils.js';
import { icon, toast, pageHead, empty, options, confirmBox } from '../ui.js';
import { GENDERS, genderName } from '../constants.js';
import { navigate } from '../app.js';

export const TABSENCE_REASONS = [
  { v: 'sick', n: 'مرض' },
  { v: 'travel', n: 'سفر' },
  { v: 'family', n: 'ظرف عائلي' },
  { v: 'training', n: 'تكوين / مهمة' },
  { v: 'other', n: 'سبب آخر' },
];
const CONSENT = [
  { v: 'pending', n: 'بانتظار الموافقة', short: '…' },
  { v: 'yes', n: 'موافق', short: '✓' },
  { v: 'no', n: 'غير موافق', short: '✗' },
];

const range = (x) => `${esc(fmtShort(x.from || x.date))}${(x.to && x.to !== (x.from || x.date)) ? ` ← ${esc(fmtShort(x.to))}` : ''}`;

/** تعريف كل نوع: المجموعة، العناوين، الحقول، وطريقة عرض السطر */
export const KINDS = {
  announcement: {
    col: 'school', title: 'الإعلانات الداخلية', one: 'إعلان', ic: 'layers',
    hint: 'تظهر الإعلانات لكل المعلمين في الصفحة الرئيسية حتى تاريخ الانتهاء.',
    fields: [
      { k: 'title', n: 'العنوان', req: true },
      { k: 'text', n: 'النص', t: 'textarea', req: true },
      { k: 'date', n: 'تاريخ النشر', t: 'date', req: true, def: () => todayISO() },
      { k: 'until', n: 'يظهر حتى', t: 'date' },
    ],
    row: (x) => [x.title, `${esc(fmtShort(x.date))}${x.until ? ` ← ${esc(fmtShort(x.until))}` : ''}${x.until && x.until < todayISO() ? ' · منتهٍ' : ''}`],
  },
  event: {
    col: 'school', title: 'مناسبات التقويم', one: 'مناسبة', ic: 'clock',
    hint: 'مناسبات المدرسة (حفل، اجتماع أولياء، مسابقة…) تظهر في التقويم الدراسي.',
    fields: [
      { k: 'title', n: 'المناسبة', req: true },
      { k: 'date', n: 'التاريخ', t: 'date', req: true },
      { k: 'to', n: 'إلى (اختياري)', t: 'date' },
      { k: 'note', n: 'ملاحظة', t: 'textarea' },
    ],
    row: (x) => [x.title, range(x)],
  },
  term: {
    col: 'school', title: 'الفصول الدراسية', one: 'فصل', ic: 'layers',
    fields: [
      { k: 'name', n: 'الاسم', req: true, ph: 'الفصل الأول' },
      { k: 'from', n: 'من', t: 'date', req: true },
      { k: 'to', n: 'إلى', t: 'date', req: true },
    ],
    row: (x) => [x.name, range(x)],
  },
  year: {
    col: 'school', title: 'السنوات الدراسية', one: 'سنة دراسية', ic: 'layers',
    hint: 'السنة «الحالية» تظهر فترةً جاهزة في التقارير، ويُبنى عليها التقرير السنوي. لا يُحذف شيء من بيانات السنوات السابقة.',
    fields: [
      { k: 'name', n: 'الاسم', req: true, ph: '2026/2027' },
      { k: 'from', n: 'البداية', t: 'date', req: true },
      { k: 'to', n: 'النهاية', t: 'date', req: true },
      { k: 'current', n: 'السنة الحالية', t: 'check' },
    ],
    row: (x) => [`${x.name}${x.current ? ' <span class="pill ok">الحالية</span>' : ''}`, range(x), true],
  },
  room: {
    col: 'school', title: 'قاعات المدرسة', one: 'قاعة', ic: 'home',
    hint: 'تُربط الحلقة بقاعة من نموذج الحلقة، ويكشف جدول الحصص تعارض القاعات وتجاوز سعتها.',
    fields: [
      { k: 'name', n: 'اسم القاعة', req: true },
      { k: 'capacity', n: 'السعة (عدد المقاعد)', t: 'number' },
      { k: 'note', n: 'ملاحظة', ph: 'الطابق الأول، مجهّزة بسبورة…' },
    ],
    row: (x) => [x.name, x.capacity ? `السعة: ${esc(x.capacity)}` : 'السعة غير محدّدة'],
  },
  tabsence: {
    col: 'school', title: 'غياب المعلمين', one: 'غياب معلم', ic: 'user',
    hint: 'يظهر الغياب للمدير في الرئيسية، ويظهر للمعلم البديل مع أسماء الحلقات التي ينوب فيها.',
    fields: [
      { k: 'teacherId', n: 'المعلم الغائب', t: 'teacher', req: true },
      { k: 'date', n: 'من', t: 'date', req: true, def: () => todayISO() },
      { k: 'to', n: 'إلى (اختياري)', t: 'date' },
      { k: 'reason', n: 'السبب', t: 'select', opts: TABSENCE_REASONS },
      { k: 'substituteId', n: 'المعلم البديل', t: 'teacher', empty: '— لا بديل (تُلغى الحصة) —' },
      { k: 'note', n: 'ملاحظة' },
    ],
    row: (x, c) => [c.tName[x.teacherId] || '—', `${range(x)} · ${esc(TABSENCE_REASONS.find((r) => r.v === x.reason)?.n || '')}${x.substituteId ? ` · البديل: ${esc(c.tName[x.substituteId] || '')}` : ' · دون بديل'}`],
  },
  activity: {
    col: 'school', title: 'الأنشطة والرحلات', one: 'نشاط', ic: 'award',
    hint: 'بعد الحفظ: اختر المشاركين وسجّل موافقة الأولياء، واطبع القائمة.',
    fields: [
      { k: 'title', n: 'النشاط', req: true, ph: 'رحلة، مسابقة، حفل…' },
      { k: 'date', n: 'التاريخ', t: 'date', req: true },
      { k: 'place', n: 'المكان' },
      { k: 'needConsent', n: 'يحتاج موافقة الولي', t: 'check', def: () => true },
      { k: 'note', n: 'تفاصيل (موعد الانطلاق، التكلفة، ما يُحضَر…)', t: 'textarea' },
    ],
    row: (x) => {
      const p = Object.values(x.participants || {});
      return [x.title, `${esc(fmtShort(x.date))}${x.place ? ` · ${esc(x.place)}` : ''} · ${p.length} مشارك${x.needConsent ? ` (${p.filter((v) => v === 'yes').length} موافقة)` : ''}`];
    },
  },
  waitlist: {
    col: 'office', title: 'قائمة انتظار التسجيل', one: 'طلب تسجيل', ic: 'users',
    hint: 'طلبات التسجيل عند امتلاء الحلقات. عند توفّر مكان: افتح الطلب واضغط «تسجيله طالبًا».',
    fields: [
      { k: 'fullName', n: 'اسم الطالب', req: true },
      { k: 'gender', n: 'الجنس', t: 'select', opts: GENDERS.map((g) => ({ v: g.v, n: g.n })) },
      { k: 'birthDate', n: 'تاريخ الميلاد', t: 'date' },
      { k: 'guardianName', n: 'اسم الولي' },
      { k: 'guardianPhone', n: 'هاتف الولي', t: 'tel' },
      { k: 'wantHalaqaId', n: 'الحلقة المرغوبة', t: 'halaqa', empty: '— أي حلقة —' },
      { k: 'date', n: 'تاريخ الطلب', t: 'date', req: true, def: () => todayISO() },
      { k: 'note', n: 'ملاحظة' },
    ],
    row: (x, c) => [`${x.fullName}${x.enrolledAt ? ' <span class="pill ok">سُجّل</span>' : ''}`, `${esc(fmtShort(x.date))} · ${esc(genderName(x.gender))}${x.wantHalaqaId ? ` · ${esc(c.hName[x.wantHalaqaId] || '')}` : ''}`, true],
    sort: (a, b) => (!!a.enrolledAt - !!b.enrolledAt) || (a.date || '').localeCompare(b.date || ''),
  },
};

async function ctx() {
  const [teachers, halaqat] = await Promise.all([db.listTeachers(), db.listHalaqat()]);
  return {
    teachers, halaqat,
    tName: Object.fromEntries(teachers.map((t) => [t.id, t.name])),
    hName: Object.fromEntries(halaqat.map((h) => [h.id, h.name])),
  };
}

/** قائمة نوع واحد: #/org/:kind */
export async function orgListView(el, { params }) {
  const K = KINDS[params[0]];
  if (!K) { el.innerHTML = empty('الصفحة غير موجودة.'); return; }
  if (!isAdmin()) { el.innerHTML = pageHead(K.title, { back: '#/more' }) + empty('هذه الصفحة للمدير فقط.'); return; }
  const c = await ctx();
  const list = await db.listKind(K.col, params[0]);
  if (K.sort) list.sort(K.sort);
  el.innerHTML = `${pageHead(K.title, { back: '#/school', actions: `<a class="btn small" href="#/org/${params[0]}/new">${icon('plus')} ${K.one}</a>` })}
    ${K.hint ? `<p class="muted small">${K.hint}</p>` : ''}
    ${list.length ? `<div class="list">${list.map((x) => {
      const [t, sub, html] = K.row(x, c);
      return `<a class="list-item" href="#/org/${params[0]}/${x.id}"><span class="li-main"><b>${html ? t : esc(t)}</b><small>${sub}</small></span>${icon('back', 'flip')}</a>`;
    }).join('')}</div>` : empty(`لا يوجد ${K.one} بعد.`, `<a class="btn" href="#/org/${params[0]}/new">${icon('plus')} إضافة</a>`)}`;
}

function fieldHtml(f, v, c) {
  const val = v ?? (f.def ? f.def() : '');
  const req = f.req ? 'required' : '';
  const lab = `${esc(f.n)}${f.req ? ' *' : ''}`;
  switch (f.t) {
    case 'textarea': return `<label class="field"><span>${lab}</span><textarea name="${f.k}" rows="3" ${req}>${esc(val)}</textarea></label>`;
    case 'check': return `<label class="check-line"><input type="checkbox" name="${f.k}" ${val ? 'checked' : ''}> ${lab}</label>`;
    case 'select': return `<label class="field"><span>${lab}</span><select name="${f.k}" ${req}>${options(f.opts, val, f.req ? {} : { empty: '—' })}</select></label>`;
    case 'teacher': return `<label class="field"><span>${lab}</span><select name="${f.k}" ${req}>${options(c.teachers.map((t) => ({ v: t.id, n: t.name })), val, f.req ? { empty: '— اختر —' } : { empty: f.empty || '—' })}</select></label>`;
    case 'halaqa': return `<label class="field"><span>${lab}</span><select name="${f.k}" ${req}>${options(c.halaqat.map((h) => ({ v: h.id, n: h.name })), val, { empty: f.empty || '—' })}</select></label>`;
    default: return `<label class="field"><span>${lab}</span><input name="${f.k}" type="${f.t || 'text'}" ${f.t === 'number' ? 'min="0" inputmode="numeric"' : ''} ${f.t === 'tel' ? 'inputmode="tel" dir="ltr"' : ''} value="${esc(val)}" ${f.ph ? `placeholder="${esc(f.ph)}"` : ''} ${req}></label>`;
  }
}

/** الحلقات التي يدرّسها معلم في تاريخ معيّن (لحفظها مع غياب المعلم) */
function halaqatOn(halaqat, teacherId, from, to) {
  const days = new Set();
  for (let d = parseISO(from), end = parseISO(to || from), i = 0; d <= end && i < 31; d.setDate(d.getDate() + 1), i++) days.add(d.getDay());
  return halaqat.filter((h) => h.teacherId === teacherId && (h.days || []).some((x) => days.has(x))).map((h) => ({ id: h.id, name: h.name, days: h.days }));
}

/** نموذج إضافة/تعديل: #/org/:kind/new و #/org/:kind/:id */
export async function orgFormView(el, { params }) {
  const kind = params[0];
  const K = KINDS[kind];
  if (!K || !isAdmin()) { el.innerHTML = pageHead('—', { back: '#/more' }) + empty('هذه الصفحة للمدير فقط.'); return; }
  const id = params[1];
  const c = await ctx();
  const x = id ? await db.getItem(K.col, id) : null;
  if (id && !x) { el.innerHTML = pageHead(K.one, { back: `#/org/${kind}` }) + empty('غير موجود (ربما حُذف).'); return; }
  const o = x || { kind };
  el.innerHTML = `${pageHead(id ? `تعديل ${K.one}` : `${K.one} جديد`, { back: `#/org/${kind}` })}
    <form data-guard class="card form no-print" id="f">
      ${K.fields.map((f) => fieldHtml(f, x ? o[f.k] : undefined, c)).join('')}
      <div class="form-actions"><button class="btn grow" type="submit">${icon('check')} حفظ</button></div>
      ${id ? `<button class="btn danger ghost" type="button" id="del">${icon('trash')} حذف</button>` : ''}
    </form>
    <div id="extra"></div>`;

  const form = el.querySelector('#f');
  form.onsubmit = async (e) => {
    e.preventDefault();
    const fd = new FormData(form);
    const data = { ...o, kind };
    for (const f of K.fields) {
      if (f.t === 'check') data[f.k] = fd.get(f.k) === 'on';
      else if (f.t === 'number') data[f.k] = fd.get(f.k) === '' ? null : Number(fd.get(f.k));
      else data[f.k] = String(fd.get(f.k) ?? '').trim();
    }
    if (data.from && data.to && data.to < data.from) return toast('تاريخ النهاية قبل البداية', 'err');
    if (data.date && data.to && data.to < data.date) return toast('تاريخ النهاية قبل البداية', 'err');
    if (kind === 'tabsence') {
      if (data.substituteId === data.teacherId) return toast('البديل هو المعلم الغائب نفسه', 'err');
      data.halaqat = halaqatOn(c.halaqat, data.teacherId, data.date, data.to);
    }
    const saved = await db.saveItem(K.col, data);
    if (kind === 'year' && data.current) {
      const others = (await db.listKind('school', 'year')).filter((y) => y.current && y.id !== saved.id);
      for (const y of others) await db.saveItem('school', { ...y, current: false });
    }
    toast('تم الحفظ ✔', 'ok', { undo: () => db.restore(K.col, x, x ? null : saved.id) });
    navigate(kind === 'activity' && !id ? `#/org/activity/${saved.id}` : `#/org/${kind}`);
  };
  el.querySelector('#del')?.addEventListener('click', async () => {
    if (!(await confirmBox(`حذف ${K.one}؟`))) return;
    await db.deleteItem(K.col, id);
    toast('تم الحذف', 'ok', { undo: () => db.restore(K.col, x) });
    navigate(`#/org/${kind}`);
  });

  const extra = el.querySelector('#extra');
  if (kind === 'activity' && x) await activityParticipants(extra, x, c);
  if (kind === 'waitlist' && x) waitlistEnroll(extra, x, c);
}

// ---------------------------------------------------------------- المشاركون في النشاط
async function activityParticipants(box, act, c) {
  const settings = await db.getSettings();
  const students = (await db.listStudents()).filter((s) => s.status === 'active');
  const sById = Object.fromEntries(students.map((s) => [s.id, s]));
  let parts = { ...(act.participants || {}) };
  let hFilter = '';
  const save = async () => {
    act = await db.saveItem('school', { ...act, participants: parts });
  };
  const consentMsg = (s) => `السلام عليكم ورحمة الله،
تنظّم ${settings.schoolName} «${act.title}» يوم ${fmtShort(act.date)}${act.place ? ` في ${act.place}` : ''}.
${act.note ? act.note + '\n' : ''}نرجو موافقتكم على مشاركة ${s.gender === 'f' ? 'ابنتكم' : 'ابنكم'} ${s.fullName} بالرد على هذه الرسالة.
${settings.schoolName}`;
  const draw = () => {
    const ids = Object.keys(parts).filter((id) => sById[id]);
    const pick = students.filter((s) => !parts[s.id] && (!hFilter || s.halaqaId === hFilter));
    const counts = CONSENT.map((k) => ids.filter((id) => parts[id] === k.v).length);
    box.innerHTML = `<section class="card no-print">
      <h3 class="card-title">المشاركون (${ids.length})</h3>
      ${act.needConsent ? `<p class="muted small">${CONSENT.map((k, i) => `${k.short} ${k.n}: ${counts[i]}`).join(' · ')} — اضغط على الحالة لتغييرها.</p>` : ''}
      ${ids.length ? `<div class="list">${ids.map((id) => {
        const s = sById[id];
        const k = CONSENT.find((q) => q.v === parts[id]) || CONSENT[0];
        const wa = s.guardianPhone && act.needConsent ? waLink(s.guardianPhone, consentMsg(s)) : '';
        return `<div class="list-item static"><span class="li-main"><b>${esc(s.fullName)}</b><small>${esc(c.hName[s.halaqaId] || '')}</small></span>
          ${act.needConsent ? `<button type="button" class="pill cons-${k.v}" data-cons="${id}">${k.short} ${k.n}</button>` : ''}
          ${wa ? `<a class="icon-btn" href="${wa}" target="_blank" rel="noopener" aria-label="طلب الموافقة عبر واتساب">${icon('whatsapp')}</a>` : ''}
          <button type="button" class="icon-btn" data-rm="${id}" aria-label="إزالة">${icon('trash')}</button></div>`;
      }).join('')}</div>` : '<p class="muted small">لم يُضَف مشاركون بعد.</p>'}
      <div class="btn-row no-print"><button class="btn secondary" type="button" id="prt">${icon('download')} طباعة القائمة</button></div>
    </section>
    <section class="card no-print">
      <h3 class="card-title">إضافة مشاركين</h3>
      <label class="field"><span>الحلقة</span><select id="hf">${options(c.halaqat.map((h) => ({ v: h.id, n: h.name })), hFilter, { empty: 'كل الحلقات' })}</select></label>
      ${pick.length ? `<button class="btn ghost small" type="button" id="addAll">إضافة الكل (${pick.length})</button>
        <div class="list">${pick.map((s) => `<label class="list-item static"><input type="checkbox" value="${s.id}"><span class="li-main"><b>${esc(s.fullName)}</b><small>${esc(c.hName[s.halaqaId] || '')}</small></span></label>`).join('')}</div>
        <button class="btn" type="button" id="addSel">${icon('plus')} إضافة المحدَّدين</button>` : '<p class="muted small">لا يوجد طلاب آخرون.</p>'}
    </section>
    <div class="only-print print-area"><div class="print-head"><h2>${esc(settings.schoolName)} — ${esc(act.title)}</h2><div>${esc(fmtShort(act.date))}${act.place ? ` · ${esc(act.place)}` : ''}</div></div>
      <table class="tbl"><thead><tr><th>#</th><th>الطالب</th><th>الحلقة</th><th>هاتف الولي</th>${act.needConsent ? '<th>الموافقة</th>' : ''}<th>حضر</th></tr></thead>
      <tbody>${ids.map((id, i) => `<tr><td>${i + 1}</td><td>${esc(sById[id].fullName)}</td><td>${esc(c.hName[sById[id].halaqaId] || '')}</td><td dir="ltr">${esc(sById[id].guardianPhone || '')}</td>${act.needConsent ? `<td>${CONSENT.find((q) => q.v === parts[id])?.n || ''}</td>` : ''}<td></td></tr>`).join('')}</tbody></table></div>`;
    box.querySelector('#hf').onchange = (e) => { hFilter = e.target.value; draw(); };
    box.querySelector('#prt').onclick = () => window.print();
    box.querySelectorAll('[data-cons]').forEach((b) => (b.onclick = async () => {
      const i = CONSENT.findIndex((q) => q.v === parts[b.dataset.cons]);
      parts[b.dataset.cons] = CONSENT[(i + 1) % CONSENT.length].v;
      await save(); draw();
    }));
    box.querySelectorAll('[data-rm]').forEach((b) => (b.onclick = async () => { delete parts[b.dataset.rm]; await save(); draw(); }));
    const add = async (list) => {
      if (!list.length) return toast('لم تختر أحدًا', 'err');
      list.forEach((id) => (parts[id] = act.needConsent ? 'pending' : 'yes'));
      await save(); draw(); toast(`أُضيف ${list.length} ✔`);
    };
    box.querySelector('#addAll')?.addEventListener('click', () => add(pick.map((s) => s.id)));
    box.querySelector('#addSel')?.addEventListener('click', () => add([...box.querySelectorAll('.list input:checked')].map((i) => i.value)));
  };
  draw();
}

// ---------------------------------------------------------------- تسجيل طالب من قائمة الانتظار
function waitlistEnroll(box, w, c) {
  if (w.enrolledAt) {
    box.innerHTML = `<p class="card ok-text">سُجّل طالبًا بتاريخ ${esc(fmtShort(w.enrolledAt))}. ${w.studentId ? `<a href="#/students/${w.studentId}">فتح بطاقته</a>` : ''}</p>`;
    return;
  }
  box.innerHTML = `<section class="card form">
    <h3 class="card-title">تسجيله طالبًا</h3>
    <label class="field"><span>الحلقة *</span><select id="eh">${options(c.halaqat.filter((h) => !w.gender || h.gender === w.gender || h.gender === 'mixed').map((h) => ({ v: h.id, n: h.name })), w.wantHalaqaId, { empty: '— اختر —' })}</select></label>
    <button class="btn" type="button" id="enr">${icon('check')} تسجيل الآن</button>
    ${w.guardianPhone ? `<a class="btn ghost" target="_blank" rel="noopener" href="${waLink(w.guardianPhone, `السلام عليكم، نُعلمكم بتوفّر مكان لـ${w.fullName} في المدرسة القرآنية. نرجو الحضور لإتمام التسجيل.`)}">${icon('whatsapp')} إعلام الولي</a>` : ''}
  </section>`;
  box.querySelector('#enr').onclick = async () => {
    const halaqaId = box.querySelector('#eh').value;
    if (!halaqaId) return toast('اختر الحلقة', 'err');
    const s = await db.saveStudent({
      fullName: w.fullName, gender: w.gender || 'm', birthDate: w.birthDate || '', guardianName: w.guardianName || '',
      guardianPhone: w.guardianPhone || '', halaqaId, enrollDate: todayISO(), status: 'active', notes: w.note || '',
    });
    await db.saveItem('office', { ...w, enrolledAt: todayISO(), studentId: s.id });
    toast('تم التسجيل ✔');
    navigate(`#/students/${s.id}`);
  };
}

// ---------------------------------------------------------------- صفحة «شؤون المدرسة»
export async function schoolView(el) {
  if (!isAdmin()) { el.innerHTML = pageHead('شؤون المدرسة', { back: '#/more' }) + empty('هذه الصفحة للمدير فقط.'); return; }
  const item = (href, ic, title, sub) =>
    `<a class="list-item" href="${href}"><span class="avatar soft">${icon(ic)}</span><span class="li-main"><b>${title}</b><small>${sub}</small></span>${icon('back', 'flip')}</a>`;
  const wl = (await db.listKind('office', 'waitlist')).filter((w) => !w.enrolledAt).length;
  el.innerHTML = `${pageHead('شؤون المدرسة', { back: '#/more' })}
    <div class="list">
      ${item('#/org/announcement', 'megaphone', 'الإعلانات الداخلية', 'رسائل تظهر للمعلمين في الرئيسية')}
      ${item('#/calendar', 'calendar', 'التقويم الدراسي', 'الفصول، العطل، المناسبات، الاختبارات، الأنشطة')}
      ${item('#/timetable', 'grid', 'جدول الحصص', 'الحلقات حسب الأيام والقاعات، مع كشف التعارض')}
      ${item('#/org/room', 'door', 'القاعات', 'القاعات وسعتها')}
      ${item('#/org/tabsence', 'userx', 'غياب المعلمين', 'الغياب والحصص البديلة')}
      ${item('#/org/activity', 'flag', 'الأنشطة والرحلات', 'المشاركون وموافقة الأولياء')}
      ${item('#/org/waitlist', 'hourglass', 'قائمة انتظار التسجيل', wl ? `${wl} طلب ينتظر` : 'لا طلبات تنتظر')}
      ${item('#/capacity', 'chart', 'الطاقة الاستيعابية', 'المقاعد المتاحة في كل حلقة')}
      ${item('#/org/term', 'calendar', 'الفصول الدراسية', 'بداية كل فصل ونهايته')}
      ${item('#/org/year', 'calendar', 'السنوات الدراسية', 'السنة الحالية والسنوات السابقة')}
      ${item('#/org/event', 'star', 'مناسبات التقويم', 'حفلات، اجتماعات، مسابقات')}
    </div>`;
}

// ---------------------------------------------------------------- الطاقة الاستيعابية
export async function capacityView(el) {
  if (!isAdmin()) { el.innerHTML = pageHead('الطاقة الاستيعابية', { back: '#/more' }) + empty('هذه الصفحة للمدير فقط.'); return; }
  const [halaqat, students, rooms, teachers, waiting] = await Promise.all([
    db.listHalaqat(), db.listStudents(), db.listKind('school', 'room'), db.listTeachers(), db.listKind('office', 'waitlist'),
  ]);
  const tName = Object.fromEntries(teachers.map((t) => [t.id, t.name]));
  const room = Object.fromEntries(rooms.map((r) => [r.id, r]));
  const count = {};
  students.filter((s) => s.status === 'active').forEach((s) => (count[s.halaqaId] = (count[s.halaqaId] || 0) + 1));
  const rows = halaqat.map((h) => {
    const cap = capOf(h, room);
    const n = count[h.id] || 0;
    return { h, n, cap, free: cap ? cap - n : null };
  });
  const totCap = rows.reduce((a, r) => a + (r.cap || 0), 0);
  const totN = rows.filter((r) => r.cap).reduce((a, r) => a + r.n, 0);
  const wl = waiting.filter((w) => !w.enrolledAt);
  const byG = (g) => rows.filter((r) => r.h.gender === g && r.free > 0).reduce((a, r) => a + r.free, 0);
  el.innerHTML = `${pageHead('الطاقة الاستيعابية', { back: '#/school' })}
    <section class="stats">
      <div class="stat"><b>${totCap || '—'}</b><small>مقعدًا (للحلقات المحدّدة السعة)</small></div>
      <div class="stat"><b>${totCap ? totCap - totN : '—'}</b><small>مقعدًا شاغرًا</small></div>
      <div class="stat"><b>${byG('m')}</b><small>شاغر للذكور</small></div>
      <div class="stat"><b>${byG('f')}</b><small>شاغر للإناث</small></div>
    </section>
    ${wl.length ? `<p class="card">في قائمة الانتظار <b>${wl.length}</b> طلب. <a href="#/org/waitlist">فتح القائمة</a></p>` : ''}
    <div class="table-wrap"><table class="tbl">
      <thead><tr><th>الحلقة</th><th>الطلاب</th><th>السعة</th><th>الشاغر</th></tr></thead>
      <tbody>${rows.map((r) => `<tr class="${r.free != null && r.free < 0 ? 'hl-bad' : ''}">
        <td><a href="#/halaqat/${r.h.id}"><b>${esc(r.h.name)}</b></a><small class="muted d-block">${esc(tName[r.h.teacherId] || '')}${r.h.roomId && room[r.h.roomId] ? ` · ${esc(room[r.h.roomId].name)}` : ''}</small></td>
        <td>${r.n}</td><td>${r.cap || '—'}</td>
        <td>${r.free == null ? '<small class="muted">حدّد السعة</small>' : r.free < 0 ? `<b class="bad-text">تجاوز ${-r.free}</b>` : r.free === 0 ? 'ممتلئة' : `<b>${r.free}</b>`}</td></tr>`).join('')}</tbody>
    </table></div>
    <p class="muted small">السعة = سعة الحلقة إن حُدّدت في نموذج الحلقة، وإلا سعة قاعتها.</p>`;
}

/** سعة الحلقة: سعتها هي، أو سعة قاعتها */
export function capOf(h, roomById = {}) {
  return Number(h.capacity) || Number(roomById[h.roomId]?.capacity) || 0;
}

/** الإعلانات السارية (للرئيسية) */
export async function activeAnnouncements() {
  const today = todayISO();
  return (await db.listKind('school', 'announcement')).filter((a) => a.date <= today && (!a.until || a.until >= today));
}

/** غيابات المعلمين السارية اليوم */
export async function todaysTeacherAbsences() {
  const today = todayISO();
  return (await db.listKind('school', 'tabsence')).filter((a) => a.date <= today && (a.to || a.date) >= today);
}

export const dayLabel = (v) => DAYS.find((d) => d.v === v)?.n || '';
export { currentUser };
