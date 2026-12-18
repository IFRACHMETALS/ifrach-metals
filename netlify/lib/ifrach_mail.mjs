// ifrach_mail.mjs
// שליחת מייל לבעל העסק על כל בקשת הצעה, דרך Resend (https://resend.com).
// משתני סביבה (בקובץ ifrach_server.env בלבד):
//   RESEND_API_KEY   מפתח ה-API מ-Resend
//   RESEND_FROM      כתובת השולח מדומיין שאומת ב-Resend, למשל: יפרח מתכות <quotes@ifrach.co.il>
//   QUOTE_EMAIL_TO   לאן נשלחות ההצעות (ברירת מחדל: ifrachmetals@gmail.com)
// אם המשתנים לא מוגדרים, המייל לא נשלח והשרת ממשיך לעבוד.

import { buildQuotePdf } from './quote_pdf.mjs';

const KEY = process.env.RESEND_API_KEY || '';
const FROM = process.env.RESEND_FROM || '';
const TO = process.env.QUOTE_EMAIL_TO || 'ifrachmetals@gmail.com';

export const mailConfigured = () => !!(KEY && FROM);

const esc = v => String(v ?? '')
  .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
  .replace(/"/g, '&quot;').replace(/'/g, '&#39;');

const TYPE_LABEL = { pergola: 'פרגולה', gate: 'שער', fence: 'גדר', other: 'עבודה מיוחדת' };

function dims(it) {
  if (it.type === 'fence') return it.width + ' מ׳ אורך';
  return it.width + ' × ' + it.height + ' מ׳';
}

// גוף המייל: אותו סגנון כהה ומסודר כמו הצעת המחיר לדוגמה. עיצוב בטבלאות ובסגנונות inline לתאימות למייל.
export function quoteHtml(q) {
  const c = q.customer || {};
  const rows = (q.items || []).map((it, i) => `
    <tr>
      <td style="padding:10px 8px;border-bottom:1px solid #EEF1F5;color:#152842;font-weight:700;width:28px;vertical-align:top">${i + 1}</td>
      <td style="padding:10px 8px;border-bottom:1px solid #EEF1F5;vertical-align:top">
        <div style="font-weight:700;color:#152842;font-size:15px">${esc(TYPE_LABEL[it.type] || it.type)}</div>
        <div style="color:#1B2230;font-size:14px;margin-top:4px">${esc(dims(it))}</div>
        ${it.spec ? `<div style="color:#475467;font-size:13px;line-height:1.7;margin-top:4px">${esc(it.spec)}</div>` : ''}
      </td>
      <td style="padding:10px 8px;border-bottom:1px solid #EEF1F5;text-align:center;white-space:nowrap;vertical-align:top">${esc(it.qty)}</td>
    </tr>`).join('');

  const field = (label, value) => `
    <td style="padding:6px 0;width:50%;vertical-align:top">
      <div style="font-size:12px;color:#667085">${esc(label)}</div>
      <div style="font-size:15px;font-weight:600;color:#1B2230">${esc(value || '-')}</div>
    </td>`;

  return `<!DOCTYPE html>
<html lang="he" dir="rtl"><head><meta charset="utf-8"><title>בקשת הצעת מחיר</title></head>
<body style="margin:0;padding:0;background:#F2F4F7;font-family:Heebo,Arial,sans-serif;color:#1B2230">
  <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:#F2F4F7;padding:24px 0">
    <tr><td align="center">
      <table role="presentation" width="640" cellpadding="0" cellspacing="0" style="max-width:640px;width:100%;background:#ffffff;border-radius:10px;overflow:hidden">
        <tr><td style="background:#0B0D10;background-image:linear-gradient(135deg,#0B0D10,#152842);padding:22px 26px;color:#F2F4F7">
          <div style="font-size:22px;font-weight:800;letter-spacing:.5px">יפרח מתכות</div>
          <div style="font-size:13px;color:#98A2B3;margin-top:4px">בקשת הצעת מחיר חדשה · מזהה ${esc(q.id)}</div>
        </td></tr>
        <tr><td style="height:4px;background:#3B6EA5"></td></tr>

        <tr><td style="padding:22px 26px 6px">
          <div style="font-size:16px;font-weight:700;color:#152842;margin-bottom:6px">פרטי הלקוח</div>
          <table role="presentation" width="100%" cellpadding="0" cellspacing="0">
            <tr>${field('שם', c.name)}${field('טלפון', c.phone)}</tr>
            <tr>${field('אימייל', c.email)}${field('אזור', c.location)}</tr>
            <tr>${field('דרך קשר מועדפת', c.pref)}${field('מזהה הבקשה', q.id)}</tr>
          </table>
          ${q.details ? `<div style="margin-top:10px;padding:12px 14px;background:#F5F7FA;border-radius:8px;font-size:14px;line-height:1.7;white-space:pre-line">${esc(q.details)}</div>` : ''}
        </td></tr>

        <tr><td style="padding:18px 26px 6px">
          <div style="font-size:16px;font-weight:700;color:#152842;margin-bottom:6px">הפריטים שהתבקשו</div>
          <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="border-collapse:collapse">
            <thead><tr>
              <th style="text-align:right;font-size:12px;color:#667085;font-weight:600;border-bottom:1px solid #D9DEE7;padding:6px 8px">#</th>
              <th style="text-align:right;font-size:12px;color:#667085;font-weight:600;border-bottom:1px solid #D9DEE7;padding:6px 8px">פריט ומפרט</th>
              <th style="text-align:center;font-size:12px;color:#667085;font-weight:600;border-bottom:1px solid #D9DEE7;padding:6px 8px">כמות</th>
            </tr></thead>
            <tbody>${rows}</tbody>
          </table>
        </td></tr>

        <tr><td style="padding:20px 26px 24px">
          <div style="font-size:13px;color:#475467;line-height:1.7;background:#F5F7FA;border-radius:8px;padding:12px 14px">
            ההצעה לא נשלחה ללקוח עדיין. לתמחור ולשליחה, היכנסו לדף הניהול.
          </div>
        </td></tr>
        <tr><td style="background:#0B0D10;color:#98A2B3;font-size:12px;padding:12px 26px">יפרח מתכות בע״מ · הודעה אוטומטית מאתר העסק</td></tr>
      </table>
    </td></tr>
  </table>
</body></html>`;
}

export function quoteText(q) {
  const c = q.customer || {};
  const lines = (q.items || []).map((it, i) =>
    (i + 1) + '. ' + (TYPE_LABEL[it.type] || it.type) + ' · ' + dims(it) + ' · כמות ' + it.qty + (it.spec ? '\n   ' + it.spec : ''));
  return [
    'בקשת הצעת מחיר חדשה · מזהה ' + q.id,
    'שם: ' + (c.name || '-'),
    'טלפון: ' + (c.phone || '-'),
    'אימייל: ' + (c.email || '-'),
    'אזור: ' + (c.location || '-'),
    'דרך קשר מועדפת: ' + (c.pref || '-'),
    '',
    ...lines,
    q.details ? '\nפרטים:\n' + q.details : ''
  ].join('\n');
}
// שם הקובץ: "הצעת מחיר מספר X - שם הלקוח.pdf". שומרים רק אותיות, ספרות, רווחים, נקודה, מקף וקו תחתון
const safeName = s => String(s ?? '').replace(/[^\p{L}\p{N} .\-_]/gu, '').replace(/\s+/g, ' ').trim();
function pdfFileName(q) {
  const num = q.number != null ? 'מספר ' + q.number : q.id;
  const name = safeName(q.customer?.name);
  return 'הצעת מחיר ' + num + (name ? ' - ' + name : '') + '.pdf';
}
// שולח את המייל לבעל העסק. זורק שגיאה אם Resend החזיר תשובה לא תקינה, כדי שייכתב ביומן.
export async function sendOwnerEmail(q) {
  if (!mailConfigured()) {
    console.log('Resend לא מוגדר: המייל להצעה ' + q.id + ' לא נשלח');
    return;
  }
  // PDF מעוצב מצורף. אם היצירה נכשלת, המייל נשלח בלי קובץ, והבקשה כבר שמורה בכל מקרה
  let attachments;
  try {
    const pdf = await buildQuotePdf(q);
        attachments = [{ filename: pdfFileName(q), content: pdf.toString('base64') }];
  } catch (err) {
    console.error('יצירת PDF נכשלה להצעה ' + q.id, err);
  }
  const r = await fetch('https://api.resend.com/emails', {
    method: 'POST',
    headers: { Authorization: 'Bearer ' + KEY, 'Content-Type': 'application/json' },
    body: JSON.stringify({
      from: FROM,
      to: [TO],
      reply_to: q.customer?.email || undefined,
      subject: 'בקשת הצעת מחיר #' + q.id + ' · ' + (q.customer?.name || ''),
      html: quoteHtml(q),
      text: quoteText(q),
      attachments
    })
  });
  if (!r.ok) throw new Error('Resend failed: ' + r.status + ' ' + await r.text());
}
