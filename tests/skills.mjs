// 스킬 시험: 왕복 0.12초에서 스킬을 하나씩 써 보고 설명대로 되는지 본다
import assert from 'node:assert/strict';
import { SIM } from '../public/sim.js';
import { RoomServer } from '../public/server.js';
import { GameClient, SlowLink } from '../public/client.js';
import { CLASSES } from '../public/classes.js';
const dt = 1000 / 60;
SIM.ROOM.spawn = [[640, 300], [720, 300], [600, 340], [760, 340]];   // 시험은 방 가운데에서 한다
function stage(cls, foes, hp = 1e5) {
  const w = { now: 0, s: 0, k: 0, press: 0, log: [] }; w.srv = new RoomServer(() => w.now); const W = w.srv.war; W.spawn = function () { for (const [x, y] of foes) this.foes.push({ id: ++this.next, x, y, f: -1, st: 1, t: this.tick, hp, max: hp, vx: 0, vy: 0, who: 0, past: [], home: [x, y] }); }; W.think = e => { if (e.st !== 4) e.vx = e.vy = 0; }; W.calm = 1;
  w.P = cls.map((c, i) => { const l = new SlowLink(w.srv, { rtt: 120, jitter: 10 }), g = new GameClient(l, 'p' + i, c); l.open(g.hello()); return { l, c: g, ev: [] }; }); w.me = w.P[0]; w.war = W; w.sp = () => w.srv.players.get(w.me.c.id);
  w.run = (sec, n = 0) => { for (let f = 0; f < sec * 60; f++) { w.now += dt; w.s += dt; w.k += dt; while (w.s >= SIM.STEP) { w.s -= SIM.STEP; w.srv.step(); } for (const o of w.P) o.l.pump(w.now); while (w.k >= SIM.STEP) { w.k -= SIM.STEP; for (const o of w.P) { const A = o.c.step(o === w.me ? typeof n === 'function' ? n() : n : 0, w.now); if (A && o === w.me) w.log.push(A); } } for (const o of w.P) { o.c.view(w.now, 1, dt / 1000); o.ev.push(...o.c.world.ev); } } };
  w.cast = (S, wait = 1.5) => { const h0 = W.foes.map(e => e.hp); const [a, d] = w.me.c.aim(0, S); w.run(.034, SIM.pack(0, 0, 0, a, S, d)); w.run(wait); return W.foes.map((e, i) => h0[i] - e.hp); }; w.run(1); return w;
}
const X = 640, Y = 300, name = (c, S) => CLASSES[c].name + ' ' + CLASSES[c].skills.find(s => s[0] === 'KLUIOQ'[S - 1])[1], show = (c, S, t) => console.log(name(c, S).padEnd(18), t), clean = w => { assert.equal(w.me.c.stat.fix, 0); };
// 도감의 재사용 대기와 실제 값이 같은지
for (const c of [0, 1, 2]) for (let S = 1; S < 6; S++) assert.equal(SIM.KIT[c].sk[S].cd, CLASSES[c].skills.find(s => s[0] === 'KLUIO'[S - 1])[2], name(c, S)); console.log('도감과 재사용 대기 시간 같음');
{ let w = stage([0], [[X + 90, Y], [X + 190, Y + 10], [X + 90, Y + 110]]), d = w.cast(1); show(0, 1, d); assert.ok(d[0] > 35 && d[1] > 35 && d[2] === 0); clean(w); d = w.cast(1, .5); assert.deepEqual(d, [0, 0, 0]); console.log('  대기 시간 안에는 안 나감');
  w = stage([0], [[X + 60, Y], [X - 60, Y + 10]]); d = w.cast(2); show(0, 2, d); assert.ok(d.every(v => v > 65 && v < 95)); clean(w);
  w = stage([0, 9], [[X + 120, Y]]); w.cast(3, .8); show(0, 3, w.P.map(o => o.c.snaps.at(-1).p.get(o.c.id)[13])); for (const p of w.srv.players.values()) assert.equal(p.sh, 40); assert.equal(w.war.foes[0].who, w.me.c.id); assert.ok(w.me.c.world.foes[0].fl & 32); w.run(6.2); for (const p of w.srv.players.values()) assert.equal(p.sh, 0);
  w = stage([0], [[X + 100, Y], [X + 160, Y + 10]]); const x0 = w.me.c.me.x; d = w.cast(4, .9); show(0, 4, [d, '이동', w.me.c.me.x - x0]); assert.ok(d[0] > 40 && w.me.c.me.x - x0 > 90 && w.war.foes[0].hold > w.srv.tick); clean(w);
  w = stage([0], [[X + 90, Y], [X + 300, Y + 20]]); d = w.cast(5, 1.7); show(0, 5, d); assert.ok(d[0] > 110 && d[1] > 68); const hot = w.war.foes[0].hp; w.run(3.2); console.log('  용암에 타는 피해', hot - w.war.foes[0].hp); assert.ok(hot - w.war.foes[0].hp > 20 && hot - w.war.foes[0].hp < 60); clean(w);
  w = stage([0], [[X + 60, Y], [X + 130, Y]]); w.cast(6, .5); assert.ok(!w.sp().fury); for (let i = 0; i < 40 && w.sp().g < 60; i++) w.run(.3, SIM.ATK); const g = w.sp().g, b0 = w.war.foes[1].hp; w.run(.7); w.cast(6, .3); show(0, 6, `분노 ${g} 사용, 격노 ${(w.sp().fury / 30).toFixed(1)}초`); assert.ok(w.sp().fury > 200 && w.sp().g < 10); w.run(1.2, SIM.ATK); assert.ok(b0 > w.war.foes[1].hp); clean(w); }
{ let w = stage([1], [[X + 110, Y]]), d = w.cast(1); show(1, 1, d); assert.ok(d[0] > 50); clean(w);
  w = stage([1], [[X + 110, Y], [X + 210, Y + 4], [X + 330, Y - 4]]); d = w.cast(2); show(1, 2, d); assert.ok(d[2] > d[0] * 1.2); clean(w);
  w = stage([1], [[X + 150, Y], [X + 190, Y + 14]]); w.war.foes.forEach(e => { e.st = 2; e.t = w.srv.tick + 999; }); d = w.cast(3, .8); show(1, 3, [d, w.war.foes.map(e => ((e.hold - w.srv.tick) / 30).toFixed(1) + '초')]); assert.ok(w.war.foes.every(e => e.hold > w.srv.tick + 20)); clean(w);
  w = stage([1], [[X + 150, Y], [X + 260, Y + 40], [X + 330, Y - 50], [X + 420, Y + 30], [X + 560, Y - 60], [X + 600, Y + 60]]); d = w.cast(4, 1.2); show(1, 4, d); assert.equal(d.filter(v => v > 0).length, 5); assert.ok(w.war.foes.filter(e => e.mark > w.srv.tick).length === 5); clean(w);
  w = stage([1], [[X + 150, Y]]); w.cast(4, .5); assert.ok(w.me.c.world.foes[0].fl & 16); const h = w.war.foes[0].hp; let n = 0, s = 0; w.run(3, SIM.ATK); show(1, 4, w.me.ev.filter(v => v[0] === 'h').slice(1, 5).map(v => v[2])); clean(w);
  w = stage([1], [[X + 150, Y], [X + 400, Y + 10]]); w.war.foes[1].hp = 3e4; d = w.cast(5, 1.6); show(1, 5, d); assert.ok(d[0] > 140 && d[1] > d[0] * 1.3); clean(w);
  w = stage([1], [[X + 150, Y]]); w.cast(6, .3); assert.equal(w.sp().mode, 1); w.run(.4, SIM.ATK); w.run(.5); const hit = w.me.ev.filter(v => v[0] === 'h'); show(1, 6, `라이플 첫 발 ${hit[0][2]} 치명타 ${hit[0][4]}`); assert.ok(hit[0][2] > 55 && hit[0][4] === 1); w.run(8, SIM.ATK); const t = w.me.ev.filter(v => v[0] === 'h').length; assert.ok(t >= 7 && t <= 11, t); console.log('  8초 동안 라이플', t, '발(4발마다 장전)'); clean(w); }
{ let w = stage([2], [[X + 150, Y], [X + 320, Y + 20]]), d = w.cast(1, .7); const F1 = w.war.foes[1], a0 = F1.hp; w.war.foes[0].hp = 0; w.war.foes[0].st = 4; w.run(3); show(2, 1, [d, '다음 적에게 걸어가 태운 피해', a0 - F1.hp]); assert.ok(d[0] > 30 && a0 - F1.hp > 14); clean(w);
  w = stage([2], [[X + 150, Y], [X + 200, Y + 20]]); d = w.cast(2, 1); show(2, 2, d); assert.ok(d[1] > 20 && w.me.c.world.foes[0].fl & 2); clean(w);
  w = stage([2], [[X + 150, Y], [X + 270, Y + 20], [X + 400, Y - 10], [X + 420, Y + 60], [X + 560, Y]]); d = w.cast(3); show(2, 3, d); assert.equal(d.filter(v => v > 0).length, 4); clean(w);
  w = stage([2, 0], [[X + 400, Y]]); for (const p of w.srv.players.values()) p.hp = 50; w.run(.5); w.cast(4, .6); show(2, 4, [...w.srv.players.values()].map(p => p.hp)); for (const p of w.srv.players.values()) assert.equal(p.hp, 78);
  w = stage([2], [[X + 150, Y], [X + 200, Y + 20]]); d = w.cast(5, 2.4); show(2, 5, [d, '반응', w.me.ev.filter(v => v[0] === 'x').map(v => ['', '폭발', '감전', '빙결'][v[2]])]); assert.ok(d[0] > 150 && w.me.ev.some(v => v[0] === 'x')); clean(w);
  const R = []; for (const [a, b, kind] of [[0, 1, 1], [1, 2, 3], [0, 2, 2]]) { w = stage([2], [[X + 150, Y]]); for (let i = 0; i < a; i++) w.cast(6, .7); w.run(.3, SIM.ATK); w.run(.8); for (let i = a; i < b; i++) w.cast(6, .6); w.run(.3, SIM.ATK); w.run(1); const x = w.me.ev.find(v => v[0] === 'x'); assert.equal(x?.[2], kind); R.push(['', '폭발', '감전', '빙결'][kind]); clean(w); } show(2, 6, R); }
