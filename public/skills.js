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
export const gain = (p, n) => { p.g = Math.max(0, Math.min(100, p.g + n)); };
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
    if (S === 3) { for (const e of w.within(x0, y0, 270, 170, lag)) { e.who = p.id; e.taunt = w.tick + NEAR.taunt; } for (const q of folks()) { q.sh = Math.round(NEAR.shield * SIM.power(p.lv)); q.shT = w.tick + NEAR.shieldT; } }
    if (S === 4) for (const e of w.within(x0, y0, 72 * wide, 40 * wide, lag)) { const s = w.seen(e, lag), mid = Math.abs(s.x - x0) < 40 && Math.abs(s.y - y0) < 24; w.hurt(e, 50, p, mid ? 0 : Math.sign(e.x - x0) * 26); if (mid) w.freeze(e, NEAR.stun); }
    if (S === 5) {   // 앞이 무너지며 고리가 퍼지고, 용암이 4초 남는다
      const X = x0 + f * 96, got = once(), ring = (rx, ry, dmg) => { for (const e of w.within(X, y0, rx * wide, ry * wide, lag)) if (got(e)) { w.hurt(e, dmg, p, side(e, X) * 30); w.freeze(e, 20); } };
      ring(84, 46, 125); w.later(6, () => ring(150, 82, 100)); w.later(11, () => ring(215, 116, 80)); ground(120, 15, () => { for (const e of w.within(X, y0, 120 * wide, 64 * wide)) { w.hurt(e, 6, p, 0, { soft: 1 }); e.slow = w.tick + 18; } });
    }
  }
  if (p.c === 1) {
    const a = SIM.aimOf(p.aim);
    if (S === 1 && A.i === 12) for (const e of w.within(x0 + f * 56, y0, 66, 38, lag)) { w.hurt(e, 24, p, 60 * f); w.freeze(e, 10); }
    if (S === 1 && A.i < 12) { const b = a + ((A.i * 7 % 12) - 5.5) * .055; w.shots.push({ x: x0 + Math.cos(b) * 26, y: y0 + Math.sin(b) * 8, vx: Math.cos(b) * 22, vy: Math.sin(b) * 22, left: 215, A: { k: 'bullet', dmg: 8 }, p, lag, got: [] }); }
    if (S === 2) SIM.inLine(p, 480, 20, view()).forEach((s, i) => w.hurt(s.e, 38 * (1 + .25 * i), p, 10 * f, crit));
    if (S === 3) w.later(10, () => { for (const e of w.within(tx, ty, 66, 38, lag)) { w.hurt(e, 10, p, 0); w.freeze(e, NEAR.flash); } });
    if (S === 4) {   // 맞은 적에게서 가까운 적으로 네 번까지 튀는 탄. 맞을 때마다 표식이 남는다
      const s = SIM.inLine(p, 480, 28, view())[0], got = []; const hop = (e, X, Y, k) => { if (!w.live(e)) return; got.push(e); w.ev.push(['u', p.id, 'ric', Math.round(X), Math.round(Y), Math.round(e.x), Math.round(e.y)]); e.mark = w.tick + (k ? 100 : NEAR.mark); w.hurt(e, 18, p, 4 * f); const n = SIM.chain(e.x, e.y, w.foes.filter(o => w.live(o) && !got.includes(o)), 1, 260)[0]; if (n && k < 4) w.later(5, () => hop(n, e.x, e.y, k + 1)); }; if (s) hop(s.e, x0, y0, 0);
    }
    if (S === 5) for (const s of SIM.inLine(p, 820, 36, view())) w.hurt(s.e, s.e.hp < s.e.max * .35 ? 240 : 160, p, 30 * f, crit);
  }
  if (p.c === 2) {
    const burst = (rx, ry, dmg, k) => () => { for (const e of w.within(tx, ty, rx, ry, lag)) { w.hurt(e, dmg, p, 0); if (k !== undefined) element(w, e, k, p); } };
    if (S === 1) {   // 불기둥이 가까운 적을 따라 걸어 다닌다
      burst(42, 25, 35, 0)(); const q = { x: tx, y: ty }; let n = 0; w.ev.push(['u', p.id, 'flame', tx, ty, 1]); ground(90, 5, () => { const e = SIM.chain(q.x, q.y, w.foes.filter(o => w.live(o)), 1, 300)[0]; if (e) { const dx = e.x - q.x, dy = e.y - q.y, d = Math.hypot(dx, dy), v = Math.min(1, 13 / (d || 1)); q.x += dx * v; q.y += dy * v; } w.ev.push(['u', p.id, 'flame', Math.round(q.x), Math.round(q.y), 0]); if (++n % 3 === 0) for (const o of w.within(q.x, q.y, 44, 26)) { w.hurt(o, 7, p, 0); element(w, o, 0, p); } });
    }
    if (S === 2) { burst(78, 42, 25, 1)(); ground(75, 15, burst(78, 42, 4, 1)); }
    if (S === 3) SIM.chain(x0, y0, view(), 4).forEach((s, i) => { w.hurt(s.e, 32 - i * 4, p, 0); element(w, s.e, 2, p); w.freeze(s.e, 8); });
    if (S === 4) for (const q of folks()) if (Math.hypot(q.x - x0, (q.y - y0) * 1.4) < 340) { const g = Math.min(Math.round(28 * SIM.power(p.lv)), SIM.hpOf(q.c, q.lv) - q.hp); if (g > 0) { q.hp += g; w.ev.push(['g', q.id, g]); } }
    if (S === 5) { w.later(8, burst(125, 66, 45, 0)); w.later(18, burst(125, 66, 45, 1)); w.later(28, burst(125, 66, 45, 2)); w.later(38, burst(135, 72, 50)); }
  }
  if (p.c > 2) MORE[p.c](w, p, A, { lag, f, S, i: A.i, x0, y0, tx, ty, a: SIM.aimOf(p.aim), folks, view, ground, box: (x, y, rx, ry) => w.within(x, y, rx, ry, lag) });
}
const once = () => { const s = new Set(); return e => !s.has(e) && !!s.add(e); }, side = (e, x) => Math.sign(e.x - x) || 1;
const MORE = {
  // 사령술사
  3(w, p, A, { f, S, i, x0, y0, tx, ty, folks, view, ground, box }) {
    const mine = w.pals.filter(q => q.by === p.id);
    if (S === 1) { const n = p.g >= 60 ? 3 : p.g >= 30 ? 2 : 1; p.g -= Math.min(p.g, n * 20); w.pals = w.pals.filter(q => q.by !== p.id); for (let k = 0; k < n; k++) { const q = { id: ++w.next, by: p.id, n: k, x: x0, y: y0, f, hit: 0, cool: 0, born: w.tick, end: w.tick + 600 }; SIM.hop(q, f * (26 + k * 16), (k - 1) * 30); w.pals.push(q); } }
    if (S === 2) ground(150, 10, () => { for (const e of box(tx, ty, 84, 46)) { e.slow = w.tick + 20; e.weak = w.tick + 20; if ((w.tick / 10 | 0) % 3 === 0) w.hurt(e, 6, p, 0, { soft: 1 }); } });
    if (S === 3) { const s = view().map(s => [Math.hypot(s.x - x0, (s.y - y0) * 1.4), s.e]).filter(q => q[0] < 300).sort((a, b) => a[0] - b[0])[0]; if (s) { w.hurt(s[1], 14, p, 0, { soft: 1 }); w.ev.push(['u', p.id, 'drain', Math.round(s[1].x), Math.round(s[1].y)]); const L = folks(), low = L.filter(q => q !== p).sort((a, b) => a.hp / SIM.hpOf(a.c, a.lv) - b.hp / SIM.hpOf(b.c, b.lv))[0]; for (const q of [p, low]) if (q) { const g = Math.min(Math.round(6 * SIM.power(p.lv)), SIM.hpOf(q.c, q.lv) - q.hp); if (g > 0) { q.hp += g; w.ev.push(['g', q.id, g]); } } } }
    if (S === 4) { w.pals = w.pals.filter(q => q.by !== p.id); for (const q of mine) { w.ev.push(['u', p.id, 'bone', Math.round(q.x), Math.round(q.y)]); for (const e of w.within(q.x, q.y, 84, 48)) w.hurt(e, 36, p, side(e, q.x) * 20); } if (!mine.length) for (const e of box(x0, y0, 80, 46)) w.hurt(e, 24, p, side(e, x0) * 20); }
    if (S === 5) { const ok = once(); for (let k = 0; k < 15; k++) w.later(k * 2, () => { for (const e of box(x0 + f * (20 + k * 30), y0, 34, 84)) if (ok(e)) { w.hurt(e, 150, p, f * 30); e.slow = w.tick + 90; } }); }
  },
  // 소울이터
  4(w, p, A, { f, S, x0, y0, tx, ty, a, view, box }) {
    if (S === 1) for (const e of box(x0 + f * 44, y0, 62, 34)) w.hurt(e, 46, p, 4 * f);
    if (S === 2) { const out = once(), back = once(), c = Math.cos(a), s = Math.sin(a); for (let k = 1; k <= 26; k++) w.later(k, () => { const d = 230 * Math.sin(k / 26 * Math.PI); for (const e of box(x0 + c * d, y0 + s * d, 34, 24)) if ((k < 14 ? out : back)(e)) w.hurt(e, 24, p, (k < 14 ? 6 : -10) * Math.sign(c || 1)); }); }
    if (S === 3) { const s = view().sort((q, r) => Math.hypot(q.x - tx, q.y - ty) - Math.hypot(r.x - tx, r.y - ty))[0]; if (s && Math.hypot(s.x - tx, s.y - ty) < 90) { w.hurt(s.e, 12, p, 0); s.e.brand = { p, t: w.tick + 180, sum: 0 }; } }
    if (S === 4) { const n = new Map(); for (let k = 0; k < 5; k++) w.later(k * 3, () => { for (const e of box(x0 - f * (150 - k * 38), y0, 46, 38)) if ((n.get(e) || 0) < 3) { n.set(e, (n.get(e) || 0) + 1); w.hurt(e, 24, p, 0); w.freeze(e, 9); e.lift = w.tick + 9; } }); }   // 지나온 길에 초승달이 차례로 솟는다
    if (S === 5) for (const e of box(x0 + f * 40, y0, 230, 118)) { const kill = e.k !== 3 && e.hp < e.max * .25; if (kill) w.ev.push(['u', p.id, 'reap', Math.round(e.x), Math.round(e.y)]); w.hurt(e, kill ? e.hp + 50 : 155, p, side(e, x0) * -14, kill ? { raw: 1, crit: 1 } : {}); }
    if (S === 6) for (const e of box(x0, y0, 70, 40)) w.hurt(e, 14, p, side(e, x0) * 16);
  },
  // 디멘션 워커
  5(w, p, A, { f, S, i, x0, y0, tx, ty, folks, ground, box }) {
    const T = w.tick;
    if (S === 1) ground(150, 5, () => { const L = box(tx, ty, 108, 58); for (const e of L) e.slow = w.tick + 12; if (L.length && w.tick % 30 < 5) gain(p, 4); if (w.tick % 30 < 5) for (const e of L) w.hurt(e, 5, p, 0, { soft: 1 }); for (const q of folks()) if (((q.x - tx) / 108) ** 2 + ((q.y - ty) / 58) ** 2 < 1) for (let k = 0; k < 5; k++) if (q.cs[k] > 3) q.cs[k] -= 3; });
    if (S === 2) { for (const e of box(tx, ty, 190, 100)) { if (e.k !== 3) { w.freeze(e, 16); e.vx = (tx + (e.id % 5 - 2) * 12 - e.x) * .27; e.vy = (ty + (e.id % 3 - 1) * 10 - e.y) * .27; gain(p, 6); } } w.later(14, () => { for (const e of w.within(tx, ty, 72, 42)) w.hurt(e, 30, p, 0, { soft: 1 }); }); }
    if (S === 3) { const far = p.g >= 50; if (far) p.g -= 50; for (const q of folks()) { const h = (q.past || []).slice(far ? 0 : -6), g = Math.min(SIM.hpOf(q.c, q.lv), Math.max(0, ...h)) - q.hp; if (g > 0) { q.hp += g; w.ev.push(['g', q.id, g]); } } }
    if (S === 4) { const x = x0 + f * 56, y = y0; w.rifts.push({ x, y, t: T + 75, n: 0, end: n => { w.ev.push(['u', p.id, 'rift', Math.round(x), Math.round(y), f]); const ok = once(); for (let k = 0; k < 9; k++) w.later(k, () => { for (const e of w.within(x + f * k * 38, y, 34, 34)) if (ok(e)) w.hurt(e, 34 + Math.min(4, n) * 26, p, f * 20); }); } }); }
    if (S === 5) { w.stopTime(p, 90); gain(p, 40); for (const e of box(x0, y0, 420, 240)) w.hurt(e, 75, p, 0); }
    if (S === 7) { const [a, b] = A.from; w.doors.push({ by: p.id, x0: a, y0: b, x1: p.x, y1: p.y, t: T + 120 }); w.ev.push(['u', p.id, 'door', a, b, p.x, p.y]); }
  },
  // 인파이터
  6(w, p, A, { f, S, i, x0, y0, box }) {
    if (S === 1) for (const e of box(x0 + f * 44, y0, 46, 28)) { w.hurt(e, 42, p, 6 * f); w.freeze(e, 38); e.lift = w.tick + 38; }
    if (S === 2) for (const e of box(x0 + f * 46, y0, 48, 28)) w.hurt(e, i < 7 ? 7 : 32, p, i < 7 ? 1 : 70 * f, { soft: i < 7 ? 1 : 0 });
    if (S === 4) { if (!i) p.haul = new Set(); const H = p.haul ||= new Set(); for (const e of box(x0 + f * (i < 6 ? 34 : 48), y0, i < 6 ? 50 : 64, i < 6 ? 32 : 38)) H.add(e); for (const e of H) if (!w.live(e)) H.delete(e); if (i < 6) { for (const e of H) { w.hurt(e, 5, p, 0, { soft: 1 }); w.freeze(e, 8); const d = (x0 + f * 104 - e.x) * f; if (e.k !== 3 && d > 0) SIM.shift(e, f * d, 0); } } else for (const e of H) { w.hurt(e, 36, p, 46 * f); w.freeze(e, 40); } }   // 앞의 적을 밀고 가다가 끝에서 돌려 찬다
    if (S === 5 && i < 3) for (const e of box(x0 + f * 48, y0, 62, 34)) { w.hurt(e, 15, p, 2 * f); w.freeze(e, 12); }
    if (S === 5 && i === 3) { const ok = once(); for (let k = 0; k < 8; k++) w.later(k, () => { for (const e of box(x0 + f * (40 + k * 32), y0, 30, 34)) if (ok(e)) w.hurt(e, (k < 3 ? 95 : 85) + (A.g || 0) * 1.1, p, 60 * f); }); }
  },
  // 호크아이
  7(w, p, A, { lag, f, S, i, x0, y0, tx, ty, a, ground, box }) {
    if (S === 1) for (const d of [-.24, 0, .24]) w.shots.push({ x: x0 + Math.cos(a + d) * 26, y: y0 + Math.sin(a + d) * 8, vx: Math.cos(a + d) * 21, vy: Math.sin(a + d) * 21, left: 430, A: { k: 'arrow', dmg: 26, pierce: 1 }, p, lag, got: [] });
    if (S === 2) ground(78, 13, () => { for (const e of box(tx, ty, 78, 44)) { w.hurt(e, 9, p, 0, { soft: 1 }); e.slow = w.tick + 40; w.freeze(e, 6); } });
    if (S === 3) w.later(7, () => { for (const e of w.within(tx, ty, 46, 28)) { w.hurt(e, 40, p, 4 * f); e.blind = w.tick + 120; } });
    if (S === 4) { w.traps2 = w.traps2.filter(t => t.p !== p); w.traps2.push({ x: tx, y: ty, p, on: w.tick + 12, t: w.tick + 450 }); }
    if (S === 5) {   // 매를 타고 떠올라 화살 일곱을 나눠 쏘고, 마지막에 큰 매가 내리꽂힌다
      const L = w.foes.filter(e => w.live(e)).map(e => [Math.hypot(e.x - x0, (e.y - y0) * 1.4), e]).filter(q => q[0] < 640).sort((q, r) => q[0] - r[0]).map(q => q[1]), e = i < 7 ? L[i % (L.length || 1)] : L[0], x = Math.round(e ? e.x : x0 + f * (120 + i * 30)), y = Math.round(e ? e.y : y0), last = i === 7;
      w.ev.push(['u', p.id, last ? 'stoop' : 'dive', x, y]); w.later(last ? 9 : 4, () => { for (const o of w.within(x, y, last ? 135 : 40, last ? 74 : 26)) { w.hurt(o, last ? 95 + p.g * .3 : 17, p, last ? side(o, x) * 30 : 0); if (last) w.freeze(o, 30); } });
    }
    if (S === 6) { if (w.open === 1 && SIM.ROOMS[w.at + 1]) { const R = SIM.ROOMS[w.at + 1], n = Math.max(1, w.all().filter(q => !q.away).length), sum = [0, 0, 0]; for (const [one, four] of R.groups) one.forEach((v, k) => { sum[k] += Math.round(v + (four[k] - v) * (n - 1) / 3); }); w.ev.push(['i', R.boss ? 1 : 0, ...sum]); } for (const e of w.foes) if (w.live(e)) e.spy = w.tick + 240; }
    if (S === 7) for (const e of box(x0 + f * 40, y0, 46, 26)) w.hurt(e, 16, p, 14 * f);
  },
  // 블레이드. w 0은 백아, 1은 흑요
  8(w, p, A, { f, S, i, x0, y0, a, box }) {
    const k = A.twice ? .6 : 1, hit = (L, d, push, wp) => { for (const e of L) w.hurt(e, d * k, p, push, { w: wp, twice: A.twice }); };
    if (S === 1) hit(i ? box(x0 + f * 52, y0, 62, 28) : box(x0 + f * 18, y0, 62, 30), [30, 10, 14][i], i === 2 ? 14 * f : 0, 0);
    if (S === 2) { const ok = once(), b = a + [-.34, .34, 0][i], C = Math.cos(b), D = Math.sin(b); for (let q = 0; q < 11; q++) w.later(q, () => { hit(box(x0 + C * (36 + q * 24), y0 + D * (36 + q * 24), 28, 28).filter(ok), i < 2 ? 18 : 28, 10 * f, 1); }); }   // 검기 셋이 세 방향으로
    if (S === 3) { const L = box(x0 + f * 48, y0, 56, 32); hit(L, 26, i * 10 * f, i); for (const e of L) e.weak = w.tick + 150; }
    if (S === 4) hit(box(x0, y0, 102, 56), 15, 2, i % 2);
    if (S === 5) { for (let q = 0; q < 10; q++) w.later(q * 3, () => hit(w.within(x0, y0, 215, 112), 13, 0, q % 2)); w.later(32, () => hit(w.within(x0, y0, 225, 118), 48, 18 * f, 1)); }
    if (S === 6) hit(box(x0 + f * 30, y0, 50, 28), 8, 4 * f, p.mode);
    if (S === 7) p.bait = { x: x0, y: y0, t: w.tick + 45 };
  },
  // 견습 전사: 앞의 땅을 내려친다
  10(w, p, A, { f, x0, y0, box }) { for (const e of box(x0 + f * 52, y0, 66, 38)) { w.hurt(e, 44, p, f * 10); w.freeze(e, 22); } },
  // 견습 마법사: 멀리 있는 자리를 터뜨린다
  11(w, p, A, { tx, ty, box }) { for (const e of box(tx, ty, 62, 36)) w.hurt(e, 42, p, side(e, tx) * 12); },
  // 견습 검사: 검기를 날린다
  12(w, p, A, { f, x0, y0, box }) { const ok = once(); for (let q = 0; q < 9; q++) w.later(q, () => { for (const e of box(x0 + f * (40 + q * 22), y0, 28, 32)) if (ok(e)) w.hurt(e, 40, p, 14 * f); }); },
  // 견습 헌터: 꿰뚫는 화살
  13(w, p, A, { lag, x0, y0, a }) { w.shots.push({ x: x0 + Math.cos(a) * 26, y: y0 + Math.sin(a) * 8, vx: Math.cos(a) * 26, vy: Math.sin(a) * 26, left: 520, A: { k: 'arrow', dmg: 48, pierce: 1 }, p, lag, got: [] }); },
  // 웨펀마스터. w 0은 환도, 1은 대검
  9(w, p, A, { f, S, x0, y0, tx, ty, box }) {
    if (S === 1) { const L = box(x0 - f * 40, y0, 92, 32); for (const e of L) w.freeze(e, 12); w.later(9, () => { for (const e of L) if (w.live(e)) { w.hurt(e, 54, p, 4 * f, { w: 0 }); w.ev.push(['u', p.id, 'cut', Math.round(e.x), Math.round(e.y)]); } }); }   // 검을 거둔 뒤에야 베인다
    if (S === 2) { w.later(8, () => { for (const e of w.within(tx, ty, 64, 38)) { w.hurt(e, 40, p, 0, { w: 1 }); w.freeze(e, 36); } }); w.later(36, () => { const ok = once(); w.ev.push(['u', p.id, 'back', tx, ty]); for (let k = 0; k <= 8; k++) w.later(k, () => { for (const e of w.within(tx + (p.x - tx) * k / 8, ty + (p.y - ty) * k / 8, 38, 28)) if (ok(e)) w.hurt(e, 26, p, 0, { w: 1 }); }); }); }   // 던져 꽂은 대검이 돌아오며 한 번 더 벤다
    if (S === 4) for (let k = 0; k < 5; k++) w.later(14 + k * 6, () => { const e = w.foes.filter(e => w.live(e) && Math.hypot(e.x - p.x, (e.y - p.y) * 1.4) < 320).sort((a, b) => Math.hypot(a.x - p.x, a.y - p.y) + (a.wisp || 0) * 40 - Math.hypot(b.x - p.x, b.y - p.y) - (b.wisp || 0) * 40)[0]; if (!e) return; e.wisp = (e.wisp || 0) + 1; w.ev.push(['u', p.id, 'wisp', Math.round(e.x), Math.round(e.y), k]); w.later(8, () => w.hurt(e, 14, p, 0)); });
    if (S === 5) { for (let k = 0; k < 9; k++) w.later(k * 4, () => { const L = w.foes.filter(e => w.live(e) && Math.abs(e.x - x0) < 330), e = L.length ? L[k % L.length] : { x: x0 + f * 90 + (k % 3 - 1) * 60, y: y0 + (k % 3 - 1) * 20 }, x = Math.round(e.x), y = Math.round(e.y); w.ev.push(['u', p.id, 'sword', x, y]); w.later(7, () => { for (const o of w.within(x, y, 50, 30)) w.hurt(o, 30, p, 0, { w: k % 2 }); }); }); }
    if (S === 6) for (const e of box(x0, y0, 92, 48)) w.hurt(e, 14, p, side(e, x0) * 12, { w: p.mode });
  },
};
