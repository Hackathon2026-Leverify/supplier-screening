import test from 'node:test';
import assert from 'node:assert/strict';
import { createAuth } from '../shared/auth.js';

const make = (extra = {}) => { let t = 1_000_000; const a = createAuth({ user: 'Admin', password: 'secret-pass', secret: 'k', now: () => t, ...extra }); return { a, tick: ms => { t += ms; } }; };

test('correct username and password pass; anything else fails', () => {
  const { a } = make();
  assert.equal(a.check('Admin', 'secret-pass'), true);
  assert.equal(a.check('Admin', 'wrong'), false);
  assert.equal(a.check('admin', 'secret-pass'), false);
  assert.equal(a.check('', ''), false);
});

test('a session token verifies until it expires', () => {
  const { a, tick } = make({ hours: 1 });
  const token = a.issue();
  assert.equal(a.verify(token), true);
  tick(59 * 60_000); assert.equal(a.verify(token), true);
  tick(2 * 60_000); assert.equal(a.verify(token), false);
});

test('tampered, missing or malformed tokens are refused', () => {
  const { a } = make();
  const token = a.issue();
  const [exp, sig] = token.split('.');
  assert.equal(a.verify(undefined), false);
  assert.equal(a.verify(''), false);
  assert.equal(a.verify('garbage'), false);
  assert.equal(a.verify(`${Number(exp) + 999_999_999}.${sig}`), false);
  assert.equal(a.verify(`${exp}.${'0'.repeat(sig.length)}`), false);
});

test('a token from another server secret is refused', () => {
  const token = make({ secret: 'other' }).a.issue();
  assert.equal(make().a.verify(token), false);
});

test('five tries lock the client for 15 minutes, even when sent at once', async () => {
  const { a, tick } = make();
  const all = await Promise.all(Array.from({ length: 30 }, () => a.attempt('1.2.3.4')));
  assert.equal(all.filter(Boolean).length, 5);
  assert.equal(await a.attempt('1.2.3.4'), false);
  assert.equal(await a.attempt('5.6.7.8'), true, 'other clients are not affected');
  tick(16 * 60_000);
  assert.equal(await a.attempt('1.2.3.4'), true);
});

test('a successful sign-in clears the count', async () => {
  const { a } = make();
  for (let i = 0; i < 5; i++) await a.attempt('x');
  await a.clear('x');
  assert.equal(await a.attempt('x'), true);
});

test('changing the password ends existing sessions', () => {
  assert.equal(make({ password: 'new-pass' }).a.verify(make().a.issue()), false);
});

test('missing credentials stop the app from starting without a login', () => {
  assert.throws(() => createAuth({ user: '', password: 'p' }), /ADMIN_USER and ADMIN_PASSWORD/);
});
