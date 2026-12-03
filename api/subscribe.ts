import type { VercelRequest, VercelResponse } from '@vercel/node';

const SHEET_URL = process.env.SUBSCRIBE_SHEET_URL || '';

export default async function handler(req: VercelRequest, res: VercelResponse) {
  res.setHeader('Access-Control-Allow-Origin', '*');
  res.setHeader('Access-Control-Allow-Methods', 'POST, OPTIONS');
  res.setHeader('Access-Control-Allow-Headers', 'Content-Type');

  if (req.method === 'OPTIONS') return res.status(200).end();
  if (req.method !== 'POST') return res.status(405).json({ error: 'POST only' });

  const { email, source, details } = req.body || {};
  if (!email || !email.includes('@')) return res.status(400).json({ error: 'Invalid email' });

  // Optional extra fields (e.g. the /cards/retailers/ application). Strings only, short, fixed count.
  let extra: Record<string, string> | undefined;
  if (details !== undefined) {
    if (!details || typeof details !== 'object' || Array.isArray(details)) return res.status(400).json({ error: 'Invalid details' });
    const entries = Object.entries(details as Record<string, unknown>).slice(0, 12);
    extra = Object.fromEntries(entries.filter(([, v]) => typeof v === 'string').map(([k, v]) => [k.slice(0, 40), (v as string).slice(0, 300)]));
    // An application must really be stored: never say "received" when there is nowhere to put it.
    if (!SHEET_URL) return res.status(503).json({ error: 'Not configured' });
  }

  try {
    if (SHEET_URL) {
      const payload = JSON.stringify({
        email,
        source: source || 'unknown',
        ...(extra ? { details: extra } : {}),
        date: new Date().toISOString(),
      });

      // Apps Script redirects 302 — follow it manually
      const r1 = await fetch(SHEET_URL, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: payload,
        redirect: 'follow',
      });

      // If redirect wasn't followed automatically, follow it as GET
      if (r1.status >= 300 && r1.status < 400) {
        const location = r1.headers.get('location');
        if (location) {
          await fetch(location, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: payload,
          });
        }
      }
    }

    return res.status(200).json({ ok: true });
  } catch (err) {
    return res.status(500).json({ error: 'Failed to save', detail: String(err) });
  }
}
