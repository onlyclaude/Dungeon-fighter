// 기기 쪽 연결. 내 캐릭터는 누르는 즉시 움직이고(예측), 서버 답이 오면 맞춰 본다(보정).
// 다른 사람은 아주 조금 늦게 보여 주는 대신 두 위치 사이를 이어 부드럽게 그린다(보간).
import { SIM } from './sim.js';
export class GameClient {
  constructor(link, name, cls) { this.link = link; this.name = name; this.cls = cls; this.id = 0; this.me = null; this.prev = null; this.seq = 0; this.pend = []; this.out = []; this.snaps = []; this.off = null; this.jit = 0; this.err = [0, 0]; this.srv = null; this.last = 0; this.stat = { fix: 0, maxFix: 0, sent: 0, rtt: 0 }; link.onmessage = (s, now) => this.recv(JSON.parse(s), now); }
  send(o) { this.stat.sent++; this.link.send(JSON.stringify(o)); }
  setClass(c) { this.cls = c; if (this.id) this.send({ t: 'me', c, n: this.name }); }
  recv(m, now) {
    if (m.t === 'hi') { this.id = m.id; this.me = { x: m.x, y: m.y, f: 1, m: 0 }; this.prev = { ...this.me }; this.setClass(this.cls); }
    if (m.t === 'pong') this.stat.rtt = now - m.a; if (m.t !== 's') return;
    const T = m.k * SIM.STEP, d = now - T; if (this.off === null) this.off = d; this.jit += (Math.abs(d - this.off) - this.jit) * .06; this.off += (d - this.off) * (d < this.off ? .2 : .02);
    const L = this.snaps, S = { T, p: new Map(m.p.map(a => [a[0], { x: a[1], y: a[2], f: a[3], m: a[4], c: a[5], n: a[6] }])) }; if (L.length && T - L[L.length - 1].T > 150) L.push({ T: T - SIM.STEP * 2, p: L[L.length - 1].p }); L.push(S); while (L.length > 60) L.shift();
    const s = S.p.get(this.id); if (!s || !this.me) return; this.srv = s; while (this.pend.length && this.pend[0][0] <= m.a) this.pend.shift();
    const r = { x: s.x, y: s.y, f: s.f }; for (const [, q] of this.pend) SIM.move(r, q); const ex = this.me.x - r.x, ey = this.me.y - r.y, e = Math.hypot(ex, ey);
    if (e > .02) { this.stat.fix++; this.stat.maxFix = Math.max(this.stat.maxFix, e); this.me.x = r.x; this.me.y = r.y; this.prev.x -= ex; this.prev.y -= ey; if (e < 160) { this.err[0] += ex; this.err[1] += ey; } }
  }
  // 1초에 30번: 방향을 적용한다. 방향이 바뀌면 바로 보내고, 그대로면 두 칸씩 묶어 보낸다
  step(dir, now) {
    if (!this.me) return; this.prev = { ...this.me }; if (dir || this.last) { const n = ++this.seq; this.me.m = SIM.move(this.me, dir) ? 1 : 0; this.pend.push([n, dir]); this.out.push(dir); if (this.pend.length > 240) this.pend.shift(); }
    if (this.out.length >= 2 || (this.out.length && dir !== this.last)) { this.send({ t: 'in', s: this.seq - this.out.length + 1, d: this.out }); this.out = []; } this.last = dir;
  }
  // 살아 있다는 신호. 왕복 시간도 함께 잰다
  ping(now) { this.send({ t: 'ping', a: now }); }
  lag() { return Math.min(320, 42 + this.jit * 3.2); }
  // alpha: 다음 계산까지 지난 비율, dt: 지난 화면부터 흐른 초
  view(now, alpha, dt) {
    const out = []; if (!this.me) return out; const k = Math.exp(-dt * 11); this.err[0] *= k; this.err[1] *= k;
    out.push({ id: this.id, me: 1, x: this.prev.x + (this.me.x - this.prev.x) * alpha + this.err[0], y: this.prev.y + (this.me.y - this.prev.y) * alpha + this.err[1], f: this.me.f, m: this.me.m, c: this.cls, n: this.name });
    const L = this.snaps; if (!L.length) return out; this.lagS = this.lagS === undefined ? this.lag() : this.lagS + (this.lag() - this.lagS) * Math.min(1, dt * 1.5); const T = now - this.off - this.lagS; let i = L.length - 1; while (i > 0 && L[i].T > T) i--; const A = L[i], B = L[i + 1] || A, t = B === A ? 0 : Math.max(0, Math.min(1, (T - A.T) / (B.T - A.T)));
    for (const [id, b] of B.p) { if (id === this.id) continue; const a = A.p.get(id) || b; out.push({ id, x: a.x + (b.x - a.x) * t, y: a.y + (b.y - a.y) * t, f: b.f, m: a.m && b.m || (Math.hypot(a.x - b.x, a.y - b.y) > .5 ? 1 : 0), c: b.c, n: b.n }); } return out;
  }
}
// 인터넷 연결. 받은 시각을 함께 적어 두었다가 화면을 그리기 직전에 처리한다.
export class NetLink {
  constructor(url, { onopen, onend }) { this.box = []; this.open = false; const w = this.ws = new WebSocket(url), end = why => { if (this.done) return; this.done = 1; clearTimeout(this.tm); try { w.close(); } catch { } onend(why, this.open); }; this.end = end; this.tm = setTimeout(() => end('slow'), 9000);
    w.onmessage = e => { const m = String(e.data); if (!this.open) { const t = JSON.parse(m).t; if (t === 'full' || t === 'none') return end(t); this.open = true; clearTimeout(this.tm); onopen(); } this.box.push([m, performance.now()]); }; w.onerror = () => end('fail'); w.onclose = () => end('lost'); }
  send(s) { if (this.ws.readyState === 1) this.ws.send(s); }
  close() { this.end('left'); }
  pump() { const L = this.box; this.box = []; for (const [m, t] of L) this.onmessage(m, t); }
}
// 연습용 연결: 메시지를 순서대로, 정한 시간만큼 늦춰 전달한다. 혼자 연습할 때 쓴다.
export class SlowLink {
  constructor(server, cfg) { this.cfg = cfg; this.up = []; this.down = []; this.server = server; this.lastU = this.lastD = 0; this.t = 0; }
  open() { this.sid = this.server.join(s => { this.lastD = Math.max(this.lastD, this.t + this.wait()); this.down.push([this.lastD, s]); }); }
  close() { this.server.leave(this.sid); }
  wait() { const c = this.cfg; return c.rtt / 2 + Math.random() * c.jitter + (c.stall && this.t % 4000 < 350 ? 350 - this.t % 4000 : 0); }
  send(s) { this.lastU = Math.max(this.lastU, this.t + this.wait()); this.up.push([this.lastU, s]); }
  pump(now) { this.t = now; while (this.up.length && this.up[0][0] <= now) this.server.receive(this.sid, this.up.shift()[1]); while (this.down.length && this.down[0][0] <= now) this.onmessage(this.down.shift()[1], now); }
}
// 시험용 동료: 사람과 똑같은 연결로 들어와 방 안을 돌아다닌다
export class Wanderer { constructor(c) { this.c = c; this.goal = null; this.rest = Math.random() * 40 | 0; this.stuck = 0; } dir() { const m = this.c.me; if (!m) return 0; if (this.rest-- > 0) return 0; if (!this.goal) this.goal = [80 + Math.random() * (SIM.ROOM.w - 160), 30 + Math.random() * (SIM.ROOM.d - 60)]; const dx = this.goal[0] - m.x, dy = this.goal[1] - m.y; if (this.lx === m.x && this.ly === m.y) this.stuck++; else this.stuck = 0; this.lx = m.x; this.ly = m.y; if (Math.hypot(dx, dy) < 8 || this.stuck > 6) { this.goal = null; this.stuck = 0; this.rest = Math.random() * 50 | 0; return 0; } return SIM.dirOf(dx, dy * 1.4); } }
