// شاشة الدخول، وإنشاء حساب المدير عند أول استعمال
import { esc } from '../utils.js';
import { db } from '../db.js';
import { logoImg } from '../brand.js';
import { APP_VERSION } from './settings.js';
import { icon, toast, promptBox } from '../ui.js';
import { setMode } from '../session.js';
import { signIn, resetPassword, isSetupDone, setupFirstAdmin, authErrorText } from '../cloud.js';

export async function loginView(el, { message } = {}) {
  let st = {};
  try { st = (await db.getSettings()) || {}; } catch { /* قاعدة البيانات غير جاهزة */ }
  const school = st.schoolName || localStorage.getItem('madrasa.schoolName') || 'المدرسة القرآنية';
  el.innerHTML = `
    <div class="auth-wrap">
      <section class="auth-hero">
        <div class="auth-logo">${logoImg(st, 64)}</div>
        <h1>${esc(school)}</h1>
        <p>منصة تسيير الحلقات القرآنية</p>
        <div class="hero-meta">
          <span class="hero-chip">${icon('check')} الحضور</span>
          <span class="hero-chip">${icon('book')} التسميع</span>
          <span class="hero-chip">${icon('award')} الاختبارات</span>
        </div>
      </section>
      ${message ? `<div class="alert">${esc(message)}</div>` : ''}
      <form class="card form auth-card" id="lf" autocomplete="on">
        <h2>تسجيل الدخول</h2>
        <label class="field"><span>البريد الإلكتروني</span><input name="email" type="email" dir="ltr" required autocomplete="username" inputmode="email" placeholder="name@example.com"></label>
        <label class="field"><span>كلمة المرور</span>
          <span class="pw-wrap"><input name="password" type="password" dir="ltr" required autocomplete="current-password"><button type="button" class="pw-eye" id="eye" aria-label="إظهار كلمة المرور">إظهار</button></span></label>
        <button class="btn big" type="submit" id="lb">${icon('user')} دخول</button>
        <button class="btn ghost small" type="button" id="forgot">نسيت كلمة المرور؟</button>
      </form>
      <div id="setupBox"></div>
      <div class="auth-demo">
        <p class="muted small">تريد رؤية التطبيق قبل إدخال بياناتكم؟ جرّبه ببيانات وهمية على هذا الجهاز فقط، دون حساب.</p>
        <button class="btn secondary" type="button" id="demo">تجربة التطبيق ببيانات وهمية</button>
      </div>
      <p class="auth-foot">${icon('cloudoff')} بعد الدخول الأول يعمل التطبيق دون إنترنت، ويرفع التعديلات عند عودة الاتصال · الإصدار ${APP_VERSION}</p>
    </div>`;
  el.querySelector('#eye').onclick = (e) => {
    const i = el.querySelector('[name=password]');
    const show = i.type === 'password';
    i.type = show ? 'text' : 'password';
    e.target.textContent = show ? 'إخفاء' : 'إظهار';
  };

  const f = el.querySelector('#lf');
  f.onsubmit = async (e) => {
    e.preventDefault();
    const btn = el.querySelector('#lb');
    btn.disabled = true;
    btn.textContent = 'جارٍ الدخول…';
    try {
      await signIn(f.email.value, f.password.value);
      // onAuth في app.js يتولّى الباقي
    } catch (err) {
      toast(authErrorText(err), 'err');
      btn.disabled = false;
      btn.innerHTML = `${icon('user')} دخول`;
    }
  };
  el.querySelector('#forgot').onclick = async () => {
    const email = f.email.value.trim() || (await promptBox('اكتب بريدك الإلكتروني لإرسال رابط تغيير كلمة المرور:', { type: 'email', dir: 'ltr', okText: 'إرسال' })) || '';
    if (!email) return;
    try {
      await resetPassword(email);
      toast('أُرسل رابط تغيير كلمة المرور إلى بريدك ✔');
    } catch (err) {
      toast(authErrorText(err), 'err');
    }
  };
  el.querySelector('#demo').onclick = () => {
    setMode('demo');
    location.hash = '#/';
    location.reload();
  };

  // أول استعمال: لم يُنشأ حساب المدير بعد
  if ((await isSetupDone()) === false) {
    const box = el.querySelector('#setupBox');
    box.innerHTML = `
      <form class="card form" id="sf">
        <h2>أول استعمال: إنشاء حساب المدير</h2>
        <p class="muted small">يظهر هذا مرة واحدة فقط. المدير هو من ينشئ بعد ذلك حسابات المعلمين.</p>
        <label class="field"><span>اسم المدرسة</span><input name="schoolName" required value="المدرسة القرآنية"></label>
        <label class="field"><span>اسم المدير</span><input name="name" required></label>
        <label class="field"><span>الهاتف</span><input name="phone" type="tel" dir="ltr" inputmode="tel"></label>
        <label class="field"><span>البريد الإلكتروني</span><input name="email" type="email" dir="ltr" required autocomplete="username"></label>
        <label class="field"><span>كلمة المرور (6 أحرف على الأقل)</span><input name="password" type="password" dir="ltr" minlength="6" required autocomplete="new-password"></label>
        <button class="btn big" type="submit" id="sb">إنشاء حساب المدير</button>
      </form>`;
    const sf = el.querySelector('#sf');
    sf.onsubmit = async (e) => {
      e.preventDefault();
      const b = el.querySelector('#sb');
      b.disabled = true;
      try {
        const d = Object.fromEntries(new FormData(sf));
        await setupFirstAdmin({ ...d, name: d.name.trim(), schoolName: d.schoolName.trim() });
        toast('تم إنشاء حساب المدير ✔');
      } catch (err) {
        toast(authErrorText(err), 'err');
        b.disabled = false;
      }
    };
  }
}
