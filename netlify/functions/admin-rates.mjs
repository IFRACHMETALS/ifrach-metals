// שמירת תעריפים מדף הניהול: /admin/api/rates
import { saveRates } from '../lib/ifrach_store.mjs';
import { readBody, json, HttpError, isAdmin, adminConfigured } from '../lib/quote_logic.mjs';

const toNum = v => Number(String(v ?? '').replace(',', '.'));

export default async (req) => {
  if (req.method !== 'POST') return json({ error: 'method not allowed' }, 405);
  if (!adminConfigured()) return json({ error: 'admin off' }, 503);
  if (!isAdmin(req)) return json({ error: 'unauthorized' }, 401);
  try {
    const b = await readBody(req);
    const rates = {};
    for (const k of ['pergola', 'gate', 'fence', 'other', 'min_charge']) {
      const v = toNum(b[k] ?? 0);
      if (!(v >= 0 && v <= 100000)) throw new HttpError(400, 'תעריף לא תקין');
      rates[k] = v;
    }
    await saveRates(rates);
    return json({ ok: true, rates });
  } catch (err) {
    if (err instanceof HttpError) return json({ error: err.message }, err.status);
    console.error(err);
    return json({ error: 'server error' }, 500);
  }
};

export const config = { path: '/admin/api/rates' };
