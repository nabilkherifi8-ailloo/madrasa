// عناصر بصرية مشتركة: لون الحلقة، حلقة التقدّم حول الصورة الرمزية، مخطط الحضور الصغير،
// رسومات الحالات الفارغة، والاحتفال بإتمام حزب
import { esc } from './utils.js';

/** ألوان الحلقات (متباينة وتبقى واضحة في الوضعين الفاتح والداكن) */
export const HCOLORS = [
  { v: 'teal', n: 'أخضر مزرق', c: '#14917a' },
  { v: 'blue', n: 'أزرق', c: '#2f6fc4' },
  { v: 'indigo', n: 'نيلي', c: '#5a4fc0' },
  { v: 'rose', n: 'وردي', c: '#c2416b' },
  { v: 'orange', n: 'برتقالي', c: '#d0731f' },
  { v: 'gold', n: 'ذهبي', c: '#b08a1e' },
  { v: 'olive', n: 'زيتوني', c: '#6b8a2a' },
  { v: 'brown', n: 'بنّي', c: '#8a5a3c' },
];
/** لون الحلقة: المختار، وإلا لون ثابت مشتق من معرّفها */
export function hColor(h) {
  if (!h) return '#8a9692';
  const f = HCOLORS.find((x) => x.v === h.color);
  if (f) return f.c;
  let n = 0;
  for (const ch of String(h.id || h.name || '')) n = (n * 31 + ch.charCodeAt(0)) >>> 0;
  return HCOLORS[n % HCOLORS.length].c;
}
export const hDot = (h) => `<i class="h-dot" style="--hc:${hColor(h)}" aria-hidden="true"></i>`;

/** صورة رمزية بحلقة تقدّم ملوّنة (pct من 0 إلى 100) */
export function ringAvatar(name, pct, { cls = '', size = '' } = {}) {
  const p = Math.max(0, Math.min(100, Math.round(pct || 0)));
  const initial = esc(String(name || '؟').replace(/^(الأستاذة?|الشيخ)\s+/, '').slice(0, 1));
  return `<span class="ring-av ${size}" style="--rp:${p}" title="${p}% من القرآن"><span class="avatar ${cls}">${initial}</span></span>`;
}

/** مخطط أعمدة صغير لنسب الحضور (من الأقدم إلى الأحدث) */
export function sparkBars(values, { label = '' } = {}) {
  if (!values.length) return '';
  const w = 8, gap = 4, h = 26;
  const bars = values.map((v, i) => {
    const bh = Math.max(2, Math.round((v / 100) * h));
    const tone = v >= 85 ? 'ok' : v >= 65 ? 'mid' : 'low';
    return `<rect class="sb-${tone}" x="${i * (w + gap)}" y="${h - bh}" width="${w}" height="${bh}" rx="2"><title>${v}%</title></rect>`;
  }).join('');
  return `<svg class="spark" viewBox="0 0 ${values.length * (w + gap) - gap} ${h}" width="${values.length * (w + gap) - gap}" height="${h}" role="img" aria-label="${esc(label)}">${bars}</svg>`;
}

/** رسومات الحالات الفارغة: رَحْل مصحف، قنديل، نجمة ثمانية */
const ART = {
  rahl: `<path d="M14 50 L40 30 L66 50" class="a-wood"/><path d="M14 50 L40 70 L66 50" class="a-wood"/><path d="M24 36 Q40 24 40 30 Q40 24 56 36 L56 44 Q40 34 40 40 Q40 34 24 44 Z" class="a-book"/><path d="M40 30 V40" class="a-line"/><path d="M27 38 Q33 33 38 35 M42 35 Q47 33 53 38" class="a-line thin"/>`,
  lamp: `<path d="M40 6 V16" class="a-line"/><path d="M30 16 H50 L46 22 H34 Z" class="a-wood"/><path d="M28 24 Q40 20 52 24 L56 46 Q40 58 24 46 Z" class="a-book"/><path d="M33 30 L40 26 L47 30 L47 42 L40 46 L33 42 Z" class="a-line thin"/><path d="M34 52 H46 L43 60 H37 Z" class="a-wood"/><circle cx="40" cy="36" r="3" class="a-glow"/>`,
  star: `<path d="M40 8 L48 28 L68 28 L52 40 L58 62 L40 50 L22 62 L28 40 L12 28 L32 28 Z" class="a-book"/><path d="M40 22 L44 32 L54 34 L46 40 L48 50 L40 45 L32 50 L34 40 L26 34 L36 32 Z" class="a-line thin"/>`,
  geo: `<path d="M40 10 L49 31 L70 40 L49 49 L40 70 L31 49 L10 40 L31 31 Z" class="a-book"/><path d="M19 19 L40 28 L61 19 L52 40 L61 61 L40 52 L19 61 L28 40 Z" class="a-line thin"/><circle cx="40" cy="40" r="6" class="a-glow"/>`,
};
export const art = (name) => `<svg class="empty-art" viewBox="0 0 80 80" aria-hidden="true">${ART[name] || ART.rahl}</svg>`;

/** نجوم ذهبية تتناثر لثانية واحدة (لا شيء إن طلب الجهاز تقليل الحركة) */
export function celebrate() {
  if (matchMedia('(prefers-reduced-motion: reduce)').matches) return;
  const box = document.createElement('div');
  box.className = 'celebrate';
  box.setAttribute('aria-hidden', 'true');
  const n = 18;
  for (let i = 0; i < n; i++) {
    const a = (i / n) * Math.PI * 2 + Math.random() * 0.4;
    const d = 90 + Math.random() * 90;
    const s = document.createElement('i');
    s.style.setProperty('--dx', `${Math.cos(a) * d}px`);
    s.style.setProperty('--dy', `${Math.sin(a) * d - 40}px`);
    s.style.setProperty('--r', `${Math.round(Math.random() * 360)}deg`);
    s.style.setProperty('--s', (0.6 + Math.random() * 0.8).toFixed(2));
    s.style.animationDelay = `${Math.round(Math.random() * 120)}ms`;
    box.append(s);
  }
  document.body.append(box);
  setTimeout(() => box.remove(), 1400);
}

/** فاصل زخرفي خفيف */
export const orn = () => '<div class="orn" aria-hidden="true"><span></span></div>';
