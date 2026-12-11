// Google Apps Script for BZ Newsletter Subscribers
//
// Setup:
// 1. Create a Google Sheet called "BZ Subscribers"
// 2. Add headers in row 1: Email | Source | Date | Details
// 3. Go to Extensions > Apps Script
// 4. Paste this code
// 5. Deploy > New deployment > Web app
//    - Execute as: Me
//    - Who has access: Anyone
// 6. Copy the URL and set it as SUBSCRIBE_SHEET_URL env var in Vercel
// 7. Make a long random secret (e.g. `openssl rand -hex 32`). Set it in BOTH places:
//    - Apps Script: Project Settings > Script Properties > SUBSCRIBE_SECRET
//    - Vercel: SUBSCRIBE_SHEET_SECRET (Production and Preview)
//    Then Deploy > Manage deployments > edit > New version, so the URL stays the same.
//    The web app URL is public; without the secret any POST could write rows.

function json(obj) {
  return ContentService.createTextOutput(JSON.stringify(obj)).setMimeType(ContentService.MimeType.JSON);
}

// Length-independent compare so response time does not leak how much of the secret matched.
function safeEqual(a, b) {
  a = String(a || '');
  b = String(b || '');
  var diff = a.length ^ b.length;
  for (var i = 0; i < Math.max(a.length, b.length); i++) {
    diff |= (a.charCodeAt(i % (a.length || 1)) || 0) ^ (b.charCodeAt(i % (b.length || 1)) || 0);
  }
  return diff === 0;
}

// Sheets runs a cell starting with = + - @ (or tab/CR) as a formula; an apostrophe keeps it text.
// api/subscribe.ts does this too; repeated here so a direct POST cannot plant a formula.
function asText(v) {
  v = String(v == null ? '' : v);
  return /^[=+\-@\t\r]/.test(v) ? "'" + v : v;
}

function doPost(e) {
  var sheet = SpreadsheetApp.getActiveSpreadsheet().getActiveSheet();
  var expected = PropertiesService.getScriptProperties().getProperty('SUBSCRIBE_SECRET');
  var data;
  try {
    data = JSON.parse(e.postData.contents);
  } catch (err) {
    return json({ ok: false, error: 'bad request' });
  }
  // Fail closed: no secret configured means nothing is written.
  if (!expected || !safeEqual(data.secret, expected)) {
    return json({ ok: false, error: 'unauthorized' });
  }
  var email = data.email ? asText(data.email) : '';

  // Check for duplicate newsletter sign-ups. Rows with details (e.g. retailer applications) are always kept.
  var emails = sheet.getRange('A:A').getValues().flat();
  if (!data.details && email && emails.includes(email)) {
    return ContentService.createTextOutput(
      JSON.stringify({ ok: true, message: 'already subscribed' })
    ).setMimeType(ContentService.MimeType.JSON);
  }

  sheet.appendRow([
    email,
    asText(data.source || 'unknown'),
    asText(data.date || new Date().toISOString()),
    data.details ? JSON.stringify(data.details) : '',
  ]);

  return ContentService.createTextOutput(
    JSON.stringify({ ok: true })
  ).setMimeType(ContentService.MimeType.JSON);
}

function doGet() {
  return ContentService.createTextOutput(
    JSON.stringify({ status: 'ok' })
  ).setMimeType(ContentService.MimeType.JSON);
}
