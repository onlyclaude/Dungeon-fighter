// 기기 쪽 연결. 내 캐릭터는 누르는 즉시 움직이고(예측), 서버 답이 오면 맞춰 본다(보정).
// 다른 사람은 아주 조금 늦게 보여 주는 대신 두 위치 사이를 이어 부드럽게 그린다(보간).
import { SIM } from './sim.js';
const lim = (v, a, b) => Math.max(a, Math.min(b, v));
export class GameClient {
  constructor(link, name, cls) { this.link = link; this.name = name; this.cls = cls; this.id = 0; this.key = null; this.lv = 1; this.purse = null; this.me = null; this.prev = null; this.seq = 0; this.who = new Map(); this.peers = new Map(); this.err = [0, 0]; this.stat = { fix: 0, maxFix: 0, sent: 0, rtt: 0, back: 0 }; this.fresh(); link.onmessage = (s, now) => this.recv(JSON.parse(s), now); }
  fresh() { this.pend = []; this.out = []; this.snaps = []; this.off = null; this.jit = 0; this.play = null; this.last = 0; this.told = 0; this.srv = null; this.now = []; this.saved = null; this.world = { foes: [], ev: [], zones: [], pals: [], k: 0, stage: null }; this.end = null; }
  hello() { return { t: 'join', key: this.key, n: this.name, c: this.cls, lv: this.lv }; }
  send(o) { this.stat.sent++; this.link.send(JSON.stringify(o)); }
  // 던전을 끝낸 뒤 처음부터 다시
  again() { this.send({ t: 'again' }); }
  setClass(c) { this.cls = c; if (this.id) this.send({ t: 'me', c }); }
  body(r, o) { return { x: r[1], y: r[2], f: r[3], m: r[4], act: r[5], at: r[6], co: r[7], aim: r[8], hp: r[9], dead: r[10], sk: r[11], mode: r[12], sh: r[13], dst: r[15], res: r[16], ct: o[0], cd: o[1], dd: o[2], g: o[3], fury: o[4], crit: o[5], load: o[6], am: [...o[7]], cs: [...o[8]], ch: o[9], hot: o[10], ax: o[11], ay: o[12], tp: o[13], turn: o[14] }; }
  recv(m, now) {
    this.heard = now;
    if (m.t === 'hi') { // 처음이든 다시든, 서버가 기억하는 상태에서 시작한다
      const old = this.me; this.fresh(); this.id = m.id; this.key = m.key; if (m.c !== undefined) { this.cls = m.c; this.name = m.n; } this.ver = m.v; this.lv = m.lv || 1; this.seq = m.s; this.me = this.body(m.b, m.o); this.prev = { ...this.me }; if (m.back) this.stat.back++;
      this.err = [0, 0]; if (old && Math.hypot(old.x - this.me.x, old.y - this.me.y) < 300) this.err = [old.x - this.me.x, old.y - this.me.y];
    }
    if (m.t === 'who') this.who = new Map(m.p.map(([id, c, n, a, lv]) => [id, { c, n, away: a, lv }])); if (m.t === 'lv') { this.lv = m.lv; this.purse = m; if (m.dx || m.dg) this.now.push(['+', this.id, m.dx, m.dg]); return; } if (m.t === 'end') { this.end = m; this.saved = null; this.ticket = 0; } if (m.t === 'saved') { this.saved = m.ok; this.ticket = m.ticket || 0; } if (m.t === 'pong') this.stat.rtt = now - m.a; if (m.t !== 's') return;
    const T = m.k * SIM.STEP, d = now - T; if (this.off === null) this.off = d; this.jit += (Math.min(70, Math.abs(d - this.off)) - this.jit) * .05; this.off += (d - this.off) * (d < this.off ? .2 : .01);
    const L = this.snaps, S = { T, w: m.w, v: m.v, p: new Map(m.p.map(a => [a[0], a])), e: new Map(m.e.map(a => [a[0], a])), q: new Map((m.m || []).map(a => [a[0], a])) }; if (L.length && T - L[L.length - 1].T > 150) L.push({ ...L[L.length - 1], T: T - SIM.STEP * 2, v: [] }); L.push(S); while (L.length > 90) L.shift(); if (!this.told && this.play !== null) { this.told = 1; this.ping(now); }   // 들어오자마자 내 지연을 알려 준다
    for (const v of m.v) if (this.mine(v)) this.now.push(v);                         // 나와 관련된 일은 기다리지 않고 바로 보여 준다
    const s = S.p.get(this.id); if (!s || !this.me) return; while (this.pend.length && this.pend[0][0] <= m.a) this.pend.shift();
    const r = this.body(s, m.o), up = this.me.tp !== r.tp || this.me.dead > 0 && r.dead <= 0 || SIM.where(this.me.x) !== SIM.where(r.x); this.srv = { x: r.x, y: r.y }; for (const [, q] of this.pend) SIM.act(r, q, this.cls); const ex = this.me.x - r.x, ey = this.me.y - r.y, e = Math.hypot(ex, ey);
    if (e > .02 && !up) { this.stat.fix++; this.stat.maxFix = Math.max(this.stat.maxFix, e); this.prev.x -= ex; this.prev.y -= ey; if (e < 160) { this.err[0] += ex; this.err[1] += ey; } } if (up) { this.prev = { ...r }; this.err = [0, 0]; } this.me = r;
  }
  mine(v) { return v[0] === 'h' || v[0] === 'z' ? v[3] === this.id : 'omdrgsPL'.includes(v[0]) && v[1] === this.id; }
  // 1초에 30번: 입력을 바로 적용한다. 바뀌면 바로 보내고, 그대로면 두 칸씩 묶어 보낸다
  step(n, now) {
    if (!this.me) return null; if (this.link.dead || now - this.heard > 900) n = 0;                       // 서버 소식이 없으면 멈춰서, 나중에 크게 밀려나지 않게 한다
    this.prev = { ...this.me }; let A = null; const k = n & 0x1c07f;
    if (n || this.last || SIM.busy(this.me)) { this.seq++; const was = this.me.act; A = SIM.act(this.me, n, this.cls); this.rolled = was !== 2 && this.me.act === 2; this.pend.push([this.seq, n]); this.out.push(n); } else this.me.m = 0;
    if (this.out.length >= (k || this.last || this.me.act ? 2 : 8) || (this.out.length && k !== this.last)) { this.send({ t: 'in', s: this.seq - this.out.length + 1, k: this.eye(), d: this.out }); this.out = []; } this.last = k; return A;
  }
  // 지금 화면에 보이는 때(서버 칸 번호)
  eye() { return this.play === null ? 0 : Math.max(1, Math.round(this.play / SIM.STEP)); }
  // 살아 있다는 신호. 왕복 시간도 함께 잰다
  ping(now) { this.send({ t: 'ping', a: now, k: this.eye() }); }
  lag() { return 42 + this.jit * 3.2; }
  // 다른 사람을 그릴 시각. 소식이 늦으면 멈췄다가 조금 빠르게 재생해 따라잡는다. 그래서 순간 이동하지 않는다
  clock(now, dt) {
    const L = this.snaps, want = now - this.off - this.lag(), end = L[L.length - 1]; if (this.play === null || Math.abs(want - this.play) > 1500) this.play = want;
    this.play += dt * 1000 * (1 + lim((want - this.play) / 400, -.25, .35)); let busy = false; for (const [id, p] of end.p) if (id !== this.id && p[4]) busy = true; if (end.e.size) busy = true; if (busy) this.play = Math.min(this.play, end.T + 90); return this.play;
  }
  // alpha: 다음 계산까지 지난 비율, dt: 지난 화면부터 흐른 초
  view(now, alpha, dt) {
    const out = [], W = this.world; W.ev = this.now; this.now = []; if (!this.me) return out; const k = Math.exp(-dt * 11), me = this.me; this.err[0] *= k; this.err[1] *= k;
    out.push({ ...me, id: this.id, me: 1, x: this.prev.x + (me.x - this.prev.x) * alpha + this.err[0], y: this.prev.y + (me.y - this.prev.y) * alpha + this.err[1], c: this.cls, n: this.name, lv: this.lv });
    const L = this.snaps; if (!L.length) return out; const was = this.play, T = this.clock(now, dt); let i = L.length - 1; while (i > 0 && L[i].T > T) i--; const A = L[i], B = L[i + 1], N = B || A, over = B ? 0 : lim((T - A.T) / SIM.STEP, 0, 3), t = B ? lim((T - A.T) / (B.T - A.T), 0, 1) : 0;
    // 방금 지나간 시각에 있었던 일들
    if (was !== null && T - was < 1500) for (const s of L) if (s.T > was && s.T <= T) for (const v of s.v) if (!this.mine(v) && !('ak'.includes(v[0]) && v[1] === this.id)) W.ev.push(v[0] === 'a' ? ['a', v[1], s.p.get(v[1])] : v[0] === 'k' ? ['k', v[1], s.p.get(v[1]), v[2], v[3]] : v);
    const lerp = (id, a, b, P) => { if (Math.abs(a[1] - b[1]) > 300) return [a[1], a[2]]; let x = a[1] + (b[1] - a[1]) * t, y = a[2] + (b[2] - a[2]) * t; if (over && i > 0) { const z = P(L[i - 1]).get(id); if (z) { const nx = x + (a[1] - z[1]) * over, ny = y + (a[2] - z[2]) * over; if (Math.hypot(a[1] - z[1], a[2] - z[2]) < 12 && !SIM.hitAt(nx, ny)) { x = nx; y = ny; } } } return [x, y]; };
    for (const [id, b] of N.p) {
      if (id === this.id) continue; const a = A.p.get(id) || b, [x, y] = lerp(id, a, b, s => s.p), m = b[4] || Math.hypot(a[1] - b[1], a[2] - b[2]) > .5 ? 1 : 0, fast = a[5] === 2 || b[5] === 2 ? 4 : 2;
      // 보이는 위치는 걷는 속도의 두 배보다 빨리 움직이지 않는다(회피할 때만 네 배). 어긋나도 순간 이동 대신 빠르게 뛰어서 맞춘다
      let q = this.peers.get(id); if (!q) this.peers.set(id, q = { x, y }); const jx = x - q.x, jy = y - q.y, j = Math.hypot(jx, jy * 1.47), g = j > 300 ? 1 : Math.min(1, 150 * fast * dt / (j || 1)); q.x += jx * g; q.y += jy * g;
      const w = this.who.get(id) || { c: 0, n: '' }; out.push({ id, x: q.x, y: q.y, f: b[3], m: w.away ? 0 : m || j * (1 - g) > 1 ? 1 : 0, act: a[5], at: a[6], co: a[7], aim: a[8], hp: a[9], dead: a[10], sk: a[11], mode: a[12], res: a[16], sh: a[13], fury: a[14], c: w.c, n: w.n, away: w.away, lv: w.lv });
    }
    for (const id of this.peers.keys()) if (!N.p.has(id)) this.peers.delete(id);
    const g = N.w; W.stage = { at: g[0], part: g[1], parts: g[2], open: g[3], go: g[4], near: g[5], wipe: g[6], took: g[7], kills: g[8] }; W.k = T / SIM.STEP; W.foes = []; W.pals = []; for (const [id, b] of N.q) { const a = A.q.get(id) || b, [x, y] = lerp(id, a, b, s => s.q); W.pals.push({ id, x, y, f: a[3], hit: a[4], by: a[5], m: Math.hypot(a[1] - b[1], a[2] - b[2]) > .3 ? 1 : 0 }); }
    // 보스의 예고 자리
    for (const v of W.ev) { if (v[0] === 'y') W.zones.push({ id: v[1], s: v[2], x: v[3], y: v[4], a: v[5], rx: v[6], ry: v[7], t: v[8], w: v[9], kind: v[10] }); if (v[0] === 'Y') W.zones = W.zones.filter(z => z.id !== v[1]); if (v[0] === 'n') W.zones = []; } W.zones = W.zones.filter(z => W.k - z.t - z.w < 12);
    for (const [id, b] of N.e) { const a = A.e.get(id) || b, [x, y] = lerp(id, a, b, s => s.e); W.foes.push({ id, x, y, f: a[3], st: a[4], t: a[5], hp: a[6], max: a[7], fl: a[8], k: a[9], a: a[10], mv: a[11], mini: a[12], r: SIM.FOES[a[9]].r, m: Math.hypot(a[1] - b[1], a[2] - b[2]) > .3 ? 1 : 0 }); } return out;
  }
  // 자동 조준: 사거리 안에서 가까운 적. 누르고 있는 방향의 적을 먼저 고른다. [각도, 거리, 적]
  aim(dir, S = 0) {
    const m = this.me, K = SIM.KIT[this.cls], A = SIM.atks(K, m)[0], T = S && S < 6 && K.sk?.[S], R = T ? T.far ? T.far + 20 : 460 : (A.reach || A.range) + 50, v = SIM.DIR[dir] || [0, 0]; let best = null, bs = 1e9;
    for (const e of this.world.foes) { if (!SIM.alive(e)) continue; const dx = e.x - m.x, dy = e.y - m.y, d = Math.hypot(dx, dy * 1.4); if (d > R) continue; const s = d - (v[0] || v[1] ? (dx * v[0] + dy * v[1]) / (Math.hypot(v[0], v[1]) * (d || 1)) * 90 : dx * m.f > 0 ? 25 : 0); if (s < bs) { bs = s; best = e; } }
    if (best && T && T.blink) { const x = SIM.clampX(best.x - best.f * (46 + (best.r || 0)), SIM.roomOf(m.x)), dx = x - m.x, dy = best.y + 1 - m.y; return [Math.atan2(dy, dx), Math.min(300, Math.hypot(dx, dy)), best, (dx >= 0 ? 1 : -1) !== (best.x >= x ? 1 : -1)]; }   // 적의 등 뒤
    if (best) return [Math.atan2(best.y - m.y, best.x - m.x), Math.hypot(best.y - m.y, best.x - m.x), best]; return [v[0] || v[1] ? Math.atan2(v[1], v[0]) : m.f > 0 ? 0 : Math.PI, 130, null];
  }
}
// 인터넷 연결. 끊기면 60초 동안 스스로 다시 잇는다. 받은 시각을 적어 두었다가 화면을 그리기 직전에 처리한다.
export class NetLink {
  constructor(url, fresh, on) { this.url = url; this.mk = fresh ? (url.includes('?') ? '&' : '?') + 'new=1' : ''; this.on = on; this.box = []; this.state = 'join'; this.ever = false; this.tries = 0; this.since = 0; queueMicrotask(() => this.dial()); }
  dial() {
    if (this.state === 'end') return; clearTimeout(this.rt); const w = this.ws = new WebSocket(this.url + this.mk); let first = true; this.tm = setTimeout(() => this.fail(w, 'slow'), 7000);
    w.onopen = () => w.send(JSON.stringify(this.hello())); w.onerror = () => this.fail(w, 'fail'); w.onclose = e => e.code === 4001 ? w === this.ws && this.stop('moved') : this.fail(w, 'fail');
    w.onmessage = e => { if (w !== this.ws) return; const s = String(e.data); this.heard = performance.now(); if (first) { first = false; const t = JSON.parse(s).t; if (t !== 'hi') return this.stop(t); clearTimeout(this.tm); this.ever = true; this.tries = 0; this.since = 0; this.mk = ''; this.box = []; this.set('on'); } this.box.push([s, performance.now()]); };
  }
  get dead() { return this.state !== 'on'; }
  set(s, why) { this.state = s; this.on(s, why); }
  hang(w) { clearTimeout(this.tm); w.onopen = w.onmessage = w.onerror = w.onclose = null; try { w.close(); } catch { } if (this.ws === w) this.ws = null; }
  fail(w, why) {
    if (w !== this.ws || this.state === 'end') return; this.hang(w); if (!this.ever) return this.stop(why); const now = performance.now(); this.since ||= now; if (now - this.since > 60000) return this.stop('lost');
    if (this.state !== 'retry') this.set('retry'); this.rt = setTimeout(() => this.dial(), [100, 500, 1000, 2000, 3000][Math.min(this.tries++, 4)]);
  }
  stop(why) { if (this.state === 'end') return; clearTimeout(this.rt); if (this.ws) this.hang(this.ws); this.set('end', why); }
  // 1초마다 부른다: 4초 동안 조용하면 끊긴 것으로 본다
  check() { if (this.state === 'on' && performance.now() - this.heard > 4000 && this.ws) this.fail(this.ws, 'quiet'); }
  wake() { if (this.state === 'retry' && !this.ws) { this.tries = 0; this.dial(); } else this.check(); }
  // 시험용: 정한 시간만큼 일부러 끊는다
  cut(ms) { if (this.state !== 'on') return; this.hang(this.ws); this.since = performance.now(); this.set('retry'); this.rt = setTimeout(() => this.dial(), ms); }
  send(s) { if (this.state === 'on' && this.ws?.readyState === 1) this.ws.send(s); }
  close() { this.send('{"t":"bye"}'); this.stop('left'); }
  pump() { const L = this.box; this.box = []; for (const [m, t] of L) this.onmessage(m, t); }
}
// 연습용 연결: 메시지를 순서대로, 정한 시간만큼 늦춰 전달한다. 혼자 연습할 때와 자동 시험에 쓴다.
export class SlowLink {
  constructor(server, cfg) { this.cfg = cfg; this.server = server; this.t = 0; this.wipe(); }
  wipe() { this.up = []; this.down = []; this.lastU = this.lastD = this.t; }
  open(hello) { this.wipe(); const down = this.down; this.on = true; this.sid = this.server.join(s => { this.lastD = Math.max(this.lastD, this.t + this.wait()); down.push([this.lastD, s]); }, hello); }
  get dead() { return !this.on; }
  drop() { this.on = false; this.wipe(); this.server.lost(this.sid); }
  close() { this.on = false; this.server.leave(this.sid); }
  wait() { const c = this.cfg; return c.rtt / 2 + Math.random() * c.jitter + (c.stall && this.t % 4000 < 350 ? 350 - this.t % 4000 : 0); }
  send(s) { if (!this.on) return; this.lastU = Math.max(this.lastU, this.t + this.wait()); this.up.push([this.lastU, s]); }
  pump(now) { this.t = now; while (this.up.length && this.up[0][0] <= now) this.server.receive(this.sid, this.up.shift()[1]); while (this.down.length && this.down[0][0] <= now) this.onmessage(this.down.shift()[1], now); }
}
// 시험용 동료: 사람과 똑같은 연결로 들어와 싸우고, 문이 열리면 문 앞으로 간다
export class Wanderer {
  constructor(c) { this.c = c; this.goal = null; this.rest = Math.random() * 40 | 0; this.stuck = 0; this.nerve = .75; }
  dir() { return this.input() & 31; }
  // 막히면 잠깐 옆으로 돌아간다
  go(dx, dy, m) { if (this.slide > 0) { this.slide--; return this.sd; } if (this.stuck > 7 && !m.act) { this.slide = 14; this.stuck = 0; this.sd = 1 + (Math.random() * 16 | 0); return this.sd; } return SIM.dirOf(dx, dy * 1.4); }
  // 지금 피해야 하는 예고: [피할 방향, 맞기까지 남은 칸]
  peril(m, foes, k) {
    for (const z of this.c.world.zones) { const left = z.w - (k - z.t); if (left < 0 || left > z.w - 7 || !SIM.inZone(z.s === 1 ? { ...z, ry: z.ry + 8 } : z, m)) continue; let dx = m.x - z.x, dy = m.y - z.y, q = 1e3; if (z.s === 1) { const c = Math.cos(z.a), s = Math.sin(z.a), v = -dx * s + dy * c; dx = -s * (v < 0 ? -1 : 1); dy = c * (v < 0 ? -1 : 1); if (m.y + dy * 60 < 20 || m.y + dy * 60 > 420) { dx = -dx; dy = -dy; } q = z.ry + 8 - Math.abs(v); } else if (z.s === 2) { dx = -dx; dy = -dy; q = Math.hypot(dx, dy * 1.5) - z.rx * z.a; } else { const t = Math.sqrt((dx / z.rx) ** 2 + (dy / z.ry) ** 2); q = (1 - t) * z.ry * 1.6; dx /= z.rx; dy = dy / z.ry || .01; dy *= 1.2; if (m.y < 30 && dy < 0 || m.y > 412 && dy > 0) dy = 0, dx ||= 1; } return [{ id: 'z' + z.id, t: 0 }, SIM.dirOf(dx * 100, dy * 100), left < 8 ? 0 : q > left * 3.6 ? 6 : 9]; }
    for (const e of foes) if (e.st === 2 && e.k !== 3) {
      const F = SIM.FOES[e.k], left = F.wind - (k - e.t); if (!e.k) { const z = { x: e.x + e.f * F.ox, y: e.y }; if (SIM.strikeHits(z, m) && left < 14) return [e, SIM.dirOf((m.x - z.x) * .4 || 1, m.y >= z.y ? 1 : -1), left]; continue; }
      const dx = m.x - e.x, dy = m.y - e.y, c = Math.cos(e.a), s = Math.sin(e.a), u = dx * c + dy * s, v = -dx * s + dy * c; if (u < 0 || u > F.range || Math.abs(v) > 24 || k - e.t < F.lock + 5) continue; const q = v >= 0 ? 1 : -1; return [e, SIM.dirOf(-s * q, c * q), left + u / F.sp];
    } return null;
  }
  input() {
    const c = this.c, m = c.me, S0 = c.world.stage; if (!m || m.dead > 0) return 0; const R0 = SIM.roomOf(m.x), K = SIM.KIT[c.cls], A = K.atk[0], foes = c.world.foes.filter(SIM.alive); if (this.lx === m.x && this.ly === m.y) this.stuck++; else this.stuck = 0; this.lx = m.x; this.ly = m.y;
    const D = this.peril(m, foes, c.world.k); if (D) { const id = D[0].id + ':' + D[0].t; if (this.saw !== id) { this.saw = id; this.brave = Math.random() < this.nerve; } if (this.brave) return SIM.pack(D[1], 0, D[2] < 7 && !m.cd, 0); }
    if (S0 && !S0.open) for (const s of R0.spikes) if (SIM.onSpike(s, m) && SIM.spikeAt(s[4], c.world.k)) return this.nerve > .5 ? this.go(m.x - R0.ox < s[0] ? -.3 : .3, m.y < s[1] - s[3] / 2 ? -1 : 1, m) : 0;
    let t = null, b = 1e9; for (const e of foes) { const d = Math.hypot(e.x - m.x, (e.y - m.y) * 1.4); if (d < b) { b = d; t = e; } }
    // 쓰러진 친구가 있으면 살리러 간다
    const pal = c.snaps.length && [...c.snaps[c.snaps.length - 1].p.values()].filter(p => p[0] !== c.id && p[10] > 0 && Math.abs(p[1] - m.x) < 1200).sort((p, q) => Math.hypot(p[1] - m.x, p[2] - m.y) - Math.hypot(q[1] - m.x, q[2] - m.y))[0]; if (pal && (c.id + pal[0]) % 2) { const dx = pal[1] - m.x, dy = pal[2] - m.y; if (Math.hypot(dx, dy * 1.4) < 40) { this.stuck = 0; return 0; } return this.go(dx, dy, m); }
    if (!t && S0 && S0.open === 1) { this.gx ??= Math.random() * 90 - 45; const dx = R0.gate + this.gx - m.x, dy = 60 - m.y; if (SIM.atGate(m) && Math.hypot(dx, dy) < 30) { this.stuck = 0; return 0; } return this.go(dx, dy, m); }
    if (!t) { if (this.rest-- > 0) { this.stuck = 0; return 0; } if (!this.goal || SIM.where(this.goal[0]) !== R0.i) this.goal = [R0.ox + 80 + Math.random() * (R0.w - 160), 30 + Math.random() * (R0.d - 60)]; const dx = this.goal[0] - m.x, dy = this.goal[1] - m.y; if (Math.hypot(dx, dy) < 8 || this.stuck > 6) { this.goal = null; this.stuck = 0; this.rest = Math.random() * 50 | 0; return 0; } return SIM.dirOf(dx, dy * 1.4); }
    if (c.cls > 2 && !m.act && Math.random() < .1) { const windup = foes.some(e => e.st === 2 && Math.hypot(e.x - m.x, (e.y - m.y) * 1.4) < 120 && c.world.k - e.t > (SIM.FOES[e.k].wind || 30) - 14); const S = [5, 1, 2, 3, 4].filter(i => { const A = K.sk[i]; return A && !m.cs[i - 1] && (A.guard ? windup : c.cls === 5 && i === 3 ? m.hp < K.hp * .6 : i === 5 ? (foes.length > 2 || t.k === 3) && b < (A.use || A.far) : c.cls === 3 && i === 4 ? c.world.pals.filter(q => q.by === c.id).length > 2 && b < 120 : b < (A.use || A.far)); })[0] || (!m.cs[5] && (c.cls === 4 ? m.g >= SIM.RAGE : c.cls === 7 ? 1 : c.cls !== 5 && c.cls < 10 && Math.random() < .12) ? 6 : 0); if (S) { const [a, d, , fl] = c.aim(0, S); return SIM.pack(0, 0, 0, a, S, d, fl); } }
    if (K.sk && c.cls < 3 && !m.act && Math.random() < .08) { const near = foes.filter(e => Math.hypot(e.x - m.x, (e.y - m.y) * 1.4) < 130).length, ok = [0, b < 200, this.c.cls === 0 ? near > 0 : b < 300, this.c.cls === 0 ? near > 1 : b < 260, this.c.cls === 2 ? m.hp < K.hp * .7 || c.seenLow : b < 220, foes.length > 2 && b < 220, this.c.cls === 0 ? m.g >= SIM.RAGE : Math.random() < .1]; const S = [5, 1, 2, 3, 4, 6].filter(i => ok[i] && !m.cs[i - 1])[0]; if (S) { const [a, d] = c.aim(0, S); return SIM.pack(0, 0, 0, a, S, d); } }
    const dx = t.x - m.x, dy = t.y - m.y, R = A.reach ? A.reach * .72 : A.range * .7; const see = A.reach || SIM.clear(m.x, m.y, t.x, t.y);
    if (A.reach ? Math.abs(dx) < R && Math.abs(dy) < A.dep * .7 : b < R && see) { this.stuck = 0; return SIM.pack(0, 1, 0, c.aim(0)[0]); } return this.go(A.reach ? dx - Math.sign(dx) * R * .8 : dx, dy, m);
  }
}
