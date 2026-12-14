// نقطة الدخول: التهيئة، التوجيه (router)، الشريط العلوي والسفلي، Service Worker
import { db } from './db.js';
import { seedDemo } from './seed.js';
import { loadSession, currentUser, setUser, isDemo, setMode, setAuthUid } from './session.js';
import { icon, openSheet, toast, closeSheet, confirmBox, skeleton, isDirty, setDirty, empty } from './ui.js';
import { esc, fmtDate } from './utils.js';
import { roleName } from './constants.js';
import * as cloud from './cloud.js';
import { loginView } from './views/login.js';
import { applyPrefs } from './prefs.js';
import { pushRecent } from './memory.js';
import { applyBrand } from './brand.js';

import { homeView } from './views/home.js';
import { attendanceView } from './views/attendance.js';
import { reciteView } from './views/recite.js';
import { studentsView, studentFormView } from './views/students.js';
import { studentCardView } from './views/student-card.js';
import { halaqatView, halaqaFormView } from './views/halaqat.js';
import { teachersView, teacherFormView } from './views/teachers.js';
import { examsView, examFormView } from './views/exams.js';
import { settingsView } from './views/settings.js';
import { moreView } from './views/more.js';
import { reportsView } from './views/reports.js';
import { certificateView } from './views/certificate.js';
import { guideView } from './views/guide.js';
import { orgListView, orgFormView, schoolView, capacityView } from './views/org.js';
import { timetableView } from './views/timetable.js';
import { calendarView } from './views/calendar.js';
import { prepView } from './views/prep.js';
import { archiveView } from './views/archive.js';
import { broadcastView } from './views/broadcast.js';
import { docsView, docView, docNewView, idCardsView } from './views/docs.js';
import { liveView } from './views/live.js';
import { teacherPageView, todayView, printFormsView } from './views/people.js';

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
  { path: /^\/teachers\/([\w-]+)\/edit$/, view: teacherFormView, nav: 'more' },
  { path: /^\/teachers\/([\w-]+)$/, view: teacherPageView, nav: 'more' },
  { path: /^\/today$/, view: todayView, nav: 'home' },
  { path: /^\/print$/, view: printFormsView, nav: 'more' },
  { path: /^\/exams$/, view: examsView, nav: 'more' },
  { path: /^\/exams\/new$/, view: examFormView, nav: 'more' },
  { path: /^\/exams\/([\w-]+)$/, view: examFormView, nav: 'more' },
  { path: /^\/reports$/, view: reportsView, nav: 'reports' },
  { path: /^\/certificate\/([\w-]+)$/, view: certificateView, nav: 'students' },
  { path: /^\/guide$/, view: guideView, nav: 'more' },
  { path: /^\/school$/, view: schoolView, nav: 'more' },
  { path: /^\/org\/(\w+)$/, view: orgListView, nav: 'more' },
  { path: /^\/org\/(\w+)\/new$/, view: orgFormView, nav: 'more' },
  { path: /^\/org\/(\w+)\/([\w-]+)$/, view: orgFormView, nav: 'more' },
  { path: /^\/capacity$/, view: capacityView, nav: 'more' },
  { path: /^\/timetable$/, view: timetableView, nav: 'more' },
  { path: /^\/calendar$/, view: calendarView, nav: 'more' },
  { path: /^\/prep$/, view: prepView, nav: 'more' },
  { path: /^\/archive$/, view: archiveView, nav: 'more' },
  { path: /^\/broadcast$/, view: broadcastView, nav: 'more' },
  { path: /^\/docs$/, view: docsView, nav: 'more' },
  { path: /^\/doc\/new$/, view: docNewView, nav: 'students' },
  { path: /^\/doc\/([\w-]+)$/, view: docView, nav: 'more' },
  { path: /^\/idcards$/, view: idCardsView, nav: 'more' },
  { path: /^\/live$/, view: liveView, nav: 'live' },
  { path: /^\/settings$/, view: settingsView, nav: 'more' },
  { path: /^\/more$/, view: moreView, nav: 'more' },
];

