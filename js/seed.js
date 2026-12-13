// ============================================================
// بيانات تجريبية وهمية بالكامل — للتجربة فقط.
// الأسماء مركّبة عشوائيًا، وأرقام الهواتف وهمية (تبدأ بـ 0500 00).
// لا تضع أي بيانات طلاب حقيقية في المستودع.
// ============================================================
import { db } from './db.js';
import { idx, fromIdx, HIZBS, THUMUNS } from './quran.js';
import { toISO, todayISO, addDays, parseISO } from './utils.js';

const MALE = ['محمد', 'أحمد', 'يوسف', 'عبد الرحمن', 'إبراهيم', 'عبد الله', 'عمر', 'علي', 'حمزة', 'أنس', 'إسحاق', 'بلال', 'زكرياء', 'يونس', 'أيوب', 'مصطفى', 'خالد', 'سفيان', 'معاذ', 'إلياس', 'عبد القادر', 'أسامة', 'صهيب', 'هشام', 'رضوان', 'عثمان', 'سليمان', 'نوفل', 'وائل', 'ياسين'];
const FEMALE = ['فاطمة', 'خديجة', 'مريم', 'عائشة', 'أسماء', 'سمية', 'هاجر', 'زينب', 'سارة', 'آمنة', 'رقية', 'صفية', 'حفصة', 'نور', 'إيمان', 'أمينة', 'ياسمين', 'شيماء', 'هبة', 'نسيبة', 'بشرى', 'إكرام', 'رحمة', 'سلمى'];
const FAMILY = ['بن عمر', 'حمادي', 'سعدي', 'بلقاسم', 'مرابط', 'زروقي', 'شريف', 'قاسمي', 'بوزيد', 'عيساوي', 'حداد', 'منصوري', 'طالبي', 'بلعيد', 'رحماني', 'سليماني', 'يحياوي', 'مسعودي', 'بن يوسف', 'دحماني', 'عمراني', 'بوعلام', 'خليفي', 'زيتوني', 'نعيمي', 'بن صالح'];
const HALAQA_NAMES = ['النور', 'الفرقان', 'الهدى', 'البيان', 'الإتقان', 'الرحمة', 'التبيان', 'السلام', 'الأنوار', 'الصفا', 'الإيمان', 'اليقين', 'الريحان', 'الفلاح'];

