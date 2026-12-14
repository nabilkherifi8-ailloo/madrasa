// المعلمون: للمدير فقط
import { db } from '../db.js';
import { perms, currentUser, isDemo } from '../session.js';
import { createTeacherAccount, authErrorText } from '../cloud.js';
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
          <span class="li-main"><b>${esc(t.name)}</b><small>${roleName(t.role)}${t.active === false ? ' · <span class="warn-text">معطَّل</span>' : ''}${t.phone ? ` · <span dir="ltr">${esc(t.phone)}</span>` : ''}</small>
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
  const cloudMode = !isDemo();
  const t = (id && (await db.getTeacher(id))) || { name: '', phone: '', role: 'teacher', email: '', active: true };
  const isNew = !id;
  el.innerHTML = `${pageHead(id ? 'تعديل معلم' : 'معلم جديد', { back: id ? `#/teachers/${id}` : '#/teachers' })}
    <form data-guard class="card form" id="f" autocomplete="off">
      <label class="field"><span>الاسم *</span><input name="name" required value="${esc(t.name)}"></label>
      <label class="field"><span>الهاتف</span><input name="phone" type="tel" dir="ltr" inputmode="tel" value="${esc(t.phone)}"></label>
      <label class="field"><span>الدور</span><select name="role">${options(ROLES, t.role)}</select></label>
      ${cloudMode ? `
        <label class="field"><span>البريد الإلكتروني (للدخول) ${isNew ? '*' : ''}</span>
          <input name="email" type="email" dir="ltr" ${isNew ? 'required' : 'readonly'} value="${esc(t.email || '')}" autocomplete="off"></label>
        ${isNew ? `<label class="field"><span>كلمة المرور الأولى * (6 أحرف على الأقل)</span>
          <input name="password" type="text" dir="ltr" minlength="6" required autocomplete="off">
          <small class="muted">أعطها للمعلم، ويستطيع تغييرها بعد الدخول من قائمة اسمه أعلى الشاشة.</small></label>` : ''}
        ${!isNew ? `<label class="chip"><input type="checkbox" name="active" ${t.active !== false ? 'checked' : ''}><span>الحساب مفعَّل</span></label>
          <small class="muted">لإيقاف معلم عن الدخول: ألغِ التفعيل. (لا يُحذف الحساب حفاظًا على السجلات.)</small>` : ''}` : ''}
      <div class="form-actions"><button class="btn grow" type="submit" id="sv">${icon('check')} حفظ</button></div>
      ${id && !cloudMode ? `<button class="btn danger ghost" type="button" id="del">${icon('trash')} حذف</button>` : ''}
    </form>`;
  const form = el.querySelector('#f');
  form.onsubmit = async (e) => {
    e.preventDefault();
    const fd = Object.fromEntries(new FormData(form));
    const data = { ...t, name: fd.name.trim(), phone: fd.phone, role: fd.role };
    if (cloudMode && !isNew) data.active = !!fd.active;
    if (id && t.role === 'admin' && (data.role !== 'admin' || data.active === false)) {
      const admins = (await db.listTeachers()).filter((x) => x.role === 'admin' && x.active !== false);
      if (admins.length <= 1) return toast('يجب أن يبقى مدير واحد مفعَّل على الأقل', 'err');
    }
    if (id === currentUser()?.id && data.active === false) return toast('لا يمكنك تعطيل حسابك', 'err');
    const btn = el.querySelector('#sv');
    btn.disabled = true;
    try {
      if (cloudMode && isNew) {
        if (!navigator.onLine) throw new Error('إنشاء حساب معلم يحتاج اتصالًا بالإنترنت.');
        data.id = await createTeacherAccount(fd.email, fd.password);
        data.email = fd.email.trim();
        data.active = true;
      }
      await db.saveTeacher(data);
      toast(isNew && cloudMode ? `أُنشئ حساب ${data.name} ✔ — أرسل له البريد وكلمة المرور` : 'تم الحفظ ✔');
      navigate('#/teachers');
    } catch (err) {
      toast(authErrorText(err), 'err');
      btn.disabled = false;
    }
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
