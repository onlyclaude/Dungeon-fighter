// 뒤에 만든 일곱 직업의 스킬 시험: 왕복 0.12초에서 하나씩 써 보고 설명대로 되는지, 위치 보정이 없는지 본다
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
  w.cast = (S, wait = 1.5) => { const h0 = W.foes.map(e => e.hp); const [a, d, , fl] = w.me.c.aim(0, S); w.run(.034, SIM.pack(0, 0, 0, a, S, d, fl)); w.run(wait); return W.foes.map((e, i) => h0[i] - e.hp); }; w.run(1); return w;
}
const X = 640, Y = 300, name = (c, S) => CLASSES[c].name + ' ' + CLASSES[c].skills.find(s => s[0] === 'KLUIOQ'[S - 1])[1], show = (c, S, t) => console.log(name(c, S).padEnd(18), t), clean = w => { assert.equal(w.me.c.stat.fix, 0); };

for (let c = 3; c < 10; c++) for (let S = 1; S < 6; S++) assert.equal(SIM.KIT[c].sk[S].cd, CLASSES[c].skills.find(s => s[0] === 'KLUIO'[S - 1])[2], name(c, S)); console.log('도감과 재사용 대기 시간 같음');
const sum = d => d.reduce((a, b) => a + b, 0), ev = (w, k, u) => w.me.ev.filter(v => v[0] === k && (!u || v[2] === u)), up = w => { w.sp().inv = 0; }, wind = (w, e, left = 8) => { e.k = 0; e.st = 2; e.t = w.srv.tick - SIM.FOE.wind + left; e.z = { x: w.sp().x, y: w.sp().y }; };
// 사령술사
{ let w = stage([3], [[X + 150, Y], [X + 190, Y + 14]]); w.cast(1, 6); let mine = w.war.pals.length, d = w.war.foes.map(e => 1e5 - e.hp); show(3, 1, [mine + '마리', d]); assert.equal(mine, 3); assert.ok(sum(d) > 60); assert.equal(w.me.c.world.pals.length, 3); clean(w); w.run(16); assert.equal(w.war.pals.length, 0); console.log('  20초 뒤 사라짐');
  w = stage([3], [[X + 150, Y]]); w.cast(2, 1); assert.ok(w.war.foes[0].weak > w.srv.tick && w.me.c.world.foes[0].fl & 2); show(3, 2, '느려지고 약해짐'); clean(w);
  w = stage([3, 0], [[X + 120, Y]]); for (const p of w.srv.players.values()) p.hp = 50; w.run(.3); d = w.cast(3, 1.5); show(3, 3, [d, [...w.srv.players.values()].map(p => p.hp)]); for (const p of w.srv.players.values()) assert.equal(p.hp, 74); clean(w);
  w = stage([3], [[X + 60, Y], [X + 100, Y + 10]]); w.cast(1, 2); d = w.cast(4, .6); show(3, 4, d); assert.ok(d[0] > 80 && !w.war.pals.length); clean(w);
  w = stage([3], [[X + 90, Y], [X + 380, Y + 40], [X - 120, Y]]); d = w.cast(5, 2.4); show(3, 5, d); assert.ok(d[0] > 130 && d[1] > 130 && !d[2]); clean(w);
  w = stage([3], [[X + 120, Y]]); w.cast(1, 1); w.cast(6, .4); assert.equal(w.sp().mode, 1); up(w); w.run(1.5, 0); const h = w.sp().hp; w.war.harm(w.sp(), 20); show(3, 6, '수비 명령에서 20 피해가 ' + (h - w.sp().hp)); assert.equal(h - w.sp().hp, 14); clean(w);
  w = stage([3], [[X + 400, Y]]); const x0 = w.me.c.me.x; w.run(.034, SIM.pack(1, 0, 1, 0)); w.run(1); console.log('  스며들기 이동', w.me.c.me.x - x0); assert.ok(w.me.c.me.x - x0 > 150); clean(w); }
