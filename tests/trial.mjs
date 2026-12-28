// 튜토리얼 시험: 견습 네 명이 마을에서 수련의 문으로 들어가 끝까지 깰 수 있는지, 지면 그 방부터 다시 하는지, 견습은 스킬을 하나만 쓰는지
import assert from 'node:assert/strict';
import { SIM } from '../public/sim.js';
import { RoomServer } from '../public/server.js';
import { GameClient, SlowLink, Wanderer } from '../public/client.js';
import { CLASSES } from '../public/classes.js';
const dt = 1000 / 60; assert.equal(CLASSES.length, SIM.KIT.length); assert.deepEqual(Object.values(SIM.ADV).flat().sort(), [0, 1, 2, 3, 4, 5, 6, 7, 8, 9]); for (let c = SIM.YOUNG; c < SIM.KIT.length; c++) { assert.equal(SIM.KIT[c].sk.length, 2); assert.equal(SIM.KIT[c].sk[1].cd, CLASSES[c].skills.find(s => s[0] === 'K')[2]); } console.log('직업 열 개가 견습 네 명에게 빠짐없이 나뉨');
for (let c = SIM.YOUNG; c < SIM.KIT.length; c++) {
  const w = { now: 0, s: 0, k: 0 }, srv = new RoomServer(() => w.now, true), l = new SlowLink(srv, { rtt: 120, jitter: 15 }), g = new GameClient(l, 'p', c); l.open(g.hello()); const b = new Wanderer(g), run = (sec, f = () => 0) => { for (let i = 0; i < sec * 60; i++) { w.now += dt; w.s += dt; w.k += dt; while (w.s >= SIM.STEP) { w.s -= SIM.STEP; srv.step(); } l.pump(w.now); while (w.k >= SIM.STEP) { w.k -= SIM.STEP; g.step(f(), w.now); } g.view(w.now, 1, dt / 1000); if (i % 60 === 0 && g.me) g.ping(w.now); } }; run(1);
  const p = [...srv.players.values()][0], B = srv.war; assert.equal(B.at, SIM.TOWN); run(6); assert.ok(B.foes.length === 4 && B.foes.every(e => e.k === 5)); assert.equal(B.wipe, 0); g.send({ t: 'go', to: 'dungeon' }); g.send({ t: 'go', to: 'trial' }); run(.4); assert.equal(B.at, SIM.TOWN); Object.assign(p, { x: B.map.ox + 400, y: 70 }); run(.4); g.send({ t: 'go', to: 'trial' }); run(.5); assert.equal(B.at, SIM.TRIAL); assert.equal(SIM.where(g.me.x), SIM.TRIAL);
  for (let S = 1; S < 8; S++) { srv.receive(p.id, JSON.stringify({ t: 'in', s: p.seq + 1, d: [S << 14, S << 14] })); run(.1); assert.ok(p.act !== 3 || p.sk === 1); } g.seq = p.seq; g.pend = []; run(1.5);
  // 두 번째 방에서 일부러 진다
  B.enter(8, true); run(4); p.inv = 0; B.harm(p, 999); run(5); p.inv = 0; B.harm(p, 999); run(5); assert.equal(B.at, 8); assert.equal(p.hp, SIM.KIT[c].hp); B.enter(7); let lost = 0; const en = B.enter; B.enter = function (i, f) { if (f && i === this.at) lost++; en.call(this, i, f); }; let k = 0; while (B.open !== 2 && k++ < 900) run(1, () => b.input()); assert.equal(B.open, 2, CLASSES[c].name + ' 못 깸'); assert.ok(lost < 12); console.log(CLASSES[c].name, `${B.took / 60 | 0}분 ${B.took % 60}초, 진 횟수 ${lost}, 최대 보정 ${g.stat.maxFix.toFixed(0)}`); g.send({ t: 'go', to: 'town' }); run(.5); assert.equal(B.at, SIM.TOWN); assert.equal(g.world.stage.open, 3);
}
