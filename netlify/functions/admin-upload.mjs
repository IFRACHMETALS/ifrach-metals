// העלאת תמונה לאתר מדף הניהול: POST /admin/api/upload?slot=pergola
// הגוף הוא הקובץ עצמו (JPEG/PNG/WEBP). הדפדפן מקטין את התמונה לפני השליחה.
import { json, isAdmin, adminConfigured } from '../lib/quote_logic.mjs';
import { uploadImage, saveContent, IMAGE_SLOTS } from '../lib/site_content.mjs';

const MIME = ['image/jpeg', 'image/png', 'image/webp'];
const MAX_BYTES = 5 * 1024 * 1024;

export default async (req) => {
  if (req.method !== 'POST') return json({ error: 'method not allowed' }, 405);
  if (!adminConfigured()) return json({ error: 'admin off' }, 503);
  if (!isAdmin(req)) return json({ error: 'unauthorized' }, 401);

  const slot = new URL(req.url).searchParams.get('slot');
  if (!IMAGE_SLOTS.includes(slot)) return json({ error: 'משבצת תמונה לא מוכרת' }, 400);

  const mime = (req.headers.get('content-type') || '').split(';')[0].trim().toLowerCase();
  if (!MIME.includes(mime)) return json({ error: 'סוג קובץ לא נתמך (JPG, PNG או WEBP)' }, 400);

  const bytes = Buffer.from(await req.arrayBuffer());
  if (!bytes.length || bytes.length > MAX_BYTES) return json({ error: 'הקובץ גדול מדי (עד 5MB)' }, 413);

  try {
    const url = await uploadImage(slot, bytes, mime);
    if (slot !== 'proj') await saveContent({ ['img_' + slot]: url });
    return json({ ok: true, url });
  } catch (err) {
    console.error('העלאת תמונה נכשלה', err);
    return json({ error: 'ההעלאה נכשלה. בדקו את הלוגים ב-Netlify ואת הדלי site-images ב-Supabase.' }, 500);
  }
};

export const config = { path: '/admin/api/upload' };
