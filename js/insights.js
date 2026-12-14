// قراءات مختصرة من البيانات: جملة ملخّصة للطالب، الحفظ الشهري، تقويم الحضور، منحنى الحلقات
import { esc, todayISO, parseISO } from './utils.js';
import { newThumuns, monthRange, thisMonth, prevMonth, monthName } from './stats.js';
import { amountText } from './quran.js';

/** آخر n أشهر (من الأقدم إلى الأحدث) */
export function lastMonths(n = 6, ym = thisMonth()) {
  const out = [ym];
  while (out.length < n) out.unshift(prevMonth(out[0]));
  return out;
}
const shortMonth = (ym) => monthName(ym).split(' ')[0];

/** عدد الأثمان الجديدة في كل شهر */
export function monthlySeries(recs, months = lastMonths(6)) {
  return months.map((ym) => {
    const { from, to } = monthRange(ym);
    return { ym, label: shortMonth(ym), n: newThumuns(recs, from, to).size };
  });
}

/** مخطط أعمدة بسيط بعناوين الأشهر */
export function barChart(series, { unit = 'ثمن', height = 120 } = {}) {
  const max = Math.max(1, ...series.map((x) => x.n));
  const w = 100 / series.length;
  return `<div class="bars" style="--h:${height}px" role="img" aria-label="${esc(series.map((x) => `${x.label}: ${x.n} ${unit}`).join('، '))}">
    ${series.map((x, i) => `<div class="bar-col ${i === series.length - 1 ? 'cur' : ''}" style="width:${w}%">
      <span class="bar-val">${x.n || ''}</span>
      <span class="bar" style="height:${Math.round((x.n / max) * 100)}%"></span>
      <small>${esc(x.label)}</small></div>`).join('')}
  </div>`;
}

/** نسبة الحضور لطالب في فترة: (حاضر + متأخر) ÷ (الحصص − بعذر) */
function rateIn(attDocs, sid, from, to) {
  let p = 0, d = 0;
  for (const a of attDocs) {
    if (a.date < from || a.date > to) continue;
    const st = a.records?.[sid];
    if (!st || st === 'excused') continue;
    d++;
    if (st === 'present' || st === 'late') p++;
  }
  return d >= 3 ? Math.round((p / d) * 100) : null;
}

/** جملة ملخّصة تُكتب آليًا من بيانات الطالب */
export function studentSummary(s, recs, attDocs, { staleCount = 0 } = {}) {
  if (s.status !== 'active') return '';
  const parts = [];
  const today = todayISO();
  const ym = thisMonth();
  const { from } = monthRange(ym);
  const nNow = newThumuns(recs, from, today).size;
  const prev = lastMonths(4).slice(0, 3).map((m) => { const r = monthRange(m); return newThumuns(recs, r.from, r.to).size; });
  const avg = prev.reduce((a, b) => a + b, 0) / prev.length;
  const lastHifz = recs.find((r) => r.type === 'hifz' && r.grade !== 'retake');
  const since = lastHifz ? Math.round((parseISO(today) - parseISO(lastHifz.date)) / 86400000) : null;

  if (!recs.length) parts.push('لم يُسجَّل له تسميع بعد');
  else if (since != null && since > 21 && !nNow) parts.push(`توقّف حفظه الجديد منذ ${since} يومًا`);
  else if (nNow && avg && nNow >= avg * 1.3) parts.push(`يتقدّم في الحفظ أسرع من المعتاد هذا الشهر (${amountText(nNow)})`);
  else if (nNow) parts.push(`يحفظ بانتظام (${amountText(nNow)} هذا الشهر)`);
  else if (avg) parts.push('لم يحفظ جديدًا هذا الشهر بعد');

  const rNow = rateIn(attDocs, s.id, from, today);
  const pm = monthRange(prevMonth(ym));
  const rPrev = rateIn(attDocs, s.id, pm.from, pm.to);
  if (rNow != null) {
    if (rPrev != null && rNow <= rPrev - 15) parts.push(`تراجع حضوره هذا الشهر (${rNow}% مقابل ${rPrev}%)`);
    else if (rPrev != null && rNow >= rPrev + 15) parts.push(`تحسّن حضوره هذا الشهر (${rNow}%)`);
    else if (rNow >= 90) parts.push(`حضوره ممتاز (${rNow}%)`);
    else if (rNow < 70) parts.push(`حضوره ضعيف (${rNow}%)`);
    else parts.push(`حضوره جيد (${rNow}%)`);
  }
  if (staleCount) parts.push(`${staleCount === 1 ? 'حزب يحتاج' : `${staleCount} ${staleCount <= 10 ? 'أحزاب تحتاج' : 'حزبًا يحتاج'}`} مراجعة`);
  if (!parts.length) return '';
  return parts.join('، ') + '.';
}