// 소울이터
{ let w = stage([4], [[X + 200, Y]]), d; w.run(.2); d = w.cast(1, .5); const e = w.war.foes[0], p = w.sp(); show(4, 1, [d, '병사 뒤에 섬', (p.x - e.x) * e.f < 0, '병사를 봄', p.f === Math.sign(e.x - p.x)]); assert.ok(d[0] > 50 && (p.x - e.x) * e.f < 0 && p.f === Math.sign(e.x - p.x)); clean(w);
  w = stage([4], [[X - 200, Y]]); w.war.foes[0].f = -1; w.run(.4); d = w.cast(1, .5); assert.ok(d[0] > 50 && w.sp().f === Math.sign(w.war.foes[0].x - w.sp().x)); clean(w);
  w = stage([4], [[X + 120, Y], [X + 200, Y]]); d = w.cast(2, 1.4); show(4, 2, d); assert.ok(d.every(v => v > 38)); clean(w);
  w = stage([4], [[X + 80, Y]]); w.cast(3, .7); assert.ok(w.me.c.world.foes[0].fl & 256); w.run(3, SIM.ATK); w.run(3); const r = ev(w, 'u', 'reap'), big = Math.max(...ev(w, 'h').map(v => v[2])); show(4, 3, '6초 뒤 터진 피해 ' + big); assert.equal(r.length, 1); assert.ok(big > 50); clean(w);
  w = stage([4], [[X + 70, Y], [X + 130, Y + 8]]); const x0 = w.me.c.me.x; d = w.cast(4); show(4, 4, [d, '이동', w.me.c.me.x - x0]); assert.ok(d.every(v => v > 50) && w.me.c.me.x - x0 > 120); clean(w);
  w = stage([4], [[X + 100, Y], [X + 180, Y]]); w.war.foes[1].hp = 2e4; d = w.cast(5, 2); show(4, 5, [d, '체력이 적던 적', ev(w, 'u', 'reap').length ? '바로 쓰러짐' : '남음']); assert.ok(d[0] > 130 && d[0] < 300 && w.war.foes.length === 1 && ev(w, 'u', 'reap').length === 1); clean(w);
  w = stage([4], [[X + 80, Y]]); w.sp().g = 60; w.run(.4); w.cast(6, .3); assert.ok(w.sp().fury > 100); let a = w.me.c.me.x; w.run(1, 9); a -= w.me.c.me.x; up(w); const h = w.sp().hp; w.war.harm(w.sp(), 20); show(4, 6, ['1초 이동', a, '20 피해가', h - w.sp().hp]); assert.ok(a > 185 && h - w.sp().hp === 10); clean(w);
  w = stage([4], []); let n = 0; const act = w.me.c; for (let i = 0; i < 6; i++) { w.run(.034, SIM.pack(i % 2 ? 1 : 9, 0, 1, 0)); if (act.me.act === 2) n++; w.run(.4); } console.log('  안개 걸음 2.6초 동안', n, '번'); assert.equal(n, 2); clean(w); }
