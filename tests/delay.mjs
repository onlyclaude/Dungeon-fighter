// 내가 누른 순간부터 친구 화면에서 움직일 때까지 걸리는 시간을 잰다
import assert from 'node:assert/strict';
import { SIM } from '../public/sim.js';
import { RoomServer } from '../public/server.js';
import { GameClient, SlowLink } from '../public/client.js';
export function delay(rtt, jitter) {
  const srv = new RoomServer(); srv.war.spawn = () => { }; const mk = i => { const l = new SlowLink(srv, { rtt, jitter }), c = new GameClient(l, 'p' + i, i); l.open(c.hello()); return { l, c }; }, A = mk(0), B = mk(1), out = [], gaps = [], dt = 1000 / 60; let now = 0, s = 0, c = Math.random() * 30, dir = 0, at = 0, x0 = 0, prev = null, uneven = 0, n = 0, sent = 0;
  for (let f = 0; f < 60 * 90; f++) {
    now += dt; s += dt; c += dt; const k = f % 120; if (f > 300) { if (k === 0) { dir = f % 240 ? 9 : 1; at = now; x0 = null; sent = A.c.stat.sent; } if (k === 50) dir = 0; }
    while (s >= SIM.STEP) { s -= SIM.STEP; srv.step(); } while (c >= SIM.STEP) { c -= SIM.STEP; A.c.step(dir, now); B.c.step(0, now); } A.l.pump(now); B.l.pump(now); A.c.view(now, 0, dt / 1000);
    const v = B.c.view(now, 0, dt / 1000).find(p => p.id === A.c.id); if (!v) continue; if (at) { if (x0 === null) x0 = v.x; else if (Math.abs(v.x - x0) > 1) { out.push(now - at); at = 0; } } if (k > 30 && k < 48 && f > 300 && prev !== null) { n++; const d = Math.abs(v.x - prev); if (d < 1 || d > 4.2) uneven++; } prev = v.x;
  }
  out.sort((a, b) => a - b); return { mid: Math.round(out[out.length >> 1]), worst: Math.round(out[out.length * .95 | 0]), uneven: +(uneven / n * 100).toFixed(1) };
}
for (const [r, j, max] of [[30, 6, 200], [60, 12, 230], [150, 20, 330], [250, 30, 440]]) { const d = delay(r, j); console.log(`왕복 ${r}ms 흔들림 ${j}ms: 친구 화면까지 보통 ${d.mid}ms, 늦으면 ${d.worst}ms, 고르지 않은 화면 ${d.uneven}%`); if (!process.env.ONLY) assert.ok(d.mid < max); }
