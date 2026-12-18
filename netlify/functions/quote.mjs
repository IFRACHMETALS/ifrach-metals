// קבלת בקשת הצעת מחיר מהאתר: /ifrach-quote
import crypto from 'node:crypto';
import { saveQuote, countQuotes } from '../lib/ifrach_store.mjs';
import { sendOwnerEmail } from '../lib/ifrach_mail.mjs';
import { validateQuote, readBody, json, clean, HttpError } from '../lib/quote_logic.mjs';

export default async (req) => {
  if (req.method !== 'POST') return json({ error: 'method not allowed' }, 405);
  try {
    const body = await readBody(req);
    // שדה מלכודת לבוטים: אם מלא, מחזירים הצלחה ולא שומרים כלום
    if (clean(body.website, 200)) return json({ ok: true });

    const data = validateQuote(body);
    const now = new Date().toISOString();
    const q = {
      id: crypto.randomUUID().slice(0, 8),
      created_at: now,
      updated_at: now,
      status: 'new',
      price: null,
      message: '',
      ...data
    };
       // מספר ההצעה לפי הסדר, מתחיל מ-0. אם הספירה נכשלה, ההצעה נשמרת בלי מספר
    try { q.number = await countQuotes(); } catch (err) { console.error('ספירת הצעות נכשלה', err); }
    await saveQuote(q);
    // מייל לבעל העסק. כשל במייל לא מבטל את הבקשה, שכבר נשמרה
    try { await sendOwnerEmail(q); } catch (err) { console.error('מייל לבעל העסק נכשל', err); }
    return json({ ok: true, id: q.id });
  } catch (err) {
    if (err instanceof HttpError) return json({ error: err.message }, err.status);
    console.error(err);
    return json({ error: 'server error' }, 500);
  }
};

export const config = { path: '/ifrach-quote' };
