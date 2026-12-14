// ============================================================
// الربط مع Firebase: الدخول (Authentication) والمزامنة (Firestore)
// ============================================================
// مبدأ المزامنة (للبقاء ضمن الخطة المجانية):
// - الواجهة تقرأ دائمًا من النسخة المحلية (db.js).
// - كل كتابة تُرسل إلى Firestore، الذي يحفظها في طابور على الجهاز إن لم يوجد اتصال
//   ويرسلها تلقائيًا عند عودته (حتى بعد إغلاق التطبيق).
// - الاستقبال: لكل مجموعة نستمع فقط للوثائق التي تغيّرت بعد آخر مزامنة
//   (updatedAt > آخر وقت)، فلا تُعاد قراءة كل البيانات عند كل فتح للتطبيق.
// - المعلم يستقبل فقط بيانات حلقاته (وقواعد الأمان تمنعه من غيرها).
// ============================================================
import { initializeApp, deleteApp } from './vendor/firebase/firebase-app.js';
import {
  initializeAuth, connectAuthEmulator, inMemoryPersistence, indexedDBLocalPersistence, browserLocalPersistence, onAuthStateChanged, signInWithEmailAndPassword,
  createUserWithEmailAndPassword, signOut, sendPasswordResetEmail, updatePassword,
  reauthenticateWithCredential, EmailAuthProvider,
} from './vendor/firebase/firebase-auth.js';
import {
  initializeFirestore, connectFirestoreEmulator, persistentLocalCache, persistentMultipleTabManager, doc, collection, query, where,
  orderBy, onSnapshot, setDoc, getDoc, writeBatch, serverTimestamp, Timestamp,
} from './vendor/firebase/firebase-firestore.js';
import { firebaseConfig } from './firebase-config.js';

let app, auth, fs;

// للتطوير فقط: محاكي Firebase المحلي (لا يمسّ المشروع الحقيقي).
// يُفعَّل على localhost بـ localStorage.setItem('madrasa.emulator', '1')
const EMU = ['localhost', '127.0.0.1'].includes(location.hostname) && localStorage.getItem('madrasa.emulator') === '1';
const config = EMU ? { ...firebaseConfig, projectId: 'demo-madrasa', apiKey: 'demo-key' } : firebaseConfig;
export const projectId = config.projectId;

export function initFirebase() {
  if (app) return;
  app = initializeApp(config);
  // دون popupRedirectResolver: لا نحتاج الدخول بحساب Google، فلا يُحمَّل شيء من apis.google.com
  auth = initializeAuth(app, { persistence: [indexedDBLocalPersistence, browserLocalPersistence] });
  fs = initializeFirestore(app, {
    localCache: persistentLocalCache({ tabManager: persistentMultipleTabManager() }),
    ignoreUndefinedProperties: true,
  });
  if (EMU) {
    connectAuthEmulator(auth, 'http://127.0.0.1:9099', { disableWarnings: true });
    connectFirestoreEmulator(fs, '127.0.0.1', 8080);
  }
}

// ---------------- الدخول ----------------
export const onAuth = (fn) => onAuthStateChanged(auth, fn);
export const currentAuthUser = () => auth?.currentUser || null;
export const signIn = (email, password) => signInWithEmailAndPassword(auth, email.trim(), password);
export const signOutUser = () => signOut(auth);
export const resetPassword = (email) => sendPasswordResetEmail(auth, email.trim());

export async function changePassword(oldPw, newPw) {
  const u = auth.currentUser;
  await reauthenticateWithCredential(u, EmailAuthProvider.credential(u.email, oldPw));
  await updatePassword(u, newPw);
}

/** هل أُنشئ حساب المدير الأول؟ (null إن تعذّر التحقق) */
export async function isSetupDone() {
  try {
    return (await getDoc(doc(fs, 'meta', 'setup'))).exists();
  } catch {
    return null;
  }
}