// 디멘션 워커
{ let w = stage([5], [[X + 130, Y]]), d; w.run(1.8, SIM.ATK); w.run(.6); assert.ok(ev(w, 'u', 'pin').length >= 1); console.log('  네 번 맞히면 멈춤'); clean(w);
  w = stage([5, 0], [[X + 100, Y]]); w.srv.players.get(w.P[1].c.id).cs[1] = 300; const q = w.srv.players.get(w.P[1].c.id); w.P[1].c.setClass(0); w.cast(1, 3); const left = q.cs[1]; show(5, 1, ['느려짐', w.war.foes[0].slow > w.srv.tick, '동료 대기 남은 칸', left]); assert.ok(w.war.foes[0].slow > w.srv.tick); clean(w);
  w = stage([5], [[X + 150, Y], [X + 290, Y + 60], [X + 200, Y - 70]]); w.war.think = e => { SIM.shift(e, e.vx, e.vy); e.vx *= .72; e.vy *= .72; }; d = w.cast(2, 1.2); const F = w.war.foes, sp = Math.max(...F.map(a => Math.max(...F.map(b => Math.hypot(a.x - b.x, a.y - b.y))))); show(5, 2, ['적 사이 거리', Math.round(sp), d]); assert.ok(sp < 75 && d.every(v => v > 20)); clean(w);
  w = stage([5, 0], [[X + 400, Y]]); w.run(2); for (const p of w.srv.players.values()) p.hp -= 60; w.run(.3); w.cast(3, .6); const H = [...w.srv.players.values()].map(p => p.hp); show(5, 3, H); assert.deepEqual(H, [100, 160]); clean(w);
  w = stage([5], [[X + 300, Y]]); const E = w.war.foes[0]; w.cast(4, .35); up(w); w.war.launch({ k: 1, x: E.x, y: Y, a: Math.PI, id: E.id, len: 0 }, w.srv.tick); const h = w.sp().hp; w.run(3); show(5, 4, ['체력 그대로', w.sp().hp === h, '되쏜 피해', 1e5 - E.hp]); assert.equal(w.sp().hp, h); assert.ok(1e5 - E.hp > 50); clean(w);
  w = stage([5], [[X + 90, Y]]); delete w.war.think; const e = w.war.foes[0]; w.cast(5, .8); wind(w, e); up(w); const h0 = e.hp; w.run(1.4, SIM.ATK); assert.equal(e.hp, h0); assert.equal(e.st, 2); w.run(2); show(5, 5, ['멈춘 동안 준 피해가 끝날 때', h0 - e.hp]); assert.ok(h0 - e.hp > 40); clean(w);
  w = stage([5], []); const x0 = w.me.c.me.x; w.cast(6, .3); w.run(1.5, 1); assert.ok(w.me.c.me.x - x0 > 150); w.cast(6, .4); show(5, 6, '돌아온 자리 차이 ' + Math.abs(w.me.c.me.x - x0)); assert.equal(w.me.c.me.x, x0); assert.equal(w.sp().x, x0); clean(w);
  w = stage([5, 1], []); const m = w.me.c.me.x; w.run(.034, SIM.pack(1, 0, 1, 0)); w.run(.5); assert.ok(w.me.c.me.x - m >= 120); const g = w.P[1], G = w.srv.players.get(g.c.id); assert.equal(w.war.doors.length, 1); const D = w.war.doors[0]; Object.assign(G, { x: D.x0, y: D.y0, tp: 1 }); w.run(.4); g.c.step(SIM.pack(1, 0, 1, 0), w.now); w.run(.6); console.log('  친구가 문을 지나감', G.x - D.x1); assert.ok(Math.abs(G.x - D.x1) < 60 && G.x === g.c.me.x); }
// 인파이터
{ let w = stage([6], [[X + 60, Y]]), d = w.cast(1, .6); show(6, 1, d); assert.ok(d[0] > 35 && w.war.foes[0].lift > w.srv.tick - 10); clean(w);
  w = stage([6], [[X + 60, Y]]); d = w.cast(2); show(6, 2, d); assert.ok(d[0] > 75); clean(w);
  w = stage([6], [[X + 60, Y]]); up(w); w.cast(3, .2); const h = w.sp().hp, h0 = w.war.foes[0].hp; w.war.harm(w.sp(), 30); w.run(.5); show(6, 3, ['받은 피해', h - w.sp().hp, '되갚은 피해', h0 - w.war.foes[0].hp]); assert.equal(w.sp().hp, h); assert.ok(h0 - w.war.foes[0].hp > 55 && ev(w, 'P').length === 1); clean(w);
  w = stage([6], [[X + 80, Y], [X + 170, Y + 12], [X - 90, Y]]); const k0 = w.war.foes.map(e => e.x); d = w.cast(4, 1.1); show(6, 4, [d, '밀려간 거리', w.war.foes.map((e, i) => Math.round(e.x - k0[i]))]); assert.ok(d[0] > 50 && d[1] > 45 && !d[2] && w.war.foes[0].x - k0[0] > 110 && w.war.foes[0].hold > w.srv.tick); clean(w);
  const R = []; for (const warm of [0, 1]) { w = stage([6], [[X + 60, Y], [X + 200, Y]]); if (warm) w.run(4, SIM.ATK); const g = w.me.c.me.g; d = w.cast(5, 1.6); R.push([g, d[0], d[1]]); assert.equal(w.me.c.me.g, 0); clean(w); } show(6, 5, R); assert.ok(R[1][1] > R[0][1] * 1.25 && R[0][2] > 70);
  const T = []; for (const m of [0, 1]) { w = stage([6], [[X + 60, Y]]); if (m) w.cast(6, .5); w.run(8, () => SIM.pack(0, 1, 0, w.me.c.aim(0)[0])); T.push(ev(w, 'h').length); up(w); const h = w.sp().hp; w.war.harm(w.sp(), 20); T.push(h - w.sp().hp); clean(w); } show(6, 6, ['공격 자세 8초 주먹', T[0], '피해', T[1], '방어 자세', T[2], '피해', T[3]]); assert.ok(T[0] > T[2] * 1.15 && T[3] === 12); }
