import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { Client } from '@colyseus/sdk';
import { car, Budget, TRACK } from '../src/race.js';

const PORT = 25670, url = `ws://127.0.0.1:${PORT}`, wait = ms => new Promise(r => setTimeout(r, ms));
let proc;
before(async () => {
  proc = spawn('node', ['src/index.js'], { env: { ...process.env, PORT, METRICS_PORT: 25671 }, stdio: 'inherit' });
  for (let i = 0; i < 50; i++) { try { if ((await fetch(`http://127.0.0.1:${PORT}/healthz`)).ok) return; } catch { } await wait(100); }
  throw new Error('server did not start');
});
after(() => proc.kill('SIGKILL'));

const open = async how => {
  const room = await how(new Client(url)), seen = { P: {}, go: null, waits: [] };
  room.onMessage('all', m => { seen.P = m.players; });
  room.onMessage('u', m => { for (const id in m) { const v = seen.P[id] ??= {}; for (const k in m[id]) m[id][k] === null ? delete v[k] : (v[k] = m[id][k]); } });
  room.onMessage('bye', id => { delete seen.P[id]; });
  room.onMessage('go', g => { seen.go = g; });
  room.onMessage('wait', n => seen.waits.push(n));
  room.onMessage('note', () => { });
  return { room, seen, id: room.sessionId, code: room.roomId };
};
const create = o => open(c => c.create('race', { quick: false, n: 1, c: 0, ...o }));
const join = (code, o) => open(c => c.joinById(code, { n: 2, c: 1, ...o }));
const row = (d, o = {}) => [d, 0, o.v ?? 60, 0, 0, 100, 0, o.done ?? 0];

test('friends join with the code, and only the host starts', async () => {
  const a = await create(); assert.match(a.code, /^\d{4}$/);
  const b = await join(a.code); await wait(200);
  assert.equal(Object.keys(a.seen.P).length, 2); assert.equal(b.seen.P[a.id].j, 1);
  b.room.send('p', { c: 3 }); await wait(150); assert.equal(a.seen.P[b.id].c, 3);
  b.room.send('p', { c: 8 }); await wait(150); assert.equal(a.seen.P[b.id].c, 3);
  b.room.send('start', { gm: 1, lvl: 2 }); await wait(200); assert.equal(a.seen.go, null);
  a.room.send('start', { gm: 1, lvl: 2 }); await wait(200);
  assert.deepEqual(b.seen.go.pl, [[a.id, 0, 1], [b.id, 3, 2]]); assert.equal(b.seen.go.gm, 1);
  await a.room.leave(); await b.room.leave();
});

test('a wrong code fails and a ninth player is refused', async () => {
  await assert.rejects(join('0000'));
  const a = await create(), l = [a]; for (let i = 0; i < 7; i++) l.push(await join(a.code));
  await assert.rejects(join(a.code));
  await Promise.all(l.map(x => x.room.leave()));
});

test('moves are shared; teleports, forged bots and early finishes are dropped', async () => {
  const a = await create(), b = await join(a.code); await wait(100);
  a.room.send('start', { gm: 0, lvl: 1 }); await wait(2800);
  const g = a.seen.go.id, bots = Array.from({ length: 6 }, () => row(5));
  b.room.send('p', { st: 'r', s: [g, row(-10)], b: [g, bots] }); await wait(150);
  assert.equal(a.seen.P[b.id].s[1][0], -10); assert.equal(a.seen.P[b.id].b, undefined, 'only the first starter drives bots');
  a.room.send('p', { st: 'r', s: [g, row(-12)], b: [g, bots] }); await wait(150);
  assert.equal(b.seen.P[a.id].b[1].length, 6);
  b.room.send('p', { st: 'r', s: [g, row(5000)] }); await wait(150); assert.equal(a.seen.P[b.id].s[1][0], -10);
  b.room.send('p', { st: 'r', s: [g, row(3 * TRACK + 1, { done: 9 })] }); await wait(150); assert.equal(a.seen.P[b.id].s[1][7], 0);
  b.room.send('p', { st: 'r', s: ['other', row(50)] }); await wait(150); assert.equal(a.seen.P[b.id].s[1][0], -10);
  // b is car 7: it may fire for itself, not for car 6
  b.room.send('p', { st: 'r', e: [g, [[1, 6, 1, 40, 0, -1], [2, 7, 1, 40, 0, -1]]] }); await wait(150);
  assert.deepEqual(a.seen.P[b.id].e[1].map(e => e[1]), [7]);
  // the first starter leaves: the next one takes over the bots
  await a.room.leave(); await wait(100);
  const c = await join(b.code); b.room.send('p', { st: 'r', b: [g, bots] }); await wait(200);
  assert.equal(c.seen.P[b.id].b[1].length, 6);
  await b.room.leave(); await c.room.leave();
});

test('a dropped connection comes back as the same player', async () => {
  const a = await create(), b = await join(a.code); await wait(100);
  let back = false; b.room.reconnection.minUptime = 0; b.room.onReconnect(() => { back = true; });
  b.room.connection.close(4010); await wait(3500);
  assert.ok(back, 'reconnected'); assert.ok(a.seen.P[b.id], 'still in the room');
  await a.room.leave(); await b.room.leave();
});

test('Quick match puts strangers together, never in a private room, and starts by itself', async () => {
  const priv = await create();
  const q = () => open(c => c.joinOrCreate('race', { quick: true, n: 3, c: 2 }));
  const a = await q(), b = await q();
  assert.equal(a.code, b.code); assert.notEqual(a.code, priv.code);
  for (let i = 0; i < 160 && !a.seen.go; i++) await wait(100);
  assert.equal(a.seen.go.pl.length, 2);
  const c = await q(); assert.notEqual(c.code, a.code, 'a running race is closed to newcomers');
  for (const x of [a, b]) x.room.send('p', { st: 'l' }); await wait(300);
  const d = await q(); assert.ok([a.code, c.code].includes(d.code));
  await Promise.all([priv, a, b, c, d].map(x => x.room.leave()));
});

test('bad input does not hurt the server', async () => {
  const a = await create(), b = await join(a.code); await wait(100);
  for (const m of [null, 5, 'x', [], { s: 1 }, { n: 1e9, c: -4, st: 'zz' }, { __proto__: { a: 1 }, g: { id: 'fake' } }, { e: [1, [[NaN]]] }]) a.room.send('p', m);
  await wait(200); const p = b.seen.P[a.id]; assert.equal(p.n, 1); assert.equal(p.c, 0); assert.equal(p.st, 'l'); assert.equal(p.g, undefined);
  const m = await (await fetch('http://127.0.0.1:25671/metrics')).text(); assert.match(m, /afterglow_players 2/); assert.match(m, /afterglow_rejected_moves_total [1-9]/);
  await a.room.leave(); await b.room.leave();
});

test('rules: car rows and distance budget', () => {
  assert.ok(car(row(10))); assert.equal(car([1, 2]), null); assert.equal(car(row(10, { v: 400 })), null); assert.equal(car([NaN, 0, 0, 0, 0, 0, 0, 0]), null);
  const b = new Budget(0, 0); let d = 0, t = 0;
  for (let i = 0; i < 600; i++) { t += 60; d += 100 * .06; assert.ok(b.move(t, d)); } // a legal nitro run
  assert.equal(b.move(t + 60, d + 500), false);
});
