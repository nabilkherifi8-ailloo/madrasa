// ============================================================
// طبقة البيانات
// ============================================================
// كل الواجهات تتعامل مع الكائن `db` فقط.
// - القراءة دائمًا من نسخة محلية في IndexedDB (سريعة وتعمل دون اتصال).
// - وضع «التجربة»: النسخة المحلية هي كل شيء (بيانات وهمية، دون حساب).
// - وضع «السحابة»: كل كتابة تُرسل أيضًا إلى Firestore (انظر cloud.js)، والتغييرات
//   القادمة من الأجهزة الأخرى تصل عبر db.applyRemote. الحذف «ناعم» (deleted: true).
//
// المجموعات (Collections) — مصمّمة لتطابق Firestore لاحقًا:
//   teachers    { id, name, phone, role: 'admin'|'teacher' }
//   halaqat     { id, name, teacherId, days:[0..6], period, gender, level, ageGroup }
//   students    { id, fullName, birthDate, gender, guardianName, guardianPhone,
//                 halaqaId, enrollDate, status:'active'|'inactive', notes }
//   attendance  { id: `${halaqaId}_${date}`, halaqaId, date, records:{studentId:status}, studentIds:[] }
//   recitations { id, studentId, halaqaId, date, type:'hifz'|'review',
//                 from:{hizb,thumun}, to:{hizb,thumun}, grade, mark, maxMark, note, teacherId }
//   exams       { id, studentId, halaqaId, date, hizbs:[..], mark, maxMark,
//                 result:'pass'|'retake', examinerId, note }
//   meta        { key:'settings', value:{ schoolName, maxMark, holidays } }
//   school      بيانات عامة يكتبها المدير ويقرؤها الجميع، حسب kind:
//               announcement | event | term | room | activity | tabsence | year | examSession
//   office      بيانات إدارية يقرؤها المدير فقط: kind = waitlist
//   hnotes      ملاحظات الحلقة (دفتر التحضير): { halaqaId, kind:'prep', date, text, done }
//   docs        أرشيف الوثائق الصادرة: { serial, type, studentId, halaqaId, date, title }
// ============================================================

const DEMO_DB = 'madrasa-db';
const DB_VERSION = 2;
let dbName = DEMO_DB;
let remote = null; // في وضع السحابة: { write(col, obj), writeMany(col, list) }
let actor = ''; // معرّف المستخدم الحالي: يُسجَّل في createdBy و updatedBy

const SCHEMA = {
  meta: { keyPath: 'key', indexes: [] },
  teachers: { keyPath: 'id', indexes: [] },
  halaqat: { keyPath: 'id', indexes: ['teacherId'] },
  students: { keyPath: 'id', indexes: ['halaqaId'] },
  attendance: { keyPath: 'id', indexes: ['halaqaId', 'date'] },
  recitations: { keyPath: 'id', indexes: ['studentId', 'halaqaId', 'date'] },
  exams: { keyPath: 'id', indexes: ['studentId', 'halaqaId', 'date'] },
  school: { keyPath: 'id', indexes: ['kind'] },
  office: { keyPath: 'id', indexes: ['kind'] },
  hnotes: { keyPath: 'id', indexes: ['halaqaId'] },
  docs: { keyPath: 'id', indexes: ['studentId', 'halaqaId'] },
};
export const COLLECTIONS = ['teachers', 'halaqat', 'students', 'attendance', 'recitations', 'exams', 'school', 'office', 'hnotes', 'docs'];

export const DEFAULT_SETTINGS = {
  schoolName: 'المدرسة القرآنية',
  maxMark: 20,
};

let _db = null;
const listeners = new Set();

// ---------- أدوات IndexedDB منخفضة المستوى ----------
function openDB() {
  return new Promise((resolve, reject) => {
    const r = indexedDB.open(dbName, DB_VERSION);
    r.onupgradeneeded = () => {
      const d = r.result;
      for (const [name, def] of Object.entries(SCHEMA)) {
        if (d.objectStoreNames.contains(name)) continue;
        const s = d.createObjectStore(name, { keyPath: def.keyPath });
        def.indexes.forEach((i) => s.createIndex(i, i));
      }
    };
    r.onsuccess = () => resolve(r.result);
    r.onerror = () => reject(r.error);
  });
}

const promisify = (r) =>
  new Promise((resolve, reject) => {
    r.onsuccess = () => resolve(r.result);
    r.onerror = () => reject(r.error);
  });

const os = (name, mode = 'readonly') => _db.transaction(name, mode).objectStore(name);
const getAll = (name) => promisify(os(name).getAll());
const getOne = (name, id) => promisify(os(name).get(id));
const byIndex = (name, index, value) => promisify(os(name).index(index).getAll(value));

function writeTx(names, fn) {
  return new Promise((resolve, reject) => {
    const tx = _db.transaction(names, 'readwrite');
    fn(tx);
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
    tx.onabort = () => reject(tx.error);
  });
}
const putMany = (name, items) => writeTx([name], (tx) => items.forEach((i) => tx.objectStore(name).put(i)));
const delOne = (name, id) => writeTx([name], (tx) => tx.objectStore(name).delete(id));