// 기절시키면 내려치기가 취소된다
{ const w = stage([1], [[X + 60, Y]]); delete w.war.think; const e = w.war.foes[0]; e.st = 2; e.t = w.srv.tick; e.z = { x: X, y: Y }; w.cast(3, 1.4); assert.ok(!w.me.ev.some(v => v[0] === 'o')); console.log('섬광탄으로 병사의 공격을 끊음'); }
// 속이기: 대기 시간 무시하고 궁극기 연타
{ const srv = new RoomServer(); let n = 0; srv.war.spawn = () => { }; const sw = srv.war.swing; srv.war.swing = function (p, A) { if (A.s === 5) n++; sw.call(this, p, A); }; const id = srv.join(() => { }, { c: 0 }); let s = 1; for (let i = 0; i < 900; i++) { srv.receive(id, JSON.stringify({ t: 'in', s, d: Array(4).fill(SIM.pack(0, 0, 0, 0, 5, 0)) })); s += 4; srv.step(); } assert.equal(n, 1); console.log('30초 동안 궁극기 연타: 1번만 나감'); for (const c of [3, 4, 5, 6, 7, 8, 9]) { srv.receive(id, JSON.stringify({ t: 'me', c })); srv.receive(id, JSON.stringify({ t: 'in', s: srv.players.get(id).seq + 1, d: [1, 2, 3, 4, 5, 6, 7].map(S => S << 14 | 33) })); for (let i = 0; i < 20; i++) srv.step(); } console.log('직업을 바꿔 가며 모든 스킬을 눌러도 문제없음'); }
