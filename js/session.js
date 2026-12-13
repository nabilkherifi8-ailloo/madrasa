// المستخدم الحالي والصلاحيات.
// - وضع السحابة (الافتراضي): المستخدم هو صاحب الحساب في Firebase Authentication،
//   وقواعد الأمان على الخادم تفرض الصلاحيات نفسها المكتوبة هنا.
// - وضع التجربة: لا حسابات — زر لتبديل المستخدم (مدير / معلم) ببيانات وهمية.
import { db } from './db.js';

const KEY = 'madrasa.userId';
const MODE_KEY = 'madrasa.mode';
let user = null;
let authUid = null;

export const getMode = () => (localStorage.getItem(MODE_KEY) === 'demo' ? 'demo' : 'cloud');
export const isDemo = () => getMode() === 'demo';
export const setMode = (m) => localStorage.setItem(MODE_KEY, m);
export const setAuthUid = (uid) => (authUid = uid);

export async function loadSession() {
  if (!isDemo()) {
    user = authUid ? (await db.getTeacher(authUid)) || null : null;
    db.setActor(user?.id);
    return user;
  }
  const teachers = await db.listTeachers();
  const id = localStorage.getItem(KEY);
  user = teachers.find((t) => t.id === id) || teachers.find((t) => t.role === 'admin') || teachers[0] || null;
  db.setActor(user?.id);
  return user;
}

export function setUser(id) {
  localStorage.setItem(KEY, id);
}

export const currentUser = () => user;
export const isAdmin = () => user?.role === 'admin';

/** الحلقات التي يراها المستخدم: كلها للمدير، وحلقاته فقط للمعلم */
export async function visibleHalaqat() {
  const all = await db.listHalaqat();
  return isAdmin() ? all : all.filter((h) => h.teacherId === user?.id);
}

export async function visibleStudents(opts = {}) {
  const hs = await visibleHalaqat();
  const ids = new Set(hs.map((h) => h.id));
  const all = await db.listStudents(opts);
  return isAdmin() ? all : all.filter((s) => ids.has(s.halaqaId));
}

export async function canSeeStudent(s) {
  if (!s) return false;
  if (isAdmin()) return true;
  const h = await db.getHalaqa(s.halaqaId);
  return h?.teacherId === user?.id;
}

export const perms = {
  manageTeachers: () => isAdmin(),
  manageHalaqat: () => isAdmin(),
  changeStudentHalaqa: () => isAdmin(),
  deleteStudent: () => isAdmin(),
  settings: () => isAdmin(),
};
