// نقطة الدخول: التهيئة، التوجيه (router)، الشريط العلوي والسفلي، Service Worker
import { db } from './db.js';
import { seedDemo } from './seed.js';
import { loadSession, currentUser, setUser } from './session.js';
import { icon, openSheet, toast, closeSheet } from './ui.js';
import { esc } from './utils.js';
import { roleName } from './constants.js';

import { homeView } from './views/home.js';
import { attendanceView } from './views/attendance.js';
import { reciteView } from './views/recite.js';
import { studentsView, studentFormView } from './views/students.js';
import { studentCardView } from './views/student-card.js';
import { halaqatView, halaqaFormView } from './views/halaqat.js';
import { teachersView, teacherFormView } from './views/teachers.js';
import { examsView, examFormView } from './views/exams.js';
import { settingsView } from './views/settings.js';
import { moreView, reportsView } from './views/more.js';

const routes = [
  { path: /^\/?$/, view: homeView, nav: 'home' },
  { path: /^\/attendance$/, view: attendanceView, nav: 'attendance' },
  { path: /^\/recite$/, view: reciteView, nav: 'recite' },
  { path: /^\/students$/, view: studentsView, nav: 'students' },
  { path: /^\/students\/new$/, view: studentFormView, nav: 'students' },
  { path: /^\/students\/([\w-]+)\/edit$/, view: studentFormView, nav: 'students' },
  { path: /^\/students\/([\w-]+)$/, view: studentCardView, nav: 'students' },
  { path: /^\/halaqat$/, view: halaqatView, nav: 'more' },
  { path: /^\/halaqat\/new$/, view: halaqaFormView, nav: 'more' },
  { path: /^\/halaqat\/([\w-]+)$/, view: halaqaFormView, nav: 'more' },
  { path: /^\/teachers$/, view: teachersView, nav: 'more' },
  { path: /^\/teachers\/new$/, view: teacherFormView, nav: 'more' },
  { path: /^\/teachers\/([\w-]+)$/, view: teacherFormView, nav: 'more' },
  { path: /^\/exams$/, view: examsView, nav: 'more' },
  { path: /^\/exams\/new$/, view: examFormView, nav: 'more' },
  { path: /^\/exams\/([\w-]+)$/, view: examFormView, nav: 'more' },
  { path: /^\/reports$/, view: reportsView, nav: 'more' },
  { path: /^\/settings$/, view: settingsView, nav: 'more' },
  { path: /^\/more$/, view: moreView, nav: 'more' },
];

const NAV = {
  home: ['home', 'الرئيسية'],
  attendance: ['check', 'الحضور'],
  recite: ['book', 'التسميع'],
  students: ['users', 'الطلاب'],
  more: ['menu', 'المزيد'],
};

