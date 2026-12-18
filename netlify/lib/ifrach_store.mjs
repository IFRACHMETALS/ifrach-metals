// ifrach_store.mjs (גרסת Netlify)
// כל הנתונים נשמרים ב-Supabase: הצעות, פריטים, תעריפים וניסיונות כניסה.
// Netlify לא שומר קבצים בין הפעלות, לכן אין כאן שמירה לקובץ. מפתח service_role נשאר בשרת בלבד.

const SB_URL = (process.env.SUPABASE_URL || '').replace(/\/$/, '');
const SB_KEY = process.env.SUPABASE_SERVICE_KEY || '';
const enc = encodeURIComponent;

const T_QUOTES = 'הצעות מחיר';
const T_ITEMS = 'פריטים בהצעה';
const T_RATES = 'תעריפים';
const T_ATTEMPTS = 'ניסיונות כניסה';

function sb(route, init = {}) {
  if (!SB_URL || !SB_KEY) throw new Error('חסר במשתני הסביבה: ' + [!SB_URL && 'SUPABASE_URL', !SB_KEY && 'SUPABASE_SERVICE_KEY'].filter(Boolean).join(', ') + ' (ב-Netlify)');
  return fetch(SB_URL + '/rest/v1/' + route, {
    ...init,
    headers: {
      apikey: SB_KEY,
      Authorization: 'Bearer ' + SB_KEY,
      'Content-Type': 'application/json',
      ...(init.headers || {})
    }
  });
}

async function check(r, what) {
  if (!r.ok) throw new Error('Supabase ' + what + ' failed: ' + r.status + ' ' + await r.text());
}

const STATUS_HE = { new: 'חדשה', quoted: 'הוכנה הצעה', sent: 'נשלחה', closed: 'נסגרה' };
const STATUS_EN = Object.fromEntries(Object.entries(STATUS_HE).map(([k, v]) => [v, k]));
const TYPE_HE = { pergola: 'פרגולה', gate: 'שער', fence: 'גדר', other: 'עבודה מיוחדת' };
const TYPE_EN = Object.fromEntries(Object.entries(TYPE_HE).map(([k, v]) => [v, k]));

export function quoteToRow(q) {
  return {
    'מזהה': q.id,
    'תאריך פנייה': q.created_at,
    'עודכן': q.updated_at,
    'סטטוס': STATUS_HE[q.status] || 'חדשה',
    'מחיר סופי': q.price ?? null,
    'הודעה ללקוח': q.message || '',
    'שם לקוח': q.customer?.name || '',
    'טלפון': q.customer?.phone || '',
    'אימייל': q.customer?.email || '',
    'אזור': q.customer?.location || '',
    'דרך קשר מועדפת': q.customer?.pref || '',
    'פרטים נוספים': q.details || ''
  };
}

export function itemsToRows(q) {
  return (q.items || []).map((it, i) => ({
    'מזהה הצעה': q.id,
    'מספר פריט': i + 1,
    'סוג מוצר': TYPE_HE[it.type] || it.type,
    'רוחב או אורך (מטר)': it.width,
    'גובה (מטר)': it.type === 'fence' ? null : it.height,
    'כמות': it.qty,
    'מפרט': it.spec || ''
  }));
}

export function rowToQuote(r, itemRows) {
  return {
    id: r['מזהה'],
    created_at: r['תאריך פנייה'],
    updated_at: r['עודכן'],
    status: STATUS_EN[r['סטטוס']] || 'new',
    price: r['מחיר סופי'] ?? null,
    message: r['הודעה ללקוח'] || '',
    customer: {
      name: r['שם לקוח'],
      phone: r['טלפון'],
      email: r['אימייל'] || '',
      location: r['אזור'] || '',
      pref: r['דרך קשר מועדפת'] || ''
    },
    items: [...itemRows]
      .sort((a, b) => a['מספר פריט'] - b['מספר פריט'])
      .map(i => ({
        type: TYPE_EN[i['סוג מוצר']] || 'other',
        width: Number(i['רוחב או אורך (מטר)']) || 0,
        height: Number(i['גובה (מטר)']) || 0,
        qty: Number(i['כמות']) || 1,
        spec: i['מפרט'] || ''
      })),
    details: r['פרטים נוספים'] || ''
  };
}