const NAV = {
  home: ['home', 'الرئيسية', '#/'],
  attendance: ['check', 'الحضور', '#/attendance'],
  live: ['play', 'وضع الحلقة', '#/live'],
  recite: ['book', 'التسميع', '#/recite'],
  reports: ['chart', 'التقارير', '#/reports'],
  students: ['users', 'الطلاب', '#/students'],
  more: ['menu', 'المزيد', '#/more'],
};
/** الشريط السفلي حسب الدور: المعلم «وضع الحلقة»، والمدير «التقارير» */
const navFor = (role) => (role === 'admin'
  ? ['home', 'attendance', 'reports', 'students', 'more']
  : ['home', 'live', 'recite', 'students', 'more']);
let navRole = null;
function refreshNav() {
  const role = currentUser()?.role === 'admin' ? 'admin' : 'teacher';
  if (role === navRole) return;
  navRole = role;
  const links = document.querySelectorAll('#bottomnav a');
  navFor(role).forEach((k, i) => {
    const [ic, label, href] = NAV[k];
    links[i].dataset.nav = k;
    links[i].href = href;
    links[i].innerHTML = `${icon(ic)}<span>${label}</span>`;
  });
  markActiveNav();
}
function markActiveNav() {
  const route = routes.find((r) => r.path.test(parseHash().path));
  const items = [...document.querySelectorAll('[data-nav]')];
  const target = items.some((a) => a.dataset.nav === route?.nav) ? route?.nav : route?.nav === 'live' ? 'home' : 'more';
  items.forEach((a) => a.classList.toggle('active', a.dataset.nav === target));
}

