// site_content.mjs: טקסטים ותמונות שניתנים לעריכה מדף הניהול.
// נשמרים בטבלה "תוכן האתר" ב-Supabase, והתמונות ב-Supabase Storage (דלי בשם site-images).
// מפתח service_role נשאר בשרת בלבד.

const SB_URL = (process.env.SUPABASE_URL || '').replace(/\/$/, '');
const SB_KEY = process.env.SUPABASE_SERVICE_KEY || '';
const TABLE = 'תוכן האתר';
const BUCKET = 'site-images';

// שדות טקסט שמותר לערוך, והאורך המקסימלי של כל אחד
export const TEXT_FIELDS = {
  hero_h1: 300,
  hero_sub: 400,
  pergola_h2: 120,
  pergola_body: 400,
  gate_h2: 120,
  gate_body: 500,
  stairs_h2: 120,
  stairs_body: 400,
  contact_phone: 30,
  contact_email: 120
};

// משבצות תמונה. ה-URL נשמר תחת המפתח img_<slot>
// proj = תמונה של פרויקט בגלריה. הכתובת לא נשמרת תחת img_, אלא ברשימת הפרויקטים.
export const IMAGE_SLOTS = ['hero', 'pergola', 'fence', 'stairs', 'proj'];

// תחילית הכתובות הציבוריות של דלי התמונות. משמשת לבדיקה שכתובת תמונה באמת מהדלי הזה.
export function storagePrefix() {
  return SB_URL + '/storage/v1/object/public/' + BUCKET + '/';
}

function need() {
  if (!SB_URL || !SB_KEY) throw new Error('חסר במשתני הסביבה: SUPABASE_URL או SUPABASE_SERVICE_KEY (ב-Netlify)');
}
const auth = () => ({ apikey: SB_KEY, Authorization: 'Bearer ' + SB_KEY });

export async function loadContent() {
  need();
  const sel = encodeURIComponent('מפתח,ערך');
  const r = await fetch(`${SB_URL}/rest/v1/${encodeURIComponent(TABLE)}?select=${sel}`, { headers: auth() });
  if (!r.ok) throw new Error('load content ' + r.status + ' ' + await r.text());
  const out = {};
  for (const row of await r.json()) out[row['מפתח']] = row['ערך'];
  return out;
}

export async function saveContent(values) {
  need();
  const now = new Date().toISOString();
  const rows = Object.entries(values).map(([k, v]) => ({ 'מפתח': k, 'ערך': v, 'עודכן': now }));
  if (!rows.length) return;
  const r = await fetch(`${SB_URL}/rest/v1/${encodeURIComponent(TABLE)}?on_conflict=${encodeURIComponent('מפתח')}`, {
    method: 'POST',
    headers: { ...auth(), 'Content-Type': 'application/json', Prefer: 'resolution=merge-duplicates,return=minimal' },
    body: JSON.stringify(rows)
  });
  if (!r.ok) throw new Error('save content ' + r.status + ' ' + await r.text());
}

// מעלה תמונה ל-Storage ומחזיר כתובת ציבורית. שם הקובץ כולל חותמת זמן, כך שהדפדפן לא שומר גרסה ישנה.
export async function uploadImage(slot, bytes, mime) {
  need();
  const ext = mime === 'image/png' ? 'png' : mime === 'image/webp' ? 'webp' : 'jpg';
  const path = `${slot}-${Date.now()}.${ext}`;
  const r = await fetch(`${SB_URL}/storage/v1/object/${BUCKET}/${path}`, {
    method: 'POST',
    headers: { ...auth(), 'Content-Type': mime, 'x-upsert': 'true' },
    body: bytes
  });
  if (!r.ok) throw new Error('upload ' + r.status + ' ' + await r.text());
  return `${SB_URL}/storage/v1/object/public/${BUCKET}/${path}`;
}
