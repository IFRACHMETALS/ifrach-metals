// quote_logic.mjs: ולידציה, תמחור, ואימות לדף הניהול. משותף לכל הפונקציות ב-Netlify.
// משתני סביבה (מוגדרים ב-Netlify, לא בקבצים):
//   ADMIN_USER, ADMIN_PASSWORD  פרטי הכניסה לדף הניהול
//   ADMIN_SECRET                מפתח חתימה לאסימוני הכניסה. מחרוזת אקראית ארוכה (40 תווים לפחות)

import crypto from 'node:crypto';

export const TYPES = {
  pergola: { label: 'פרגולה / חיפוי / אלומיניום', unit: 'm2' },
  gate: { label: 'שער', unit: 'm2' },
  fence: { label: 'גדר (מטר אורך)', unit: 'm' },
  other: { label: 'אחר', unit: 'm2' }
};
const PREFS = ['וואטסאפ', 'שיחת טלפון', 'אימייל'];
const MAX_BODY = 50_000;
const SESSION_MS = 12 * 60 * 60 * 1000;

export class HttpError extends Error {
  constructor(status, message) { super(message); this.status = status; }
}

export function json(obj, status = 200) {
  return new Response(JSON.stringify(obj), {
    status,
    headers: { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store' }
  });
}

export const clean = (v, max) => String(v ?? '').trim().slice(0, max);
const toNum = v => Number(String(v ?? '').replace(',', '.'));

export function normalizePhone(value) {
  let v = String(value || '').replace(/[\s\-().]/g, '');
  if (v.startsWith('+972')) v = '0' + v.slice(4);
  else if (v.startsWith('972')) v = '0' + v.slice(3);
  return /^0(5\d{8}|7[2-9]\d{7}|[23489]\d{7})$/.test(v) ? v : null;
}

export async function readBody(req) {
  let raw;
  try { raw = await req.text(); } catch { throw new HttpError(400, 'bad body'); }
  if (raw.length > MAX_BODY) throw new HttpError(413, 'too large');
  try { return JSON.parse(raw || '{}'); } catch { throw new HttpError(400, 'bad json'); }
}

export function validateQuote(body) {
  const name = clean(body.name, 60);
  if (name.length < 2) throw new HttpError(400, 'שם לא תקין');
  const phone = normalizePhone(body.phone);
  if (!phone) throw new HttpError(400, 'טלפון לא תקין');

  const rawItems = Array.isArray(body.items) ? body.items.slice(0, 10) : [];
  if (!rawItems.length) throw new HttpError(400, 'לא נבחר פריט');
  const items = rawItems.map(it => {
    const type = String(it?.type || '');
    if (!TYPES[type]) throw new HttpError(400, 'סוג פריט לא מוכר');
    const width = toNum(it.width);
    const height = TYPES[type].unit === 'm' ? 0 : toNum(it.height);
    const qty = Math.round(toNum(it.qty || 1));
    if (!(width >= 0.1 && width <= 300)) throw new HttpError(400, 'רוחב/אורך לא תקין');
    if (TYPES[type].unit === 'm2' && !(height >= 0.1 && height <= 30)) throw new HttpError(400, 'גובה לא תקין');
    if (!(qty >= 1 && qty <= 50)) throw new HttpError(400, 'כמות לא תקינה');
    return { type, width, height, qty, spec: clean(it.spec, 600) };
  });

  const email = clean(body.email, 120);
  if (email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) throw new HttpError(400, 'אימייל לא תקין');
  const pref = PREFS.includes(body.pref) ? body.pref : 'וואטסאפ';

  return {
    customer: { name, phone, email, location: clean(body.location, 80), pref },
    items,
    details: clean(body.details, 1000)
  };
}

// תמחור מוצע לפי התעריפים בדף הניהול. הערכה בלבד, המחיר הסופי נקבע על ידי בעל העסק.
export function suggest(items, rates) {
  if (!items.some(it => rates[it.type] > 0)) return null;
  let total = 0;
  for (const it of items) {
    const rate = Number(rates[it.type]) || 0;
    if (!rate) return null;
    const size = TYPES[it.type].unit === 'm' ? it.width : it.width * it.height;
    total += Math.max(Number(rates.min_charge) || 0, size * rate) * it.qty;
  }
  return Math.round(total);
}

export function publicQuote(q, rates) {
  return { ...q, suggested_total: suggest(q.items, rates) };
}

// ---------- אימות לדף הניהול ----------
const ADMIN_USER = process.env.ADMIN_USER || '';
const ADMIN_PASSWORD = process.env.ADMIN_PASSWORD || '';
const ADMIN_SECRET = process.env.ADMIN_SECRET || '';

export const adminConfigured = () => !!(ADMIN_USER && ADMIN_PASSWORD && ADMIN_SECRET);

const sha = s => crypto.createHash('sha256').update(String(s)).digest();
const safeEq = (a, b) => a.length === b.length && crypto.timingSafeEqual(a, b);

// משווים hash של הערכים, כך שאורך הסיסמה לא נחשף
export function checkCredentials(user, pass) {
  return safeEq(sha(user ?? ''), sha(ADMIN_USER)) && safeEq(sha(pass ?? ''), sha(ADMIN_PASSWORD));
}

// אסימון = תוקף + חתימה HMAC. אין צורך בזיכרון משותף בין הפעלות.
export function makeToken() {
  const payload = String(Date.now() + SESSION_MS);
  const sig = crypto.createHmac('sha256', ADMIN_SECRET).update(payload).digest('hex');
  return Buffer.from(payload).toString('base64url') + '.' + sig;
}

export function isAdmin(req) {
  const h = req.headers.get('authorization') || '';
  const token = h.startsWith('Bearer ') ? h.slice(7) : '';
  const [p, sig] = token.split('.');
  if (!p || !sig) return false;
  const payload = Buffer.from(p, 'base64url').toString();
  const good = crypto.createHmac('sha256', ADMIN_SECRET).update(payload).digest('hex');
  if (!safeEq(Buffer.from(sig), Buffer.from(good))) return false;
  return Number(payload) > Date.now();
}

export function clientIp(req) {
  return req.headers.get('x-nf-client-connection-ip')
    || (req.headers.get('x-forwarded-for') || '').split(',')[0].trim()
    || 'unknown';
}