// 호크아이
{ let w = stage([7], [[X + 200, Y], [X + 200, Y - 48], [X + 200, Y + 48]]), d = w.cast(1); show(7, 1, d); assert.ok(d.every(v => v > 20)); clean(w);
  w = stage([7], [[X + 200, Y], [X + 240, Y + 20]]); d = w.cast(2, 3); show(7, 2, d); assert.ok(d.every(v => v > 40)); clean(w);
  w = stage([7], [[X + 200, Y]]); w.cast(3, .7); const e = w.war.foes[0]; assert.ok(e.blind > w.srv.tick && w.me.c.world.foes[0].fl & 128); delete w.war.think; up(w); wind(w, e); const h = w.sp().hp; w.run(1); show(7, 3, '눈먼 병사의 공격 피해 ' + (h - w.sp().hp)); assert.equal(w.sp().hp, h); clean(w);
  w = stage([7], [[X + 100, Y]]); d = w.cast(4, 1); show(7, 4, [d, '묶인 시간', ((w.war.foes[0].hold - w.srv.tick) / 30).toFixed(1) + '초 남음']); assert.ok(d[0] > 15 && w.war.foes[0].hold > w.srv.tick + 20); clean(w);
  w = stage([7], [[X + 150, Y], [X + 350, Y + 10], [X + 600, Y]]); d = w.cast(5, 3); show(7, 5, d); assert.ok(d.every(v => v > 30) && d[0] > 120 && sum(d) > 200); clean(w); w = stage([7], [[X + 90, Y]]); up(w); w.cast(5, .6); up(w); const v0 = w.sp().hp; w.war.harm(w.sp(), 30); assert.equal(w.sp().hp, v0); d = [1e5 - w.war.foes[0].hp]; w.run(2); console.log('  한 명에게 모두', 1e5 - w.war.foes[0].hp, '떠 있는 동안 안 맞음'); clean(w);
  w = stage([7], [[X + 150, Y]]); w.cast(6, .5); assert.ok(w.me.c.world.foes[0].fl & 1024); w.war.foes = []; w.war.open = 1; w.sp().cs[5] = 0; w.run(.5); w.cast(6, .5); show(7, 6, '다음 방 정찰 ' + ev(w, 'i')[0]); assert.ok(ev(w, 'i')[0][3] > 0); clean(w);
  w = stage([7], [[X + 150, Y]]); w.run(7, SIM.ATK); const s = ev(w, 'h').map(v => v[2]); console.log('  서서 쏠수록 세짐', s[0], s.at(-1), '집중', w.me.c.me.g); assert.ok(s.at(-1) > s[0] * 1.2); clean(w);
  w = stage([7], [[X + 40, Y]]); const x0 = w.me.c.me.x; w.run(.034, SIM.pack(0, 0, 1, 0)); w.run(.6); assert.ok(w.me.c.me.x < x0 - 90 && w.war.foes[0].hp < 1e5); console.log('  뒤로 뛰며 한 발'); clean(w); }
