// 갑옷 병사와 피해 판정. 서버만 정한다(혼자 연습할 때는 기기 안의 서버가 한다).
import { SIM } from './sim.js';
import { castSkill, element } from './skills.js';
const F = SIM.FOE, LOOK = 440, MEM = 24;
// 병사의 상태: 0 서성임, 1 쫓기, 2 칼 들기(예고), 3 내려친 뒤 빈틈, 4 쓰러짐, 5 나타나는 중
export class Battle {
  constructor(room) { this.room = room; this.foes = []; this.shots = []; this.due = []; this.ev = []; this.wave = 0; this.next = 0; this.calm = 90; this.kills = 0; this.tasks = []; }
  get tick() { return this.room.tick; }
  folks() { return [...this.room.players.values()].filter(p => !p.away && !(p.dead > 0)); }
  spawn() {
    const ps = [...this.room.players.values()].filter(p => !p.away), n = Math.max(1, ps.length); this.wave++; const count = Math.min(8, 2 + n + Math.floor((this.wave - 1) / 2)), hp = Math.round(F.hp * (1 + .3 * (n - 1)) * (1 + .08 * (this.wave - 1)));
    for (let i = 0; i < count; i++) { let x = 0, y = 0; for (let k = 0; k < 40; k++) { x = 90 + Math.random() * (SIM.ROOM.w - 180); y = 40 + Math.random() * (SIM.ROOM.d - 70); if (!SIM.hitAt(x, y) && ps.every(p => Math.hypot(p.x - x, p.y - y) > 210) && this.foes.every(e => Math.hypot(e.x - x, e.y - y) > 60)) break; } this.foes.push({ id: ++this.next, x: Math.round(x), y: Math.round(y), f: x < SIM.ROOM.w / 2 ? 1 : -1, st: 5, t: this.tick + i * 5, hp, max: hp, vx: 0, vy: 0, who: 0, past: [], z: null, goal: null, side: 0 }); }
    this.ev.push(['w', this.wave, count]);
  }
  step() {
    const ps = this.folks(), T = this.tick; for (const p of this.room.players.values()) { if (p.inv > 0) p.inv--; if (p.dead > 0 && !p.away && --p.dead === 0) this.revive(p); }
    if (!this.foes.length && ps.length && --this.calm <= 0) this.spawn();
    for (const e of this.foes) this.think(e, ps, T); for (const e of this.foes) { e.past.push([T, e.x, e.y]); if (e.past.length > MEM) e.past.shift(); }
    this.tasks = this.tasks.filter(t => t.t > T || (t.f(), false)); for (const e of this.foes) if (e.burn && this.live(e) && T >= e.burn.next) { const b = e.burn; b.next = T + 15; if (--b.n <= 0) e.burn = null; this.hurt(e, 4, b.p, 0, { soft: 1 }); }
    for (const p of this.room.players.values()) if (p.sh > 0 && T > p.shT) p.sh = 0; this.fly(); this.judge(T); const n = this.foes.length; this.foes = this.foes.filter(e => e.st !== 4 || T - e.t < 34);
    if (n && !this.foes.length) { this.calm = 90; for (const p of this.room.players.values()) if (!(p.dead > 0)) { const h = SIM.KIT[p.c].hp, g = Math.min(h - p.hp, Math.round(h * .4)); if (g > 0) { p.hp += g; this.ev.push(['g', p.id, g]); } } this.ev.push(['c', this.wave]); }
  }
  revive(p) { const [x, y] = SIM.ROOM.spawn[p.slot]; Object.assign(p, { x, y, hp: SIM.KIT[p.c].hp, act: 0, at: 0, dead: 0, inv: 60, sh: 0, fury: 0 }); this.ev.push(['r', p.id]); }
  walk(e, dx, dy, sp) {
    const l = Math.hypot(dx, dy) || 1, x = e.x, y = e.y; if (e.slow > this.tick) sp *= .5; let ux = dx / l * sp, uy = dy / l * sp * .75; if (e.side) { const s = Math.sign(e.side); e.side -= s; [ux, uy] = Math.abs(dx) > Math.abs(dy) ? [ux * .2, s * sp * .75] : [s * sp, uy * .2]; }
    for (const o of this.foes) if (o !== e && o.st !== 4) { const ox = e.x - o.x, oy = (e.y - o.y) * 1.5, q = Math.hypot(ox, oy); if (q < 46) { ux += ox / (q || 1) * .9; uy += oy / (q || 1) * .6; } }
    SIM.shift(e, ux, uy); if (Math.hypot(e.x - x, e.y - y) < sp * .3 && !e.side) e.side = (Math.random() < .5 ? -1 : 1) * 16; if (Math.abs(dx) > 6) e.f = dx > 0 ? 1 : -1;
  }
  think(e, ps, T) {
    if (e.vx || e.vy) { SIM.shift(e, e.vx, e.vy); e.vx *= .72; e.vy *= .72; if (Math.abs(e.vx) < .4) e.vx = e.vy = 0; } if (e.st === 4) return; if (e.st !== 5 && T < e.hold) { if (e.st === 2 || e.st === 0) { e.st = 1; e.t = T; } return; } if (e.st === 5) { if (T - e.t > 24) { e.st = 0; e.t = T; } return; }
    if (e.st === 2) { if (T - e.t >= F.wind) { for (const p of this.room.players.values()) if (!p.away) this.due.push([T + Math.min(15, p.lag || 0), p.id, e.z, e.id]); e.st = 3; e.t = T; } return; }
    if (e.st === 3) { if (T - e.t < F.rest) return; e.st = 1; e.t = T; e.cool = T + 12 + Math.random() * 24 | 0; }
    if (e.stun > T) return; let p = ps.find(q => q.id === e.who); if (p && e.taunt > T) ; else if (!p || (T + e.id) % 30 === 0) { p = null; let b = LOOK; for (const q of ps) { const d = Math.hypot(q.x - e.x, (q.y - e.y) * 1.4) + this.foes.filter(o => o !== e && o.who === q.id).length * 40; if (d < b) { b = d; p = q; } } e.who = p ? p.id : 0; }
    if (!p) { if (e.st !== 0) { e.st = 0; e.t = T; } if (!e.goal || T > e.goal[2]) e.goal = [80 + Math.random() * (SIM.ROOM.w - 160), 40 + Math.random() * (SIM.ROOM.d - 70), T + 90 + Math.random() * 120, Math.random() < .5]; const dx = e.goal[0] - e.x, dy = e.goal[1] - e.y; if (e.goal[3] && Math.hypot(dx, dy) > 12) this.walk(e, dx, dy, F.stroll); return; }
    if (e.st !== 1) { e.st = 1; e.t = T; } const dx = p.x - e.x, dy = p.y - e.y, ready = !(e.cool > T), crowd = this.foes.filter(o => o !== e && o.st === 2 && o.who === p.id).length >= 2;
    if (Math.abs(dx) < 74 && Math.abs(dy) < 17) { e.f = dx >= 0 ? 1 : -1; if (ready && !crowd) { e.st = 2; e.t = T; e.side = 0; e.z = { x: Math.round(e.x + e.f * F.ox), y: Math.round(e.y) }; } else if (Math.abs(dx) < 40) this.walk(e, -dx, dy, F.stroll); if (e.st === 1) e.f = dx >= 0 ? 1 : -1; return; }
    this.walk(e, dx - Math.sign(dx) * 50, dy, F.speed); if (Math.abs(dx) > 6) e.f = dx > 0 ? 1 : -1;
  }
  // 때린 사람이 보고 있던 때의 병사 위치
  seen(e, lag) { const t = this.tick - lag; for (let i = e.past.length - 1; i >= 0; i--) if (e.past[i][0] <= t) return { x: e.past[i][1], y: e.past[i][2] }; return e.past.length ? { x: e.past[0][1], y: e.past[0][2] } : e; }
  live(e) { return e.st !== 4 && e.st !== 5; }
  swing(p, A) {
    if (A.s) { this.ev.push(['k', p.id, A.s, A.i]); return castSkill(this, p, A); } this.ev.push(['a', p.id]); const crit = A.crit ? { crit: 1 } : undefined; if (!A.reach) { this.shots.push({ ...SIM.newShot(p, A), p, lag: p.lag || 0, got: [] }); return; }
    for (const e of this.foes) if (this.live(e) && SIM.slashHits(p, A, this.seen(e, p.lag || 0))) this.hurt(e, A.dmg, p, (A.push || 5) * p.f, crit);
  }
  fly() {
    this.shots = this.shots.filter(s => { for (let i = 0; i < 2; i++) { s.x += s.vx / 2; s.y += s.vy / 2; s.left -= Math.hypot(s.vx, s.vy) / 2; if (s.left <= 0 || SIM.wallAt(s.x, s.y)) return false; for (const e of this.foes) if (this.live(e) && !s.got.includes(e.id) && SIM.shotHits(s, this.seen(e, s.lag))) { s.got.push(e.id); this.hurt(e, s.A.dmg, s.p, Math.sign(s.vx) * 4, s.A.crit ? { crit: 1 } : undefined); if (s.A.el !== undefined) element(this, e, s.A.el, s.p); if (s.A.el === 2) for (const o of SIM.chain(e.x, e.y, this.foes.filter(o => o !== e && this.live(o)), 1, 140)) { this.hurt(o, s.A.dmg * .6, s.p, 0); element(this, o, 2, s.p); } if (s.A.splash) for (const o of this.foes) if (o !== e && this.live(o) && SIM.shotHits(s, this.seen(o, s.lag), s.A.splash)) { this.hurt(o, s.A.dmg * .5 | 0, s.p, Math.sign(o.x - s.x) * 4); if (s.A.el !== undefined) element(this, o, s.A.el, s.p); } if (!s.A.pierce) return false; } } return true; });
  }
  // o: crit 치명타, soft 밀리거나 움찔하지 않는 피해
  hurt(e, dmg, p, push, o = {}) {
    if (!this.live(e)) return; const m = e.mark > this.tick ? 1.3 : 1, d = Math.max(1, Math.round(dmg * m * (o.crit ? 1.6 : 1) * (.92 + Math.random() * .16))); e.hp = Math.max(0, e.hp - d); this.ev.push(o.crit ? ['h', e.id, d, p.id, 1] : ['h', e.id, d, p.id]); if (p.c === 0 && !o.soft) p.g = Math.min(100, p.g + 5); if (!e.who) e.who = p.id; if (e.hp <= 0) { e.st = 4; e.t = this.tick; e.vx = push * .35; this.kills++; return; }
    if (e.st !== 2 && !o.soft) { e.vx = push * .28; if (e.st !== 3 && !(e.stunCool > this.tick)) { e.stun = this.tick + 7; e.stunCool = this.tick + 40; } }   // 칼을 든 동안에는 밀리지 않는다
  }
  // 멈추게 하기. ice면 얼음. 칼을 들고 있었다면 공격도 취소된다
  freeze(e, n, ice) { if (!this.live(e)) return; e.hold = Math.max(e.hold || 0, this.tick + n); e.ice = ice ? 1 : 0; }
  // 타원 안의 적들. 때린 사람이 보던 때의 위치로 찾는다
  within(x, y, rx, ry, lag = 0) { return this.foes.filter(e => { if (!this.live(e)) return false; const s = this.seen(e, lag); return ((s.x - x) / (rx + 10)) ** 2 + ((s.y - y) / (ry + 6)) ** 2 < 1; }); }
  later(n, f) { this.tasks.push({ t: this.tick + n, f }); }
  // 병사의 공격은 맞는 사람의 화면에서 내려친 순간의 위치로 판정한다. 보고 피했으면 피한 것이다
  judge(T) {
    this.due = this.due.filter(([t, id, z, by]) => { if (t > T) return true; const p = this.room.players.get(id); if (!p || p.away || p.dead > 0 || !SIM.strikeHits(z, p)) return false; if (p.inv > 0 || SIM.airy(p, p.c)) return false; if (p.act === 2 || p.safe > 0) { this.ev.push(['m', id]); return false; }
      let d = Math.round(F.dmg * (p.fury > 0 ? 1.25 : 1)); if (p.c === 0) p.g = Math.min(100, p.g + 10); if (p.sh > 0) { const s = Math.min(p.sh, d); p.sh -= s; d -= s; this.ev.push(['s', id, s]); if (!d) return false; } p.hp = Math.max(0, p.hp - d); this.ev.push(['o', id, d]); if (!p.hp) { p.dead = 150; p.act = 0; p.m = 0; this.ev.push(['d', id]); } return false; });
  }
}
