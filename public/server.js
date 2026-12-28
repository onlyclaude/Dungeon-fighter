// 방 하나의 규칙. 인터넷 서버(src/worker.js)와 혼자 연습이 똑같은 파일을 쓴다.
// 위치는 서버만 정한다. 기기는 "어느 쪽을 눌렀다"만 보낸다.
import { SIM } from './sim.js';
export class RoomServer {
  constructor() { this.players = new Map(); this.tick = 0; this.next = 1; this.quiet = 0; this.stats = { got: 0, sent: 0, capped: 0 }; }
  join(send) { if (this.players.size >= 4) { send(JSON.stringify({ t: 'full' })); return 0; } const id = this.next++, used = [...this.players.values()].map(p => p.slot), slot = [0, 1, 2, 3].find(s => !used.includes(s)), [x, y] = SIM.ROOM.spawn[slot]; this.players.set(id, { id, slot, send, x, y, f: 1, m: 0, c: 0, n: '', seq: 0, q: [], wait: 0, tok: 30, idle: 0 }); send(JSON.stringify({ t: 'hi', id, x, y })); this.quiet = 0; return id; }
  leave(id) { this.players.delete(id); this.quiet = 0; }
  receive(id, text) {
    const p = this.players.get(id); if (!p || text.length > 2000) return; let m; try { m = JSON.parse(text); } catch { return; } this.stats.got++;
    if (m.t === 'me') { p.c = Math.max(0, Math.min(9, m.c | 0)); p.n = String(m.n || '').slice(0, 10); this.quiet = 0; }
    if (m.t === 'ping') p.send(JSON.stringify({ t: 'pong', a: +m.a || 0 }));
    // 누른 방향을 순서대로 쌓는다: [시작 번호, 방향, 방향, ...]
    if (m.t === 'in' && Array.isArray(m.d)) { const s = m.s | 0; m.d.slice(0, 60).forEach((d, i) => { const n = s + i, last = p.q.length ? p.q[p.q.length - 1][0] : p.seq; if (n === last + 1 && p.q.length < 120) { if (!p.q.length && !p.m) p.wait = 2; p.q.push([n, d >= 0 && d <= 16 ? d | 0 : 0]); } }); }
  }
  step() {
    this.tick++; let moved = false;
    for (const p of this.players.values()) {
      p.tok = Math.min(45, p.tok + 1); if (p.wait > 0) { p.wait--; continue; }       // 조금 모아 두고 고르게 꺼내 쓴다
      let n = p.q.length > 20 ? 3 : p.q.length > 5 ? 2 : 1; if (!p.q.length && p.m && ++p.idle > 8) { p.m = 0; moved = true; }
      while (n-- > 0 && p.q.length) { if (p.tok < 1) { this.stats.capped++; break; } p.tok--; const [s, d] = p.q.shift(); p.seq = s; p.m = SIM.move(p, d) ? 1 : 0; p.idle = 0; moved = true; }   // 시간보다 빨리 움직이는 것은 막는다
    }
    if (moved) this.quiet = 0; else this.quiet++; if (this.tick % 2 === 0 && (this.quiet < 6 || this.quiet % 30 < 2)) this.snap();
  }
  snap() { const a = [...this.players.values()].map(p => [p.id, p.x, p.y, p.f, p.m, p.c, p.n]); for (const p of this.players.values()) { p.send(JSON.stringify({ t: 's', k: this.tick, a: p.seq, p: a })); this.stats.sent++; } }
}
