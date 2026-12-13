// القوائم الثابتة في التطبيق
export const GRADES = [
  { v: 'excellent', n: 'ممتاز', ratio: 1 },
  { v: 'vgood', n: 'جيد جدًا', ratio: 0.85 },
  { v: 'good', n: 'جيد', ratio: 0.7 },
  { v: 'fair', n: 'متوسط', ratio: 0.55 },
  { v: 'retake', n: 'يُعاد', ratio: 0.35 },
];
export const gradeName = (v) => GRADES.find((g) => g.v === v)?.n || '—';

export const REC_TYPES = [
  { v: 'hifz', n: 'حفظ جديد' },
  { v: 'review', n: 'مراجعة' },
];
export const recTypeName = (v) => REC_TYPES.find((t) => t.v === v)?.n || v;

/** ترتيب الحالات عند النقر على الطالب في شاشة الحضور */
export const ATT = [
  { v: 'present', n: 'حاضر' },
  { v: 'absent', n: 'غائب' },
  { v: 'excused', n: 'غائب بعذر' },
  { v: 'late', n: 'متأخر' },
];
export const attName = (v) => ATT.find((a) => a.v === v)?.n || '—';
export function nextAtt(v) {
  const i = ATT.findIndex((a) => a.v === v);
  return ATT[(i + 1) % ATT.length].v;
}

export const PERIODS = [
  { v: 'morning', n: 'صباحية' },
  { v: 'evening', n: 'مسائية' },
];
export const periodName = (v) => PERIODS.find((p) => p.v === v)?.n || '—';

export const GENDERS = [
  { v: 'm', n: 'ذكر', group: 'ذكور' },
  { v: 'f', n: 'أنثى', group: 'إناث' },
];
export const genderName = (v) => GENDERS.find((g) => g.v === v)?.n || '—';
export const genderGroup = (v) => GENDERS.find((g) => g.v === v)?.group || '—';

export const ROLES = [
  { v: 'admin', n: 'مدير' },
  { v: 'teacher', n: 'معلم' },
];
export const roleName = (v) => ROLES.find((r) => r.v === v)?.n || '—';

export const STATUSES = [
  { v: 'active', n: 'نشط' },
  { v: 'inactive', n: 'منقطع' },
];
export const statusName = (v) => STATUSES.find((s) => s.v === v)?.n || '—';

export const RESULTS = [
  { v: 'pass', n: 'ناجح' },
  { v: 'retake', n: 'يعيد' },
];
export const resultName = (v) => RESULTS.find((r) => r.v === v)?.n || '—';