// مولّد أعداد شبه عشوائية ثابت البذرة (النتيجة نفسها في كل مرة)
function rng(seed) {
  let s = seed >>> 0;
  return () => {
    s = (s + 0x6d2b79f5) >>> 0;
    let t = s;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export async function seedDemo() {
  const R = rng(20261213);
  const pick = (a) => a[Math.floor(R() * a.length)];
  const int = (a, b) => a + Math.floor(R() * (b - a + 1));
  let n = 0;
  const id = (p) => `${p}${(++n).toString(36).padStart(4, '0')}`;
  let phoneN = 0;
  const phone = () => `0500 00 ${String(Math.floor(++phoneN / 100) % 100).padStart(2, '0')} ${String(phoneN % 100).padStart(2, '0')}`;

  const today = todayISO();
  const usedNames = new Set();
  const uniqueName = (first) => {
    for (let k = 0; k < 50; k++) {
      const nm = `${pick(first)} ${pick(FAMILY)}`;
      if (!usedNames.has(nm)) { usedNames.add(nm); return nm; }
    }
    return `${pick(first)} ${pick(FAMILY)} ${int(2, 9)}`;
  };

  // المعلمون: مدير واحد + 9 معلمين
  const teachers = [{ id: id('t'), name: uniqueName(MALE), phone: phone(), role: 'admin' }];
  for (let i = 0; i < 9; i++) {
    const female = i >= 6;
    teachers.push({ id: id('t'), name: `${female ? 'الأستاذة' : 'الأستاذ'} ${uniqueName(female ? FEMALE : MALE)}`, phone: phone(), role: 'teacher', _female: female });
  }

  // الحلقات: 14 حلقة، كل يوم من الأسبوع فيه حلقتان على الأقل
  const levels = ['تمهيدي', 'مبتدئ', 'متوسط', 'متقدم'];
  const ages = ['6–9 سنوات', '10–13 سنة', '14–17 سنة', 'بالغون'];
  const halaqat = [];
  const teacherPool = teachers.slice(1);
  for (let i = 0; i < 14; i++) {
    const t = i < 9 ? teacherPool[i] : teacherPool[i - 9];
    const gender = t._female ? 'f' : 'm';
    const days = [];
    days.push(i % 7); // يضمن تغطية كل الأيام
    while (days.length < int(2, 4)) {
      const d = int(0, 6);
      if (!days.includes(d)) days.push(d);
    }
    halaqat.push({
      id: id('h'),
      name: `حلقة ${HALAQA_NAMES[i]}`,
      teacherId: t.id,
      days: days.sort(),
      period: R() < 0.55 ? 'evening' : 'morning',
      gender,
      level: pick(levels),
      ageGroup: pick(ages),
      _desc: i % 3 === 1, // بعض المعلمين يبدؤون من آخر المصحف
    });
  }
  // المدير يدرّس حلقة أيضًا
  halaqat[13].teacherId = teachers[0].id;
  halaqat[13].gender = 'm';

  // الطلاب: 300
  const students = [];
  for (let i = 0; i < 300; i++) {
    const h = halaqat[i % halaqat.length];
    const female = h.gender === 'f';
    const age = h.ageGroup.startsWith('6') ? int(6, 9) : h.ageGroup.startsWith('10') ? int(10, 13) : h.ageGroup.startsWith('14') ? int(14, 17) : int(18, 45);
    const by = new Date().getFullYear() - age;
    const family = pick(FAMILY);
    let first = pick(female ? FEMALE : MALE), name = `${first} ${family}`;
    for (let k = 0; usedNames.has(name) && k < 20; k++) { first = pick(female ? FEMALE : MALE); name = `${first} ${pick(FAMILY)}`; }
    usedNames.add(name);
    students.push({
      id: id('s'),
      fullName: name,
      birthDate: toISO(new Date(by, int(0, 11), int(1, 28))),
      gender: female ? 'f' : 'm',
      guardianName: `${pick(MALE)} ${name.split(' ').slice(-1)[0]}`,
      guardianPhone: R() < 0.92 ? phone() : '',
      halaqaId: h.id,
      enrollDate: addDays(today, -int(40, 900)),
      status: R() < 0.94 ? 'active' : 'inactive',
      monthlyGoal: R() < 0.5 ? pick([4, 8, 8, 16]) : 0,
      notes: '',
    });
  }

  // ترتيب الحفظ حسب اتجاه الحلقة
  const order = (desc, k) => (desc ? idx(HIZBS - Math.floor(k / THUMUNS), (k % THUMUNS) + 1) : k);
  const gradeFor = () => {
    const x = R();
    return x < 0.3 ? 'excellent' : x < 0.6 ? 'vgood' : x < 0.82 ? 'good' : x < 0.93 ? 'fair' : 'retake';
  };
  const ratio = { excellent: 1, vgood: 0.85, good: 0.7, fair: 0.55, retake: 0.35 };
  const maxMark = 20;
  const markFor = (g) => Math.max(0, Math.min(maxMark, Math.round(maxMark * ratio[g] + int(-1, 0))));

  const recitations = [];
  const attendance = [];
  const exams = [];
  const progress = new Map(); // studentId -> عدد الأثمان المحفوظة بالترتيب

  const pushRec = (s, h, date, type, k0, k1, grade) => {
    const a = fromIdx(order(h._desc, k0)), b = fromIdx(order(h._desc, k1));
    recitations.push({
      id: id('r'), studentId: s.id, halaqaId: h.id, date, type,
      from: a, to: b, grade, mark: markFor(grade), maxMark, note: '', teacherId: h.teacherId,
      createdAt: `${date}T10:00:00.000Z`,
    });
  };
  // تقسيم مقطع على حدود الأحزاب (حتى لا يلتبس الاتجاه)
  const chunks = (k0, k1, size) => {
    const out = [];
    let k = k0;
    while (k <= k1) {
      const end = Math.min(k1, k + size - 1, Math.floor(k / THUMUNS) * THUMUNS + THUMUNS - 1);
      out.push([k, end]);
      k = end + 1;
    }
    return out;
  };

  // الحفظ السابق (قبل الأسابيع الأربعة الأخيرة)
  const histStart = addDays(today, -28);
  for (const s of students) {
    const h = halaqat.find((x) => x.id === s.halaqaId);
    const lvl = levels.indexOf(h.level);
    const P = Math.min(470, Math.floor(R() * R() * (60 + lvl * 90)) + lvl * 10);
    progress.set(s.id, P);
    if (!P) continue;
    const cs = chunks(0, P - 1, 8);
    const span = Math.max(1, Math.round((parseISO(histStart) - parseISO(s.enrollDate)) / 86400000));
    cs.forEach(([a, b], j) => {
      const date = addDays(s.enrollDate, Math.floor(((j + 1) / (cs.length + 1)) * span));
      pushRec(s, h, date < histStart ? date : addDays(histStart, -1), 'hifz', a, b, R() < 0.5 ? 'excellent' : 'vgood');
    });
  }

  // الأسابيع الأربعة الأخيرة: حضور وتسميع حسب أيام كل حلقة
  for (let d = 28; d >= 1; d--) {
    const date = addDays(today, -d);
    const wd = parseISO(date).getDay();
    for (const h of halaqat) {
      if (!h.days.includes(wd)) continue;
      const hs = students.filter((s) => s.halaqaId === h.id && s.status === 'active');
      const records = {};
      for (const s of hs) {
        const x = R();
        const st = x < 0.82 ? 'present' : x < 0.9 ? 'absent' : x < 0.95 ? 'excused' : 'late';
        records[s.id] = st;
        if (st !== 'present' && st !== 'late') continue;
        const P = progress.get(s.id);
        const y = R();
        if (y < 0.6 && P < 478) {
          const len = int(1, 2);
          const [a, b] = chunks(P, Math.min(479, P + len - 1), 8)[0];
          const g = gradeFor();
          pushRec(s, h, date, 'hifz', a, b, g);
          if (g !== 'retake') progress.set(s.id, b + 1);
        } else if (y < 0.9 && P > 2) {
          const b = int(0, P - 1);
          const a = Math.max(Math.floor(b / THUMUNS) * THUMUNS, b - int(1, 4));
          pushRec(s, h, date, 'review', a, b, gradeFor());
        }
      }
      attendance.push({ id: `${h.id}_${date}`, halaqaId: h.id, date, records, studentIds: Object.keys(records), takenBy: h.teacherId });
    }
  }

  // اختبارات: عند كل 5 أحزاب مكتملة تقريبًا
  for (const s of students) {
    const h = halaqat.find((x) => x.id === s.halaqaId);
    const full = Math.floor(progress.get(s.id) / THUMUNS);
    for (let e = 5; e <= full; e += 5) {
      const hizbs = [];
      for (let k = e - 5; k < e; k++) hizbs.push(h._desc ? HIZBS - k : k + 1);
      const mark = int(11, 20);
      exams.push({
        id: id('e'), studentId: s.id, halaqaId: h.id,
        date: addDays(today, -int(5, 200)),
        hizbs: hizbs.sort((a, b) => a - b), mark, maxMark,
        result: mark >= 12 ? 'pass' : 'retake',
        examinerId: teachers[0].id, note: '',
      });
    }
  }

  const clean = (list) => list.map(({ _female, _desc, ...rest }) => rest);
  await db.bulkLoad(
    {
      teachers: clean(teachers),
      halaqat: clean(halaqat),
      students,
      attendance,
      recitations,
      exams,
    },
    { schoolName: 'مدرسة النور القرآنية (تجريبي)', maxMark, demo: true }
  );
}