function parseHash() {
  const h = location.hash.replace(/^#/, '') || '/';
  const [path, qs] = h.split('?');
  return { path, query: Object.fromEntries(new URLSearchParams(qs || '')) };
}

let renderSeq = 0;
let lastPath = null;
let signedOut = false; // وضع السحابة دون دخول
async function render() {
  const seq = ++renderSeq;
  closeSheet();
  setDirty(false);
  shownHash = location.hash;
  const { path, query } = parseHash();
  const view = document.getElementById('view');
  document.body.classList.toggle('auth', signedOut);
  if (signedOut) return;
  const route = routes.find((r) => r.path.test(path));
  refreshNav();
  markActiveNav();
  if (!route) {
    view.innerHTML = '<div class="empty"><p>الصفحة غير موجودة.</p><a class="btn" href="#/">العودة إلى الرئيسية</a></div>';
    return;
  }
  const params = path.match(route.path).slice(1);
  // صفحة جديدة: هيكل مبدئي إن تأخّر التحميل، ثم ظهور ناعم. إعادة رسم الصفحة نفسها تبقى ساكنة.
  const samePage = path === lastPath;
  lastPath = path;
  const first = view.firstElementChild;
  const skelT = samePage ? 0 : setTimeout(() => {
    if (seq === renderSeq && view.firstElementChild === first) view.innerHTML = skeleton();
  }, 160);
  try {
    const ctx = { params, query, isCurrent: () => seq === renderSeq };
    const wide = matchMedia('(min-width: 1000px)').matches;
    const isList = route.view === studentsView, isCard = route.view === studentCardView;
    if (wide && (isList || isCard)) {
      // الحاسوب واللوحي: قائمة الطلاب يمينًا وبطاقة الطالب يسارًا
      let split = view.querySelector(':scope > .split');
      const fresh = !split;
      if (!fresh) clearTimeout(skelT);
      if (fresh) {
        view.innerHTML = '<div class="split"><aside class="split-list"></aside><section class="split-main"></section></div>';
        split = view.firstElementChild;
      }
      const listEl = split.querySelector('.split-list');
      const mainEl = split.querySelector('.split-main');
      if (fresh || isList) await studentsView(listEl, { ...ctx, query: isList ? query : {} });
      else listEl.querySelectorAll('[data-sid]').forEach((a) => a.classList.toggle('selected', a.dataset.sid === params[0]));
      if (isCard) await studentCardView(mainEl, ctx);
      else mainEl.innerHTML = empty('اختر طالبًا من القائمة لعرض بطاقته هنا.', '', 'users');
      mainEl.classList.remove('enter'); void mainEl.offsetWidth; mainEl.classList.add('enter');
    } else await route.view(view, ctx);
    clearTimeout(skelT);
    hideSplash();
    if (seq === renderSeq && !samePage) {
      view.classList.remove('enter');
      void view.offsetWidth;
      view.classList.add('enter');
    }
    if (seq === renderSeq && !query.keepScroll) window.scrollTo(0, 0);
    if (seq === renderSeq) { rememberPage(path, view); addHelp(path, view); }
  } catch (e) {
    clearTimeout(skelT);
    console.error(e);
    view.innerHTML = `<div class="empty"><p>حدث خطأ: ${esc(e.message)}</p><a class="btn" href="#/">الرئيسية</a></div>`;
  }
}

/** زر «؟» في رأس كل صفحة يفتح شرحها من الدليل */
const HELP = [
  [/^\/attendance/, 'attendance'], [/^\/live/, 'live'], [/^\/recite/, 'recite'], [/^\/prep/, 'prep'], [/^\/broadcast/, 'broadcast'],
  [/^\/(students|certificate)/, 'students'], [/^\/reports/, 'reports'], [/^\/(docs?|idcards|archive)/, 'docs'], [/^\/exams/, 'exams'],
  [/^\/print/, 'print'], [/^\/(teachers\/[\w-]+|today)/, 'teacher'],
  [/^\/(halaqat|teachers|settings|school|org|calendar|timetable|capacity)/, 'admin'],
];
function addHelp(path, view) {
  const actions = view.querySelector('.page-head .page-actions');
  if (!actions || actions.querySelector('.help-btn')) return;
  let key = HELP.find(([re]) => re.test(path))?.[1];
  if (!key) return;
  if (key === 'admin' && currentUser()?.role !== 'admin') key = 'tips';
  actions.insertAdjacentHTML('beforeend', `<a class="icon-btn help-btn no-print" href="#/guide?s=${key}" aria-label="شرح هذه الشاشة" title="شرح هذه الشاشة">${icon('help')}</a>`);
}

/** «آخر ما فتحت»: الطلاب والمعلمون والوثائق والاختبارات */
const RECENT_TYPES = [
  [/^\/students\/(?!new)[\w-]+$/, 'user', '.profile-hero h2'],
  [/^\/teachers\/(?!new)[\w-]+$/, 'users', '.profile-hero h2, .page-head h1'],
];
function rememberPage(path, view) {
  const t = RECENT_TYPES.find(([re]) => re.test(path));
  if (!t) return;
  const title = view.querySelector(t[2])?.textContent?.trim();
  if (title) pushRecent(currentUser()?.id, { hash: '#' + path, title: title.slice(0, 40), icon: t[1] });
}

export function navigate(hash, { replace } = {}) {
  if (replace) {
    history.replaceState(null, '', hash);
    render();
  } else if (location.hash === hash) render();
  else location.hash = hash;
}
// تحذير قبل مغادرة صفحة فيها تعديلات غير محفوظة
let shownHash = location.hash;
let guarding = false;
let booted = false; // لا رسم قبل تهيئة قاعدة البيانات
window.addEventListener('hashchange', async () => {
  if (guarding || !booted) return;
  if (isDirty() && location.hash !== shownHash) {
    const target = location.hash;
    guarding = true;
    history.replaceState(history.state, '', shownHash);
    const ok = await confirmBox('لديك تعديلات غير محفوظة في هذه الصفحة. هل تريد المغادرة وترك التعديلات؟', { okText: 'مغادرة دون حفظ', cancelText: 'البقاء', danger: true });
    guarding = false;
    if (!ok) return;
    setDirty(false);
    history.replaceState(history.state, '', target);
  }
  render();
});

function hideSplash() {
  const sp = document.getElementById('splash');
  if (!sp || sp.classList.contains('gone')) return;
  sp.classList.add('gone');
  setTimeout(() => sp.remove(), 400);
}
setTimeout(hideSplash, 8000);

async function refreshHeader() {
  const s = await db.getSettings();
  applyBrand(s);
  applyPrefs();
  document.getElementById('schoolName').textContent = s.schoolName;
  document.title = s.schoolName;
  const u = currentUser();
  document.getElementById('userBtn').innerHTML = u
    ? `${icon('user')}<span><b>${esc(u.name)}</b><small>${roleName(u.role)}</small></span>`
    : `${icon('user')}<span>اختيار مستخدم</span>`;
}

/** قائمة المستخدم: في السحابة (المزامنة، كلمة المرور، الخروج)، وفي التجربة (تبديل المستخدم) */
async function openUserMenu() {
  if (isDemo()) return openUserSwitcher();
  const u = currentUser();
  const last = await db.getMeta('lastSyncAt');
  const pend = cloud.pendingCount();
  const { el, close } = openSheet(`
    <div class="profile-top"><span class="avatar big ${u?.role === 'admin' ? 'admin' : ''}">${esc((u?.name || '؟').slice(0, 1))}</span>
      <div><h2>${esc(u?.name || '')}</h2><div class="muted small">${roleName(u?.role)} · <span dir="ltr">${esc(cloud.currentAuthUser()?.email || '')}</span></div></div></div>
    <div class="card sync-box">
      <div>${navigator.onLine ? '🟢 متصل بالإنترنت' : '🟠 دون اتصال — يُحفظ كل شيء على الجهاز ويُرفع تلقائيًا لاحقًا'}</div>
      <div class="muted small">${pend ? `تغييرات بانتظار الرفع: <b>${pend}</b>` : 'لا توجد تغييرات بانتظار الرفع'}</div>
      <div class="muted small">آخر مزامنة: ${last ? esc(fmtDate(last.slice(0, 10), { day: 'numeric', month: 'long' })) + ' ' + esc(new Date(last).toLocaleTimeString('ar-DZ-u-nu-latn', { hour: '2-digit', minute: '2-digit' })) : '—'}</div>
    </div>
    <form class="form" id="pwf">
      <h3>تغيير كلمة المرور</h3>
      <input name="old" type="password" dir="ltr" placeholder="كلمة المرور الحالية" required autocomplete="current-password">
      <input name="nw" type="password" dir="ltr" placeholder="كلمة المرور الجديدة (6 أحرف على الأقل)" minlength="6" required autocomplete="new-password">
      <button class="btn secondary" type="submit">تغيير كلمة المرور</button>
    </form>
    <div class="sheet-actions">
      <button class="btn ghost" data-close>إغلاق</button>
      <button class="btn danger ghost grow" id="logout" style="margin:0">تسجيل الخروج</button>
    </div>`);
  el.querySelector('#pwf').onsubmit = async (e) => {
    e.preventDefault();
    try {
      await cloud.changePassword(e.target.old.value, e.target.nw.value);
      toast('تم تغيير كلمة المرور ✔');
      close();
    } catch (err) {
      toast(cloud.authErrorText(err), 'err');
    }
  };
  el.querySelector('#logout').onclick = async () => {
    if (cloud.pendingCount() > 0 && !(await confirmBox('توجد تغييرات لم تُرفع بعد إلى الخادم. إن خرجت الآن قد تضيع. اتصل بالإنترنت أولًا. هل تريد الخروج رغم ذلك؟'))) return;
    if (!(await confirmBox('تسجيل الخروج من هذا الجهاز؟'))) return;
    close();
    await cloud.signOutUser();
  };
}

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
    </div>
    <div class="card"><p class="muted small">أنت في وضع التجربة (بيانات وهمية على هذا الجهاز فقط).</p>
      <button class="btn" id="toCloud">الانتقال إلى حساب المدرسة الحقيقي</button></div>`);
  el.querySelector('#toCloud').onclick = () => { setMode('cloud'); location.hash = '#/'; location.reload(); };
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
  refreshNav();
  document.getElementById('userBtn').addEventListener('click', openUserMenu);
}

/** مؤشر المزامنة في الشريط العلوي: متصل/دون اتصال، والتعديلات المنتظرة، ووقت آخر مزامنة */
let lastSync = null;
export function updateSyncChip() {
  const el = document.getElementById('syncBtn');
  if (!el) return;
  const online = navigator.onLine;
  if (isDemo()) {
    el.hidden = online;
    el.className = 'sync-chip off';
    el.innerHTML = `${icon('cloudoff')}<span>دون اتصال</span>`;
    return;
  }
  el.hidden = signedOut;
  const pend = cloud.pendingCount();
  const time = lastSync ? new Date(lastSync).toLocaleTimeString('ar-DZ-u-nu-latn', { hour: '2-digit', minute: '2-digit' }) : '';
  if (!online) {
    el.className = 'sync-chip off';
    el.innerHTML = `${icon('cloudoff')}<span>دون اتصال${pend ? ` · <b>${pend}</b>` : ''}</span>`;
    el.title = pend ? `${pend} تعديل محفوظ على الجهاز، يُرفع عند عودة الاتصال` : 'دون اتصال — يُحفظ كل شيء على الجهاز';
  } else if (pend) {
    el.className = 'sync-chip busy';
    el.innerHTML = `${icon('sync')}<span><b>${pend}</b></span>`;
    el.title = `جارٍ رفع ${pend} تعديل`;
  } else {
    el.className = 'sync-chip ok';
    el.innerHTML = `${icon('cloud')}${time ? `<span>${esc(time)}</span>` : ''}`;
    el.title = time ? `كل شيء محفوظ على الخادم · آخر مزامنة ${time}` : 'متصل';
  }
  el.setAttribute('aria-label', el.title);
}

function setupNetStatus() {
  window.addEventListener('online', updateSyncChip);
  window.addEventListener('offline', updateSyncChip);
  document.getElementById('syncBtn').addEventListener('click', openUserMenu);
  updateSyncChip();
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

async function bootDemo() {
  await db.init({ name: 'madrasa-db' });
  if (await db.isEmpty()) await seedDemo();
  await loadSession();
  await refreshHeader();
  db.subscribe((col) => {
    if (col === 'settings' || col === 'teachers' || col === '*') loadSession().then(refreshHeader);
  });
  document.body.classList.add('demo');
  booted = true;
  await render();
}

let sync = null;
let syncMe = null;
function startMySync() {
  sync?.stop();
  sync = cloud.startSync(db, syncMe, {
    onError: (e) => {
      if (e?.code === 'permission-denied') toast('رفض الخادم الوصول إلى بعض البيانات. قد يكون حسابك معطّلًا.', 'err');
      else if (e?.code === 'failed-precondition') console.warn('index building…', e.message);
    },
    onSynced: () => { lastSync = new Date().toISOString(); updateSyncChip(); },
  });
}

/** السحب للأسفل من أعلى الصفحة: إعادة الاتصال بالخادم وإعادة رسم الصفحة */
function setupPullToRefresh() {
  const ind = document.createElement('div');
  ind.className = 'ptr';
  ind.innerHTML = `${icon('sync')}<span></span>`;
  document.body.append(ind);
  let y0 = null, dy = 0;
  const can = (e) => scrollY <= 0 && !document.body.classList.contains('no-scroll') && !document.querySelector('.dlg-wrap')
    && !e.target.closest('.att-row, input, textarea, select, .tabs, .sheet');
  document.addEventListener('touchstart', (e) => { y0 = e.touches.length === 1 && can(e) ? e.touches[0].clientY : null; dy = 0; }, { passive: true });
  document.addEventListener('touchmove', (e) => {
    if (y0 == null) return;
    dy = e.touches[0].clientY - y0;
    if (dy <= 0 || scrollY > 0) { ind.classList.remove('show', 'arm'); return; }
    const d = Math.min(dy, 120);
    ind.classList.add('show');
    ind.classList.toggle('arm', d > 80);
    ind.style.transform = `translate(-50%, ${d * 0.6}px) rotate(${d * 3}deg)`;
    ind.querySelector('span').textContent = d > 80 ? 'أفلت للتحديث' : 'اسحب للتحديث';
  }, { passive: true });
  document.addEventListener('touchend', async () => {
    if (y0 == null) return;
    const go = dy > 80 && ind.classList.contains('arm');
    y0 = null;
    ind.classList.remove('show', 'arm');
    ind.style.transform = '';
    if (!go) return;
    if (syncMe && navigator.onLine) startMySync();
    await loadSession();
    await refreshHeader();
    await render();
    toast(navigator.onLine || isDemo() ? 'تم التحديث ✔' : 'دون اتصال: عُرضت البيانات المحفوظة على الجهاز');
  });
}

/** اختصارات لوحة المفاتيح (للمدير على الحاسوب) */
function setupShortcuts() {
  document.addEventListener('keydown', (e) => {
    if (e.ctrlKey || e.metaKey || e.altKey || currentUser()?.role !== 'admin') return;
    if (e.target.closest?.('input, textarea, select, [contenteditable]') || document.querySelector('.dlg-wrap')) return;
    if (e.key === '/') {
      e.preventDefault();
      const s = document.querySelector('#view input[type=search]');
      if (s) s.focus(); else navigate('#/students?focus=1');
    } else if (e.key === 'n' || e.key === 'N' || e.key === 'ى') {
      e.preventDefault();
      navigate('#/students/new');
    } else if (e.key === '?') {
      document.querySelector('.help-btn')?.click();
    }
  });
}

async function bootCloud() {
  cloud.initFirebase();
  await db.init({ name: `madrasa-cloud-${cloud.projectId}`, rem: cloud.remote });
  const view = document.getElementById('view');
  lastSync = await db.getMeta('lastSyncAt');
  cloud.onPending(updateSyncChip);
  cloud.onWriteError((e) => toast(e?.code === 'permission-denied' ? 'رُفض حفظ تعديل: ليست لديك صلاحية عليه.' : 'تعذّر رفع تعديل إلى الخادم.', 'err'));
  db.subscribe((col) => {
    if (col === 'settings' || col === 'teachers' || col === '*') loadSession().then(refreshHeader);
  });

  cloud.onAuth(async (fbUser) => {
    booted = true;
    sync?.stop();
    sync = null;
    if (!fbUser) {
      setAuthUid(null);
      await loadSession();
      signedOut = true;
      document.body.classList.add('auth');
      updateSyncChip();
      await refreshHeader();
      await loginView(view);
      hideSplash();
      return;
    }
    view.innerHTML = '<div class="loading">جارٍ تحميل البيانات…</div>';
    // جهاز مشترك: لا نُبقي بيانات مستخدم سابق
    const lastUid = await db.getMeta('authUid');
    if (lastUid && lastUid !== fbUser.uid) await db.clearAll({ silent: true });
    await db.setMeta('authUid', fbUser.uid);

    let me = await db.getTeacher(fbUser.uid);
    for (let i = 0; !me && i < 6; i++) {
      try { me = await cloud.fetchTeacher(fbUser.uid); } catch { /* قد يكون الحساب قيد الإنشاء */ }
      if (!me) await new Promise((r) => setTimeout(r, 1000));
    }
    if (!me || me.active === false) {
      await cloud.signOutUser();
      await loginView(view, { message: !me ? 'هذا الحساب غير مسجّل في المدرسة. اطلب من المدير إضافتك.' : 'هذا الحساب معطَّل. راجع المدير.' });
      hideSplash();
      return;
    }
    await db.applyRemote('teachers', [me]);
    setAuthUid(fbUser.uid);
    signedOut = false;
    document.body.classList.remove('auth');
    updateSyncChip();
    syncMe = { uid: fbUser.uid, role: me.role };
    startMySync();
    const hasLocal = (await db.listHalaqat()).length > 0;
    if (!hasLocal) await Promise.race([sync.ready, new Promise((r) => setTimeout(r, 15000))]);
    await loadSession();
    await refreshHeader();
    await render();
  });
}

async function boot() {
  setupNav();
  applyPrefs();
  setupNetStatus();
  setupPullToRefresh();
  setupShortcuts();
  try {
    if (isDemo()) await bootDemo();
    else await bootCloud();
    if (navigator.storage?.persist) navigator.storage.persist().catch(() => {});
  } catch (e) {
    console.error(e);
    hideSplash();
    document.getElementById('view').innerHTML = `<div class="empty"><p>تعذّر تشغيل التطبيق: ${esc(e.message)}</p></div>`;
    return;
  }
  setupServiceWorker();
}

boot();
