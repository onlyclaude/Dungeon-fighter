// 첫 보스, 재의 왕 벨가르. 모든 공격은 0.8초(24칸) 이상 먼저 보여 준다. 서버만 정한다
import { SIM } from './sim.js';
const F = SIM.FOES[3];
// 상태 st: 1 걷기, 2 예고, 3 공격 뒤 빈틈, 4 쓰러짐, 5 나타남, 6 그로기, 7 울부짖음. mv는 지금 하는 공격
export function wake(w) {
  const R = w.map, n = Math.max(1, w.all().filter(p => !p.away).length), soft = 1 - .12 * Math.min(3, w.tries || 0), mini = R.boss === 2, hp = Math.round(F.hp * (mini ? .44 : n) * soft);   // 이 방에서 전멸할 때마다 조금 약해진다(세 번까지)
  w.wave++; w.foes.push({ id: ++w.next, k: 3, r: F.r, x: R.ox + R.w / 2, y: 130, mini: mini ? 1 : 0, f: 1, st: 5, t: w.tick, hp, max: hp, vx: 0, vy: 0, who: 0, past: [], z: null, goal: null, side: 0, a: 0, mv: 0, ph: 1, ease: (mini ? .9 : n === 1 ? .8 : 1) * soft, stag: 0, last: '' }); w.ev.push(['w', w.wave, 1]);
}
const MV = ['', 'slam', 'spin', 'ring', 'rush', 'rain', 'bolt'];                   // 보내는 번호
export function king(w, e, ps, T) {
  const n = T - e.t, set = st => { e.st = st; e.t = T; }, ph = e.mini ? e.hp / e.max > .5 ? 1 : 2 : e.hp / e.max > .65 ? 1 : e.hp / e.max > .3 ? 2 : 3, slow = e.slow > T ? .75 : 1;
  if (e.st === 5) { if (n > 62) { set(1); e.cool = T + 20; } return; }
  if (e.st === 6) { if (n >= 100) { set(1); e.stag = 0; e.cool = T + 18; } return; }
  if (e.st === 7) { if (n >= 48) { set(1); e.cool = T + 14; } return; }
  // 체력이 65%, 30% 아래로 내려가면 울부짖고 부하를 부른다
  if (ph > e.ph && !(e.st === 3 && e.mv === 4 && n <= e.leap)) { e.ph = ph; w.hush(e); e.mv = 0; e.then = 0; set(7); const k = w.folks().length; e.mini ? (w.pour(0, 1), w.pour(1, 1)) : ph === 2 ? w.pour(2, 1 + Math.ceil(k / 2)) : w.pour(1, 1 + (k > 2 ? 1 : 0)); w.ev.push(['e', e.id, ph]); w.mend(.2); return; }
  if (e.stag >= 100) { w.hush(e); e.mv = 0; e.then = 0; set(6); w.ev.push(['j', e.id]); return; }
  if (e.stag > 0) e.stag = Math.max(0, e.stag - .06);
  if (e.st === 2) {
    if (e.mv === 5 && n % 17 === 1 && n < e.wind - 26) { const at = ps.length ? ps : []; for (const p of at) w.mark(e, { s: 0, x: p.x, y: p.y, rx: 58, ry: 34, w: 30, dmg: 24 * e.ease, kind: 'rain' }); if (e.ph > 1 || !at.length) { const R = w.map; w.mark(e, { s: 0, x: R.ox + 200 + Math.random() * (R.w - 400), y: 60 + Math.random() * 340, rx: 58, ry: 34, w: 30, dmg: 24 * e.ease, kind: 'rain' }); } }
    if (n < e.wind) return; set(3);
    if (e.mv === 4) { const len = SIM.reach(3, e.x, e.y, e.a), c = Math.cos(e.a), s = Math.sin(e.a), u = e.x + c * (len + 8) - w.map.ox, v = e.y + s * (len + 8); e.wall = w.map.solids.some(([k, x, y, W, D]) => k === 'pillar' && Math.abs(u - x) < W / 2 + 26 && v > y - D - 18 && v < y + 18); e.len = len; w.launch(e, T); e.rest = e.leap + 26; }
    if (e.mv === 6) for (const a of e.dirs) { const l = { k: 4, x: e.x, y: e.y, a, id: e.id, len: 0 }; w.launch(l, T); }
    return;
  }
  if (e.st === 3) {
    if (e.mv === 4 && n <= e.leap) { const v = Math.min(F.sp, e.len - F.sp * (n - 1)); SIM.shift(e, Math.cos(e.a) * v, Math.sin(e.a) * v); if (n === e.leap && e.wall) { e.stag = 100; w.ev.push(['q', e.id]); } return; }
    if (n < e.rest) return; if (e.then) { const m = e.then; e.then = 0; return begin(w, e, m, ps, T); } set(1); e.mv = 0; e.cool = T + [0, 36, 26, 17][e.ph] + (e.mini ? 2 : 0) + Math.random() * 14 | 0; return;
  }
  let p = ps.find(q => q.id === e.who); if (p && e.taunt > T) ; else if (!p || (T + e.id) % 90 === 0) { p = null; let b = 1e9; for (const q of ps) { const d = Math.hypot(q.x - e.x, (q.y - e.y) * 1.4) + Math.random() * 200; if (d < b) { b = d; p = q; } } e.who = p ? p.id : 0; } if (!p) return;
  const dx = p.x - e.x, dy = p.y - e.y, d = Math.hypot(dx, dy * 1.4); if (Math.abs(dx) > 10) e.f = dx > 0 ? 1 : -1;
  if (!(e.cool > T)) {
    const near = ps.filter(q => Math.hypot(q.x - e.x, (q.y - e.y) * 1.4) < 170).length, W = { slam: d < 190 ? 5 : 0, spin: near ? 2 + near : 0, rush: d > 170 ? 5 : 1, rain: d > 130 ? 3 : 1.5, bolt: e.ph > 1 && !e.mini ? 3 : 0 }; delete W[e.last]; let r = Math.random() * Object.values(W).reduce((a, b) => a + b, 0), m = 'rain'; for (const k in W) { r -= W[k]; if (r <= 0) { m = k; break; } }
    return begin(w, e, m, ps, T);
  }
  if (d > 105) { const l = Math.hypot(dx, dy) || 1, x = e.x, y = e.y, v = F.speed * slow * (1 + .12 * (e.ph - 1)); let ux = dx / l * v, uy = dy / l * v * .75; if (e.side) { const s = Math.sign(e.side); e.side -= s; [ux, uy] = Math.abs(dx) > Math.abs(dy) ? [ux * .2, s * v * .75] : [s * v, uy * .2]; } SIM.shift(e, ux, uy); if (!e.side && Math.hypot(e.x - x, e.y - y) < v * .3) e.side = (Math.random() < .5 ? -1 : 1) * 22; }
}
function begin(w, e, m, ps, T) {
  const p = ps.find(q => q.id === e.who) || ps[0]; if (!p) return; e.st = 2; e.t = T; e.last = m; e.mv = MV.indexOf(m); e.side = 0; const dx = p.x - e.x, dy = p.y - e.y; if (m !== 'ring' && Math.abs(dx) > 6) e.f = dx > 0 ? 1 : -1; e.a = Math.atan2(dy, dx); e.then = 0;
  if (m === 'slam') { const y = e.y + Math.max(-26, Math.min(26, dy)); e.wind = 30; e.rest = 30; w.mark(e, { s: 0, x: e.x + e.f * 98, y, rx: 100, ry: 50, w: 30, dmg: 34 * e.ease, kind: 'slam' }); if (e.ph === 3) w.mark(e, { s: 1, x: e.x + e.f * 110, y, a: e.f > 0 ? 0 : Math.PI, rx: 470, ry: 26, w: 44, dmg: 24 * e.ease, kind: 'crack' }); }
  if (m === 'spin') { e.wind = 32; e.rest = e.ph > 1 ? 8 : 24; w.mark(e, { s: 0, x: e.x, y: e.y, rx: 172, ry: 94, w: 32, dmg: 28 * e.ease, kind: 'spin' }); if (e.ph > 1) e.then = 'ring'; }
  // 가까이가 안전한 고리: 회전 베기 뒤에 이어서 나온다
  if (m === 'ring') { e.wind = 30; e.rest = 26; w.mark(e, { s: 2, x: e.x, y: e.y, rx: 460, ry: 250, a: .32, w: 30, dmg: 26 * e.ease, kind: 'ring' }); }
  if (m === 'rush') { e.wind = 33; w.mark(e, { s: 1, x: e.x, y: e.y, a: e.a, rx: SIM.reach(3, e.x, e.y, e.a), ry: 32, w: 33, kind: 'rush' }); }
  if (m === 'rain') { e.wind = 28 + 17 * (e.ph + 1); e.rest = 14; }
  if (m === 'bolt') { e.wind = 36; e.rest = 20; const n = e.ph === 3 ? 12 : 8; e.dirs = Array.from({ length: n }, (_, i) => e.a + i * 6.2832 / n); for (const a of e.dirs) w.mark(e, { s: 1, x: e.x, y: e.y, a, rx: SIM.reach(4, e.x, e.y, a), ry: 9, w: 36, kind: 'bolt' }); }
}
