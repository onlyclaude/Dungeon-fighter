// 싸움 시험: 지연이 있어도 보고 피하면 피해지는지, 모두가 같은 적을 보는지, 속이는 입력을 막는지
import assert from 'node:assert/strict';
import { SIM } from '../public/sim.js';
import { RoomServer } from '../public/server.js';
import { GameClient, SlowLink, Wanderer } from '../public/client.js';
const dt = 1000 / 60;
SIM.ROOM.spawn = [[640, 300], [720, 300], [600, 340], [760, 340]];   // 시험은 방 가운데에서 한다
function world(cls, rtt, jitter = 15, stall = 0) {
  const w = { now: 0, s: 0, k: 0 }; w.srv = new RoomServer(() => w.now); w.P = cls.map((c, i) => { const l = new SlowLink(w.srv, { rtt, jitter, stall }), g = new GameClient(l, 'p' + i, c); l.open(g.hello()); return { l, c: g, w: new Wanderer(g), ev: [] }; });
  w.run = (sec, input) => { for (let f = 0; f < sec * 60; f++) { w.now += dt; w.s += dt; w.k += dt; while (w.s >= SIM.STEP) { w.s -= SIM.STEP; w.srv.step(); w.each?.(); } for (const o of w.P) if (o.l.on) o.l.pump(w.now); while (w.k >= SIM.STEP) { w.k -= SIM.STEP; for (const o of w.P) o.c.step(input(o), w.now); } for (const o of w.P) { if (f % 60 === 0 && o.c.me) o.c.ping(w.now); o.seen = o.c.view(w.now, w.k / SIM.STEP, dt / 1000); for (const v of o.c.world.ev) o.ev.push(v); w.frame?.(o); } } }; return w;
}
// 1) 직업마다 혼자 병사 하나와 싸우기: 처치 시간
const NAMES = ['디스트로이어', '건슬링어', '엘리멘탈', '사령술사', '소울이터', '디멘션', '인파이터', '호크아이', '블레이드', '웨펀마스터'], kill = [];
for (let c = 0; c < 10; c++) { let n = 0, ticks = 0; const w = world([c], 80); w.srv.war.spawn = function () { this.foes.push({ id: ++this.next, x: 700, y: 330, f: -1, st: 0, t: this.tick, hp: 1e6, max: 1e6, vx: 0, vy: 0, who: 0, past: [] }); }; w.srv.war.think = e => { e.x = 700; e.y = 330; }; w.run(12, o => o.w.input()); const hp0 = w.srv.war.foes[0].hp; w.run(60, o => o.w.input()); kill.push((hp0 - w.srv.war.foes[0].hp) / 60); }
console.log('1초 피해:', NAMES.map((n, i) => n + ' ' + kill[i].toFixed(0)).join(', ')); kill.forEach((d, i) => assert.ok(d > 20 && d < 62, NAMES[i] + d));
// 2) 화면의 붉은 표시를 보고 0.53초 뒤에 회피만 하는 사람과, 가만히 있는 사람
for (const rtt of [40, 150, 300]) {
  const w = world([8, 8], rtt), [a, b] = w.P; w.srv.war.spawn = function () { for (const [x, y] of [[560, 300], [820, 300]]) this.foes.push({ id: ++this.next, x, y, f: 1, st: 0, t: this.tick, hp: 1e6, max: 1e6, vx: 0, vy: 0, who: 0, past: [] }); }; for (const p of w.srv.players.values()) SIM.KIT[p.c].cd = .3;
  let due = 0, rolls = 0; w.run(60, o => { if (o === b || !o.c.me || o.c.me.dead > 0) return 0; const z = o.c.world.foes.filter(e => e.st === 2 && SIM.strikeHits({ x: e.x + e.f * SIM.FOE.ox, y: e.y }, o.c.me)).filter(e => !(o.saw ||= new Set()).has(e.id + ':' + e.t) && o.c.world.k - e.t > 16)[0]; if (z) { o.saw.add(z.id + ':' + z.t); rolls++; return SIM.pack(5, 0, 1, 0); } return !o.c.world.foes.some(e => e.st === 2) && o.c.me.y > 330 ? SIM.dirOf(0, -1) : 0; });
  const cnt = (o, k) => o.ev.filter(v => v[0] === k && v[1] === o.c.id).length; console.log(`왕복 ${rtt}ms: 보고 피한 사람 회피 ${rolls}번에 피격 ${cnt(a, 'o')}번 / 가만히 있던 사람 피격 ${cnt(b, 'o')}번, 쓰러짐 ${cnt(b, 'd')}번, 일어남 ${cnt(b, 'r')}번`); assert.ok(rolls > 8); assert.ok(cnt(a, 'o') <= (rtt > 200 ? 1 : 0)); assert.ok(cnt(b, 'o') > 5 && cnt(b, 'd') >= 1 && cnt(b, 'r') >= 1);
}
SIM.KIT[8].cd = 4;
// 3) 네 명이 3분 동안 싸우기, 도중에 한 명이 끊겼다 돌아오기
{ const w = world([0, 1, 2, 8], 150, 20, 0); let miss = 0, claim = 0; const input = o => o.w.input(); w.run(60, input); const o = w.P[1], id = o.c.id; w.run(1, input); const hp = w.srv.players.get(id).hp; o.l.drop(); w.run(4, input); assert.ok(w.srv.players.get(id).hp >= hp); /* 그사이 무리를 처치하면 함께 회복된다 */ o.l.t = w.now; o.l.open(o.c.hello()); w.run(.4, input); assert.equal(o.c.id, id); console.log('싸우다 끊겨도 체력 그대로', hp); w.run(120, input);
  const war = w.srv.war, fix = w.P.map(o => o.c.stat.maxFix.toFixed(0)); console.log(`3분: 무리 ${war.wave}, 처치 ${war.kills}, 최대 보정 ${fix}`); assert.ok(war.kills > 15); war.think = () => { }; war.spawn = () => { }; w.run(3, () => 0);
  const view = o => JSON.stringify(o.c.world.foes.map(e => [e.id, Math.round(e.x), Math.round(e.y), e.hp, e.st])), hps = o => JSON.stringify(o.seen.map(p => [p.id, p.hp]).sort()); for (const q of w.P) { assert.equal(view(q), view(w.P[0])); assert.equal(hps(q), hps(w.P[0])); } const kills = w.P.filter(q => q !== o).map(q => q.ev.filter(v => v[0] === 'c').length); assert.ok(kills.every(k => k === kills[0])); console.log('네 화면의 적과 체력이 같음'); }
// 4) 속이기: 공격만 엄청 많이 보내기, 이상한 번호 보내기
{ const srv = new RoomServer(); let hits = 0; srv.war.spawn = () => { }; const swing = srv.war.swing; srv.war.swing = function (...a) { hits++; swing.apply(this, a); }; const id = srv.join(() => { }, { c: 6 }); let s = 1; for (let i = 0; i < 300; i++) { srv.receive(id, JSON.stringify({ t: 'in', s, k: -5, d: Array(6).fill(SIM.ATK) })); s += 6; srv.step(); } console.log('10초 동안 6배로 보낸 주먹', hits, '콤보로 빨라진 정상 최대 약', Math.round(300 / 39 * 4 * 1.45)); assert.ok(hits < 300 / 39 * 4 * 1.7); srv.receive(id, JSON.stringify({ t: 'in', s: srv.players.get(id).seq + 1, k: 1e9, d: [1e9, -1, 'a', null, 31] })); for (let i = 0; i < 9; i++) srv.step(); assert.ok(Number.isFinite(srv.players.get(id).x)); console.log('이상한 입력 무시'); }
