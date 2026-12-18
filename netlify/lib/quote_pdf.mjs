// quote_pdf.mjs
// יוצר PDF מעוצב של בקשת הצעת מחיר. הדפדפן (Chromium) רץ בתוך פונקציית Netlify.
// הפונקציה מחזירה Buffer של ה-PDF, או זורקת שגיאה. המייל ממשיך לעבוד גם בלי הקובץ.
import puppeteer from 'puppeteer-core';
import { FONT_REGULAR, FONT_BOLD } from './quote_fonts.mjs';
import { LOGO_PNG } from './quote_assets.mjs';

const esc = v => String(v ?? '')
  .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
  .replace(/"/g, '&quot;').replace(/'/g, '&#39;');

const TYPE_LABEL = { pergola: 'פרגולה', gate: 'שער', fence: 'גדר', stairs: 'מדרגות', railing: 'מעקה', other: 'עבודה מיוחדת', special: 'עבודה מיוחדת' };

function dims(it) {
  if (it.type === 'fence') return it.width + ' מ׳ אורך';
  return it.width + ' × ' + it.height + ' מ׳';
}

function fmtDate(iso) {
  try { return new Date(iso).toLocaleDateString('he-IL', { timeZone: 'Asia/Jerusalem', day: '2-digit', month: '2-digit', year: 'numeric' }); }
  catch (_) { return ''; }
}

export function quotePdfHtml(q) {
  const c = q.customer || {};
  const items = (q.items || []).map((it, i) => `
    <div class="item">
      <div class="idx">${i + 1}</div>
      <div class="info">
        <div class="item-name">${esc(TYPE_LABEL[it.type] || it.type)}</div>
        <div class="dims">${esc(dims(it))}</div>
        ${it.spec ? `<div class="spec">${esc(it.spec)}</div>` : ''}
      </div>
      <div class="qty"><span>כמות</span><b>${esc(it.qty)}</b></div>
    </div>`).join('');

  const field = (label, value) => `<div class="field"><span>${esc(label)}</span><b>${esc(value || '-')}</b></div>`;
  const price = q.price != null && q.price !== ''
    ? `<div class="price"><span>מחיר מוצע</span><b>${esc(q.price)} ₪</b></div>`
    : '';

  return `<!DOCTYPE html>
<html lang="he" dir="rtl"><head><meta charset="utf-8">
<style>
  @font-face { font-family: "IfrachSans"; src: url(data:font/ttf;base64,${FONT_REGULAR}) format("truetype"); font-weight: 400; }
  @font-face { font-family: "IfrachSans"; src: url(data:font/ttf;base64,${FONT_BOLD}) format("truetype"); font-weight: 700; }
  @page { size: A4; margin: 0; }
  :root { --ink:#0F1724; --navy:#152842; --blue:#3B6EA5; --muted:#667085; --soft:#F5F7FA; --line:#E4E8EF; --silver:#98A2B3; }
  * { box-sizing: border-box; }
  html, body { margin:0; padding:0; background:#fff; color:var(--ink); font-family:"IfrachSans", Arial, sans-serif; font-size:10.5pt; }
  .page { width:210mm; height:297mm; position:relative; overflow:hidden; padding: 14mm 16mm 0; }

  .top { display:flex; align-items:center; justify-content:space-between; padding-bottom: 6mm; border-bottom: 1px solid var(--line); }
  .brand { display:flex; align-items:center; gap: 4.5mm; }
  .brand img { height: 22mm; width: auto; }
  .brand-name { font-size: 17pt; font-weight: 700; color: var(--navy); letter-spacing: .2mm; }
  .brand-sub { font-size: 8.5pt; color: var(--muted); margin-top: 1mm; }
  .meta { text-align: left; font-size: 8.5pt; color: var(--muted); line-height: 1.8; direction: ltr; }
  .meta b { color: var(--navy); font-weight: 700; }

  .title { display:flex; align-items:center; justify-content:space-between; margin: 7mm 0 5mm; }
  .title h1 { font-size: 20pt; margin:0; color: var(--ink); font-weight:700; }
  .chip { font-size: 9pt; color: #fff; background: var(--blue); padding: 1.2mm 4mm; border-radius: 20mm; font-weight:700; }

  .panel { background: var(--soft); border-radius: 4mm; padding: 5mm 6mm; margin-bottom: 5mm; }
  .panel h2 { font-size: 10pt; margin: 0 0 3.5mm; color: var(--blue); font-weight:700; letter-spacing: .2mm; }
  .grid { display:grid; grid-template-columns: 1fr 1fr 1fr; gap: 4mm 6mm; }
  .field span { display:block; font-size: 8.5pt; color: var(--muted); margin-bottom: .8mm; }
  .field b { font-weight:700; font-size: 10.5pt; color: var(--ink); }
  .details { margin-top: 4mm; padding-top: 4mm; border-top: 1px solid var(--line); font-size: 10pt; line-height: 1.7; white-space: pre-line; color: #344054; }

  .items-title { font-size: 10pt; margin: 6mm 0 3mm; color: var(--blue); font-weight:700; letter-spacing: .2mm; }
  .item { display:flex; align-items:center; gap: 4mm; border: 1px solid var(--line); border-radius: 4mm; padding: 4mm 5mm; margin-bottom: 3mm; }
  .idx { width: 9mm; height: 9mm; border-radius: 50%; background: var(--navy); color:#fff; display:flex; align-items:center; justify-content:center; font-weight:700; font-size: 10pt; flex-shrink: 0; }
  .info { flex: 1; }
  .item-name { font-size: 12pt; font-weight: 700; color: var(--navy); }
  .dims { font-size: 10pt; color: var(--ink); margin-top: .8mm; }
  .spec { font-size: 9.5pt; color: var(--muted); margin-top: 1.2mm; line-height: 1.6; }
  .qty { text-align: center; background: var(--soft); border-radius: 3mm; padding: 2mm 4mm; min-width: 20mm; }
  .qty span { display:block; font-size: 8pt; color: var(--muted); }
  .qty b { font-size: 13pt; color: var(--navy); }

  .price { margin-top: 4mm; display:flex; justify-content: space-between; align-items:center; background: var(--navy); color:#fff; border-radius: 4mm; padding: 4mm 6mm; }
  .price span { font-size: 10pt; }
  .price b { font-size: 14pt; }

  .note { margin-top: 6mm; font-size: 9.5pt; color: var(--muted); line-height: 1.7; border-right: 1.2mm solid var(--blue); padding: 1mm 4mm; }

  .foot { position:absolute; bottom: 8mm; left: 16mm; right: 16mm; display:flex; justify-content: space-between; font-size: 8.5pt; color: var(--silver); border-top: 1px solid var(--line); padding-top: 3mm; }
</style></head>
<body>
<div class="page">
  <div class="top">
    <div class="brand">
      <img src="${LOGO_PNG}" alt="">
      <div>
        <div class="brand-name">יפרח מתכות</div>
        <div class="brand-sub">פרגולות · שערים · גדרות · מדרגות ומעקות</div>
      </div>
    </div>
    <div class="meta">
      <div><b>${esc(q.id)}</b> · מזהה</div>
      <div>${esc(fmtDate(q.created_at))}</div>
    </div>
  </div>

  <div class="title">
    <h1>בקשה להצעת מחיר</h1>
    <span class="chip">חדשה</span>
  </div>

  <div class="panel">
    <h2>פרטי הלקוח</h2>
    <div class="grid">
      ${field('שם', c.name)}${field('טלפון', c.phone)}${field('אימייל', c.email)}
      ${field('אזור', c.location)}${field('דרך קשר מועדפת', c.pref)}
    </div>
    ${q.details ? `<div class="details">${esc(q.details)}</div>` : ''}
  </div>

  <div class="items-title">הפריטים שהתבקשו</div>
  ${items}
  ${price}

  <div class="note">ההצעה נוצרה מהאתר ולא נשלחה ללקוח עדיין. התמחור והשליחה נעשים מדף הניהול.</div>

  <div class="foot"><span>יפרח מתכות בע״מ</span><span>מסמך פנימי · הופק אוטומטית</span></div>
</div>
</body></html>`;
}

// מפעיל דפדפן ומחזיר PDF. הדפדפן נשמר בין קריאות באותו מופע פונקציה כדי לחסוך זמן הפעלה.
// החבילה של Chromium טוענת את ספריות המערכת רק כשהיא מזהה סביבת AWS Lambda.
// Netlify לא מגדיר את המשתנה הזה, לכן מגדירים אותו לפני הטעינה, והחבילה נטענת מאוחר יותר (import דינמי).
let browserPromise = null;
async function getBrowser() {
  if (!browserPromise) {
    browserPromise = (async () => {
      if (!process.env.AWS_EXECUTION_ENV) process.env.AWS_EXECUTION_ENV = 'AWS_Lambda_nodejs22.x';
      const { default: chromium } = await import('@sparticuz/chromium');
      return puppeteer.launch({
        args: chromium.args,
        executablePath: await chromium.executablePath(),
        headless: true,
        defaultViewport: { width: 794, height: 1123 }
      });
    })().catch(err => { browserPromise = null; throw err; });
  }
  return browserPromise;
}#

export async function buildQuotePdf(q) {
  const browser = await getBrowser();
  const page = await browser.newPage();
  try {
    await page.setContent(quotePdfHtml(q), { waitUntil: 'load' });
    const pdf = await page.pdf({ format: 'A4', printBackground: true, preferCSSPageSize: true });
    return Buffer.from(pdf);
  } finally {
    await page.close();
  }
}