// כל ההצעות, מהחדשה לישנה
export async function loadQuotes() {
  const rq = await sb(`${enc(T_QUOTES)}?select=*&order=${enc('תאריך פנייה')}.desc&limit=1000`);
  await check(rq, 'load quotes');
  const quoteRows = await rq.json();
  const ri = await sb(`${enc(T_ITEMS)}?select=*&limit=10000`);
  await check(ri, 'load items');
  const itemRows = await ri.json();
  const byQuote = new Map();
  for (const row of itemRows) {
    const list = byQuote.get(row['מזהה הצעה']) || [];
    list.push(row);
    byQuote.set(row['מזהה הצעה'], list);
  }
  return quoteRows.map(r => rowToQuote(r, byQuote.get(r['מזהה']) || []));
}

// שומר הצעה חדשה או מעדכן הצעה קיימת, ומחליף את הפריטים שלה
export async function saveQuote(q) {
  const rq = await sb(`${enc(T_QUOTES)}?on_conflict=${enc('מזהה')}`, {
    method: 'POST',
    headers: { Prefer: 'resolution=merge-duplicates,return=minimal' },
    body: JSON.stringify(quoteToRow(q))
  });
  await check(rq, 'save quote');
  const rd = await sb(`${enc(T_ITEMS)}?${enc('מזהה הצעה')}=eq.${enc(q.id)}`, {
    method: 'DELETE',
    headers: { Prefer: 'return=minimal' }
  });
  await check(rd, 'delete items');
  const ri = await sb(enc(T_ITEMS), {
    method: 'POST',
    headers: { Prefer: 'return=minimal' },
    body: JSON.stringify(itemsToRows(q))
  });
  await check(ri, 'save items');
}

// תעריפים: שורה אחת בטבלה "תעריפים"
export async function loadRates() {
  const r = await sb(`${enc(T_RATES)}?select=*&limit=1`);
  await check(r, 'load rates');
  const row = (await r.json())[0] || {};
  return {
    pergola: Number(row['פרגולה']) || 0,
    gate: Number(row['שער']) || 0,
    fence: Number(row['גדר']) || 0,
    other: Number(row['אחר']) || 0,
    min_charge: Number(row['מינימום לפריט']) || 0
  };
}

export async function saveRates(rates) {
  const r = await sb(`${enc(T_RATES)}?${enc('מזהה')}=eq.1`, {
    method: 'PATCH',
    headers: { Prefer: 'return=minimal' },
    body: JSON.stringify({
      'פרגולה': rates.pergola,
      'שער': rates.gate,
      'גדר': rates.fence,
      'אחר': rates.other,
      'מינימום לפריט': rates.min_charge
    })
  });
  await check(r, 'save rates');
}

// מעקב אחרי ניסיונות כניסה כושלים לפי כתובת
export async function getAttempt(ip) {
  const r = await sb(`${enc(T_ATTEMPTS)}?select=*&${enc('כתובת')}=eq.${enc(ip)}`);
  await check(r, 'get attempt');
  const row = (await r.json())[0];
  return {
    count: row ? Number(row['כשלים']) || 0 : 0,
    lockedUntil: row && row['נעול עד'] ? new Date(row['נעול עד']).getTime() : 0
  };
}

export async function setAttempt(ip, count, lockedUntil) {
  const r = await sb(`${enc(T_ATTEMPTS)}?on_conflict=${enc('כתובת')}`, {
    method: 'POST',
    headers: { Prefer: 'resolution=merge-duplicates,return=minimal' },
    body: JSON.stringify({
      'כתובת': ip,
      'כשלים': count,
      'נעול עד': lockedUntil ? new Date(lockedUntil).toISOString() : null
    })
  });
  await check(r, 'set attempt');
}

export async function clearAttempt(ip) {
  const r = await sb(`${enc(T_ATTEMPTS)}?${enc('כתובת')}=eq.${enc(ip)}`, {
    method: 'DELETE',
    headers: { Prefer: 'return=minimal' }
  });
  await check(r, 'clear attempt');
}

// מחזיר כמה הצעות כבר נשמרו. משמש למספור ההצעה החדשה (מתחיל מ-0)
export async function countQuotes() {
  const r = await sb(`${enc(T_QUOTES)}?select=${enc('מזהה')}&limit=1`, {
    headers: { Prefer: 'count=exact' }
  });
  await check(r, 'count quotes');
  const range = r.headers.get('content-range') || '';
  const total = Number(range.split('/')[1]);
  return Number.isFinite(total) ? total : 0;
}
