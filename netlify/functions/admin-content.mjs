// עריכת תוכן האתר מדף הניהול ומהאתר במצב עריכה: /admin/api/content (GET לקריאה, POST לשמירה)
import { readBody, json, HttpError, isAdmin, adminConfigured, clean } from '../lib/quote_logic.mjs';
import { loadContent, saveContent, storagePrefix } from '../lib/site_content.mjs';

const KEY_RE = /^[a-z][a-z0-9_]{1,60}$/;
const MAX_TEXT = 800;
const MAX_PROJECTS = 30;

// מאמת את רשימת הפרויקטים: עד 30 פריטים, כותרת עד 120 תווים, וכתובת תמונה רק מדלי התמונות של האתר
function cleanProjects(raw) {
  let list;
  try { list = JSON.parse(String(raw)); } catch { throw new HttpError(400, 'רשימת הפרויקטים לא תקינה'); }
  if (!Array.isArray(list) || list.length > MAX_PROJECTS) throw new HttpError(400, 'רשימת הפרויקטים לא תקינה');
  const prefix = storagePrefix();
  const color = c => (/^#[0-9a-fA-F]{3,8}$/.test(String(c || '')) ? String(c) : '#152842');
  const out = list.map(p => {
    const img = String(p?.img || '');
    if (img && !img.startsWith(prefix)) throw new HttpError(400, 'כתובת תמונה לא תקינה');
    return { c1: color(p?.c1), c2: color(p?.c2), img, cap: clean(p?.cap, 120) };
  });
  return JSON.stringify(out);
}

export default async (req) => {
  if (!adminConfigured()) return json({ error: 'admin off' }, 503);
  if (!isAdmin(req)) return json({ error: 'unauthorized' }, 401);
  try {
    if (req.method === 'GET') return json({ values: await loadContent() });
    if (req.method !== 'POST') return json({ error: 'method not allowed' }, 405);

    const b = await readBody(req);
    const values = {};
    for (const [key, raw] of Object.entries(b)) {
      // תמונות נשמרות רק דרך ההעלאה, ומפתחות לא תקינים מתעלמים מהם
      if (key.startsWith('img_') || !KEY_RE.test(key)) continue;
      values[key] = key === 'projects' ? cleanProjects(raw) : clean(raw, MAX_TEXT);
    }
    await saveContent(values);
    return json({ ok: true, values: await loadContent() });
  } catch (err) {
    if (err instanceof HttpError) return json({ error: err.message }, err.status);
    console.error(err);
    return json({ error: 'שמירת הטקסטים נכשלה. בדקו את הלוגים ב-Netlify.' }, 500);
  }
};

export const config = { path: '/admin/api/content' };
