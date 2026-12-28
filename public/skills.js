// 스킬이 실제로 하는 일. 서버만 정한다. 화면 효과는 view.js가 같은 순간에 따로 그린다.
import { SIM } from './sim.js';
const NEAR = { stun: 45, flash: 60, mark: 150, slow: 60, taunt: 150, shield: 40, shieldT: 180 };
// 원소를 묻힌다: 0 불(화상), 1 얼음(느려짐), 2 번개. 다른 원소가 남아 있으면 반응이 터진다
export function element(w, e, k, p) {
  if (!w.live(e)) return; const T = w.tick; if (k === 0) e.burn = { n: 4, next: T + 15, p }; if (k === 1) e.slow = T + NEAR.slow; const old = e.el;
  if (old && old.t > T && old.k !== k && !(e.react > T)) {
    const kind = old.k + k; e.el = null; e.react = T + 45; w.ev.push(['x', e.id, kind]);           // 1 폭발(불+얼음), 2 감전(불+번개), 3 빙결(얼음+번개)
    if (kind === 1) for (const o of w.within(e.x, e.y, 52, 30)) w.hurt(o, 30, p, Math.sign(o.x - e.x) * 14);
    if (kind === 2) for (const o of w.within(e.x, e.y, 95, 52)) { w.hurt(o, o === e ? 18 : 12, p, 0); w.freeze(o, 14); }
    if (kind === 3) { w.freeze(e, 45, 1); w.hurt(e, 10, p, 0, { soft: 1 }); }
  } else e.el = { k, t: T + 120 };
}
// p가 스킬 A.s의 A.i번째 효과를 낸다
export function castSkill(w, p, A) {
  const lag = p.lag || 0, f = p.f, S = A.s, x0 = p.x, y0 = p.y, wide = p.fury > 0 ? 1.25 : 1, crit = A.crit ? { crit: 1 } : {}, [tx, ty] = SIM.spotOf(p), folks = () => [...w.room.players.values()].filter(q => !q.away && !(q.dead > 0)), view = () => w.foes.filter(e => w.live(e)).map(e => ({ ...w.seen(e, lag), e }));
  // 앞으로 차례차례 솟는 돌
  const rocks = (n, dmg, ry, push) => { const got = new Set(); for (let i = 0; i < n; i++) w.later(i * 1.5 | 0, () => { for (const e of w.within(x0 + f * (50 + i * 24), y0, 22 * wide, ry * wide, lag)) if (!got.has(e)) { got.add(e); w.hurt(e, dmg, p, push * f); } }); };
  // 한동안 남는 바닥
  const ground = (n, every, fn) => { for (let t = every; t <= n; t += every) w.later(t, fn); };
  if (p.c === 0) {
    if (S === 1) rocks(7, 45, 26, 12);
    if (S === 2) for (const e of w.within(x0, y0, 88 * wide, 46 * wide, lag)) w.hurt(e, 20, p, Math.sign(e.x - x0) * -4);
    if (S === 3) { for (const e of w.within(x0, y0, 270, 170, lag)) { e.who = p.id; e.taunt = w.tick + NEAR.taunt; } for (const q of folks()) { q.sh = NEAR.shield; q.shT = w.tick + NEAR.shieldT; } }
    if (S === 4) for (const e of w.within(x0, y0, 72 * wide, 40 * wide, lag)) { const s = w.seen(e, lag), mid = Math.abs(s.x - x0) < 40 && Math.abs(s.y - y0) < 24; w.hurt(e, 50, p, mid ? 0 : Math.sign(e.x - x0) * 26); if (mid) w.freeze(e, NEAR.stun); }
    if (S === 5) rocks(12, 150, 46, 40);
  }
  if (p.c === 1) {
    const a = SIM.aimOf(p.aim);
    if (S === 1) { const b = a + ((A.i * 7 % 12) - 5.5) * .055; w.shots.push({ x: x0 + Math.cos(b) * 26, y: y0 + Math.sin(b) * 8, vx: Math.cos(b) * 22, vy: Math.sin(b) * 22, left: 215, A: { k: 'bullet', dmg: 9 }, p, lag, got: [] }); }
    if (S === 2) SIM.inLine(p, 480, 20, view()).forEach((s, i) => w.hurt(s.e, 38 * (1 + .25 * i), p, 10 * f, crit));
    if (S === 3) w.later(10, () => { for (const e of w.within(tx, ty, 66, 38, lag)) { w.hurt(e, 10, p, 0); w.freeze(e, NEAR.flash); } });
    if (S === 4) { const s = SIM.inLine(p, 480, 28, view())[0]; if (s) { s.e.mark = w.tick + NEAR.mark; w.hurt(s.e, 18, p, 4 * f); } }
    if (S === 5) for (const s of SIM.inLine(p, 820, 36, view())) w.hurt(s.e, s.e.hp < s.e.max * .35 ? 240 : 160, p, 30 * f, crit);
  }
  if (p.c === 2) {
    const burst = (rx, ry, dmg, k) => () => { for (const e of w.within(tx, ty, rx, ry, lag)) { w.hurt(e, dmg, p, 0); if (k !== undefined) element(w, e, k, p); } };
    if (S === 1) { burst(42, 25, 35, 0)(); ground(75, 15, burst(46, 27, 7, 0)); }
    if (S === 2) { burst(78, 42, 25, 1)(); ground(75, 15, burst(78, 42, 4, 1)); }
    if (S === 3) SIM.chain(x0, y0, view(), 4).forEach((s, i) => { w.hurt(s.e, 32 - i * 4, p, 0); element(w, s.e, 2, p); w.freeze(s.e, 8); });
    if (S === 4) for (const q of folks()) if (Math.hypot(q.x - x0, (q.y - y0) * 1.4) < 340) { const g = Math.min(28, SIM.KIT[q.c].hp - q.hp); if (g > 0) { q.hp += g; w.ev.push(['g', q.id, g]); } }
    if (S === 5) { w.later(8, burst(125, 66, 45, 0)); w.later(18, burst(125, 66, 45, 1)); w.later(28, burst(125, 66, 45, 2)); w.later(38, burst(135, 72, 50)); }
  }
}
