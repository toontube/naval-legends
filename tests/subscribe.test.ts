import { test, beforeEach } from 'node:test';
import assert from 'node:assert/strict';
// fetch is replaced in every test: nothing ever reaches a real sheet.
const { default: handler, resetRateLimit } = await import('../api/subscribe.ts');

let sheetCalls: unknown[] = [];
let sheetReply: () => Response = () => new Response('{"ok":true}', { status: 200 });
globalThis.fetch = (async (_url: string, init: RequestInit) => { sheetCalls.push(JSON.parse(String(init.body))); return sheetReply(); }) as typeof fetch;
console.error = () => {}; // the handler logs failures by design

let ipSeq = 0;
beforeEach(() => {
  process.env.SUBSCRIBE_SHEET_URL = 'https://sheet.test/exec';
  process.env.SUBSCRIBE_SHEET_SECRET = 'test-secret';
  sheetCalls = [];
  sheetReply = () => new Response('{"ok":true}', { status: 200 });
  resetRateLimit();
});

const call = async (body?: Record<string, unknown>, opts: { method?: string; ip?: string; origin?: string } = {}) => {
  let status = 0, json: any;
  const headers: Record<string, string> = {};
  const res: any = { setHeader(k: string, v: string) { headers[k] = v; }, status(s: number) { status = s; return res; }, json(j: unknown) { json = j; return res; }, end() { return res; } };
  const reqHeaders: Record<string, string> = { 'x-forwarded-for': opts.ip ?? `10.0.0.${++ipSeq}` };
  if (opts.origin) reqHeaders.origin = opts.origin;
  await handler({ method: opts.method ?? 'POST', body, headers: reqHeaders } as any, res);
  return { status, json, headers };
};
const human = { elapsed: 5000 };

