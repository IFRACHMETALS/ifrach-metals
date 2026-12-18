// quote_pdf.mjs
// יוצר PDF מעוצב של בקשת הצעת מחיר בלי דפדפן: pdfkit מצייר, והעברית מסודרת ידנית מילה-מילה.
// הפונקציה מחזירה Buffer של ה-PDF, או זורקת שגיאה. המייל ממשיך לעבוד גם בלי הקובץ.
import PDFDocument from 'pdfkit';
import { FONT_REGULAR, FONT_BOLD } from './quote_fonts.mjs';
import { LOGO_PNG } from './quote_assets.mjs';

const W = 595.28, H = 841.89, M = 44; // A4 בנקודות
const C = { ink: '#0F1724', navy: '#152842', blue: '#3B6EA5', muted: '#667085', soft: '#F5F7FA', line: '#E4E8EF', silver: '#98A2B3', body: '#344054', white: '#FFFFFF' };
const TYPE_LABEL = { pergola: 'פרגולה', gate: 'שער', fence: 'גדר', stairs: 'מדרגות', railing: 'מעקה', other: 'עבודה מיוחדת', special: 'עבודה מיוחדת' };

// מילה עברית מצוירת הפוך כדי שתיראה נכון בציור משמאל לימין. מילים לועזיות ומספרים נשארים כמו שהם.
const hasHeb = w => /[\u0590-\u05FF]/.test(w);
const glyphs = w => (hasHeb(w) ? [...w].reverse().join('') : w);
const wordsOf = line => String(line ?? '').split(' ').filter(x => x !== '');

// רוחב שורה שלמה, כולל רווחים בין המילים
function rtlWidth(doc, line) {
  const words = wordsOf(line);
  const sp = doc.widthOfString(' ');
  return words.reduce((a, w) => a + doc.widthOfString(glyphs(w)), 0) + sp * Math.max(0, words.length - 1);
}

// מצייר שורה מימין לשמאל: המילה הראשונה בלוגיקה נכתבת הכי ימינה
function drawRtl(doc, line, right, y) {
  const sp = doc.widthOfString(' ');
  let x = right;
  for (const w of wordsOf(line)) {
    const g = glyphs(w);
    x -= doc.widthOfString(g);
    doc.text(g, x, y, { lineBreak: false });
    x -= sp;
  }
}

// שורה שמתחילה מהקצה השמאלי שנתון
function rtlLeft(doc, line, left, y) {
  drawRtl(doc, line, left + rtlWidth(doc, line), y);
}

function dims(it) {
  if (it.type === 'fence') return it.width + ' מ׳ אורך';
  return it.width + ' × ' + it.height + ' מ׳';
}

function fmtDate(iso) {
  try { return new Date(iso).toLocaleDateString('he-IL', { timeZone: 'Asia/Jerusalem', day: '2-digit', month: '2-digit', year: 'numeric' }); }
  catch (_) { return ''; }
}

function setFont(doc, bold, size, color) {
  doc.font(bold ? 'bold' : 'reg').fontSize(size).fillColor(color);
}

// שוברת טקסט לשורות לפי רוחב, בלי לשבור מילים. שורות חדשות מהטקסט נשמרות.
function wrap(doc, text, maxW) {
  const out = [];
  for (const para of String(text ?? '').split('\n')) {
    const words = para.split(/\s+/).filter(Boolean);
    if (!words.length) { out.push(''); continue; }
    let cur = words[0];
    for (const w of words.slice(1)) {
      const t = cur + ' ' + w;
      if (rtlWidth(doc, t) > maxW) { out.push(cur); cur = w; } else cur = t;
    }
    out.push(cur);
  }
  return out;
}

// טקסט מיושר לימין. right = הקצה הימני. מחזיר את הגובה הבא.
function rtl(doc, text, right, y, { size = 10, bold = false, color = C.ink, maxW = null, lh = 1.45 } = {}) {
  setFont(doc, bold, size, color);
  const lines = maxW ? wrap(doc, text, maxW) : [String(text ?? '')];
  let yy = y;
  for (const line of lines) {
    drawRtl(doc, line, right, yy);
    yy += size * lh;
  }
  return yy;
}

