// ذاكرة الاستعمال على هذا الجهاز: آخر حلقة، وآخر الصفحات المفتوحة
const LAST_H = 'madrasa.lastH';
const RECENT = 'madrasa.recent';

export const getLastHalaqa = () => localStorage.getItem(LAST_H) || '';
export const setLastHalaqa = (id) => { if (id) localStorage.setItem(LAST_H, id); };

/** يسجّل صفحة مفتوحة (طالب، معلم، وثيقة…) في أعلى القائمة */
export function pushRecent(uid, item) {
  if (!item?.hash || !item.title) return;
  const key = `${RECENT}.${uid || 'x'}`;
  let list = [];
  try { list = JSON.parse(localStorage.getItem(key) || '[]'); } catch { /* */ }
  list = [item, ...list.filter((x) => x.hash !== item.hash)].slice(0, 5);
  localStorage.setItem(key, JSON.stringify(list));
}
export function getRecent(uid) {
  try { return JSON.parse(localStorage.getItem(`${RECENT}.${uid || 'x'}`) || '[]'); } catch { return []; }
}
