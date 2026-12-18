// עריכת טקסטים באתר מדף הניהול: /admin/api/content (GET לקריאה, POST לשמירה)
import { readBody, json, HttpError, isAdmin, adminConfigured, clean } from '../lib/quote_logic.mjs';
import { loadContent, saveContent, TEXT_FIELDS } from '../lib/site_content.mjs';

export default async (req) => {
  if (!adminConfigured()) return json({ error: 'admin off' }, 503);
  if (!isAdmin(req)) return json({ error: 'unauthorized' }, 401);
  try {
    if (req.method === 'GET') return json({ values: await loadContent() });
    if (req.method !== 'POST') return json({ error: 'method not allowed' }, 405);

    const b = await readBody(req);
    const values = {};
    for (const [key, max] of Object.entries(TEXT_FIELDS)) {
      if (b[key] !== undefined) values[key] = clean(b[key], max);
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
