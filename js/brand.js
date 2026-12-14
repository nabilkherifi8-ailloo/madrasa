// هوية المدرسة: اللون الرئيسي والشعار (يختارهما المدير، ويُحفظان على الجهاز لعرضهما فورًا عند الفتح)
export const PALETTES = [
  { v: 'green', n: 'أخضر', light: ['#0e6655', '#128069', '#0a4a3e', '#e4f1ed'], dark: ['#22927c', '#2aa58d', '#8ad9c7', '#16362f'], top: '#082f28' },
  { v: 'blue', n: 'أزرق', light: ['#1f5296', '#2a66b4', '#153a6c', '#e4ecf8'], dark: ['#3f7fd0', '#5590dc', '#a9c8f2', '#16263d'], top: '#0f2647' },
  { v: 'maroon', n: 'عنّابي', light: ['#7d2438', '#97314b', '#5a1828', '#f7e7eb'], dark: ['#b04a62', '#c05b72', '#f0b3c1', '#3a1a22'], top: '#3b0f1a' },
  { v: 'brown', n: 'بنّي', light: ['#7a5230', '#916440', '#563820', '#f4ece2'], dark: ['#a77b52', '#b88b60', '#e6c9a8', '#33271c'], top: '#3a2514' },
  { v: 'violet', n: 'بنفسجي', light: ['#4c3d91', '#5e4dab', '#352a69', '#ece9f8'], dark: ['#7a69c9', '#8b7bd6', '#c9c0f2', '#231d3d'], top: '#221a47' },
];
const CSS_KEY = 'madrasa.brandCss';
const LOGO_KEY = 'madrasa.logo';
const NAME_KEY = 'madrasa.schoolName';

export const paletteOf = (v) => PALETTES.find((p) => p.v === v) || PALETTES[0];

function cssFor(p) {
  const vars = ([b, b2, d, s]) => `--brand:${b};--brand-2:${b2};--brand-dark:${d};--brand-soft:${s};`;
  return `:root{${vars(p.light)}--top-dark:${p.top};--theme-light:${p.light[2]}}html[data-theme="dark"]{${vars(p.dark)}}`;
}

/** يطبّق لون المدرسة وشعارها واسمها، ويحفظها للعرض الفوري في المرة القادمة */
export function applyBrand(settings = {}) {
  const p = paletteOf(settings.brandColor);
  const css = cssFor(p);
  let st = document.getElementById('brandStyle');
  if (!st) { st = document.createElement('style'); st.id = 'brandStyle'; document.head.append(st); }
  st.textContent = css;
  try {
    localStorage.setItem(CSS_KEY, css);
    if (settings.logo) localStorage.setItem(LOGO_KEY, settings.logo); else localStorage.removeItem(LOGO_KEY);
    if (settings.schoolName) localStorage.setItem(NAME_KEY, settings.schoolName);
  } catch { /* مساحة التخزين ممتلئة */ }
  const dark = document.documentElement.dataset.theme === 'dark';
  document.querySelector('meta[name="theme-color"]')?.setAttribute('content', dark ? p.top : p.light[2]);
  document.querySelectorAll('img[data-logo]').forEach((img) => (img.src = logoSrc(settings)));
}

/** مصدر صورة الشعار: شعار المدرسة إن رُفع، وإلا الأيقونة العامة */
export const logoSrc = (settings) => settings?.logo || localStorage.getItem(LOGO_KEY) || 'icons/icon.svg';
export const logoImg = (settings, size = 56) => `<img data-logo src="${logoSrc(settings)}" alt="" width="${size}" height="${size}" class="logo-img">`;

/** يصغّر الصورة المرفوعة إلى مربع 192×192 (PNG) حتى تبقى خفيفة في الإعدادات */
export function resizeLogo(file, size = 192) {
  return new Promise((resolve, reject) => {
    const img = new Image();
    const url = URL.createObjectURL(file);
    img.onload = () => {
      const c = document.createElement('canvas');
      c.width = c.height = size;
      const ctx = c.getContext('2d');
      const r = Math.min(size / img.width, size / img.height);
      const w = img.width * r, h = img.height * r;
      ctx.drawImage(img, (size - w) / 2, (size - h) / 2, w, h);
      URL.revokeObjectURL(url);
      resolve(c.toDataURL('image/png'));
    };
    img.onerror = () => { URL.revokeObjectURL(url); reject(new Error('تعذّر قراءة الصورة')); };
    img.src = url;
  });
}
