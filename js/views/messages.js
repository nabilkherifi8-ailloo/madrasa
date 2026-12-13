// رسائل واتساب الجاهزة للولي
import { fmtDate, fmtShort } from '../utils.js';
import { amountText } from '../quran.js';
import { gradeName, recTypeName } from '../constants.js';
import { posLabel } from '../quran.js';

const child = (s) => (s.gender === 'f' ? 'ابنتكم' : 'ابنكم');
const g = (s, m, f) => (s.gender === 'f' ? f : m);

export function absenceMessage(s, halaqa, date, settings) {
  return `السلام عليكم ورحمة الله وبركاته،
نُعلمكم أنّ ${child(s)} ${s.fullName} ${g(s, 'تغيّب', 'تغيّبت')} عن ${halaqa?.name || 'الحلقة'} يوم ${fmtDate(date)}.
نرجو منكم الحرص على المواظبة، وإعلامنا بسبب الغياب إن وُجد.
${settings.schoolName}`;
}

export function progressMessage(s, sum, lastRec, attRate, settings) {
  let msg = `السلام عليكم ورحمة الله وبركاته،
يسرّنا إعلامكم بتقدّم ${child(s)} ${s.fullName} في حفظ القرآن الكريم:
- المحفوظ إلى الآن: ${amountText(sum.thumuns)} من 60 حزبًا (${sum.percent}%).`;
  if (lastRec) msg += `\n- آخر تسميع (${recTypeName(lastRec.type)}) بتاريخ ${fmtShort(lastRec.date)}: من ${posLabel(lastRec.from)} إلى ${posLabel(lastRec.to)}، بتقدير ${gradeName(lastRec.grade)}.`;
  if (attRate != null) msg += `\n- نسبة الحضور: ${attRate}%.`;
  msg += `\nبارك الله فيه وجعله من أهل القرآن.\n${settings.schoolName}`;
  if (s.gender === 'f') msg = msg.replace('بارك الله فيه', 'بارك الله فيها');
  return msg;
}

export function examMessage(s, exam, settings) {
  const res = exam.result === 'pass'
    ? `${g(s, 'نجح', 'نجحت')} بفضل الله في`
    : `${g(s, 'سيعيد', 'ستعيد')}`;
  return `السلام عليكم ورحمة الله وبركاته،
نُعلمكم أنّ ${child(s)} ${s.fullName} ${res} اختبار الأحزاب (${hizbList(exam.hizbs)}) بتاريخ ${fmtDate(exam.date)}، بعلامة ${exam.mark} من ${exam.maxMark}.
${exam.result === 'pass' ? 'نهنّئكم ونسأل الله له المزيد من التوفيق.' : 'نرجو مساعدته على المراجعة استعدادًا لإعادة الاختبار.'}
${settings.schoolName}`.replace(/له المزيد/, g(s, 'له المزيد', 'لها المزيد')).replace('مساعدته', g(s, 'مساعدته', 'مساعدتها'));
}

/** [1,2,3,5] → «1–3، 5» */
export function hizbList(hizbs = []) {
  const a = [...hizbs].sort((x, y) => x - y);
  const parts = [];
  for (let i = 0; i < a.length; i++) {
    let j = i;
    while (j + 1 < a.length && a[j + 1] === a[j] + 1) j++;
    parts.push(j > i ? `${a[i]}–${a[j]}` : `${a[i]}`);
    i = j;
  }
  return parts.join('، ');
}