/** أول استعمال: إنشاء حساب المدير (تسمح به قواعد الأمان مرة واحدة فقط) */
export async function setupFirstAdmin({ name, email, password, phone, schoolName }) {
  const cred = await createUserWithEmailAndPassword(auth, email.trim(), password);
  const uid = cred.user.uid;
  const now = new Date().toISOString();
  const b = writeBatch(fs);
  b.set(doc(fs, 'teachers', uid), { name, phone: phone || '', email: email.trim(), role: 'admin', active: true, createdAt: now, createdBy: uid, updatedAt: serverTimestamp(), updatedBy: uid });
  b.set(doc(fs, 'meta', 'setup'), { by: uid, at: serverTimestamp() });
  b.set(doc(fs, 'meta', 'settings'), { schoolName: schoolName || 'المدرسة القرآنية', maxMark: 20, updatedAt: serverTimestamp(), updatedBy: uid });
  await b.commit();
  return uid;
}

/** إنشاء حساب معلم دون إخراج المدير من حسابه (نسخة ثانوية من Firebase في الذاكرة) */
export async function createTeacherAccount(email, password) {
  const sec = initializeApp(config, `secondary-${Date.now()}`);
  try {
    const a = initializeAuth(sec, { persistence: inMemoryPersistence });
    if (EMU) connectAuthEmulator(a, 'http://127.0.0.1:9099', { disableWarnings: true });
    const c = await createUserWithEmailAndPassword(a, email.trim(), password);
    await signOut(a);
    return c.user.uid;
  } finally {
    await deleteApp(sec);
  }
}

export function authErrorText(e) {
  const c = e?.code || '';
  const m = {
    'auth/invalid-credential': 'البريد أو كلمة المرور غير صحيحة.',
    'auth/wrong-password': 'كلمة المرور غير صحيحة.',
    'auth/user-not-found': 'لا يوجد حساب بهذا البريد.',
    'auth/invalid-email': 'البريد الإلكتروني غير صالح.',
    'auth/email-already-in-use': 'هذا البريد مستعمل في حساب آخر.',
    'auth/weak-password': 'كلمة المرور ضعيفة: 6 أحرف على الأقل.',
    'auth/network-request-failed': 'لا يوجد اتصال بالإنترنت. أول دخول يحتاج اتصالًا.',
    'auth/too-many-requests': 'محاولات كثيرة. انتظر قليلًا ثم أعد المحاولة.',
    'auth/requires-recent-login': 'أعد إدخال كلمة المرور الحالية.',
    'permission-denied': 'ليست لديك صلاحية لهذه العملية.',
  };
  return m[c] || e?.message || 'حدث خطأ';
}

// ---------------- الكتابة ----------------
let pending = 0;
const pendingListeners = new Set();
export const onPending = (fn) => (pendingListeners.add(fn), () => pendingListeners.delete(fn));
export const pendingCount = () => pending;
function track(p) {
  pending++;
  pendingListeners.forEach((f) => f(pending));
  p.catch((e) => {
    console.error('Firestore write failed', e);
    writeErrorListeners.forEach((f) => f(e));
  }).finally(() => {
    pending--;
    pendingListeners.forEach((f) => f(pending));
  });
}
const writeErrorListeners = new Set();
export const onWriteError = (fn) => writeErrorListeners.add(fn);

function toRemote(o) {
  const { id, _ts, ...rest } = o;
  return { ...rest, updatedAt: serverTimestamp(), updatedBy: auth.currentUser?.uid || '' };
}

export const remote = {
  write(col, o) {
    track(setDoc(doc(fs, col, o.id), toRemote(o)));
  },
  writeMany(col, list) {
    for (let i = 0; i < list.length; i += 400) {
      const b = writeBatch(fs);
      list.slice(i, i + 400).forEach((o) => b.set(doc(fs, col, o.id), toRemote(o)));
      track(b.commit());
    }
  },
};

// ---------------- الاستقبال (مزامنة التغييرات فقط) ----------------
function fromRemote(snapDoc) {
  const data = snapDoc.data({ serverTimestamps: 'estimate' });
  for (const [k, v] of Object.entries(data)) if (v instanceof Timestamp) data[k] = v.toDate().toISOString();
  return { id: snapDoc.id, ...data };
}

/**
 * يبدأ المزامنة. db: طبقة البيانات المحلية. me: {uid, role}.
 * يُرجع وعدًا يتحقق بعد وصول الدفعة الأولى (أو من الذاكرة المحلية دون اتصال).
 */
