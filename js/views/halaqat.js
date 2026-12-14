// الحلقات (الأفواج): المدير يضيف ويعدّل، والمعلم يرى حلقاته
import { db } from '../db.js';
import { isAdmin, visibleHalaqat, perms } from '../session.js';
import { esc, DAYS, daysText, timeRange } from '../utils.js';
import { HCOLORS, hColor, hDot } from '../look.js';
import { PERIODS, GENDERS, periodName, genderGroup } from '../constants.js';
import { icon, toast, pageHead, empty, options, confirmBox } from '../ui.js';
import { navigate } from '../app.js';
import { capOf } from './org.js';

export async function halaqatView(el) {
  const [halaqat, teachers, students, rooms] = await Promise.all([visibleHalaqat(), db.listTeachers(), db.listStudents(), db.listKind('school', 'room')]);
  const room = Object.fromEntries(rooms.map((r) => [r.id, r]));
  const tName = Object.fromEntries(teachers.map((t) => [t.id, t.name]));
  const count = {};
  students.filter((s) => s.status === 'active').forEach((s) => (count[s.halaqaId] = (count[s.halaqaId] || 0) + 1));
  const admin = perms.manageHalaqat();

  el.innerHTML = `${pageHead(isAdmin() ? 'الحلقات' : 'حلقاتي', { back: '#/more', actions: admin ? `<a class="btn small" href="#/halaqat/new">${icon('plus')} حلقة</a>` : '' })}
    ${halaqat.length ? `<div class="list">${halaqat
      .map(
        (h) => `<a class="list-item hc-stripe" style="--hc:${hColor(h)}" href="${admin ? `#/halaqat/${h.id}` : `#/students?h=${h.id}`}">
          <span class="li-main"><b>${esc(h.name)}</b>
            <small>${esc(tName[h.teacherId] || 'بدون معلم')} · ${daysText(h.days)}</small>
            <small>${periodName(h.period)}${h.startTime ? ` ${timeRange(h)}` : ''} · ${genderGroup(h.gender)}${h.level ? ` · ${esc(h.level)}` : ''}${h.ageGroup ? ` · ${esc(h.ageGroup)}` : ''}${room[h.roomId] ? ` · ${esc(room[h.roomId].name)}` : ''}</small></span>
          <span class="count-badge ${capOf(h, room) && (count[h.id] || 0) > capOf(h, room) ? 'over' : ''}"><b>${count[h.id] || 0}${capOf(h, room) ? `<small>/${capOf(h, room)}</small>` : ''}</b><small>طالب</small></span>
        </a>`
      )
      .join('')}</div>` : empty('لا توجد حلقات بعد.', admin ? '<a class="btn" href="#/halaqat/new">إنشاء أول حلقة</a>' : '')}`;
}

export async function halaqaFormView(el, { params }) {
  if (!perms.manageHalaqat()) {
    el.innerHTML = pageHead('حلقة', { back: '#/halaqat' }) + empty('إدارة الحلقات للمدير فقط.');
    return;
  }
  const id = params[0];
  const [teachers, rooms] = await Promise.all([db.listTeachers(), db.listKind('school', 'room')]);
  const h = (id && (await db.getHalaqa(id))) || { name: '', teacherId: teachers[0]?.id, days: [], period: 'evening', gender: 'm', level: '', ageGroup: '' };
  const studentsIn = id ? (await db.listStudents({ halaqaId: id })).length : 0;

  el.innerHTML = `${pageHead(id ? 'تعديل الحلقة' : 'حلقة جديدة', { back: '#/halaqat' })}
    <form data-guard class="card form" id="f">
      <label class="field"><span>اسم الحلقة *</span><input name="name" required value="${esc(h.name)}"></label>
      <label class="field"><span>المعلم *</span><select name="teacherId" required>${options(teachers.map((t) => ({ v: t.id, n: t.name })), h.teacherId)}</select></label>
      <fieldset class="field"><legend>أيام الدراسة *</legend>
        <div class="chips">${DAYS.map((d) => `<label class="chip"><input type="checkbox" name="days" value="${d.v}" ${h.days?.includes(d.v) ? 'checked' : ''}><span>${d.n}</span></label>`).join('')}</div>
      </fieldset>
      <div class="field-row">
        <label class="field grow"><span>الفترة</span><select name="period">${options(PERIODS, h.period)}</select></label>
        <label class="field grow"><span>الجنس</span><select name="gender">${options(GENDERS.map((g) => ({ v: g.v, n: g.group })), h.gender)}</select></label>
      </div>
      <div class="field-row">
        <label class="field grow"><span>المستوى</span><input name="level" value="${esc(h.level)}" list="levels" placeholder="مبتدئ، متوسط…"></label>
        <label class="field grow"><span>الفئة العمرية</span><input name="ageGroup" value="${esc(h.ageGroup)}" list="ages" placeholder="10–13 سنة"></label>
      </div>
      <div class="field-row">
        <label class="field grow"><span>من الساعة</span><input type="time" name="startTime" value="${esc(h.startTime || '')}"></label>
        <label class="field grow"><span>إلى الساعة</span><input type="time" name="endTime" value="${esc(h.endTime || '')}"></label>
      </div>
      <div class="field-row">
        <label class="field grow"><span>القاعة</span><select name="roomId">${options(rooms.map((r) => ({ v: r.id, n: r.name + (r.capacity ? ` (${r.capacity})` : '') })), h.roomId || '', { empty: '— بدون —' })}</select></label>
        <label class="field grow"><span>السعة القصوى</span><input type="number" name="capacity" min="0" max="200" inputmode="numeric" value="${esc(h.capacity || '')}" placeholder="عدد الطلاب"></label>
      </div>
      ${rooms.length ? '' : '<small class="muted">لإضافة القاعات: المزيد ← شؤون المدرسة ← القاعات.</small>'}
      <fieldset class="field"><legend>لون الحلقة (يميّزها في البطاقات والقوائم والتقارير)</legend>
        <div class="hc-pick">${[{ v: '', n: 'تلقائي', c: hColor({ id: h.id || 'new', name: h.name }) }, ...HCOLORS].map((c) => `<label class="hc-opt" title="${c.n}"><input type="radio" name="color" value="${c.v}" ${(h.color || '') === c.v ? 'checked' : ''}><i style="--hc:${c.c}">${c.v ? '' : 'A'}</i></label>`).join('')}</div>
      </fieldset>
      <datalist id="levels"><option>تمهيدي</option><option>مبتدئ</option><option>متوسط</option><option>متقدم</option></datalist>
      <datalist id="ages"><option>6–9 سنوات</option><option>10–13 سنة</option><option>14–17 سنة</option><option>بالغون</option></datalist>
      <div class="form-actions"><button class="btn grow" type="submit">${icon('check')} حفظ</button></div>
      ${id ? `<button class="btn danger ghost" type="button" id="del">${icon('trash')} حذف الحلقة</button>` : ''}
    </form>`;

  const form = el.querySelector('#f');
  form.onsubmit = async (e) => {
    e.preventDefault();
    const fd = new FormData(form);
    const days = fd.getAll('days').map(Number);
    if (!days.length) return toast('اختر يومًا واحدًا على الأقل', 'err');
    const data = { ...h, ...Object.fromEntries(fd), days, name: fd.get('name').trim(), capacity: Number(fd.get('capacity')) || null };
    if (data.startTime && data.endTime && data.endTime <= data.startTime) return toast('وقت النهاية قبل البداية', 'err');
    await db.saveHalaqa(data);
    toast('تم حفظ الحلقة ✔');
    navigate('#/halaqat');
  };
  el.querySelector('#del')?.addEventListener('click', async () => {
    if (studentsIn) return toast(`لا يمكن الحذف: في الحلقة ${studentsIn} طالب. انقلهم أولًا.`, 'err');
    if (!(await confirmBox('حذف هذه الحلقة؟'))) return;
    await db.deleteHalaqa(id);
    toast('تم الحذف');
    navigate('#/halaqat');
  });
}
