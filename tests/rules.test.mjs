// اختبارات قواعد الأمان (firestore.rules) على محاكي Firestore.
// تشغيل: cd tests && npm ci && npm test
import { test, before, after, beforeEach } from 'node:test';
import { readFileSync } from 'node:fs';
import { initializeTestEnvironment, assertSucceeds, assertFails } from '@firebase/rules-unit-testing';
import { doc, getDoc, setDoc, updateDoc, serverTimestamp, Timestamp } from 'firebase/firestore';

let env;
const ts = serverTimestamp;
const stamp = (uid, extra = {}) => ({ ...extra, updatedAt: ts(), updatedBy: uid });

before(async () => {
  env = await initializeTestEnvironment({
    projectId: 'demo-madrasa',
    firestore: { rules: readFileSync(new URL('../firestore.rules', import.meta.url), 'utf8') },
  });
});
after(async () => env?.cleanup());

beforeEach(async () => {
  await env.clearFirestore();
  await env.withSecurityRulesDisabled(async (ctx) => {
    const d = ctx.firestore();
    await setDoc(doc(d, 'meta/setup'), { done: true });
    await setDoc(doc(d, 'meta/settings'), { schoolName: 'مدرسة', maxMark: 20 });
    await setDoc(doc(d, 'teachers/admin'), { name: 'مدير', role: 'admin', active: true });
    await setDoc(doc(d, 'teachers/t1'), { name: 'معلم 1', role: 'teacher', active: true });
    await setDoc(doc(d, 'teachers/t2'), { name: 'معلم 2', role: 'teacher', active: true });
    await setDoc(doc(d, 'teachers/off'), { name: 'موقوف', role: 'teacher', active: false });
    await setDoc(doc(d, 'halaqat/h1'), { name: 'حلقة 1', teacherId: 't1' });
    await setDoc(doc(d, 'halaqat/h2'), { name: 'حلقة 2', teacherId: 't2' });
    await setDoc(doc(d, 'halaqat/h3'), { name: 'حلقة 3', teacherId: 'off' });
    await setDoc(doc(d, 'students/s1'), { fullName: 'طالب 1', halaqaId: 'h1' });
    await setDoc(doc(d, 'students/s2'), { fullName: 'طالب 2', halaqaId: 'h2' });
    await setDoc(doc(d, 'students/s3'), { fullName: 'طالب 3', halaqaId: 'h3' });
  });
});

const as = (uid) => env.authenticatedContext(uid).firestore();

test('غير المسجَّل والغريب لا يقرآن شيئًا', async () => {
  await assertFails(getDoc(doc(env.unauthenticatedContext().firestore(), 'students/s1')));
  await assertFails(getDoc(doc(as('stranger'), 'students/s1')));
  await assertFails(getDoc(doc(as('stranger'), 'meta/settings')));
  await assertSucceeds(getDoc(doc(env.unauthenticatedContext().firestore(), 'meta/setup')));
});

test('الغريب لا يجعل نفسه مديرًا بعد الإعداد الأول', async () => {
  await assertFails(setDoc(doc(as('stranger'), 'teachers/stranger'), stamp('stranger', { name: 'x', role: 'admin', active: true })));
});

test('المعلم يقرأ طلاب حلقته فقط', async () => {
  await assertSucceeds(getDoc(doc(as('t1'), 'students/s1')));
  await assertFails(getDoc(doc(as('t1'), 'students/s2')));
  await assertSucceeds(getDoc(doc(as('admin'), 'students/s2')));
});

test('المعلم يعدّل طالبه ولا ينقله ولا يحذفه', async () => {
  const d = as('t1');
  await assertSucceeds(updateDoc(doc(d, 'students/s1'), stamp('t1', { fullName: 'طالب واحد' })));
  await assertFails(updateDoc(doc(d, 'students/s1'), stamp('t1', { halaqaId: 'h2' })));
  await assertFails(updateDoc(doc(d, 'students/s1'), stamp('t1', { deleted: true })));
  await assertFails(updateDoc(doc(d, 'students/s2'), stamp('t1', { fullName: 'x' })));
  await assertSucceeds(updateDoc(doc(as('admin'), 'students/s1'), stamp('admin', { halaqaId: 'h2' })));
});

test('ختم الكتابة: وقت الخادم وهوية الكاتب إلزاميان', async () => {
  const d = as('t1');
  await assertFails(updateDoc(doc(d, 'students/s1'), { fullName: 'x', updatedAt: ts() }));
  await assertFails(updateDoc(doc(d, 'students/s1'), { fullName: 'x', updatedAt: ts(), updatedBy: 'admin' }));
  await assertFails(updateDoc(doc(d, 'students/s1'), { fullName: 'x', updatedAt: Timestamp.fromDate(new Date('2020-01-01')), updatedBy: 't1' }));
});

