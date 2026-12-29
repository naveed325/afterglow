import { Room, matchMaker, ServerError } from '@colyseus/core';
import * as metrics from './metrics.js';

export const TRACK = 2524.665774796087; // lap length in metres, the same as in the game
const CARS = 4; // how many cars the game offers
const LAPS = 3, MAX = 8, TOP = 112, SLACK = 70; // fastest possible car in m/s; metres of slack for network hiccups
const QUICK_WAIT = 12, QUICK_ALONE = 6;
const num = (v, lo, hi) => (typeof v === 'number' && v >= lo && v <= hi ? v : null);
const int = (v, lo, hi, d) => (Number.isInteger(v) && v >= lo && v <= hi ? v : d);

/** A car row: [distance, x, speed, heading, body angle, health, flags, finish time]. Null when any value is impossible. */
export const car = q => {
  if (!Array.isArray(q) || q.length !== 8) return null;
  const R = [[-100, 1e5], [-9, 9], [0, 130], [-1, 1], [-1, 1], [-400, 100], [0, 63], [0, 3600]];
  return q.every((v, i) => num(v, ...R[i]) !== null) ? q : null;
};

/** Distance a car may cover: refills with time, so a teleporting car runs out at once. */
export class Budget {
  constructor(now, d) { this.t = now; this.d = d; this.left = SLACK; }
  move(now, d) {
    this.left = Math.min(SLACK, this.left + ((now - this.t) / 1000) * TOP);
    this.t = now;
    const step = d - this.d;
    if (step > this.left) return false;
    if (step > 0) this.left -= step;
    this.d = d;
    return true;
  }
}

export class RaceRoom extends Room {
  maxClients = MAX;
  patchRate = null; // this room sends its own small updates
  maxMessagesPerSecond = 60;
  seatReservationTimeout = 15;

  async onCreate(o = {}) {
    this.quick = !!o.quick;
    this.players = new Map();
    this.dirty = new Map();
    this.order = 0;
    this.race = null;
    this.left = 0;
    this.roomId = await freeCode();
    if (!this.quick) await this.setPrivate(true); // friends join by code; Quick match never lands here
    metrics.rooms.add(1);
    this.onMessage('p', (c, m) => this.patch(c, m));
    this.onMessage('start', (c, m) => { if (!this.quick && c.sessionId === this.hostId()) this.start(m); });
    this.clock.setInterval(() => this.flush(), 50);
    this.clock.setInterval(() => this.second(), 1000);
  }

  onJoin(c, o = {}) {
    const p = { j: ++this.order, st: 'l', n: int(o.n, 0, 255, 0), c: int(o.c, 0, CARS - 1, 0) };
    this.players.set(c.sessionId, p);
    this.mark(c.sessionId, p);
    metrics.players.add(1);
    if (this.quick && !this.race) { this.left = this.lobby().length > 1 ? QUICK_WAIT : QUICK_ALONE; this.broadcast('wait', this.left, { except: c }); }
    c.send('all', this.snapshot());
  }

  onDrop(c) { this.allowReconnection(c, 20); }           // a lift, a tunnel, a switch from Wi-Fi to mobile data
  onReconnect(c) { c.send('all', this.snapshot()); }

  onLeave(c) {
    if (!this.players.delete(c.sessionId)) return;
    this.dirty.delete(c.sessionId);
    metrics.players.add(-1);
    this.broadcast('bye', c.sessionId);
    this.checkEnd();
  }

  onDispose() { metrics.rooms.add(-1); }
  onBeforeShutdown() { // let a running race finish before the pod stops
    this.closing = true;
    this.lock();
    this.broadcast('note', 'The server restarts after this race.');
    if (!this.race) this.disconnect();
    else this.clock.setTimeout(() => this.disconnect(), 200_000);
  }

  snapshot() { return { players: Object.fromEntries(this.players), wait: this.left }; }
  mark(id, patch) { this.dirty.set(id, { ...this.dirty.get(id), ...patch }); }
  lobby() { return [...this.players].filter(([, p]) => p.st === 'l').sort((a, b) => a[1].j - b[1].j); }
  hostId() { return [...this.players].sort((a, b) => a[1].j - b[1].j)[0]?.[0]; }
  /** Drives the bots: the first starter who is still here. The game picks the same one. */
  botHost() { return this.race?.pl.find(q => this.players.get(q[0])?.st === 'r')?.[0]; }

