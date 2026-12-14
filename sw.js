// Service Worker: يخزّن ملفات التطبيق ليعمل دون اتصال.
// عند تعديل أي ملف: غيّر رقم VERSION حتى يحصل المستخدمون على النسخة الجديدة.
const VERSION = 'v0.8.0';
const APP_CACHE = `madrasa-app-${VERSION}`;
const RUNTIME_CACHE = 'madrasa-runtime';

const APP_FILES = [
  './',
  './index.html',
  './manifest.webmanifest',
  './css/app.css',
  './icons/icon.svg',
  './icons/icon-192.png',
  './icons/icon-512.png',
  './icons/icon-maskable-512.png',
  './js/app.js',
  './js/db.js',
  './js/session.js',
  './js/ui.js',
  './js/utils.js',
  './js/brand.js',
  './js/insights.js',
  './js/look.js',
  './js/memory.js',
  './js/constants.js',
  './js/quran.js',
  './js/quran-data.js',
  './js/seed.js',
  './js/importer.js',
  './js/views/home.js',
  './js/views/attendance.js',
  './js/views/recite.js',
  './js/views/students.js',
  './js/views/student-card.js',
  './js/views/halaqat.js',
  './js/views/teachers.js',
  './js/views/exams.js',
  './js/views/settings.js',
  './js/views/more.js',
  './js/views/messages.js',
  './js/views/login.js',
  './js/views/recite-form.js',
  './js/views/alerts.js',
  './js/views/reports.js',
  './js/views/certificate.js',
  './js/views/guide.js',
  './fonts/cairo-arabic.woff2',
  './fonts/cairo-latin.woff2',
  './fonts/amiri-quran-arabic.woff2',
  './js/views/org.js',
  './js/views/timetable.js',
  './js/views/calendar.js',
  './js/views/prep.js',
  './js/views/archive.js',
  './js/views/broadcast.js',
  './js/views/docs.js',
  './js/views/live.js',
  './js/views/people.js',
  './js/views/quick-menu.js',
  './js/stats.js',
  './js/prefs.js',
  './js/cloud.js',
  './js/firebase-config.js',
  './js/vendor/firebase/firebase-app.js',
  './js/vendor/firebase/firebase-auth.js',
  './js/vendor/firebase/firebase-firestore.js',
];

// مصادر خارجية تُخزَّن عند أول استعمال (الخطوط، مكتبة Excel)
const RUNTIME_HOSTS = ['fonts.googleapis.com', 'fonts.gstatic.com', 'cdn.sheetjs.com'];

self.addEventListener('install', (e) => {
  e.waitUntil(caches.open(APP_CACHE).then((c) => c.addAll(APP_FILES)));
});

self.addEventListener('activate', (e) => {
  e.waitUntil(
    caches.keys().then((keys) =>
      Promise.all(keys.filter((k) => k.startsWith('madrasa-app-') && k !== APP_CACHE).map((k) => caches.delete(k)))
    ).then(() => self.clients.claim())
  );
});

self.addEventListener('message', (e) => {
  if (e.data === 'skipWaiting') self.skipWaiting();
});

self.addEventListener('fetch', (e) => {
  const req = e.request;
  if (req.method !== 'GET') return;
  const url = new URL(req.url);

  if (url.origin === location.origin) {
    // الصفحة: من الذاكرة أولًا (التطبيق صفحة واحدة)
    if (req.mode === 'navigate') {
      e.respondWith(caches.match('./index.html').then((r) => r || fetch(req)));
      return;
    }
    e.respondWith(
      caches.match(req, { ignoreSearch: true }).then((r) => r || fetch(req).then((res) => {
        if (res.ok) {
          const copy = res.clone();
          caches.open(RUNTIME_CACHE).then((c) => c.put(req, copy));
        }
        return res;
      }))
    );
    return;
  }

  if (RUNTIME_HOSTS.includes(url.hostname)) {
    // من الذاكرة ثم تحديث في الخلفية
    e.respondWith(
      caches.open(RUNTIME_CACHE).then(async (c) => {
        const cached = await c.match(req);
        const net = fetch(req)
          .then((res) => {
            if (res.ok || res.type === 'opaque') c.put(req, res.clone());
            return res;
          })
          .catch(() => cached);
        return cached || net;
      })
    );
  }
});
