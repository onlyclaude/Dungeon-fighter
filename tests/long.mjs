// 4명이 10분 동안 하는 것을 빠르게 돌린다. 와이파이가 4초마다 멈칫하고, 사람마다 1분에 한 번쯤 완전히 끊긴다
import assert from 'node:assert/strict';
import { SIM } from '../public/sim.js';
import { RoomServer } from '../public/server.js';
import { GameClient, SlowLink, Wanderer } from '../public/client.js';
let now = 0; const srv = new RoomServer(() => now), peace = srv.war.spawn = () => { }, P = [0, 1, 2, 3].map(i => { const l = new SlowLink(srv, { rtt: 70, jitter: 25, stall: 1 }), c = new GameClient(l, 'p' + i, i); l.open(c.hello()); return { l, c, w: new Wanderer(c), up: 0, at: -999, cut: 20000 + i * 13000 }; });
const ids = [], dt = 1000 / 60, seen = P.map(() => new Map()); let s = 0, k = 0, tele = 0, own = 0, cuts = 0, worst = 0, frames = 0, slow = 0;
for (let f = 0; f < 60 * 600; f++) {
  now += dt; s += dt; k += dt; while (s >= SIM.STEP) { s -= SIM.STEP; srv.step(); } const end = f > 60 * 590;
  for (const o of P) { if (!o.up && now > o.cut && !end) { o.l.drop(); cuts++; o.up = now + 500 + Math.random() * 5000; } if (o.up && now > o.up) { o.l.t = now; o.l.open(o.c.hello()); o.up = 0; o.at = now; o.cut = now + 40000 + Math.random() * 40000; } o.l.pump(now); }
  while (k >= SIM.STEP) { k -= SIM.STEP; for (const o of P) o.c.step(end ? 0 : o.w.dir(), now); }
  P.forEach((o, i) => { if (o.up || !o.c.snaps.length) o.first = now;   // 돌아온 사람이 첫 소식을 받기 전에는 친구 위치를 모른다
    if (o.up || now - o.at < 400 || now - o.first < 100) { seen[i].clear(); o.c.view(now, k / SIM.STEP, dt / 1000); return; } for (const p of o.c.view(now, k / SIM.STEP, dt / 1000)) { const q = seen[i].get(p.id); if (q) { const d = Math.hypot(p.x - q[0], (p.y - q[1]) * 1.47); worst = Math.max(worst, p.me ? 0 : d); if (p.me) own = Math.max(own, d); else { frames++; if (d > 12) tele++; if (d > 5.5) slow++; } } seen[i].set(p.id, [p.x, p.y]); } }); if (f === 60) ids.push(...P.map(o => o.c.id));
}
console.log(`10분, 4명, 끊김 ${cuts}번: 순간 이동 ${tele}번, 친구가 한 화면에 움직인 최대 거리 ${worst.toFixed(1)}(걷기 2.5), 내 캐릭터 최대 ${own.toFixed(1)}`);
assert.deepEqual(P.map(o => o.c.id), ids); assert.equal(srv.players.size, 4); assert.equal(tele, 0); for (const o of P) { const q = srv.players.get(o.c.id); assert.ok(q.x === o.c.me.x && q.y === o.c.me.y); for (const v of P[0].c.view(now, 1, .1)) { const z = srv.players.get(v.id); assert.ok(Math.hypot(v.x - z.x, v.y - z.y) < 1); } } console.log('끝까지 같은 캐릭터, 모두 같은 위치');
