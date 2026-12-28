// 인터넷 서버(Cloudflare Workers). 방 하나마다 Room이 하나씩 생기고, 규칙은 public/server.js를 그대로 쓴다.
import { RoomServer } from '../public/server.js';
import { SIM } from '../public/sim.js';

const NEAR = { locationHint: 'apac-ne' };                 // 한국, 일본 쪽에 방을 만들어 달라는 부탁
const CODE = /^\d{4}$/;
const json = (o, status = 200) => new Response(JSON.stringify(o), { status, headers: { 'content-type': 'application/json', 'cache-control': 'no-store' } });
const roomOf = (env, code) => env.ROOMS.get(env.ROOMS.idFromName(code), NEAR);

export default {
  async fetch(req, env) {
    const url = new URL(req.url);
    // 방 만들기: 비어 있는 번호를 찾아 잠시 맡아 둔다
    if (url.pathname === '/api/new') {
      if (req.method !== 'POST') return json({ error: 'method' }, 405);
      for (let i = 0; i < 8; i++) {
        const code = String(crypto.getRandomValues(new Uint32Array(1))[0] % 9000 + 1000);
        if ((await roomOf(env, code).fetch('https://room/claim')).ok) return json({ code });
      }
      return json({ error: 'busy' }, 503);
    }
    const m = url.pathname.match(/^\/ws\/([^/]+)$/);
    if (m) {
      if (!CODE.test(m[1])) return json({ error: 'code' }, 400);
      if (req.headers.get('upgrade') !== 'websocket') return json({ error: 'upgrade' }, 426);
      const from = req.headers.get('origin'); if (from && new URL(from).host !== url.host) return json({ error: 'origin' }, 403);   // 다른 사이트에서 몰래 붙지 못하게
      return roomOf(env, m[1]).fetch(req);
    }
    return json({ error: 'not found' }, 404);
  },
};

const HOLD = 60000, SILENT = 20000, FLOOD = 120;          // 빈 방 유지 시간, 응답 없는 사람을 내보내는 시간, 1초에 받을 최대 메시지
export class Room {
  constructor() { this.game = new RoomServer(); this.keep = 0; this.timer = null; this.socks = new Map(); }
  alive() { return this.socks.size > 0 || Date.now() < this.keep; }
  async fetch(req) {
    const url = new URL(req.url);
    if (url.pathname === '/claim') { if (this.alive()) return new Response('taken', { status: 409 }); this.game = new RoomServer(); this.keep = Date.now() + HOLD; return new Response('ok'); }
    const [client, ws] = Object.values(new WebSocketPair()); ws.accept();
    const reply = new Response(null, { status: 101, webSocket: client });
    if (!this.alive() && url.searchParams.get('new') !== '1') { ws.send('{"t":"none"}'); ws.close(1000, 'none'); return reply; }
    const send = s => { try { ws.send(s); } catch { this.drop(id); } }, id = this.game.join(send);
    if (!id) { ws.close(1000, 'full'); return reply; }
    const s = { ws, seen: Date.now(), sec: 0, n: 0 }; this.socks.set(id, s);
    ws.addEventListener('message', e => {
      const now = Date.now(), sec = now / 1000 | 0; if (sec !== s.sec) { s.sec = sec; s.n = 0; } if (++s.n > FLOOD) return this.drop(id);
      s.seen = now; if (typeof e.data === 'string') this.game.receive(id, e.data);
    });
    ws.addEventListener('close', () => this.drop(id)); ws.addEventListener('error', () => this.drop(id)); this.run(); return reply;
  }
  drop(id) { const s = this.socks.get(id); if (!s) return; this.socks.delete(id); this.game.leave(id); try { s.ws.close(1000, 'bye'); } catch { } if (!this.socks.size) { this.keep = Date.now() + HOLD; clearInterval(this.timer); this.timer = null; } }
  // 사람이 있을 때만 돈다. 아무도 없으면 멈춰서 무료 사용량을 아낀다
  run() {
    if (this.timer) return; let last = Date.now(), acc = 0;
    this.timer = setInterval(() => { const now = Date.now(); acc += Math.min(250, now - last); last = now; while (acc >= SIM.STEP) { acc -= SIM.STEP; this.game.step(); } for (const [id, s] of this.socks) if (now - s.seen > SILENT) this.drop(id); }, SIM.STEP);
  }
}
