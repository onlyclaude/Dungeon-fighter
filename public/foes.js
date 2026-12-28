// 던전 진행, 몬스터 세 종류, 피해 판정. 서버만 정한다(혼자 연습할 때는 기기 안의 서버가 한다).
import { SIM } from './sim.js';
import { castSkill, element } from './skills.js';
import { king, wake } from './boss.js';
const F = SIM.FOE, LOOK = 440, MEM = 24, R4 = v => Math.round(v * 4) / 4;
// 몬스터의 상태: 0 서성임, 1 쫓기, 2 칼 들기(예고), 3 공격한 뒤 빈틈(사냥개는 덮치는 동안도), 4 쓰러짐, 5 나타나는 중
// open: 0 싸우는 중(문 닫힘), 1 문이 열림, 2 던전 클리어
export class Battle {
  constructor(room) { this.room = room; this.foes = []; this.shots = []; this.due = []; this.lanes = []; this.zones = []; this.ev = []; this.wave = 0; this.next = 0; this.calm = 90; this.kills = 0; this.tasks = []; this.at = 0; this.part = 0; this.open = 0; this.go = 0; this.near = 0; this.wipe = 0; this.began = 0; this.took = 0; }
  get tick() { return this.room.tick; }
  get map() { return SIM.ROOMS[this.at]; }
  all() { return [...this.room.players.values()]; }
  folks() { return this.all().filter(p => !p.away && !(p.dead > 0)); }
  spawn() {
    if (this.map.boss) return wake(this); const ps = this.all().filter(p => !p.away), n = Math.max(1, ps.length), R = this.map, [one, four] = R.groups[this.part], mix = one.map((v, k) => Math.round(v + (four[k] - v) * (n - 1) / 3)); this.wave++; let i = 0;
    mix.forEach((count, k) => { i = this.pour(k, count, i); });
    this.ev.push(['w', this.wave, i]);
  }
  // 몬스터 k를 count마리, 사람에게서 떨어진 곳에
  pour(k, count, i = 0) {
    const ps = this.all().filter(p => !p.away), n = Math.max(1, ps.length), R = this.map; { const hp = Math.round(SIM.FOES[k].hp * (1 + .3 * (n - 1)) * (1 + .06 * this.at)); for (let q = 0; q < count; q++) {
      let x = 0, y = 0; for (let t = 0; t < 60; t++) { x = R.ox + 90 + Math.random() * (R.w - 180); y = 40 + Math.random() * (R.d - 70); if (!SIM.hitAt(x, y) && ps.every(p => Math.hypot(p.x - x, p.y - y) > (k === 1 ? 300 : 230) - t * 2) && this.foes.every(e => Math.hypot(e.x - x, e.y - y) > 60 - t / 2)) break; }
      this.foes.push({ id: ++this.next, k, x: Math.round(x), y: Math.round(y), f: x < R.ox + R.w / 2 ? 1 : -1, st: 5, t: this.tick + i * 4, hp, max: hp, vx: 0, vy: 0, who: 0, past: [], z: null, goal: null, side: 0, a: 0 }); i++; } } return i;
  }
  step() {
    const ps = this.folks(), T = this.tick, here = this.all().filter(p => !p.away); for (const p of this.all()) { if (p.inv > 0) p.inv--; if (p.dead > 0 && !p.away && !this.wipe && --p.dead === 0) this.raise(p, this.all().length === 1 ? .6 : .3); } this.help(ps);
    if (this.wipe) { if (here.length && --this.wipe === 0) return this.enter(this.at, true); } else if (here.length === 1 && !ps.length && !this.open && !this.spare) { this.spare = 1; here[0].dead = 90; }   // 혼자 하는 사람은 방마다 한 번, 3초 뒤 스스로 일어난다
    else if (!this.open && here.length && !ps.length && !(here.length === 1 && here[0].dead <= 90)) { this.wipe = 100; this.ev.push(['l']); }
    if (!this.open && !this.wipe && !this.foes.length && ps.length && --this.calm <= 0) this.spawn();
    if (this.open === 1 && this.doorway(ps)) return;
    for (const e of this.foes) this.think(e, ps, T); for (const e of this.foes) { e.past.push([T, e.x, e.y]); if (e.past.length > MEM) e.past.shift(); }
    const jobs = this.tasks; this.tasks = []; for (const t of jobs) if (t.t > T) this.tasks.push(t); else t.f(); for (const e of this.foes) if (e.burn && this.live(e) && T >= e.burn.next) { const b = e.burn; b.next = T + 15; if (--b.n <= 0) e.burn = null; this.hurt(e, 4, b.p, 0, { soft: 1 }); }
    for (const p of this.all()) if (p.sh > 0 && T > p.shT) p.sh = 0; this.fly(); this.judge(T); this.flying(T); this.blasts(T); if (!this.open) this.traps(T);
    const n = this.foes.length; this.foes = this.foes.filter(e => e.st !== 4 || T - e.t < (e.k === 3 ? 110 : 34)); if (n && !this.foes.length) this.cleared();
  }
  // 무리를 모두 잡았다. 남은 무리가 없으면 문이 열린다
  cleared() {
    this.part++; const end = this.part >= this.map.groups.length, k = end ? .4 : .15; this.calm = 70; this.ev.push(['c', this.wave]);
    if (end) for (const p of this.all()) if (p.dead > 0) this.raise(p, .3); this.mend(k);
    if (end) { this.open = this.at === SIM.ROOMS.length - 1 ? 2 : 1; this.lanes = []; this.zones = []; if (this.open === 2) { this.took = Math.round((this.tick - this.began) / SIM.RATE); this.room.all(() => this.score()); } }
  }
  // 모두의 체력을 조금 채운다
  mend(k) { for (const p of this.all()) if (!(p.dead > 0)) { const h = SIM.KIT[p.c].hp, g = Math.min(h - p.hp, Math.round(h * k)); if (g > 0) { p.hp += g; this.ev.push(['g', p.id, g]); } } }
  // 문 앞에 모이기: 모두 모이면 바로, 아니면 처음 온 사람부터 10초 뒤에 함께 넘어간다
  doorway(ps) {
    this.near = ps.filter(SIM.atGate).length; if (!this.near) { this.go = 0; return false; } this.go = this.go ? this.go - 1 : 300; if (this.near === ps.length) this.go = Math.min(this.go, 20); if (this.go > 0) return false; this.enter(this.at + 1); return true;
  }
  // 방에 들어가기. full: 모두 쓰러져서 다시 하거나 처음부터 할 때는 체력을 가득 채운다
  enter(i, full) {
    if (i === 0 && !this.wipe) { for (const p of this.all()) p.tally = null; this.kills = 0; this.began = this.tick; full = true; } if (i !== this.at) this.tries = 0; else this.tries = (this.tries || 0) + 1; Object.assign(this, { at: i, spare: 0, part: 0, open: 0, go: 0, near: 0, wipe: 0, foes: [], shots: [], due: [], tasks: [], lanes: [], zones: [], calm: this.at !== i && SIM.ROOMS[i].boss ? 50 : 75 }); const R = this.map;
    for (const p of this.all()) { const H = SIM.KIT[p.c].hp, up = p.dead > 0, [x, y] = R.spawn[p.slot]; Object.assign(p, { x: R.ox + x, y, f: 1, act: 0, at: 0, m: 0, dead: 0, res: 0, safe: 0, sh: 0, inv: 60, spk: 0, hp: full ? H : up ? Math.round(H / 2) : p.hp }); if (up) this.ev.push(['r', p.id]); } this.ev.push(['n', i]);
  }
  again() { if (this.open === 2) this.enter(0); }
  // 기록: 준 피해, 받은 피해, 쓰러진 횟수, 살린 횟수
  note(p, i, n) { (p.tally ||= [0, 0, 0, 0])[i] += n; }
  score() { return JSON.stringify({ t: 'end', s: this.took, k: this.kills, p: this.all().map(p => [p.id, p.c, p.n, ...(p.tally || [0, 0, 0, 0])]) }); }
  // 살리기: 쓰러진 사람 곁에 공격하지 않고 서 있으면 2.5초 만에 일어난다. 여럿이면 더 빠르다
  help(ps) { for (const p of this.all()) { if (!(p.dead > 0) || p.away || this.wipe) { p.res = 0; continue; } const near = ps.filter(q => q !== p && !q.act && Math.hypot(q.x - p.x, (q.y - p.y) * 1.4) < 58); if (!near.length) { p.res = Math.max(0, p.res - 1); continue; } p.res += near.length; if (p.res >= SIM.SAVE) { for (const q of near) this.note(q, 3, 1); this.raise(p, .5); } } }
  raise(p, k) { Object.assign(p, { hp: Math.round(SIM.KIT[p.c].hp * k), res: 0, act: 0, at: 0, dead: 0, inv: 60, sh: 0, fury: 0 }); this.ev.push(['r', p.id]); }
  walk(e, dx, dy, sp) {
    const l = Math.hypot(dx, dy) || 1, x = e.x, y = e.y; if (e.slow > this.tick) sp *= .5; let ux = dx / l * sp, uy = dy / l * sp * .75; if (e.side) { const s = Math.sign(e.side); e.side -= s; [ux, uy] = Math.abs(dx) > Math.abs(dy) ? [ux * .2, s * sp * .75] : [s * sp, uy * .2]; }
    for (const o of this.foes) if (o !== e && o.st !== 4) { const ox = e.x - o.x, oy = (e.y - o.y) * 1.5, q = Math.hypot(ox, oy); if (q < 46) { ux += ox / (q || 1) * .9; uy += oy / (q || 1) * .6; } }
    SIM.shift(e, ux, uy); if (Math.hypot(e.x - x, e.y - y) < sp * .3 && !e.side) e.side = (Math.random() < .5 ? -1 : 1) * 16; if (Math.abs(dx) > 6) e.f = dx > 0 ? 1 : -1;
  }
  think(e, ps, T) {
    const F = SIM.FOES[e.k ||= 0], R = this.map; if (e.vx || e.vy) { SIM.shift(e, e.vx, e.vy); e.vx *= .72; e.vy *= .72; if (Math.abs(e.vx) < .4) e.vx = e.vy = 0; } if (e.st === 4) return; if (e.st !== 5 && T < e.hold) { if (e.st === 2 || e.st === 0) { e.st = 1; e.t = T; } return; } if (e.k === 3) return king(this, e, ps, T); if (e.st === 5) { if (T - e.t > 24) { e.st = 0; e.t = T; } return; }
    if (e.st === 2) {
      const n = T - e.t; if (e.k === 1 && n < F.lock) { const p = ps.find(q => q.id === e.who); if (p) { e.a = Math.atan2(p.y - e.y, p.x - e.x); e.f = p.x >= e.x ? 1 : -1; } }
      if (n < F.wind) return; e.st = 3; e.t = T; if (e.k) return this.launch(e, T); for (const p of this.all()) if (!p.away) this.due.push([T + Math.min(15, p.lag || 0), p.id, e.z, e.id]); return;
    }
    if (e.st === 3) { const n = T - e.t; if (e.k === 2 && n <= e.leap) { const v = Math.min(F.sp, e.len - F.sp * (n - 1)); SIM.shift(e, Math.cos(e.a) * v, Math.sin(e.a) * v); } if (n < F.rest) return; e.st = 1; e.t = T; e.cool = T + (e.k === 1 ? 26 : 12) + Math.random() * (e.k ? 34 : 24) | 0; }
    if (e.stun > T) return; let p = ps.find(q => q.id === e.who); if (p && e.taunt > T) ; else if (!p || (T + e.id) % 30 === 0) { p = null; let b = e.k ? LOOK + 160 : LOOK; for (const q of ps) { const d = Math.hypot(q.x - e.x, (q.y - e.y) * 1.4) + this.foes.filter(o => o !== e && o.who === q.id).length * 40; if (d < b) { b = d; p = q; } } e.who = p ? p.id : 0; }
    if (!p) { if (e.st !== 0) { e.st = 0; e.t = T; } if (!e.goal || T > e.goal[2]) e.goal = [R.ox + 80 + Math.random() * (R.w - 160), 40 + Math.random() * (R.d - 70), T + 90 + Math.random() * 120, Math.random() < .6]; const dx = e.goal[0] - e.x, dy = e.goal[1] - e.y; if (e.goal[3] && Math.hypot(dx, dy) > 12) this.walk(e, dx, dy, F.stroll); return; }
    if (e.st !== 1) { e.st = 1; e.t = T; } const dx = p.x - e.x, dy = p.y - e.y, d = Math.hypot(dx, dy), ready = !(e.cool > T), crowd = this.foes.filter(o => o !== e && o.st === 2 && o.who === p.id).length >= 2, face = () => { e.f = dx >= 0 ? 1 : -1; }, wind = () => { e.st = 2; e.t = T; e.side = 0; face(); };
    // 해골 궁수: 거리를 두고, 앞이 트이면 쏜다
    if (e.k === 1) {
      const see = SIM.clear(e.x, e.y, p.x, p.y); if (ready && !crowd && see && d < 430 && d > 60) { e.a = Math.atan2(dy, dx); return wind(); }
      const x = e.x, y = e.y; if (d < 180) this.walk(e, -dx || 1, -dy * 1.6, F.speed); else if (d > 340 || !see) this.walk(e, dx, dy, F.speed); if (d < 180 && Math.hypot(e.x - x, e.y - y) < .8 && ready && !crowd) { e.a = Math.atan2(dy, dx); return wind(); } if (d <= 340 || Math.abs(dx) > 6) face(); return;
    }
    // 무덤 사냥개: 달려들 거리까지 뛰어와 웅크린다. 쉬는 동안에는 둘레를 돈다
    if (e.k === 2) {
      if (ready && !crowd && d < 150) { e.a = Math.atan2(dy, dx); e.len = SIM.reach(2, e.x, e.y, e.a); if (e.len > 60) return wind(); }
      if (!ready && d < 190) { const s = e.id % 2 ? 1 : -1; this.walk(e, d < 110 ? -dx - dy * s : -dy * s, d < 110 ? -dy + dx * s : dx * s, F.speed * .55); face(); } else this.walk(e, dx, dy, F.speed); return;
    }
    if (Math.abs(dx) < 74 && Math.abs(dy) < 17) { face(); if (ready && !crowd) { wind(); e.z = { x: Math.round(e.x + e.f * F.ox), y: Math.round(e.y) }; } else if (Math.abs(dx) < 40) { this.walk(e, -dx, dy, F.stroll); face(); } return; }
    this.walk(e, dx - Math.sign(dx) * 50, dy, F.speed); if (Math.abs(dx) > 6) face();
  }
  // 화살과 덮치기: 어디서 어느 쪽으로 얼마나 가는지 모두에게 한 번만 알린다
  launch(e, T) { const len = SIM.reach(e.k, e.x, e.y, e.a); e.len = len; e.leap = Math.ceil(len / SIM.FOES[e.k].sp); const l = { id: ++this.next, k: e.k, x: e.x, y: e.y, a: e.a, len, t: T, by: e.id, done: new Map() }; this.lanes.push(l); this.ev.push(['b', l.id, l.k, R4(l.x), R4(l.y), Math.round(l.a * 1000) / 1000, len, T, e.id]); }
  // 맞는 사람의 화면에서 날아온 때로 판정한다. 화면에서 비켜 갔으면 맞지 않는다
  flying(T) {
    this.lanes = this.lanes.filter(l => { const F = SIM.FOES[l.k];
      for (const p of this.all()) { if (p.away || p.dead > 0) continue; const a = l.done.get(p.id) ?? 0, b = T - l.t - Math.min(15, p.lag || 0); if (a < 0 || b <= a) continue; l.done.set(p.id, b); const d = SIM.laneHits(l, a, b, p); if (d < 0) continue; const r = this.harm(p, F.dmg * (this.foes.find(e => e.id === l.by)?.ease || 1)); if (r) l.done.set(p.id, -1); if (r === 2 && l.k === 1) { l.len = Math.min(l.len, d); this.ev.push(['z', l.id, Math.round(d), p.id]); } }
      return T - l.t - 16 < l.len / F.sp; });
  }
  // 보스의 예고: 자리와 시각을 먼저 알리고, 그때가 되면 맞는 사람의 화면을 기준으로 판정한다. o.dmg가 0이면 보여 주기만 한다
  mark(e, o) { const z = { id: ++this.next, by: e.id, a: 0, dmg: 0, kind: 'slam', t: this.tick, ...o, done: new Set() }; z.x = Math.round(z.x); z.y = Math.round(z.y); z.a = Math.round(z.a * 1000) / 1000; this.zones.push(z); this.ev.push(['y', z.id, z.s, z.x, z.y, z.a, z.rx, z.ry, z.t, z.w, z.kind]); return z; }
  hush(e) { this.zones = this.zones.filter(z => { if (z.by !== e.id || this.tick >= z.t + z.w) return true; this.ev.push(['Y', z.id]); return false; }); }
  blasts(T) { this.zones = this.zones.filter(z => { const n = T - z.t - z.w; if (n < 0) return true; if (z.dmg) for (const p of this.all()) { if (p.away || p.dead > 0 || z.done.has(p.id) || n < Math.min(15, p.lag || 0)) continue; z.done.add(p.id); if (SIM.inZone(z, p)) this.harm(p, z.dmg); } return n < 16; }); }
  // 왕이 쓰러지면 부하도 함께 무너진다
  fall(e) { this.hush(e); this.lanes = []; for (const o of this.foes) if (o !== e && this.live(o)) { o.hp = 0; o.st = 4; o.t = this.tick; } }
  traps(T) { for (const [i, s] of this.map.spikes.entries()) for (const p of this.all()) { if (p.away || p.dead > 0 || !SIM.onSpike(s, p)) continue; const k = T - Math.min(15, p.lag || 0); if (SIM.spikeAt(s[4], k) !== 2 || p.spk > T) continue; if (this.harm(p, 14)) p.spk = T + 40; } }
  // 때린 사람이 보고 있던 때의 병사 위치
  seen(e, lag) { const t = this.tick - lag; for (let i = e.past.length - 1; i >= 0; i--) if (e.past[i][0] <= t) return { x: e.past[i][1], y: e.past[i][2], r: e.r }; return e.past.length ? { x: e.past[0][1], y: e.past[0][2], r: e.r } : e; }
  live(e) { return SIM.alive(e); }
  swing(p, A) {
    if (A.s) { this.ev.push(['k', p.id, A.s, A.i]); return castSkill(this, p, A); } this.ev.push(['a', p.id]); const crit = A.crit ? { crit: 1 } : undefined; if (!A.reach) { this.shots.push({ ...SIM.newShot(p, A), p, lag: p.lag || 0, got: [] }); return; }
    for (const e of this.foes) if (this.live(e) && SIM.slashHits(p, A, this.seen(e, p.lag || 0))) this.hurt(e, A.dmg, p, (A.push || 5) * p.f, crit);
  }
  fly() {
    this.shots = this.shots.filter(s => { for (let i = 0; i < 2; i++) { s.x += s.vx / 2; s.y += s.vy / 2; s.left -= Math.hypot(s.vx, s.vy) / 2; if (s.left <= 0 || SIM.wallAt(s.x, s.y)) return false; for (const e of this.foes) if (this.live(e) && !s.got.includes(e.id) && SIM.shotHits(s, this.seen(e, s.lag))) { s.got.push(e.id); this.hurt(e, s.A.dmg, s.p, Math.sign(s.vx) * 4, s.A.crit ? { crit: 1 } : undefined); if (s.A.el !== undefined) element(this, e, s.A.el, s.p); if (s.A.el === 2) for (const o of SIM.chain(e.x, e.y, this.foes.filter(o => o !== e && this.live(o)), 1, 140)) { this.hurt(o, s.A.dmg * .6, s.p, 0); element(this, o, 2, s.p); } if (s.A.splash) for (const o of this.foes) if (o !== e && this.live(o) && SIM.shotHits(s, this.seen(o, s.lag), s.A.splash)) { this.hurt(o, s.A.dmg * .5 | 0, s.p, Math.sign(o.x - s.x) * 4); if (s.A.el !== undefined) element(this, o, s.A.el, s.p); } if (!s.A.pierce) return false; } } return true; });
  }
  // o: crit 치명타, soft 밀리거나 움찔하지 않는 피해
  hurt(e, dmg, p, push, o = {}) {
    if (!this.live(e)) return; const m = (e.mark > this.tick ? 1.3 : 1) * (e.st === 6 ? 1.3 : 1), d = Math.max(1, Math.round(dmg * m * (o.crit ? 1.6 : 1) * (.92 + Math.random() * .16))); this.note(p, 0, Math.min(e.hp, d)); e.hp = Math.max(0, e.hp - d); this.ev.push(o.crit ? ['h', e.id, d, p.id, 1] : ['h', e.id, d, p.id]); if (p.c === 0 && !o.soft) p.g = Math.min(100, p.g + 5); if (!e.who) e.who = p.id; if (e.hp <= 0) { this.cut(e); e.st = 4; e.t = this.tick; e.vx = e.k === 3 ? 0 : push * .35; this.kills++; if (e.k === 3) this.fall(e); return; } if (e.k === 3) return;
    if (e.st !== 2 && !o.soft) { e.vx = push * .28; if (e.st !== 3 && !(e.stunCool > this.tick)) { e.stun = this.tick + 7; e.stunCool = this.tick + 40; } }   // 칼을 든 동안에는 밀리지 않는다
  }
  // 멈추게 하기. ice면 얼음. 칼을 들고 있었다면 공격도 취소된다
  freeze(e, n, ice) { if (!this.live(e)) return; if (e.k === 3) { e.stag += n * .45; return; } this.cut(e); e.hold = Math.max(e.hold || 0, this.tick + n); e.ice = ice ? 1 : 0; }
  // 덮치던 사냥개가 멈추면 그 자리에서 끝난다
  cut(e) { if (e.k === 2 && e.st === 3) for (const l of this.lanes) if (l.by === e.id) l.len = Math.min(l.len, (this.tick - l.t) * SIM.FOES[2].sp); }
  // 타원 안의 적들. 때린 사람이 보던 때의 위치로 찾는다
  within(x, y, rx, ry, lag = 0) { return this.foes.filter(e => { if (!this.live(e)) return false; const s = this.seen(e, lag), b = e.r || 0; return ((s.x - x) / (rx + 10 + b)) ** 2 + ((s.y - y) / (ry + 6 + b * .6)) ** 2 < 1; }); }
  later(n, f) { this.tasks.push({ t: this.tick + n, f }); }
  // 병사의 공격은 맞는 사람의 화면에서 내려친 순간의 위치로 판정한다. 보고 피했으면 피한 것이다
  judge(T) {
    this.due = this.due.filter(([t, id, z, by]) => { if (t > T) return true; const p = this.room.players.get(id); if (!p || p.away || p.dead > 0 || !SIM.strikeHits(z, p, 1.5)) return false; this.harm(p, F.dmg); return false; });
  }
  // 사람이 맞는다. 0 맞지 않는 상태, 1 회피, 2 맞음
  harm(p, dmg) {
    if (p.inv > 0 || SIM.airy(p, p.c)) return 0; const id = p.id; if (p.act === 2 || p.safe > 0) { this.ev.push(['m', id]); return 1; }
    let d = Math.round(dmg * (p.fury > 0 ? 1.25 : 1)); if (p.c === 0) p.g = Math.min(100, p.g + 10); if (p.sh > 0) { const s = Math.min(p.sh, d); p.sh -= s; d -= s; this.ev.push(['s', id, s]); if (!d) return 2; }
    p.hp = Math.max(0, p.hp - d); this.ev.push(['o', id, d]); this.note(p, 1, d); if (!p.hp) { p.dead = SIM.DOWN; p.res = 0; p.act = 0; p.m = 0; this.note(p, 2, 1); this.ev.push(['d', id]); } return 2;
  }
}