/** تقويم شهري للحضور: خلية لكل يوم، ملوّنة بحالة الطالب */
export function attCalendar(attDocs, sid, ym) {
  const [y, m] = ym.split('-').map(Number);
  const first = new Date(y, m - 1, 1);
  const days = new Date(y, m, 0).getDate();
  const byDate = new Map();
  for (const a of attDocs) if (a.date.startsWith(ym) && a.records?.[sid]) byDate.set(a.date, a.records[sid]);
  const lead = (first.getDay() + 1) % 7; // الأسبوع يبدأ يوم السبت
  const names = ['س', 'ح', 'ن', 'ث', 'ر', 'خ', 'ج'];
  const NAME = { present: 'حاضر', absent: 'غائب', excused: 'غائب بعذر', late: 'متأخر' };
  const today = todayISO();
  let cells = '';
  for (let i = 0; i < lead; i++) cells += '<span class="cal-c pad"></span>';
  for (let d = 1; d <= days; d++) {
    const iso = `${ym}-${String(d).padStart(2, '0')}`;
    const st = byDate.get(iso);
    cells += `<span class="cal-c ${st ? `st-${st}` : ''} ${iso === today ? 'today' : ''}" title="${d}${st ? `: ${NAME[st]}` : ''}">${d}</span>`;
  }
  return `<div class="cal-grid">${names.map((n) => `<b>${n}</b>`).join('')}${cells}</div>`;
}

/** متوسط الأثمان الجديدة لكل طالب نشط في الحلقة، لكل شهر */
export function halaqaSeries(halaqat, students, recs, months = lastMonths(6)) {
  const recBy = new Map();
  for (const r of recs) { if (!recBy.has(r.studentId)) recBy.set(r.studentId, []); recBy.get(r.studentId).push(r); }
  return halaqat.map((h) => {
    const st = students.filter((s) => s.halaqaId === h.id && s.status === 'active');
    const vals = months.map((ym) => {
      const { from, to } = monthRange(ym);
      if (!st.length) return 0;
      const total = st.reduce((sum, s) => sum + newThumuns(recBy.get(s.id) || [], from, to).size, 0);
      return Math.round((total / st.length) * 10) / 10;
    });
    return { h, vals };
  });
}

/** منحنى خطّي متعدد (حلقة لكل خط) */
export function lineChart(months, series, colorOf) {
  const W = 320, H = 150, P = 22;
  const max = Math.max(1, ...series.flatMap((x) => x.vals));
  // الأقدم يمينًا والأحدث يسارًا (اتجاه القراءة العربية)
  const x = (i) => W - P - (i * (W - 2 * P)) / Math.max(1, months.length - 1);
  const y = (v) => H - P - (v / max) * (H - 2 * P);
  const grid = [0, 0.5, 1].map((f) => `<line x1="${P}" x2="${W - P}" y1="${y(max * f)}" y2="${y(max * f)}" class="lc-grid"/><text x="${W - P + 4}" y="${y(max * f) + 3}" class="lc-y">${Math.round(max * f * 10) / 10}</text>`).join('');
  const labels = months.map((ym, i) => `<text x="${x(i)}" y="${H - 4}" class="lc-x">${esc(shortMonth(ym))}</text>`).join('');
  const lines = series.map((s) => `<polyline fill="none" stroke="${colorOf(s.h)}" stroke-width="2.4" stroke-linejoin="round" stroke-linecap="round" points="${s.vals.map((v, i) => `${x(i)},${y(v)}`).join(' ')}"><title>${esc(s.h.name)}</title></polyline>
    ${s.vals.map((v, i) => `<circle cx="${x(i)}" cy="${y(v)}" r="2.8" fill="${colorOf(s.h)}"><title>${esc(s.h.name)}: ${v}</title></circle>`).join('')}`).join('');
  return `<svg class="line-chart" viewBox="0 0 ${W} ${H}" role="img" aria-label="متوسط الحفظ الشهري لكل حلقة">${grid}${labels}${lines}</svg>`;
}

