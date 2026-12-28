// 자동 시험: 가짜 시계로 60초를 돌려 보정 거리, 다른 사람 움직임의 고르기, 보내는 양을 잰다
import assert from 'node:assert/strict';
import { SIM } from '../public/sim.js';
import { RoomServer } from '../public/server.js';
import { GameClient, SlowLink, Wanderer } from '../public/client.js';
const peace = s => { s.war.spawn = () => { }; return s; };
function trial(name, cfg, fps = 60) {
  const srv = peace(new RoomServer()), cs = [0, 1, 2, 3].map(i => { const l = new SlowLink(srv, cfg), c = new GameClient(l, 'p' + i, i); l.open(c.hello()); return { l, c, w: new Wanderer(c) }; });
  let now = 0, sAcc = 0, cAcc = 0, last = {}, jerk = 0, n = 0, back = 0, ownMax = 0, lo; const dt = 1000 / fps, spd = [];
  for (let f = 0; f < 60 * fps; f++) { now += dt; sAcc += dt; cAcc += dt; while (sAcc >= SIM.STEP) { sAcc -= SIM.STEP; srv.step(); } while (cAcc >= SIM.STEP) { cAcc -= SIM.STEP; for (const o of cs) o.c.step(f > 55 * fps ? 0 : o.w.dir(), now); } for (const o of cs) o.l.pump(now);
    const v = cs[0].c.view(now, cAcc / SIM.STEP, dt / 1000); for (const p of v) { const q = last[p.id]; if (q && f > 120) { const d = Math.hypot(p.x - q.x, (p.y - q.y) * 150 / 102); if (p.me) ownMax = Math.max(ownMax, d); else if (p.m) { spd.push(d); if (d > 150 * dt / 1000 * 2.2) back++; } } last[p.id] = p; } }
  const exp = 150 * dt / 1000, bad = spd.filter(d => d < exp * .4 || d > exp * 1.6).length / spd.length * 100; const c = cs[0].c, S = srv.players.get(c.id);
  console.log(name.padEnd(14), '보정', c.stat.fix, '최대', c.stat.maxFix.toFixed(2), '| 내 최대 한 화면 이동', ownMax.toFixed(1), '(정상', exp.toFixed(1) + ')', '| 동료 고르지 않은 화면', bad.toFixed(1) + '%', '튐', back, '| 보냄/초', (c.stat.sent / 60).toFixed(1), '| 끝 위치 같음', S.x === c.me.x && S.y === c.me.y, '| 늦춤', (now - c.off - c.play).toFixed(0) + 'ms');
  assert.equal(c.stat.fix, 0); assert.ok(S.x === c.me.x && S.y === c.me.y); assert.equal(back, 0);
}
trial('지연 없음', { rtt: 0, jitter: 0 }); trial('왕복 0.15초', { rtt: 150, jitter: 12 }); trial('왕복 0.3초', { rtt: 300, jitter: 25 }); trial('불안정', { rtt: 120, jitter: 60, stall: 1 }); trial('0.15초 30fps', { rtt: 150, jitter: 12 }, 30);
// 속도 조작: 정상보다 세 배 많은 이동을 보낸다
{ const srv = peace(new RoomServer()); const id = srv.join(() => {}); const p = srv.players.get(id); let s = 1; const x0 = p.x; for (let i = 0; i < 90; i++) { srv.receive(id, JSON.stringify({ t: 'in', s, d: [1, 1, 1] })); s += 3; srv.step(); } console.log('속도 조작 3초: 이동', p.x - x0, '정상이면', 450); srv.receive(id, '{깨진'); srv.receive(id, JSON.stringify({ t: 'in', s, d: [99, -4, 'x', null] })); srv.step(); console.log('이상한 메시지 뒤 위치 정상', Number.isFinite(p.x)); for (let i = 0; i < 5; i++) srv.join(m => { if (m.includes('full')) console.log('다섯 번째 접속 거절됨'); }); }
