// استيراد الطلاب من CSV أو Excel
import { parseCSV, normalizeDate, normalizeAr, loadScript, toCSV, todayISO } from './utils.js';

// مكتبة SheetJS تُحمَّل من CDN بإصدار محدد عند الحاجة فقط
const SHEETJS = 'https://cdn.sheetjs.com/xlsx-0.20.3/package/dist/xlsx.full.min.js';

export const COLUMNS = [
  { key: 'fullName', label: 'الاسم الكامل', aliases: ['الاسم الكامل', 'الاسم', 'اسم الطالب', 'الاسم واللقب', 'name', 'full name', 'fullname'] },
  { key: 'birthDate', label: 'تاريخ الميلاد', aliases: ['تاريخ الميلاد', 'تاريخ الازدياد', 'الميلاد', 'birth', 'birthdate', 'birth date'] },
  { key: 'gender', label: 'الجنس', aliases: ['الجنس', 'gender', 'sex'] },
  { key: 'guardianName', label: 'اسم الولي', aliases: ['اسم الولي', 'الولي', 'ولي الامر', 'guardian', 'guardian name'] },
  { key: 'guardianPhone', label: 'هاتف الولي', aliases: ['هاتف الولي', 'الهاتف', 'رقم الهاتف', 'هاتف', 'phone', 'guardian phone'] },
  { key: 'halaqa', label: 'الحلقة', aliases: ['الحلقة', 'الفوج', 'halaqa', 'group'] },
  { key: 'enrollDate', label: 'تاريخ التسجيل', aliases: ['تاريخ التسجيل', 'التسجيل', 'enroll', 'enrolldate', 'enroll date'] },
  { key: 'status', label: 'الحالة', aliases: ['الحالة', 'status'] },
  { key: 'notes', label: 'ملاحظات', aliases: ['ملاحظات', 'ملاحظة', 'notes', 'note'] },
];

export function templateCSV() {
  return toCSV([
    COLUMNS.map((c) => c.label),
    ['(مثال) اسم الطالب الكامل', '2014-03-21', 'ذكر', 'اسم الولي', '0550123456', 'اسم الحلقة كما هو في التطبيق', todayISO(), 'نشط', ''],
  ]);
}

export async function readRows(file) {
  const name = file.name.toLowerCase();
  if (name.endsWith('.csv') || name.endsWith('.txt')) return parseCSV(await file.text());
  if (/\.(xlsx|xls|ods)$/.test(name)) {
    if (!window.XLSX) await loadScript(SHEETJS);
    const wb = window.XLSX.read(await file.arrayBuffer(), { type: 'array', cellDates: false });
    const ws = wb.Sheets[wb.SheetNames[0]];
    return window.XLSX.utils.sheet_to_json(ws, { header: 1, raw: true, defval: '' });
  }
  throw new Error('صيغة غير مدعومة. استعمل CSV أو Excel (xlsx).');
}

function parseGender(v) {
  const s = normalizeAr(v);
  if (!s) return '';
  if (['انثي', 'انثى', 'اناث', 'f', 'female', 'بنت', 'ف'].includes(s)) return 'f';
  if (['ذكر', 'ذكور', 'm', 'male', 'ولد', 'ذ'].includes(s)) return 'm';
  return '';
}
function parseStatus(v) {
  const s = normalizeAr(v);
  if (!s) return 'active';
  return ['منقطع', 'inactive', 'متوقف'].includes(s) ? 'inactive' : 'active';
}

/** يحوّل الصفوف إلى طلاب مع قائمة أخطاء. defaultHalaqaId يُستعمل عند غياب الحلقة */
export function mapRows(rows, halaqat, defaultHalaqaId) {
  if (!rows.length) return { students: [], errors: ['الملف فارغ'], header: [] };
  const header = rows[0].map((h) => normalizeAr(h));
  const colIdx = {};
  for (const c of COLUMNS) {
    const i = header.findIndex((h) => c.aliases.map(normalizeAr).includes(h));
    if (i >= 0) colIdx[c.key] = i;
  }
  const errors = [];
  if (colIdx.fullName == null) errors.push('لم يُعثر على عمود «الاسم الكامل» في السطر الأول.');
  const hByName = new Map(halaqat.map((h) => [normalizeAr(h.name), h]));
  const students = [];
  const unknownHalaqat = new Set();
  rows.slice(1).forEach((r, n) => {
    const get = (k) => (colIdx[k] == null ? '' : r[colIdx[k]] ?? '');
    const fullName = String(get('fullName')).trim().replace(/\s+/g, ' ');
    if (!fullName || fullName.startsWith('(مثال)')) return;
    let halaqaId = defaultHalaqaId;
    const hn = String(get('halaqa')).trim();
    if (hn) {
      const h = hByName.get(normalizeAr(hn)) || hByName.get(normalizeAr('حلقة ' + hn));
      if (h) halaqaId = h.id;
      else unknownHalaqat.add(hn);
    }
    const h = halaqat.find((x) => x.id === halaqaId);
    if (!halaqaId) errors.push(`السطر ${n + 2}: لا توجد حلقة للطالب ${fullName}`);
    students.push({
      fullName,
      birthDate: normalizeDate(get('birthDate')),
      gender: parseGender(get('gender')) || h?.gender || 'm',
      guardianName: String(get('guardianName')).trim(),
      guardianPhone: String(get('guardianPhone')).trim(),
      halaqaId,
      enrollDate: normalizeDate(get('enrollDate')) || todayISO(),
      status: parseStatus(get('status')),
      notes: String(get('notes')).trim(),
    });
  });
  if (unknownHalaqat.size) errors.push(`حلقات غير موجودة في التطبيق (سيُستعمل الاختيار الافتراضي): ${[...unknownHalaqat].join('، ')}`);
  return { students, errors, found: Object.keys(colIdx) };
}
