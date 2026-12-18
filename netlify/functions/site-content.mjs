// קריאה ציבורית של הטקסטים והתמונות לדף הבית: /site-content
// אם הקריאה נכשלת מחזירים ריק, והאתר מציג את הטקסטים המקוריים.
import { loadContent } from '../lib/site_content.mjs';

export default async (req) => {
  if (req.method !== 'GET') return new Response('method not allowed', { status: 405 });
  let values = {};
  try {
    values = await loadContent();
  } catch (err) {
    console.error('קריאת תוכן האתר נכשלה', err);
  }
  return new Response(JSON.stringify({ values }), {
    status: 200,
    headers: { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'public, max-age=60' }
  });
};

export const config = { path: '/site-content' };
