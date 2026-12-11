import type { VercelRequest, VercelResponse } from '@vercel/node';

// Every form that may post here. Anything else is a 400, so a typo never lands silently in the sheet.
export const SOURCES = ['footer', 'story', 'tin-cans-titans', 'tct-play', 'retailers', 'tct-feedback'] as const;
type Source = (typeof SOURCES)[number];

// Only the game feedback form may omit the email.
const EMAIL_OPTIONAL: readonly Source[] = ['tct-feedback'];

export const MIN_FILL_MS = 2000; // faster than this is a script, not a person
const RATE_MAX = 5; // submissions per IP per window
const RATE_WINDOW_MS = 10 * 60 * 1000;
const EMAIL_RE = /^[^\s@<>()",;:]+@[^\s@<>()",;:]+\.[a-z]{2,}$/i;

// Per-instance memory: a cold start or a second Vercel instance starts at zero, so this only slows
// one noisy client down. It is not a hard global cap; that would need a shared store (KV/Upstash).
const hits = new Map<string, number[]>();
export const resetRateLimit = () => hits.clear();

function rateLimited(ip: string, now: number): boolean {
  const recent = (hits.get(ip) || []).filter((t) => now - t < RATE_WINDOW_MS);
  recent.push(now);
  hits.set(ip, recent);
  if (hits.size > 5000) hits.clear(); // bound memory on a long-lived instance
  return recent.length > RATE_MAX;
}

function allowedOrigin(origin: string | undefined): string | null {
  if (!origin) return null;
  try {
    const { protocol, hostname } = new URL(origin);
    if (hostname === 'localhost' || hostname === '127.0.0.1') return origin; // local dev and preview
    if (protocol !== 'https:') return null;
    if (hostname === 'brvzulu.com' || hostname === 'www.brvzulu.com') return origin;
    if (hostname.endsWith('.vercel.app')) return origin; // preview deploys
  } catch {}
  return null;
}

// Google Sheets runs a cell that starts with = + - @ (or a tab/CR before one) as a formula.
// A leading apostrophe makes Sheets store it as plain text.
export const asSheetText = (s: string) => (/^[=+\-@\t\r]/.test(s) ? `'${s}` : s);

type Parsed = { ok: true; email: string; source: Source; details?: Record<string, string> } | { ok: false; error: string };

export function parseBody(body: unknown): Parsed {
  const b = (body && typeof body === 'object' ? body : {}) as Record<string, unknown>;
  const source = b.source as Source;
  if (!SOURCES.includes(source)) return { ok: false, error: 'Unknown source' };

  const email = typeof b.email === 'string' ? b.email.trim() : '';
  if (email) {
    if (email.length > 254 || !EMAIL_RE.test(email)) return { ok: false, error: 'Invalid email' };
  } else if (!EMAIL_OPTIONAL.includes(source)) {
    return { ok: false, error: 'Invalid email' };
  }

  let details: Record<string, string> | undefined;
  if (b.details !== undefined) {
    if (!b.details || typeof b.details !== 'object' || Array.isArray(b.details)) return { ok: false, error: 'Invalid details' };
    // Strings, numbers and booleans only, short, fixed count.
    const entries = Object.entries(b.details as Record<string, unknown>).slice(0, 12);
    details = Object.fromEntries(
      entries
        .filter(([, v]) => typeof v === 'string' || (typeof v === 'number' && Number.isFinite(v)) || typeof v === 'boolean')
        .map(([k, v]) => [asSheetText(k.slice(0, 40)), asSheetText(String(v).slice(0, 300))]),
    );
  }
  if (!email && !details) return { ok: false, error: 'Empty feedback' };
  return { ok: true, email: email && asSheetText(email), source, details };
}

// Apps Script answers 200 even when the script throws (an HTML error page), so read the body too.
async function sheetAccepted(r: Response): Promise<boolean> {
  if (!r.ok) return false;
  const text = (await r.text().catch(() => '')).slice(0, 2000);
  try {
    const j = JSON.parse(text);
    if (j && typeof j === 'object' && (j.ok === false || j.result === 'error' || j.error)) return false;
  } catch {
    if (/<title>\s*Error/i.test(text) || /Exception:/i.test(text)) return false;
  }
  return true;
}

export default async function handler(req: VercelRequest, res: VercelResponse) {
  const origin = allowedOrigin(req.headers?.origin as string | undefined);
  if (origin) {
    res.setHeader('Access-Control-Allow-Origin', origin);
    res.setHeader('Vary', 'Origin');
    res.setHeader('Access-Control-Allow-Methods', 'POST, OPTIONS');
    res.setHeader('Access-Control-Allow-Headers', 'Content-Type');
  }

  if (req.method === 'OPTIONS') return res.status(origin ? 204 : 403).end();
  if (req.method !== 'POST') return res.status(405).json({ error: 'POST only' });
  // Browsers send Origin on cross-site POSTs; refuse ones from sites that are not ours. Same-origin
  // fetches and non-browser clients may omit it, and the checks below still apply to them.
  if (req.headers?.origin && !origin) return res.status(403).json({ error: 'Origin not allowed' });

  const body = (req.body || {}) as Record<string, unknown>;

  // Bot traps: pretend it worked so the bot moves on, but store nothing.
  const elapsed = Number(body.elapsed);
  if (body.hp || !Number.isFinite(elapsed) || elapsed < MIN_FILL_MS) return res.status(200).json({ ok: true });

  const ip = String(req.headers?.['x-forwarded-for'] || '').split(',')[0].trim() || 'unknown';
  if (rateLimited(ip, Date.now())) return res.status(429).json({ error: 'Too many requests' });

  const parsed = parseBody(body);
  if (!parsed.ok) return res.status(400).json({ error: parsed.error });
  const { email, source, details } = parsed;

  // Never say "thanks" when there is nowhere to put the address.
  // The Apps Script URL is public, so the script only accepts rows that carry this secret.
  const sheetUrl = process.env.SUBSCRIBE_SHEET_URL || '';
  const secret = process.env.SUBSCRIBE_SHEET_SECRET || '';
  if (!sheetUrl || !secret) {
    console.error('[subscribe] SUBSCRIBE_SHEET_URL or SUBSCRIBE_SHEET_SECRET not set', { source });
    return res.status(503).json({ error: 'Not configured' });
  }

  try {
    const payload = JSON.stringify({ secret, email, source, ...(details ? { details } : {}), date: new Date().toISOString() });
    let r = await fetch(sheetUrl, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: payload, redirect: 'follow' });
    // Apps Script redirects 302; if the runtime did not follow it, follow it by hand.
    const location = r.status >= 300 && r.status < 400 ? r.headers.get('location') : null;
    if (location) r = await fetch(location, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: payload });
    if (!(await sheetAccepted(r))) {
      console.error('[subscribe] sheet rejected the row', { source, status: r.status });
      return res.status(502).json({ error: 'Failed to save' });
    }
    return res.status(200).json({ ok: true });
  } catch (err) {
    console.error('[subscribe] sheet unreachable', { source, error: err instanceof Error ? err.message : 'unknown' });
    return res.status(502).json({ error: 'Failed to save' });
  }
}