test('a real sign-up is stored and answers 200', async () => {
  const r = await call({ email: 'a@b.co', source: 'footer', ...human });
  assert.equal(r.status, 200);
  assert.deepEqual((sheetCalls[0] as any).email, 'a@b.co');
});
test('sheet URL unset is 503, nothing stored', async () => {
  delete process.env.SUBSCRIBE_SHEET_URL;
  assert.equal((await call({ email: 'a@b.co', source: 'footer', ...human })).status, 503);
  assert.equal(sheetCalls.length, 0);
});
test('sheet answers 500 is 502', async () => {
  sheetReply = () => new Response('boom', { status: 500 });
  assert.equal((await call({ email: 'a@b.co', source: 'footer', ...human })).status, 502);
});
test('sheet answers 200 with an error body is 502', async () => {
  sheetReply = () => new Response('{"result":"error","error":"bad"}', { status: 200 });
  assert.equal((await call({ email: 'a@b.co', source: 'footer', ...human })).status, 502);
});
test('sheet unreachable is 502', async () => {
  sheetReply = () => { throw new Error('ECONNREFUSED'); };
  assert.equal((await call({ email: 'a@b.co', source: 'footer', ...human })).status, 502);
});
test('honeypot filled: fake success, nothing stored', async () => {
  const r = await call({ email: 'a@b.co', source: 'footer', hp: 'http://spam', ...human });
  assert.equal(r.status, 200);
  assert.equal(sheetCalls.length, 0);
});
test('submitted under 2s: fake success, nothing stored', async () => {
  const r = await call({ email: 'a@b.co', source: 'footer', elapsed: 800 });
  assert.equal(r.status, 200);
  assert.equal(sheetCalls.length, 0);
});
test('no timing at all is treated as a bot', async () => {
  await call({ email: 'a@b.co', source: 'footer' });
  assert.equal(sheetCalls.length, 0);
});
test('sixth submission from one IP in the window is 429', async () => {
  const codes = [];
  for (let i = 0; i < 6; i++) codes.push((await call({ email: `a${i}@b.co`, source: 'footer', ...human }, { ip: '1.2.3.4' })).status);
  assert.deepEqual(codes, [200, 200, 200, 200, 200, 429]);
});
test('unknown source is 400', async () => assert.equal((await call({ email: 'a@b.co', source: 'article:foo', ...human })).status, 400));
test('missing source is 400', async () => assert.equal((await call({ email: 'a@b.co', ...human })).status, 400));
test('bad email formats are 400', async () => {
  for (const email of ['nope', 'a@b', 'a b@c.co', '<x>@y.co', `${'a'.repeat(250)}@b.co`]) {
    assert.equal((await call({ email, source: 'footer', ...human })).status, 400, email);
  }
});
test('regular source without email is 400', async () => assert.equal((await call({ source: 'tct-play', ...human })).status, 400));
test('feedback without email is stored', async () => {
  const details = { fun: 4, confusing: 'the long band', buy: 'yes', comment: 'more ships', side: 'us', result: 'win', turns: 9, tutorial: true };
  const r = await call({ source: 'tct-feedback', details, ...human });
  assert.equal(r.status, 200);
  assert.deepEqual((sheetCalls[0] as any).details, { fun: '4', confusing: 'the long band', buy: 'yes', comment: 'more ships', side: 'us', result: 'win', turns: '9', tutorial: 'true' });
  assert.equal((sheetCalls[0] as any).email, '');
});
test('feedback with nothing in it is 400', async () => assert.equal((await call({ source: 'tct-feedback', ...human })).status, 400));
test('details are capped at 12 keys and 300 chars', async () => {
  const details = Object.fromEntries(Array.from({ length: 20 }, (_, i) => [`k${i}`, 'x'.repeat(500)]));
  await call({ email: 'a@b.co', source: 'retailers', details, ...human });
  const stored = (sheetCalls[0] as any).details;
  assert.equal(Object.keys(stored).length, 12);
  assert.equal(stored.k0.length, 300);
});
test('details that are not an object are 400', async () => assert.equal((await call({ email: 'a@b.co', source: 'retailers', details: ['x'], ...human })).status, 400));
test('GET is 405', async () => assert.equal((await call(undefined, { method: 'GET' })).status, 405));
test('CORS: our origin and previews are echoed, others refused', async () => {
  assert.equal((await call({ email: 'a@b.co', source: 'footer', ...human }, { origin: 'https://brvzulu.com' })).headers['Access-Control-Allow-Origin'], 'https://brvzulu.com');
  assert.equal((await call({ email: 'a@b.co', source: 'footer', ...human }, { origin: 'https://bz-git-x.vercel.app' })).status, 200);
  const evil = await call({ email: 'a@b.co', source: 'footer', ...human }, { origin: 'https://evil.example' });
  assert.equal(evil.status, 403);
  assert.equal(evil.headers['Access-Control-Allow-Origin'], undefined);
});
test('same-origin request without an Origin header still works', async () => assert.equal((await call({ email: 'a@b.co', source: 'footer', ...human })).status, 200));
test('game wishlist without a timer is treated as a bot: answers 200, stores nothing', async () => {
  assert.equal((await call({ email: 'a@b.co', source: 'tct-play' })).status, 200);
  assert.equal(sheetCalls.length, 0);
});
test('game feedback with no email and a human timer is stored with its details', async () => {
  assert.equal((await call({ source: 'tct-feedback', details: { fun: 4, result: 'win' }, ...human })).status, 200);
  assert.deepEqual((sheetCalls[0] as any).details, { fun: '4', result: 'win' });
});
test('game end-screen that sends a fast timer is still dropped', async () => {
  await call({ email: 'a@b.co', source: 'tct-play', elapsed: 500 });
  assert.equal(sheetCalls.length, 0);
});

test('the shared secret is sent to the sheet', async () => {
  await call({ email: 'a@b.co', source: 'footer', ...human });
  assert.equal((sheetCalls[0] as any).secret, 'test-secret');
});
test('secret unset is 503, nothing stored (fails closed)', async () => {
  delete process.env.SUBSCRIBE_SHEET_SECRET;
  assert.equal((await call({ email: 'a@b.co', source: 'footer', ...human })).status, 503);
  assert.equal(sheetCalls.length, 0);
});
test('formula-looking email is stored as text', async () => {
  await call({ email: '=cmd@b.co', source: 'footer', ...human });
  assert.equal((sheetCalls[0] as any).email, "'=cmd@b.co");
});
test('formula-looking details keys and values are stored as text', async () => {
  await call({ source: 'tct-feedback', details: { '+k': '=HYPERLINK("http://x")', note: '-1+2', ok: 'fine', at: '@SUM(A1)' }, ...human });
  assert.deepEqual((sheetCalls[0] as any).details, { "'+k": "'=HYPERLINK(\"http://x\")", note: "'-1+2", ok: 'fine', at: "'@SUM(A1)" });
});
test('leading tab or carriage return is neutralised too', async () => {
  await call({ source: 'tct-feedback', details: { a: '\t=1', b: '\r=1' }, ...human });
  assert.deepEqual((sheetCalls[0] as any).details, { a: "'\t=1", b: "'\r=1" });
});
