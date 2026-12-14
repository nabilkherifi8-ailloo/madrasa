// الضغطة الطويلة على الطالب: قائمة سريعة (تسميع، اتصال، واتساب الولي، البطاقة، التعديل)
import { db } from '../db.js';
import { esc, waLink } from '../utils.js';
import { icon, openSheet, buzz } from '../ui.js';

export async function openStudentMenu(sid) {
  const s = await db.getStudent(sid);
  if (!s) return;
  buzz(25);
  const tel = (s.guardianPhone || '').replace(/[^\d+]/g, '');
  const wa = waLink(s.guardianPhone, `السلام عليكم ${s.guardianName || ''}، بخصوص ${s.fullName}: `);
  const act = (href, ic, label, extra = '') => `<a class="qm-act" href="${esc(href)}" data-close ${extra}><span class="tile-ic">${icon(ic)}</span><span>${label}</span></a>`;
  const dis = (ic, label, why) => `<span class="qm-act off" title="${why}"><span class="tile-ic">${icon(ic)}</span><span>${label}</span></span>`;
  openSheet(`
    <div class="qm-head"><b>${esc(s.fullName)}</b><small class="muted">${esc(s.guardianName || '')}${s.guardianPhone ? ` · <span dir="ltr">${esc(s.guardianPhone)}</span>` : ''}</small></div>
    <div class="qm-grid">
      ${s.status === 'active' ? act(`#/recite?s=${s.id}`, 'book', 'تسميع') : dis('book', 'تسميع', 'الطالب غير نشط')}
      ${tel ? act(`tel:${tel}`, 'user', 'اتصال بالولي') : dis('user', 'اتصال بالولي', 'لا يوجد رقم')}
      ${wa ? act(wa, 'whatsapp', 'واتساب الولي', 'target="_blank" rel="noopener"') : dis('whatsapp', 'واتساب الولي', 'لا يوجد رقم صالح')}
      ${act(`#/students/${s.id}`, 'idcard', 'البطاقة')}
      ${act(`#/students/${s.id}/edit`, 'edit', 'تعديل')}
      ${act(`#/doc/new?s=${s.id}&t=attend`, 'file', 'شهادة مواظبة')}
    </div>
    <button class="btn ghost" data-close type="button">إغلاق</button>`);
}

/** يربط الضغطة الطويلة (واللمس المطوّل والنقر الأيمن) بعناصر تحمل data-sid داخل الحاوية */
export function bindLongPress(container, selector = '[data-sid]') {
  if (!container) return;
  let timer = null, sx = 0, sy = 0, fired = 0;
  const cancel = () => { clearTimeout(timer); timer = null; };
  container.addEventListener('pointerdown', (e) => {
    const t = e.target.closest(selector);
    if (!t || e.button > 0) return;
    sx = e.clientX; sy = e.clientY;
    cancel();
    timer = setTimeout(() => { timer = null; fired = Date.now(); openStudentMenu(t.dataset.sid); }, 550);
  });
  container.addEventListener('pointermove', (e) => { if (timer && Math.hypot(e.clientX - sx, e.clientY - sy) > 10) cancel(); });
  ['pointerup', 'pointercancel', 'pointerleave'].forEach((ev) => container.addEventListener(ev, cancel));
  container.addEventListener('contextmenu', (e) => {
    const t = e.target.closest(selector);
    if (!t) return;
    e.preventDefault();
    cancel();
    if (Date.now() - fired > 800) { fired = Date.now(); openStudentMenu(t.dataset.sid); }
  });
  // منع فتح الرابط بعد الضغطة الطويلة
  container.addEventListener('click', (e) => {
    if (Date.now() - fired < 800 && e.target.closest(selector)) { e.preventDefault(); e.stopImmediatePropagation(); }
  }, true);
}
