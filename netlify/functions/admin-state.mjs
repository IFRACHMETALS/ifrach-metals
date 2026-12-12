// נתוני דף הניהול: הצעות, תעריפים וסוגי מוצרים: /admin/api/state
import { loadQuotes, loadRates } from '../lib/ifrach_store.mjs';
import { json, TYPES, publicQuote, isAdmin, adminConfigured } from '../lib/quote_logic.mjs';

export default async (req) => {
  if (req.method !== 'GET') return json({ error: 'method not allowed' }, 405);
  if (!adminConfigured()) return json({ error: 'admin off' }, 503);
  if (!isAdmin(req)) return json({ error: 'unauthorized' }, 401);
  try {
    const [quotes, rates] = await Promise.all([loadQuotes(), loadRates()]);
    return json({ quotes: quotes.map(q => publicQuote(q, rates)), rates, types: TYPES });
  } catch (err) {
    console.error(err);
    return json({ error: 'server error' }, 500);
  }
};

export const config = { path: '/admin/api/state' };
