import { test } from 'node:test';
import assert from 'node:assert/strict';
// SUBSCRIBE_SHEET_URL is unset here, so nothing leaves the machine.
delete process.env.SUBSCRIBE_SHEET_URL;
const { default: handler } = await import('../api/subscribe.ts');
const call = async (method: string, body?: unknown) => {
  let status = 0, json: any;
  const res: any = { setHeader() {}, status(s: number) { status = s; return res; }, json(j: unknown) { json = j; return res; }, end() { return res; } };
  await handler({ method, body } as any, res);
  return { status, json };
};
test('plain newsletter sign-up still answers 200 (unchanged)', async () => assert.equal((await call('POST', { email: 'a@b.co', source: 'footer' })).status, 200));
test('bad email is 400', async () => assert.equal((await call('POST', { email: 'nope' })).status, 400));
test('GET is 405', async () => assert.equal((await call('GET')).status, 405));
test('details without a sheet is 503, never a fake success', async () => assert.equal((await call('POST', { email: 'a@b.co', details: { shop: 'x' } })).status, 503));
test('details that are not an object are 400', async () => assert.equal((await call('POST', { email: 'a@b.co', details: ['x'] })).status, 400));
