// المعلمون: للمدير فقط
import { db } from '../db.js';
import { perms, currentUser } from '../session.js';
import { esc } from '../utils.js';
import { ROLES, roleName } from '../constants.js';
import { icon, toast, pageHead, empty, options, confirmBox } from '../ui.js';
import { navigate } from '../app.js';

export async function teachersView(el) {
  if (!perms.manageTeachers()) {
    el.innerHTML = pageHead('المعلمون', { back: '#/more' }) + empty('إدارة المعلمين للمدير فقط.');
    return;
  }
  const [teachers, halaqat] = await Promise.all([db.listTeachers(), db.listHalaqat()]);
  const hs = (id) => halaqat.filter((h) => h.teacherId === id).map((h) => h.name);
  el.innerHTML = `${pageHead('المعلمون', { back: '#/more', actions: `<a class="btn small" href="#/teachers/new">${icon('plus')} معلم</a>` })}
    <div class="list">${teachers
      .map(
        (t) => `<a class="list-item" href="#/teachers/${t.id}">
          <span class="avatar ${t.role === 'admin' ? 'admin' : ''}">${esc(t.name.slice(0, 1))}</span>
          <span class="li-main"><b>${esc(t.name)}</b><small>${roleName(t.role)}${t.phone ? ` · <span dir="ltr">${esc(t.phone)}</span>` : ''}</small>
          <small>${esc(hs(t.id).join('، ') || 'لا حلقات')}</small></span>
        </a>`
      )
      .join('')}</div>`;
}

export async function teacherFormView(el, { params }) {
  if (!perms.manageTeachers()) {
    el.innerHTML = pageHead('معلم', { back: '#/more' }) + empty('إدارة المعلمين للمدير فقط.');
    return;
  }
  const id = params[0];
  const t = (id && (await db.getTeacher(id))) || { name: '', phone: '', role: 'teacher' };
  el.innerHTML = `${pageHead(id ? 'تعديل معلم' : 'معلم جديد', { back: '#/teachers' })}
    <form class="card form" id="f">
      <label class="field"><span>الاسم *</span><input name="name" required value="${esc(t.name)}"></label>
      <label class="field"><span>الهاتف</span><input name="phone" type="tel" dir="ltr" inputmode="tel" value="${esc(t.phone)}"></label>
      <label class="field"><span>الدور</span><select name="role">${options(ROLES, t.role)}</select></label>
      <div class="form-actions"><button class="btn grow" type="submit">${icon('check')} حفظ</button></div>
      ${id ? `<button class="btn danger ghost" type="button" id="del">${icon('trash')} حذف</button>` : ''}
    </form>`;
  const form = el.querySelector('#f');
  form.onsubmit = async (e) => {
    e.preventDefault();
    const data = { ...t, ...Object.fromEntries(new FormData(form)) };
    data.name = data.name.trim();
    if (id && t.role === 'admin' && data.role !== 'admin') {
      const admins = (await db.listTeachers()).filter((x) => x.role === 'admin');
      if (admins.length <= 1) return toast('يجب أن يبقى مدير واحد على الأقل', 'err');
    }
    await db.saveTeacher(data);
    toast('تم الحفظ ✔');
    navigate('#/teachers');
  };
  el.querySelector('#del')?.addEventListener('click', async () => {
    if (id === currentUser()?.id) return toast('لا يمكنك حذف حسابك الحالي', 'err');
    const n = (await db.listHalaqat()).filter((h) => h.teacherId === id).length;
    if (n) return toast(`لا يمكن الحذف: لهذا المعلم ${n} حلقة. غيّر معلم الحلقات أولًا.`, 'err');
    if (!(await confirmBox(`حذف ${t.name}؟`))) return;
    await db.deleteTeacher(id);
    toast('تم الحذف');
    navigate('#/teachers');
  });
}
