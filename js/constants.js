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
  { v: 'graduated', n: 'خاتم (متخرّج)' },
];

/** أسباب الانقطاع */
export const LEAVE_REASONS = [
  { v: 'moved', n: 'انتقل من الحي / المدينة' },
  { v: 'school', n: 'ضغط الدراسة' },
  { v: 'family', n: 'ظروف عائلية' },
  { v: 'health', n: 'سبب صحي' },
  { v: 'other-school', n: 'انتقل إلى مدرسة أخرى' },
  { v: 'unknown', n: 'غير معروف' },
  { v: 'other', n: 'سبب آخر' },
];
export const leaveReasonName = (v) => LEAVE_REASONS.find((r) => r.v === v)?.n || '—';

/** أنواع الأخطاء في التسميع */
export const MISTAKES = [
  { v: 'forget', n: 'نسيان' },
  { v: 'tashabuh', n: 'تشابه' },
  { v: 'tajweed', n: 'تجويد' },
  { v: 'harakat', n: 'ضبط وحركات' },
  { v: 'waqf', n: 'وقف وابتداء' },
  { v: 'hesitation', n: 'تردد' },
];
export const mistakeName = (v) => MISTAKES.find((m) => m.v === v)?.n || v;

/** السلوك والمواظبة في الحصة */
export const BEHAVIOR = [
  { v: 'excellent', n: 'ممتاز', short: '★' },
  { v: 'good', n: 'حسن', short: '✓' },
  { v: 'weak', n: 'يحتاج متابعة', short: '!' },
];
export const behaviorName = (v) => BEHAVIOR.find((b) => b.v === v)?.n || '—';
export function nextBehavior(v) {
  const i = BEHAVIOR.findIndex((b) => b.v === v);
  return i === BEHAVIOR.length - 1 ? '' : BEHAVIOR[i + 1].v;
}
export const statusName = (v) => STATUSES.find((s) => s.v === v)?.n || '—';

export const RESULTS = [
  { v: 'pass', n: 'ناجح' },
  { v: 'retake', n: 'يعيد' },
];
export const resultName = (v) => RESULTS.find((r) => r.v === v)?.n || '—';