function uid() {
  if (globalThis.crypto?.randomUUID) return crypto.randomUUID().replace(/-/g, '').slice(0, 20);
  return Date.now().toString(36) + Math.random().toString(36).slice(2, 12);
}

function stamp(o) {
  const now = new Date().toISOString();
  const copy = { ...o };
  if (!copy.id) copy.id = uid();
  if (!copy.createdAt) { copy.createdAt = now; if (actor) copy.createdBy = actor; }
  copy.updatedAt = now;
  if (actor) copy.updatedBy = actor;
  return copy;
}

function emit(col) {
  listeners.forEach((fn) => {
    try { fn(col); } catch (e) { console.error(e); }
  });
}

const byName = (key) => (a, b) => (a[key] || '').localeCompare(b[key] || '', 'ar');
const byDateDesc = (a, b) => (b.date + (b.createdAt || '')).localeCompare(a.date + (a.createdAt || ''));

async function save(col, obj) {
  const o = stamp(obj);
  await putMany(col, [o]);
  remote?.write(col, o);
  emit(col);
  return o;
}
async function remove(col, id) {
  const old = await getOne(col, id);
  await delOne(col, id);
  if (remote && old) remote.write(col, { ...stamp(old), deleted: true });
  emit(col);
}

// ---------- الواجهة العامة لطبقة البيانات ----------
export const db = {
  backend: 'indexeddb',

  /** name: اسم قاعدة IndexedDB المحلية؛ rem: واجهة الكتابة إلى السحابة (أو null) */
  async init({ name = DEMO_DB, rem = null } = {}) {
    if (_db && name !== dbName) { _db.close(); _db = null; }
    dbName = name;
    remote = rem;
    this.backend = rem ? 'firestore' : 'indexeddb';
    if (!_db) _db = await openDB();
  },
  get isCloud() { return !!remote; },
  setActor(uid) { actor = uid || ''; },

  /** تطبيق تغييرات قادمة من السحابة على النسخة المحلية (دون إعادة إرسالها) */
  async applyRemote(col, docs) {
    if (!docs.length) return;
    if (col === 'meta') {
      await writeTx(['meta'], (tx) => docs.forEach((d) => {
        const { id, deleted, ...value } = d;
        tx.objectStore('meta').put({ key: id, value });
      }));
      emit('settings');
      return;
    }
    await writeTx([col], (tx) => {
      const st = tx.objectStore(col);
      docs.forEach((d) => (d.deleted ? st.delete(d.id) : st.put(d)));
    });
    emit(col);
  },
  /** حذف نسخة محلية فقط (عند خروج وثيقة من نطاق المستخدم) */
  getLocal: (col, id) => getOne(col, id),
  async dropLocal(col, id) { await delOne(col, id); emit(col); },
  async getMeta(key) { return (await getOne('meta', key))?.value; },
  async setMeta(key, value) { await putMany('meta', [{ key, value }]); },

  /** الاشتراك في التغييرات (يُستدعى fn باسم المجموعة) */
  subscribe(fn) {
    listeners.add(fn);
    return () => listeners.delete(fn);
  },

  async isEmpty() {
    return (await promisify(os('teachers').count())) === 0;
  },

  // الإعدادات
  async getSettings() {
    const r = await getOne('meta', 'settings');
    return { ...DEFAULT_SETTINGS, ...(r?.value || {}) };
  },
  async saveSettings(s) {
    const value = { ...DEFAULT_SETTINGS, ...s };
    await putMany('meta', [{ key: 'settings', value }]);
    remote?.write('meta', { id: 'settings', ...value });
    emit('settings');
  },

  // المعلمون
  listTeachers: async () => (await getAll('teachers')).sort(byName('name')),
  getTeacher: (id) => getOne('teachers', id),
  saveTeacher: (t) => save('teachers', t),
  deleteTeacher: (id) => remove('teachers', id),

  // الحلقات
  listHalaqat: async () => (await getAll('halaqat')).sort(byName('name')),
  getHalaqa: (id) => getOne('halaqat', id),
  saveHalaqa: (h) => save('halaqat', h),
  deleteHalaqa: (id) => remove('halaqat', id),

  // الطلاب
  async listStudents({ halaqaId } = {}) {
    const list = halaqaId ? await byIndex('students', 'halaqaId', halaqaId) : await getAll('students');
    return list.sort(byName('fullName'));
  },
  getStudent: (id) => getOne('students', id),
  saveStudent: (s) => save('students', s),
  async saveStudents(list) {
    const items = list.map(stamp);
    await putMany('students', items);
    remote?.writeMany('students', items);
    emit('students');
    return items;
  },
  /** نقل طالب إلى حلقة أخرى مع سجلاته (حتى يراها معلم الحلقة الجديدة) */
  async moveStudent(student, halaqaId) {
    const recs = (await byIndex('recitations', 'studentId', student.id)).map((r) => stamp({ ...r, halaqaId }));
    const exams = (await byIndex('exams', 'studentId', student.id)).map((e) => stamp({ ...e, halaqaId }));
    const s = stamp({ ...student, halaqaId });
    await writeTx(['students', 'recitations', 'exams'], (tx) => {
      tx.objectStore('students').put(s);
      recs.forEach((r) => tx.objectStore('recitations').put(r));
      exams.forEach((e) => tx.objectStore('exams').put(e));
    });
    if (remote) {
      remote.writeMany('students', [s]);
      remote.writeMany('recitations', recs);
      remote.writeMany('exams', exams);
    }
    emit('*');
    return s;
  },
  deleteStudent: (id) => remove('students', id),

  // الحضور: وثيقة واحدة لكل (حلقة، تاريخ)
  getAttendance: (halaqaId, date) => getOne('attendance', `${halaqaId}_${date}`),
  async saveAttendance({ halaqaId, date, records, takenBy, behavior }) {
    const existing = await getOne('attendance', `${halaqaId}_${date}`);
    return save('attendance', {
      ...(existing || {}),
      id: `${halaqaId}_${date}`,
      halaqaId,
      date,
      records,
      behavior: behavior ?? existing?.behavior ?? {},
      studentIds: Object.keys(records),
      takenBy,
    });
  },
  async listAttendance({ halaqaId, studentId, from, to } = {}) {
    let list = halaqaId ? await byIndex('attendance', 'halaqaId', halaqaId) : await getAll('attendance');
    if (studentId) list = list.filter((a) => a.records && studentId in a.records);
    if (from) list = list.filter((a) => a.date >= from);
    if (to) list = list.filter((a) => a.date <= to);
    return list.sort(byDateDesc);
  },

  // التسميع
  async listRecitations({ studentId, halaqaId } = {}) {
    let list;
    if (studentId) list = await byIndex('recitations', 'studentId', studentId);
    else if (halaqaId) list = await byIndex('recitations', 'halaqaId', halaqaId);
    else list = await getAll('recitations');
    return list.sort(byDateDesc);
  },
  saveRecitation: (r) => save('recitations', r),
  deleteRecitation: (id) => remove('recitations', id),

  // الاختبارات
  async listExams({ studentId } = {}) {
    const list = studentId ? await byIndex('exams', 'studentId', studentId) : await getAll('exams');
    return list.sort(byDateDesc);
  },
  getExam: (id) => getOne('exams', id),
  saveExam: (e) => save('exams', e),
  deleteExam: (id) => remove('exams', id),

  // مجموعات عامة: school / office / hnotes / docs
  async listKind(col, kind) {
    const list = kind ? await byIndex(col, 'kind', kind) : await getAll(col);
    return list.sort((a, b) => (b.date || b.createdAt || '').localeCompare(a.date || a.createdAt || ''));
  },
  async listBy(col, index, value) {
    return (await byIndex(col, index, value)).sort((a, b) => (b.date || b.createdAt || '').localeCompare(a.date || a.createdAt || ''));
  },
  getItem: (col, id) => getOne(col, id),
  saveItem: (col, o) => save(col, o),
  deleteItem: (col, id) => remove(col, id),
  /** للتراجع: إعادة وثيقة كما كانت (أو حذف وثيقة جديدة) */
  async restore(col, before, afterId) {
    if (before) return save(col, { ...before, deleted: false });
    if (afterId) return remove(col, afterId);
  },

  // النسخ الاحتياطي
  async exportAll() {
    const data = {};
    for (const c of COLLECTIONS) data[c] = await getAll(c);
    return {
      app: 'madrasa',
      format: 1,
      exportedAt: new Date().toISOString(),
      settings: await this.getSettings(),
      data,
    };
  },
  async importAll(dump) {
    if (remote) throw new Error('استيراد نسخة كاملة غير متاح في وضع السحابة');
    if (!dump || dump.app !== 'madrasa' || !dump.data) throw new Error('ملف غير صالح: ليس نسخة احتياطية من هذا التطبيق');
    await this.clearAll({ silent: true });
    await writeTx([...COLLECTIONS, 'meta'], (tx) => {
      for (const c of COLLECTIONS) (dump.data[c] || []).forEach((o) => tx.objectStore(c).put(o));
      tx.objectStore('meta').put({ key: 'settings', value: { ...DEFAULT_SETTINGS, ...(dump.settings || {}) } });
    });
    emit('*');
  },
  /** إدخال جماعي سريع (للبيانات التجريبية) */
  async bulkLoad(data, settings) {
    if (remote) throw new Error('البيانات التجريبية لوضع التجربة فقط');
    await writeTx([...COLLECTIONS, 'meta'], (tx) => {
      for (const c of COLLECTIONS) (data[c] || []).forEach((o) => tx.objectStore(c).put(stamp(o)));
      if (settings) tx.objectStore('meta').put({ key: 'settings', value: { ...DEFAULT_SETTINGS, ...settings } });
    });
    emit('*');
  },
  async clearAll({ silent } = {}) {
    await writeTx([...COLLECTIONS, 'meta'], (tx) => {
      [...COLLECTIONS, 'meta'].forEach((c) => tx.objectStore(c).clear());
    });
    if (!silent) emit('*');
  },
};