// 블레이드
{ let w = stage([8], [[X + 240, Y]]), x0 = w.me.c.me.x, d = w.cast(1, .6); show(8, 1, [d, '이동', w.me.c.me.x - x0]); assert.ok(d[0] > 35 && w.me.c.me.x - x0 > 150); clean(w);
  w = stage([8], [[X + 60, Y], [X + 250, Y + 10], [X + 200, Y + 74], [X + 200, Y - 74]]); d = w.cast(2); show(8, 2, d); assert.ok(d[0] > 55 && d.every(v => v > 14)); clean(w);
  w = stage([8], [[X + 60, Y]]); d = w.cast(3, .6); show(8, 3, [d, '방어 깨짐', !!(w.me.c.world.foes[0].fl & 512)]); assert.ok(d[0] > 40 && w.me.c.world.foes[0].fl & 512); clean(w);
  w = stage([8], [[X + 70, Y], [X - 70, Y]]); d = w.cast(4); show(8, 4, d); assert.ok(d.every(v => v > 60)); clean(w);
  w = stage([8], [[X + 120, Y], [X - 150, Y + 20]]); d = w.cast(5, 2.2); show(8, 5, d); assert.ok(d.every(v => v > 150)); clean(w);
  w = stage([8], [[X + 70, Y]]); w.sp().g = 100; w.run(.3); d = w.cast(3, 1); show(8, 6, '균형이 찼을 때 가위 ' + d); assert.ok(d[0] > 75 && ev(w, 'u', 'twin').length === 1 && w.sp().g < 60); clean(w);
  w = stage([8], [[X + 60, Y]]); for (let i = 0; i < 4; i++) { w.run(.4, SIM.ATK); w.run(.3); w.cast(6, .5); } console.log('  검을 바꿔 가며 치면 균형', w.sp().g); assert.ok(w.sp().g > 60); clean(w);
  w = stage([8], [[X + 60, Y]]); w.run(.034, SIM.pack(5, 0, 1, 0)); w.run(.4); const L = w.war.lure([w.sp()])[0]; assert.ok(Math.hypot(L.x - w.sp().x, L.y - w.sp().y) > 40); console.log('  적이 잔상을 노림'); clean(w); }
// 웨펀마스터
{ let w = stage([9], [[X + 70, Y], [X + 110, Y + 8]]), d = w.cast(1, .5); assert.deepEqual(d, [0, 0]); w.run(1); d = w.war.foes.map(e => 1e5 - e.hp); show(9, 1, ['거두기 전 0, 거둔 뒤', d]); assert.ok(d.every(v => v > 45)); clean(w);
  w = stage([9], [[X + 210, Y], [X + 100, Y + 6]]); { const [a] = w.me.c.aim(0, 2); w.run(.034, SIM.pack(0, 0, 0, a, 2, 210)); w.run(.9); } d = w.war.foes.map(e => 1e5 - e.hp); assert.ok(d[0] > 30 && !d[1] && w.war.foes[0].hold > w.srv.tick && w.sp().mode === 1); w.run(1.3); show(9, 2, [d, '돌아온 뒤', w.war.foes.map(e => 1e5 - e.hp)]); assert.ok(1e5 - w.war.foes[0].hp > 55 && 1e5 - w.war.foes[1].hp > 20); clean(w);
  w = stage([9], [[X + 60, Y]]); w.cast(1, 1); up(w); assert.ok(w.sp().cs[0] > 100); w.cast(3, .2); const h = w.sp().hp; w.war.harm(w.sp(), 30); w.run(.3); show(9, 3, ['피해', h - w.sp().hp, '뽑아 베기 대기', w.sp().cs[0]]); assert.ok(w.sp().hp === h && w.sp().cs[0] === 0 && w.me.c.me.cs[0] === 0); clean(w);
  w = stage([9], [[X + 200, Y], [X - 180, Y]]); d = w.cast(4, 2.5); show(9, 4, d); assert.ok(sum(d) > 60 && ev(w, 'u', 'wisp').length === 5); clean(w);
  w = stage([9], [[X + 120, Y], [X + 220, Y + 20], [X - 100, Y]]); d = w.cast(5, 2.6); show(9, 5, d); assert.ok(d.every(v => v > 80)); clean(w);
  w = stage([9], [[X + 60, Y]]); for (let i = 0; i < 5; i++) { w.cast(6, .5); w.run(.9, SIM.ATK); w.run(.4); } show(9, 6, '바꿔 가며 쳐서 모인 귀기 ' + w.sp().g); assert.ok(w.sp().g > 70); clean(w); }