  patch(c, m) {
    const p = this.players.get(c.sessionId);
    if (!p || !m || typeof m !== 'object') return;
    const out = {}, now = Date.now(), r = this.race;
    if (Number.isInteger(m.n)) out.n = int(m.n, 0, 255, p.n);
    if (Number.isInteger(m.c)) out.c = int(m.c, 0, CARS - 1, p.c);
    if (m.st === 'l') { Object.assign(out, { st: 'l', s: null, b: null, e: null }); }
    const mine = r && r.pl.findIndex(q => q[0] === c.sessionId);
    if (r && mine >= 0) {
      if (m.st === 'r') out.st = 'r';
      const row = Array.isArray(m.s) && m.s[0] === r.id ? car(m.s[1]) : null;
      if (row && this.legal(c.sessionId, row, now)) out.s = [r.id, row];
      const bots = MAX - r.pl.length, driver = this.botHost() === c.sessionId;
      if (driver && Array.isArray(m.b) && m.b[0] === r.id && Array.isArray(m.b[1]) && m.b[1].length === bots && m.b[1].every(car)) out.b = [r.id, m.b[1]];
      if (Array.isArray(m.e) && m.e[0] === r.id && Array.isArray(m.e[1])) {
        const ok = m.e[1].slice(-10).filter(e => Array.isArray(e) && e.length === 6 && e.every(Number.isFinite) && (e[1] === bots + mine || (driver && e[1] < bots)));
        const last = r.shots.get(c.sessionId) ?? { id: 0, tokens: 6, t: now };
        last.tokens = Math.min(6 + bots * 2, last.tokens + ((now - last.t) / 1000) * (1 + (driver ? bots * .7 : 0))); last.t = now;
        for (const e of ok) if (e[0] > last.id) { if (last.tokens < 1) { last.bad = Math.max(last.bad ?? 0, e[0]); } else last.tokens--; last.id = e[0]; }
        r.shots.set(c.sessionId, last);
        if (!last.bad || ok.at(-1)?.[0] > last.bad) out.e = [r.id, ok.filter(e => !(e[0] <= (last.bad ?? 0)))];
      }
    }
    if (m.st === 'l') out.g = null;
    for (const k in out) out[k] === null ? delete p[k] : (p[k] = out[k]);
    if (Object.keys(out).length) this.mark(c.sessionId, out);
    if (m.st === 'l') this.checkEnd();
  }

  legal(id, row, now) {
    const r = this.race;
    const b = r.budget.get(id);
    if (now < r.go) { // still on the grid
      if (row[0] > -5) return false;
      b.d = row[0]; b.t = now;
      return true;
    }
    if (!b.move(now, row[0])) {
      metrics.rejected.add(1);
      if (++b.bad > 60) this.clients.find(c => c.sessionId === id)?.leave(4001, 'speed');
      return false;
    }
    // no finishing before the distance is driven
    if (r.gm === 0 && row[7] > 0) {
      const took = (now - r.go) / 1000;
      if (row[0] < LAPS * TRACK - 5 || row[7] < (LAPS * TRACK) / TOP) return false;
      if (b.done === undefined) { if (row[7] < took * .8 - 5) return false; b.done = row[7]; }
      if (row[7] !== b.done) return false;
    }
    return true;
  }

  start(m = {}) {
    if (this.race || this.closing) return;
    const list = this.lobby().slice(0, MAX);
    if (!list.length) return;
    const now = Date.now(), pl = list.map(([id, p]) => [id, p.c, p.n]);
    this.race = { id: Math.random().toString(36).slice(2, 10), gm: int(m.gm, 0, 1, 0), lvl: int(m.lvl, 0, 2, 1), pl, go: now + 2500, budget: new Map(pl.map(q => [q[0], Object.assign(new Budget(now, -80), { bad: 0 })])), shots: new Map(), t: now };
    for (const [id] of list) { this.players.get(id).st = 'r'; this.mark(id, { st: 'r' }); }
    if (this.quick) this.lock(); // later arrivals get a fresh room rather than a long wait
    metrics.races.add(1);
    const { id, gm, lvl } = this.race;
    this.flush();
    this.broadcast('go', { id, gm, lvl, pl });
  }

  /** The race is over for the room once everyone who started is back in the lobby or gone. */
  checkEnd() {
    if (!this.race || this.race.pl.some(q => this.players.get(q[0])?.st === 'r')) return;
    this.race = null;
    if (this.closing) return void this.disconnect();
    if (this.quick) { this.unlock(); this.left = QUICK_WAIT; }
  }

  second() {
    if (this.race && Date.now() - this.race.t > 15 * 60_000) { for (const p of this.players.values()) p.st = 'l'; this.checkEnd(); }
    if (!this.quick || this.race || this.left <= 0) return;
    this.left = this.players.size >= MAX ? Math.min(this.left - 1, 3) : this.left - 1;
    if (this.left > 0) this.broadcast('wait', this.left);
    else this.start({ gm: 0, lvl: 1 });
  }

  flush() {
    if (!this.dirty.size) return;
    this.broadcast('u', Object.fromEntries(this.dirty));
    this.dirty.clear();
  }
}

async function freeCode() {
  for (let n = 0; n < 40; n++) {
    const size = n < 20 ? 4 : 6, code = String(Math.floor(10 ** (size - 1) + Math.random() * 9 * 10 ** (size - 1)));
    if (!(await matchMaker.query({ roomId: code })).length) return code;
  }
  throw new ServerError(503, 'No free room code');
}
