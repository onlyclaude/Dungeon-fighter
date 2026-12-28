// 방 하나의 규칙. 인터넷 서버(src/worker.js)와 혼자 연습이 똑같은 파일을 쓴다.
// 위치는 서버만 정한다. 기기는 "어느 쪽을 눌렀다"만 보낸다.
import { SIM } from './sim.js';
import { Battle } from './foes.js';
const SEAT = 60000;                                        // 끊긴 사람의 자리를 지켜 주는 시간
const newKey = () => globalThis.crypto?.randomUUID?.() ?? 'k' + Math.random().toString(36).slice(2);
const text = (v, n) => String(v ?? '').slice(0, n);
export class RoomServer {
  // town: 혼자 들어가는 마을. open: 손님은 견습만 할 수 있다(인터넷 서버)
  constructor(clock = () => Date.now(), town = false, young = false) { this.town = town; this.young = young; this.clock = clock; this.players = new Map(); this.tick = 0; this.next = 1; this.quiet = 0; this.stats = { got: 0, sent: 0, capped: 0 }; this.war = new Battle(this, town ? SIM.TOWN : 0); }
  // 들어오기. 전에 받은 열쇠(key)가 있으면 같은 캐릭터로 이어 한다
  // who: 로그인한 사람의 캐릭터 { uid, cid, c, n }. 직업과 이름은 저장된 것만 믿는다
  join(send, hello = {}, who = null) {
    this.sweep(); if (who) hello = { ...hello, c: who.c, n: who.n }; let p = [...this.players.values()].find(q => who ? q.uid === who.uid : hello.key && !q.uid && q.key === hello.key) || null; const back = !!p;
    if (!p) {
      if (this.players.size >= 4) { send(JSON.stringify({ t: 'full' })); return 0; }
      if (this.town && !this.players.size) this.war = new Battle(this, SIM.TOWN);           // 마을은 새로 들어올 때마다 마을에서 시작한다
      const used = [...this.players.values()].map(q => q.slot), slot = [0, 1, 2, 3].find(s => !used.includes(s)), R = this.war.map, [x, y] = R.spawn[slot], id = this.next++;
      p = { ...SIM.newBody(R.ox + x, y), id, slot, key: newKey(), seq: 0, tok: 30, c: 0, n: '', inv: 60, lag: 6, safe: 0, hp: 0, sh: 0, shT: 0, lv: 1, xp: 0, gold: 0 }; this.players.set(id, p); if (who) Object.assign(p, { uid: who.uid, cid: who.cid, acct: who.acct, lv: who.lv || 1, xp: who.xp || 0, gold: who.gold || 0, show: !!who.show }); else if (!this.young) p.lv = Math.max(1, Math.min(SIM.LVMAX, hello.lv | 0));   // 혼자 연습은 내 캐릭터의 레벨로 한다
      p.got = [0, 0, p.lv];
    }
    Object.assign(p, { send, q: [], wait: 0, m: 0, act: 0, at: 0, idle: 0, away: 0 }); this.look(p, hello); if (!p.hp && !p.dead) p.hp = SIM.hpOf(p.c, p.lv);
    send(JSON.stringify({ t: 'hi', v: SIM.VER, id: p.id, c: p.c, n: p.n, key: p.key, b: this.row(p), o: this.own(p), s: p.seq, back, lv: p.lv })); this.wallet(p, 0, 0); this.who(); this.quiet = 0; if (this.war.open === 2) send(this.war.score()); return p.id;
  }
  // 내 레벨, 경험치, 골드. dx와 dg는 방금 받은 몫, got은 이번 판에서 모은 몫과 시작할 때 레벨
  wallet(p, dx, dg) { p.send(JSON.stringify({ t: 'lv', lv: p.lv, xp: p.xp, gold: p.gold, dx, dg, got: p.got })); }
  look(p, m) { if (m.c !== undefined) { let c = Math.max(0, Math.min(SIM.KIT.length - 1, m.c | 0)); if (this.young && !p.uid && c < SIM.YOUNG) c = SIM.YOUNG; if (c !== p.c && p.hp) p.hp = Math.max(1, Math.round(p.hp / SIM.hpOf(p.c, p.lv) * SIM.hpOf(c, p.lv))); if (c !== p.c) Object.assign(p, { act: 0, co: 0, mode: 0, g: 0, fury: 0, crit: 0, load: 0, ch: 0, hot: 0, ax: 0, ay: 0, turn: 0, am: [12, 4], cs: p.n === undefined || !p.hp ? [0, 0, 0, 0, 0, 0] : [150, 150, 150, 150, 600, 0] }); if (c !== p.c) { p.g = SIM.KIT[c].g0 || 0; this.war.drop(p); } p.c = c; } if (m.n !== undefined) p.n = text(m.n, 10); }
  leave(id) { this.war.drop(this.players.get(id)); if (this.players.delete(id)) { this.who(); this.quiet = 0; } }
  // 연결만 끊긴 경우: 캐릭터는 그 자리에 남겨 둔다
  lost(id) { const p = this.players.get(id); if (!p || p.away) return; p.away = this.clock(); p.send = () => { }; p.q = []; p.m = 0; p.act = 0; this.who(); this.quiet = 0; }
  sweep() { const t = this.clock(); for (const p of this.players.values()) if (p.away && t - p.away > SEAT) this.leave(p.id); }
  receive(id, raw) {
    const p = this.players.get(id); if (!p || raw.length > 2000) return; let m; try { m = JSON.parse(raw); } catch { return; } if (!m) return; this.stats.got++;
    if (m.t === 'me' && !p.uid) { this.look(p, m); this.who(); }
    if (m.t === 'again') this.war.again(); if (m.t === 'go') this.war.walkTo(p, m.to);
    if (m.t === 'ping' && m.k > 0 && !p.q.length) this.eye(p, m.k);
    if (m.t === 'ping') p.send(JSON.stringify({ t: 'pong', a: +m.a || 0 }));
    // 누른 방향을 순서대로 쌓는다: [시작 번호, 방향, 방향, ...]
    if (m.t === 'in' && Array.isArray(m.d)) { const s = m.s | 0; m.d.slice(0, 60).forEach((d, i) => { const n = s + i, last = p.q.length ? p.q[p.q.length - 1][0] : p.seq; if (n === last + 1 && p.q.length < 120) { if (!p.q.length && !p.m) p.wait = 1; p.q.push([n, d >= 0 && d < SIM.TOP && (d & 31) <= 16 ? d | 0 : 0, m.k > 0 ? m.k - (m.d.length - 1 - i) : 0]); } }); }
  }
  // 이 사람이 화면에서 보고 있는 때와 지금의 차이. 입력을 실제로 처리하는 순간에 잰다
  eye(p, k) { p.lag = Math.max(0, Math.min(18, this.tick - k)); }
  step() {
    this.tick++; const G = this.war; let moved = G.foes.some(e => e.k !== 5) || G.go > 0 || G.wipe > 0 || G.lanes.length > 0 || G.pals.length > 0; if (this.tick % 30 === 0) this.sweep();
    for (const p of this.players.values()) {
      if (p.away) continue; p.tok = Math.min(45, p.tok + 1); if (p.wait > 0) { p.wait--; continue; }       // 조금 모아 두고 고르게 꺼내 쓴다
      // 밀린 입력은 순간 이동처럼 보이지 않게 1.3배에서 2배 빠르기로 천천히 따라잡는다
      const L = p.q.length; let n = L > 24 ? 2 : L > 10 ? 1 + this.tick % 2 : L > 4 ? 1 + (this.tick % 3 === 0) : 1; if (!L && p.m && ++p.idle > 8) { p.m = 0; moved = true; }
      if (!p.act) while (n < 12 && n <= L && p.q[n - 1] && p.q[n - 1][1] === 0) n++;                      // 가만히 있던 칸은 한꺼번에 넘긴다
      while (n-- > 0 && p.q.length) { if (p.tok < 1) { this.stats.capped++; break; } p.tok--; const [s, d, k] = p.q.shift(); p.seq = s; if (k > 0) this.eye(p, k); const A = SIM.act(p, d, p.c); if (A) this.war.swing(p, A); if (p.act === 2) p.safe = SIM.rollOf(p.c)[0] - p.at + 2; else if (p.safe > 0) p.safe--; p.idle = 0; moved = true; }   // 시간보다 빨리 움직이는 것은 막는다
    }
    for (const p of this.players.values()) { (p.trail ||= []).push(p.x, p.y); if (p.trail.length > 8) p.trail.splice(0, 2); }
    this.war.step(); if (this.war.ev.length) moved = true; if (moved) this.quiet = 0; else this.quiet++; if (this.quiet < 6 || this.quiet % 15 === 0) this.snap();
  }
  all(f) { for (const p of [...this.players.values()]) if (!p.away) { p.send(f(p)); this.stats.sent++; } }
  // 위치는 자주, 이름과 직업은 바뀔 때만 보낸다
  row(p) { return [p.id, p.x, p.y, p.f, p.m, p.act, p.at, p.co, p.aim, p.hp, p.dead > 0 ? p.dead : -p.inv, p.sk, p.mode, p.sh, p.fury > 0 ? 1 : 0, p.dst, p.dead > 0 ? p.res : 0]; }
  // 병사에게 걸린 상태를 숫자 하나로: 화상 1, 느려짐 2, 기절 4, 빙결 8, 표식 16, 도발 32
  marks(e) { const t = this.tick, h = t < e.hold; return (e.burn ? 1 : 0) | (e.slow > t ? 2 : 0) | (h && !e.ice ? 4 : 0) | (h && e.ice ? 8 : 0) | (e.mark > t ? 16 : 0) | (e.taunt > t ? 32 : 0) | (e.lift > t ? 64 : 0) | (e.blind > t ? 128 : 0) | (e.brand?.t > t ? 256 : 0) | (e.weak > t ? 512 : 0) | (e.spy > t ? 1024 : 0); }
  own(p) { return [p.ct, p.cd, p.dd, p.g, p.fury, p.crit, p.load, p.am, p.cs, p.ch, p.hot, p.ax, p.ay, p.tp, p.turn]; }
  snap() {
    const w = this.war, a = JSON.stringify([...this.players.values()].map(p => this.row(p))), e = JSON.stringify(w.foes.map(o => [o.id, Math.round(o.x * 4) / 4, Math.round(o.y * 4) / 4, o.f, o.st, o.t, o.hp, o.max, this.marks(o), o.k || 0, o.k === 3 ? Math.round(o.stag) : o.st === 2 && o.k ? Math.round(o.a * 100) / 100 : 0, o.mv || 0, o.mini || 0])), m = JSON.stringify(w.pals.map(q => [q.id, Math.round(q.x * 4) / 4, Math.round(q.y * 4) / 4, q.f, q.hit, q.by])), v = JSON.stringify(w.ev); w.ev = [];
    this.all(p => `{"t":"s","k":${this.tick},"a":${p.seq},"o":${JSON.stringify(this.own(p))},"w":[${w.at},${w.part},${w.map.groups.length},${w.open},${w.go},${w.near},${w.wipe},${w.took},${w.kills}],"p":${a},"e":${e},"m":${m},"v":${v}}`);
  }
  who() { const s = JSON.stringify({ t: 'who', p: [...this.players.values()].map(p => [p.id, p.c, p.n, p.away ? 1 : 0, p.lv]) }); this.all(() => s); }
}