// טקסט לועזי או מספרים, מיושר לשמאל
function ltr(doc, text, left, y, { size = 9, bold = false, color = C.muted } = {}) {
  setFont(doc, bold, size, color);
  doc.text(String(text ?? ''), left, y, { lineBreak: false });
}

function draw(doc, q) {
  const c = q.customer || {};
  const R = W - M; // הקצה הימני של התוכן
  const PAD = 16;

  // כותרת: לוגו מימין ושם העסק לידו
  const logoH = 62, logoW = logoH * 200 / 269;
  doc.image(Buffer.from(LOGO_PNG.split(',')[1], 'base64'), R - logoW, 34, { height: logoH });
  rtl(doc, 'יפרח מתכות', R - logoW - 12, 42, { size: 18, bold: true, color: C.navy });
  rtl(doc, 'פרגולות · שערים · גדרות · מדרגות ומעקות', R - logoW - 12, 68, { size: 8.5, color: C.muted });

  // מזהה ותאריך משמאל
  ltr(doc, '#' + q.id, M, 42, { size: 9, bold: true, color: C.navy });
  ltr(doc, fmtDate(q.created_at), M, 56, { size: 8.5 });

  doc.moveTo(M, 116).lineTo(R, 116).lineWidth(0.8).strokeColor(C.line).stroke();

  // כותרת הדף עם תג "חדשה" משמאל
  rtl(doc, 'בקשה להצעת מחיר', R, 134, { size: 20, bold: true, color: C.ink });
  doc.roundedRect(M, 140, 58, 18, 9).fill(C.blue);
  setFont(doc, true, 9, C.white);
  doc.text(glyphs('חדשה'), M, 144.5, { width: 58, align: 'center', lineBreak: false });

  // פרטי הלקוח
  const fields = [['שם', c.name], ['טלפון', c.phone], ['אימייל', c.email], ['אזור', c.location], ['דרך קשר מועדפת', c.pref]];
  const innerW = (R - M) - PAD * 2;
  const colW = innerW / 3;
  const rowH = 34;
  const rows = Math.ceil(fields.length / 3);
  const detailsText = q.details ? String(q.details) : '';
  setFont(doc, false, 10, C.body);
  const detailLines = detailsText ? wrap(doc, detailsText, innerW) : [];
  const panelY = 172;
  const panelH = 14 + 20 + rows * rowH + (detailLines.length ? 14 + detailLines.length * 15 : 0) + 8;
  doc.roundedRect(M, panelY, R - M, panelH, 12).fill(C.soft);

  let y = panelY + 14;
  rtl(doc, 'פרטי הלקוח', R - PAD, y, { size: 10, bold: true, color: C.blue });
  y += 20;
  fields.forEach(([label, value], i) => {
    const right = R - PAD - (i % 3) * colW;
    const fy = y + Math.floor(i / 3) * rowH;
    rtl(doc, label, right, fy, { size: 8.5, color: C.muted });
    rtl(doc, value || '-', right, fy + 12, { size: 10.5, bold: true, color: C.ink, maxW: colW - 8, lh: 1.3 });
  });
  y += rows * rowH;
  if (detailLines.length) {
    doc.moveTo(M + PAD, y + 2).lineTo(R - PAD, y + 2).lineWidth(0.6).strokeColor(C.line).stroke();
    rtl(doc, detailsText, R - PAD, y + 10, { size: 10, color: C.body, maxW: innerW, lh: 1.5 });
  }

  // הפריטים
  let iy = panelY + panelH + 20;
  rtl(doc, 'הפריטים שהתבקשו', R, iy, { size: 10, bold: true, color: C.blue });
  iy += 18;

  const qtyW = 60, qx = M + PAD;
  const textRight = R - PAD - 25 - 14;            // מתחת לעיגול המספר
  const textMaxW = textRight - (qx + qtyW + 14);  // עד התיבה של הכמות
  (q.items || []).forEach((it, i) => {
    setFont(doc, false, 9.5, C.muted);
    const specLines = it.spec ? wrap(doc, it.spec, textMaxW) : [];
    const boxH = 12 + 17 + 14 + (specLines.length ? 4 + specLines.length * 14 : 0) + 12;
    doc.roundedRect(M, iy, R - M, boxH, 10).lineWidth(0.8).strokeColor(C.line).stroke();

    // מספר הפריט בעיגול מימין
    const cx = R - PAD - 12.5, cy = iy + boxH / 2;
    doc.circle(cx, cy, 12.5).fill(C.navy);
    setFont(doc, true, 10, C.white);
    doc.text(String(i + 1), cx - 12.5, cy - 5.5, { width: 25, align: 'center', lineBreak: false });

    // כמות משמאל
    doc.roundedRect(qx, cy - 19, qtyW, 38, 6).fill(C.soft);
    setFont(doc, false, 8, C.muted);
    doc.text(glyphs('כמות'), qx, cy - 14, { width: qtyW, align: 'center', lineBreak: false });
    setFont(doc, true, 13, C.navy);
    doc.text(String(it.qty), qx, cy - 3, { width: qtyW, align: 'center', lineBreak: false });

    // שם הפריט, מידות ומפרט
    let ty = iy + 12;
    ty = rtl(doc, TYPE_LABEL[it.type] || it.type, textRight, ty, { size: 12, bold: true, color: C.navy, lh: 1.3 });
    ty = rtl(doc, dims(it), textRight, ty + 2, { size: 10, color: C.ink, lh: 1.3 });
    if (specLines.length) rtl(doc, it.spec, textRight, ty + 4, { size: 9.5, color: C.muted, maxW: textMaxW, lh: 1.45 });

    iy += boxH + 10;
  });

  // מחיר, אם הוזן
  if (q.price != null && q.price !== '') {
    doc.roundedRect(M, iy + 6, R - M, 44, 10).fill(C.navy);
    rtl(doc, 'מחיר מוצע', R - PAD, iy + 19, { size: 10, color: C.white });
    setFont(doc, true, 14, C.white);
    doc.text(String(q.price) + ' ₪', M + PAD, iy + 18, { lineBreak: false });
    iy += 60;
  }

  // הערה
  rtl(doc, 'ההצעה נוצרה מהאתר ולא נשלחה ללקוח עדיין. התמחור והשליחה נעשים מדף הניהול.', R, iy + 8, { size: 9.5, color: C.muted, maxW: R - M - 4, lh: 1.6 });

  // כותרת תחתונה
  doc.moveTo(M, H - 44).lineTo(R, H - 44).lineWidth(0.8).strokeColor(C.line).stroke();
  rtl(doc, 'יפרח מתכות בע״מ', R, H - 34, { size: 8.5, color: C.silver });
  setFont(doc, false, 8.5, C.silver);
  rtlLeft(doc, 'מסמך פנימי · הופק אוטומטית', M, H - 34);
}

// מחזיר PDF כ-Buffer. מופעל מתוך שליחת המייל.
export function buildQuotePdf(q) {
  return new Promise((resolve, reject) => {
    try {
      const doc = new PDFDocument({ size: 'A4', margin: 0, info: { Title: 'בקשת הצעת מחיר ' + q.id, Author: 'יפרח מתכות' } });
      doc.registerFont('reg', Buffer.from(FONT_REGULAR, 'base64'));
      doc.registerFont('bold', Buffer.from(FONT_BOLD, 'base64'));
      const chunks = [];
      doc.on('data', chunk => chunks.push(chunk));
      doc.on('end', () => resolve(Buffer.concat(chunks)));
      doc.on('error', reject);
      draw(doc, q);
      doc.end();
    } catch (err) {
      reject(err);
    }
  });
}
