// כניסה לדף הניהול: /admin/api/login
// אחרי 5 ניסיונות כושלים מאותה כתובת: נעילה ל-15 דקות.
import { getAttempt, setAttempt, clearAttempt } from '../lib/ifrach_store.mjs';
import { readBody, json, HttpError, adminConfigured, checkCredentials, makeToken, clientIp } from '../lib/quote_logic.mjs';

const MAX_FAILS = 5;
const LOCK_MS = 15 * 60 * 1000;

export default async (req) => {
  if (req.method !== 'POST') return json({ error: 'method not allowed' }, 405);
  try {
    if (!adminConfigured()) return json({ error: 'admin off' }, 503);
    const ip = clientIp(req);
    const attempt = await getAttempt(ip);
    if (attempt.lockedUntil > Date.now()) {
      return json({ error: 'יותר מדי ניסיונות. נסו שוב בעוד כמה דקות.' }, 429);
    }

    const body = await readBody(req);
    if (!checkCredentials(body.user, body.password)) {
      const count = attempt.count + 1;
      if (count >= MAX_FAILS) await setAttempt(ip, 0, Date.now() + LOCK_MS);
      else await setAttempt(ip, count, 0);
      return json({ error: 'שם משתמש או סיסמה לא נכונים' }, 401);
    }

    await clearAttempt(ip);
    return json({ token: makeToken() });
  } catch (err) {
    if (err instanceof HttpError) return json({ error: err.message }, err.status);
    console.error(err);
    return json({ error: 'server error' }, 500);
  }
};

export const config = { path: '/admin/api/login' };
