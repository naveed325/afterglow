import path from 'node:path';
import { fileURLToPath } from 'node:url';
import express from 'express';
import { defineServer, defineRoom } from '@colyseus/core';
import { WebSocketTransport } from '@colyseus/ws-transport';
import { RaceRoom } from './race.js';
import * as metrics from './metrics.js';

const web = process.env.WEB_DIR ?? path.join(path.dirname(fileURLToPath(import.meta.url)), '../public');
const port = Number(process.env.PORT ?? 2567);
let ready = true;
process.once('SIGTERM', () => { ready = false; });

const server = defineServer({
  greet: false,
  transport: new WebSocketTransport({ maxPayload: 8 * 1024, pingInterval: 5000, pingMaxRetries: 3 }),
  rooms: { race: defineRoom(RaceRoom).filterBy(['quick']) },
  express: app => {
    app.disable('x-powered-by');
    app.get('/healthz', (_, r) => r.send('ok'));
    app.get('/readyz', (_, r) => r.status(ready ? 200 : 503).send(ready ? 'ok' : 'stopping'));
    app.use(express.static(web, { maxAge: '1h', setHeaders: (r, f) => { if (/\.html$|config\.js$/.test(f)) r.setHeader('Cache-Control', 'no-cache'); } }));
  },
});
await server.listen(port);
// Metrics stay on their own port, so the public address never shows them.
express().get('/metrics', (_, r) => r.type('text/plain').send(metrics.text())).listen(Number(process.env.METRICS_PORT ?? 9100));
console.log(`Afterglow server on :${port}`);