test('المعلم لا يرقّي نفسه ولا يدير الحلقات', async () => {
  const d = as('t1');
  await assertFails(updateDoc(doc(d, 'teachers/t1'), stamp('t1', { role: 'admin' })));
  await assertFails(updateDoc(doc(d, 'halaqat/h2'), stamp('t1', { teacherId: 't1' })));
  await assertFails(updateDoc(doc(d, 'meta/settings'), stamp('t1', { maxMark: 5 })));
  await assertSucceeds(updateDoc(doc(as('admin'), 'meta/settings'), stamp('admin', { maxMark: 10 })));
});

test('الحضور والتسميع داخل حلقة المعلم فقط', async () => {
  const d = as('t1');
  await assertSucceeds(setDoc(doc(d, 'attendance/h1_2026-01-03'), stamp('t1', { halaqaId: 'h1', date: '2026-01-03', records: { s1: 'present' } })));
  await assertFails(setDoc(doc(d, 'attendance/wrongid'), stamp('t1', { halaqaId: 'h1', date: '2026-01-03', records: {} })));
  await assertFails(setDoc(doc(d, 'attendance/h2_2026-01-03'), stamp('t1', { halaqaId: 'h2', date: '2026-01-03', records: {} })));
  await assertSucceeds(setDoc(doc(d, 'recitations/r1'), stamp('t1', { halaqaId: 'h1', studentId: 's1', type: 'hifz' })));
  await assertFails(setDoc(doc(d, 'recitations/r2'), stamp('t1', { halaqaId: 'h2', studentId: 's2', type: 'hifz' })));
  await assertFails(setDoc(doc(d, 'exams/e1'), stamp('t1', { halaqaId: 'h2', studentId: 's2' })));
});

test('الحساب الموقوف لا يصل إلى شيء', async () => {
  const d = as('off');
  await assertFails(getDoc(doc(d, 'students/s3')));
  await assertFails(getDoc(doc(d, 'meta/settings')));
  await assertFails(updateDoc(doc(d, 'students/s3'), stamp('off', { fullName: 'x' })));
});

test('بيانات المدرسة العامة: يقرؤها الجميع ويكتبها المدير فقط', async () => {
  await assertSucceeds(setDoc(doc(as('admin'), 'school/a1'), stamp('admin', { kind: 'announcement', title: 'إعلان' })));
  await assertSucceeds(getDoc(doc(as('t1'), 'school/a1')));
  await assertFails(setDoc(doc(as('t1'), 'school/a2'), stamp('t1', { kind: 'announcement', title: 'x' })));
  await assertFails(updateDoc(doc(as('t1'), 'school/a1'), stamp('t1', { title: 'x' })));
  await assertFails(getDoc(doc(as('off'), 'school/a1')));
  await assertFails(getDoc(doc(as('stranger'), 'school/a1')));
});

test('قائمة الانتظار للمدير وحده', async () => {
  await assertSucceeds(setDoc(doc(as('admin'), 'office/w1'), stamp('admin', { kind: 'waitlist', fullName: 'طالب' })));
  await assertSucceeds(getDoc(doc(as('admin'), 'office/w1')));
  await assertFails(getDoc(doc(as('t1'), 'office/w1')));
  await assertFails(setDoc(doc(as('t1'), 'office/w2'), stamp('t1', { kind: 'waitlist', fullName: 'x' })));
});

test('دفتر التحضير داخل حلقة المعلم فقط', async () => {
  const d = as('t1');
  await assertSucceeds(setDoc(doc(d, 'hnotes/n1'), stamp('t1', { kind: 'prep', halaqaId: 'h1', text: 'x' })));
  await assertSucceeds(getDoc(doc(d, 'hnotes/n1')));
  await assertSucceeds(updateDoc(doc(d, 'hnotes/n1'), stamp('t1', { done: true })));
  await assertFails(updateDoc(doc(d, 'hnotes/n1'), stamp('t1', { halaqaId: 'h2' })));
  await assertFails(setDoc(doc(d, 'hnotes/n2'), stamp('t1', { kind: 'prep', halaqaId: 'h2', text: 'x' })));
  await assertFails(getDoc(doc(as('t2'), 'hnotes/n1')));
  await assertSucceeds(getDoc(doc(as('admin'), 'hnotes/n1')));
});

test('أرشيف الوثائق: الرقم التسلسلي لا يتغيّر', async () => {
  const d = as('t1');
  await assertSucceeds(setDoc(doc(d, 'docs/d1'), stamp('t1', { serial: '2026-ABCDEF', type: 'hifz', halaqaId: 'h1', studentId: 's1' })));
  await assertFails(setDoc(doc(d, 'docs/d2'), stamp('t1', { serial: '2026-XYZXYZ', type: 'enroll', halaqaId: 'h2', studentId: 's2' })));
  await assertFails(updateDoc(doc(d, 'docs/d1'), stamp('t1', { title: 'x' })));
  await assertFails(updateDoc(doc(as('admin'), 'docs/d1'), stamp('admin', { serial: '2026-OTHER1' })));
  await assertSucceeds(updateDoc(doc(as('admin'), 'docs/d1'), stamp('admin', { deleted: true })));
  await assertFails(getDoc(doc(as('t2'), 'docs/d1')));
});