export function startSync(db, me, { onError, onSynced } = {}) {
  const unsubs = new Map();
  let stopped = false;

  const listen = (key, col, baseQuery, { scopeField, scopeValue } = {}) =>
    new Promise((resolveFirst) => {
      if (unsubs.has(key)) return resolveFirst();
      db.getMeta(`sync:${key}`).then((last = 0) => {
        if (stopped) return resolveFirst();
        const q = query(baseQuery, where('updatedAt', '>', Timestamp.fromMillis(last)), orderBy('updatedAt'));
        let first = true;
        const un = onSnapshot(
          q,
          async (snap) => {
            const docs = [];
            let max = last;
            for (const ch of snap.docChanges()) {
              if (ch.type === 'removed') {
                // خرجت الوثيقة من نطاق هذا الاستعلام (مثلًا: نُقل الطالب إلى حلقة أخرى)
                if (scopeField) {
                  const local = await db.getLocal(col, ch.doc.id);
                  if (local && local[scopeField] === scopeValue) await db.dropLocal(col, ch.doc.id);
                }
                continue;
              }
              docs.push(fromRemote(ch.doc));
              const ts = ch.doc.get('updatedAt');
              if (!ch.doc.metadata.hasPendingWrites && ts instanceof Timestamp) max = Math.max(max, ts.toMillis());
            }
            await db.applyRemote(col, docs);
            if (max > last) {
              last = max;
              await db.setMeta(`sync:${key}`, max);
              await db.setMeta('lastSyncAt', new Date().toISOString());
            }
            if (!snap.metadata.fromCache) onSynced?.();
            if (first) { first = false; resolveFirst(); }
          },
          (err) => {
            console.error('sync error', key, err);
            onError?.(err, key);
            unsubs.delete(key);
            if (first) { first = false; resolveFirst(); }
          }
        );
        unsubs.set(key, un);
      });
    });

  const DATA = ['students', 'attendance', 'recitations', 'exams', 'hnotes', 'docs'];
  let halaqaSet = new Set();

  async function refreshTeacherScopes() {
    const mine = (await db.listHalaqat()).filter((h) => h.teacherId === me.uid).map((h) => h.id);
    const next = new Set(mine);
    // إيقاف حلقات لم تعد للمعلم
    for (const h of halaqaSet) if (!next.has(h)) DATA.forEach((c) => { unsubs.get(`${c}:${h}`)?.(); unsubs.delete(`${c}:${h}`); });
    halaqaSet = next;
    await Promise.all(
      mine.flatMap((h) => DATA.map((c) => listen(`${c}:${h}`, c, query(collection(fs, c), where('halaqaId', '==', h)), { scopeField: 'halaqaId', scopeValue: h })))
    );
  }

  // الإعدادات: وثيقة واحدة
  const settingsReady = new Promise((res) => {
    const un = onSnapshot(doc(fs, 'meta', 'settings'), async (s) => {
      if (s.exists()) await db.applyRemote('meta', [fromRemote(s)]);
      res();
    }, (e) => { onError?.(e, 'settings'); res(); });
    unsubs.set('settings', un);
  });

  const ready = (async () => {
    await Promise.all([settingsReady, listen('teachers', 'teachers', collection(fs, 'teachers')), listen('school', 'school', collection(fs, 'school'))]);
    if (me.role === 'admin') {
      await Promise.all(['halaqat', 'office', ...DATA].map((c) => listen(c, c, collection(fs, c))));
    } else {
      await listen(`halaqat:${me.uid}`, 'halaqat', query(collection(fs, 'halaqat'), where('teacherId', '==', me.uid)));
      await refreshTeacherScopes();
      db.subscribe((col) => { if ((col === 'halaqat' || col === '*') && !stopped) refreshTeacherScopes(); });
    }
  })();

  return {
    ready,
    stop() {
      stopped = true;
      unsubs.forEach((u) => u());
      unsubs.clear();
    },
  };
}

/** قراءة مباشرة لوثيقة المستخدم (عند أول دخول قبل اكتمال المزامنة) */
export async function fetchTeacher(uid) {
  const s = await getDoc(doc(fs, 'teachers', uid));
  return s.exists() ? fromRemote(s) : null;
}