function parseHash() {
  const h = location.hash.replace(/^#/, '') || '/';
  const [path, qs] = h.split('?');
  return { path, query: Object.fromEntries(new URLSearchParams(qs || '')) };
}

let renderSeq = 0;
async function render() {
  const seq = ++renderSeq;
  closeSheet();
  const { path, query } = parseHash();
  const view = document.getElementById('view');
  const route = routes.find((r) => r.path.test(path));
  document.querySelectorAll('[data-nav]').forEach((a) => a.classList.toggle('active', a.dataset.nav === route?.nav));
  if (!route) {
    view.innerHTML = '<div class="empty"><p>الصفحة غير موجودة.</p><a class="btn" href="#/">العودة إلى الرئيسية</a></div>';
    return;
  }
  const params = path.match(route.path).slice(1);
  try {
    const ctx = { params, query, isCurrent: () => seq === renderSeq };
    await route.view(view, ctx);
    if (seq === renderSeq && !query.keepScroll) window.scrollTo(0, 0);
  } catch (e) {
    console.error(e);
    view.innerHTML = `<div class="empty"><p>حدث خطأ: ${esc(e.message)}</p><a class="btn" href="#/">الرئيسية</a></div>`;
  }
}

export function navigate(hash, { replace } = {}) {
  if (replace) {
    history.replaceState(null, '', hash);
    render();
  } else if (location.hash === hash) render();
  else location.hash = hash;
}
window.addEventListener('hashchange', render);

async function refreshHeader() {
  const s = await db.getSettings();
  document.getElementById('schoolName').textContent = s.schoolName;
  document.title = s.schoolName;
  const u = currentUser();
  document.getElementById('userBtn').innerHTML = u
    ? `${icon('user')}<span><b>${esc(u.name)}</b><small>${roleName(u.role)}</small></span>`
    : `${icon('user')}<span>اختيار مستخدم</span>`;
}

/** تبديل المستخدم للتجربة (المرحلة الأولى فقط) */
async function openUserSwitcher() {
  const teachers = await db.listTeachers();
  const u = currentUser();
  const { el, close } = openSheet(`
    <h2>الدخول باسم…</h2>
    <p class="muted small">في النموذج الأولي لا توجد كلمات مرور. اختر مستخدمًا لتجربة صلاحيات المدير أو المعلم.</p>
    <div class="list">
      ${teachers
        .map(
          (t) => `<button class="list-item ${t.id === u?.id ? 'selected' : ''}" data-id="${t.id}">
            <span class="avatar ${t.role === 'admin' ? 'admin' : ''}">${esc(t.name.slice(0, 1))}</span>
            <span class="li-main"><b>${esc(t.name)}</b><small>${roleName(t.role)}</small></span>
            ${t.id === u?.id ? icon('check') : ''}
          </button>`
        )
        .join('')}
    </div>`);
  el.querySelectorAll('[data-id]').forEach((b) =>
    b.addEventListener('click', async () => {
      setUser(b.dataset.id);
      await loadSession();
      await refreshHeader();
      close();
      toast(`أنت الآن: ${currentUser().name}`);
      navigate('#/');
    })
  );
}

function setupNav() {
  document.querySelectorAll('[data-nav]').forEach((a) => {
    const [ic, label] = NAV[a.dataset.nav];
    a.innerHTML = `${icon(ic)}<span>${label}</span>`;
  });
  document.getElementById('userBtn').addEventListener('click', openUserSwitcher);
}

function setupNetStatus() {
  const el = document.getElementById('netStatus');
  const upd = () => (el.hidden = navigator.onLine);
  window.addEventListener('online', upd);
  window.addEventListener('offline', upd);
  upd();
}

function setupServiceWorker() {
  if (!('serviceWorker' in navigator)) return;
  if (location.protocol === 'file:') return;
  navigator.serviceWorker.register('sw.js').then((reg) => {
    const promptUpdate = (w) => {
      const banner = document.getElementById('banner');
      banner.innerHTML = `<div class="banner">نسخة جديدة من التطبيق متاحة. <button class="btn small" id="swUpdate">تحديث الآن</button></div>`;
      document.getElementById('swUpdate').onclick = () => w.postMessage('skipWaiting');
    };
    if (reg.waiting && navigator.serviceWorker.controller) promptUpdate(reg.waiting);
    reg.addEventListener('updatefound', () => {
      const w = reg.installing;
      w?.addEventListener('statechange', () => {
        if (w.state === 'installed' && navigator.serviceWorker.controller) promptUpdate(w);
      });
    });
  });
  // إعادة التحميل فقط عند تحديث نسخة قائمة (لا عند أول تثبيت)
  const hadController = !!navigator.serviceWorker.controller;
  let reloaded = false;
  navigator.serviceWorker.addEventListener('controllerchange', () => {
    if (reloaded || !hadController) return;
    reloaded = true;
    location.reload();
  });
}

async function boot() {
  setupNav();
  setupNetStatus();
  try {
    await db.init();
    if (await db.isEmpty()) await seedDemo();
    await loadSession();
    await refreshHeader();
    db.subscribe((col) => {
      if (col === 'settings' || col === 'teachers' || col === '*') loadSession().then(refreshHeader);
    });
    if (navigator.storage?.persist) navigator.storage.persist().catch(() => {});
  } catch (e) {
    console.error(e);
    document.getElementById('view').innerHTML = `<div class="empty"><p>تعذّر فتح قاعدة البيانات المحلية: ${esc(e.message)}</p></div>`;
    return;
  }
  await render();
  setupServiceWorker();
}

boot();
