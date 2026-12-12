// עדכון הצעה מדף הניהול: מחיר, הודעה וסטטוס: /admin/api/quotes/:id
import { loadQuotes, saveQuote, loadRates } from '../lib/ifrach_store.mjs';
import { readBody, json, clean, HttpError, isAdmin, adminConfigured, publicQuote } from '../lib/quote_logic.mjs';

const STATUSES = ['new', 'quoted', 'sent', 'closed'];
const toNum = v => Number(String(v ?? '').replace(',', '.'));

export default async (req, context) => {
  if (req.method !== 'POST') return json({ error: 'method not allowed' }, 405);
  if (!adminConfigured()) return json({ error: 'admin off' }, 503);
  if (!isAdmin(req)) return json({ error: 'unauthorized' }, 401);
  try {
    const id = String(context.params.id || '');
    if (!/^[a-f0-9-]{4,40}$/.test(id)) throw new HttpError(404, 'לא נמצא');
    const [quotes, rates] = await Promise.all([loadQuotes(), loadRates()]);
    const q = quotes.find(x => x.id === id);
    if (!q) throw new HttpError(404, 'לא נמצא');

    const b = await readBody(req);
    if (b.price !== undefined && b.price !== null && b.price !== '') {
      const p = toNum(b.price);
      if (!(p >= 0 && p <= 10000000)) throw new HttpError(400, 'מחיר לא תקין');
      q.price = Math.round(p);
    }
    if (typeof b.message === 'string') q.message = clean(b.message, 3000);
    if (STATUSES.includes(b.status)) q.status = b.status;
    else if (q.price !== null && q.status === 'new') q.status = 'quoted';
    q.updated_at = new Date().toISOString();

    await saveQuote(q);
    return json({ ok: true, quote: publicQuote(q, rates) });
  } catch (err) {
    if (err instanceof HttpError) return json({ error: err.message }, err.status);
    console.error(err);
    return json({ error: 'server error' }, 500);
  }
};

export const config = { path: '/admin/api/quotes/:id' };
