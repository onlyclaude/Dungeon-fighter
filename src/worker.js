// 인터넷 서버(Cloudflare Workers). 방 하나마다 Room이 하나씩 생기고, 규칙은 public/server.js를 그대로 쓴다.
import { RoomServer } from '../public/server.js';
import { SIM } from '../public/sim.js';
import { User, ID, PIN, weak, clean } from './user.js';
export { User };

const NEAR = { locationHint: 'apac-ne' };                 // 한국, 일본 쪽에 방을 만들어 달라는 부탁
const CODE = /^\d{4}$/;
const json = (o, status = 200, more = {}) => new Response(JSON.stringify(o), { status, headers: { 'content-type': 'application/json', 'cache-control': 'no-store', ...more } });
const roomOf = (env, code) => env.ROOMS.get(env.ROOMS.idFromName(code), NEAR);

/* ---------- 가입과 로그인 ---------- 로그인 표는 화면의 코드가 읽을 수 없는 쿠키에만 담는다 */
const ask = async (env, name, op, b = {}) => (await env.USERS.get(env.USERS.idFromName(name), NEAR).fetch(new Request('https://user/' + op, { method: 'POST', body: JSON.stringify(b) }))).json();
const badge = req => { const m = (req.headers.get('cookie') || '').match(/(?:^|;\s*)dd=([a-z0-9]{4,12})\.([0-9a-f]{48})/); return m ? { id: m[1], token: m[2] } : null; };
const cookie = (id, token, keep) => ({ 'set-cookie': `dd=${token ? id + '.' + token : ''}; Path=/; HttpOnly; Secure; SameSite=Strict${token ? keep ? '; Max-Age=15552000' : '' : '; Max-Age=0'}` });
// 한 인터넷 주소에서 할 수 있는 횟수. 학교처럼 주소 하나를 함께 쓰는 곳을 생각해 넉넉하게 잡았다
const LIMIT = { login: [80, 600000], signup: [50, 3600000], recover: [40, 3600000] };
async function account(req, env, op) {
  if (op === 'health') return json(await ask(env, 'health', 'health'));
  if (req.method !== 'POST') return json({ error: 'method' }, 405); const from = req.headers.get('origin'); if (!from || new URL(from).host !== new URL(req.url).host) return json({ error: 'origin' }, 403);
  let b; try { const t = await req.text(); if (t.length > 1000) throw 0; b = JSON.parse(t); if (!b || typeof b !== 'object') throw 0; } catch { return json({ error: 'body' }, 400); }
  const id = String(b.id ?? '').trim().toLowerCase(), pw = String(b.pw ?? ''), keep = !!b.keep, name = clean(b.name), slot = b.slot | 0, my = badge(req), out = (i, r) => { const { token, keep: k, ...rest } = r; return json(rest, 200, token ? cookie(i, token, k) : r.error === 'login' ? cookie() : {}); };
  // 기록판은 손님도 볼 수 있다. 누구의 기록인지는 별명으로만 알려 준다
  if (op === 'board') return json(await ask(env, 'board', 'top', { uid: my ? (await ask(env, 'u:' + my.id, 'uid', { token: my.token })).uid : undefined }));
  if (Object.hasOwn(LIMIT, op)) {
    if (!ID.test(id)) return json({ error: 'id' }); if (!PIN.test(pw)) return json({ error: 'pin' }); if (op !== 'login' && weak(pw, id)) return json({ error: 'weak' }); if (op === 'signup' && !name) return json({ error: 'name' });
    const g = await ask(env, 'ip:' + (req.headers.get('cf-connecting-ip') || 'local'), 'gate', { kind: op, max: LIMIT[op][0], span: LIMIT[op][1] }); if (!g.ok) return json({ error: 'busy', wait: g.wait });
    return out(id, await ask(env, 'u:' + id, op, { id, pw, name, keep, code: String(b.code ?? '').slice(0, 40) }));
  }
  if (!['me', 'logout', 'rename', 'repin', 'create', 'erase', 'advance', 'remove', 'show'].includes(op)) return json({ error: 'not found' }, 404); if (!my) return json({ error: 'login' });
  if (op === 'rename' && !name) return json({ error: 'name' }); if (op === 'repin' || op === 'remove') { if (!PIN.test(pw) || op === 'repin' && !PIN.test(String(b.old ?? ''))) return json({ error: 'pin' }); if (op === 'repin' && weak(pw, my.id)) return json({ error: 'weak' }); }
  if (op === 'create' && !(b.c >= SIM.YOUNG && b.c < SIM.KIT.length && Number.isInteger(b.c)) || ['create', 'erase', 'advance'].includes(op) && !(slot >= 0 && slot < 4)) return json({ error: 'slot' });
  const r = await ask(env, 'u:' + my.id, op, { token: my.token, pw, old: String(b.old ?? ''), name, keep, slot, c: b.c, to: b.to, on: b.on === true, cid: String(b.cid ?? '') }); if (r.ok && (op === 'logout' || op === 'remove')) return json({ ok: 1 }, 200, cookie()); return out(my.id, r);
}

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
    if (url.pathname.startsWith('/api/')) return account(req, env, url.pathname.slice(5));
    const m = url.pathname.match(/^\/ws\/([^/]+)$/);
    if (m) {
      // 마을은 사람마다 하나씩 따로 있다. 손님은 기기가 만든 긴 번호로 구분한다
      const town = m[1] === 'town', g = url.searchParams.get('g') || ''; if (!CODE.test(m[1]) && !(town && (url.searchParams.has('ch') || /^[a-z0-9]{16}$/.test(g)))) return json({ error: 'code' }, 400);
      if (req.headers.get('upgrade') !== 'websocket') return json({ error: 'upgrade' }, 426);
      const from = req.headers.get('origin'); if (from && new URL(from).host !== url.host) return json({ error: 'origin' }, 403);   // 다른 사이트에서 몰래 붙지 못하게
      // 캐릭터로 들어오면 누구인지 서버끼리만 주고받는다. 밖에서 보낸 x-who는 버린다
      const h = new Headers(req.headers), ch = url.searchParams.get('ch'); h.delete('x-who'); h.delete('x-town'); h.delete('cookie'); let room = m[1]; if (town) { room = 'town:g:' + g; h.set('x-town', '1'); }
      if (ch !== null) { const my = badge(req); if (town) room = 'town:u:' + (my?.id || 'none'); const w = my && /^[0-3]$/.test(ch) ? await ask(env, 'u:' + my.id, 'enter', { token: my.token, slot: +ch, room }) : { error: 'login' }; h.set('x-who', encodeURIComponent(JSON.stringify(w))); }
      return roomOf(env, room).fetch(new Request(req.url, { headers: h }));
    }
    return json({ error: 'not found' }, 404);
  },
};

// 빈 방 유지, 조용한 연결을 끊긴 것으로 보는 시간, 들어온다는 말이 없을 때 끊는 시간, 1초에 받을 최대 메시지
const HOLD = 90000, SILENT = 7000, GREET = 5000, FLOOD = 120;
export class Room {
  constructor(ctx, env) { this.env = env; this.game = this.open(); this.keep = 0; this.timer = null; this.socks = new Map(); }
  open() { const g = new RoomServer(undefined, this.town, true); g.paid = (w, xp, gold) => this.paid(w, xp, gold); return g; }
  // 방을 깰 때마다 받은 몫을 저장한다. 끊긴 사람도 함께. 실패하면 간격을 늘려 가며 다시 보낸다. 마지막 방이면 기록도 함께 보낸다
  paid(w, xp, gold) {
    if (!this.env?.USERS) return; const all = [...this.game.players.values()], end = w.open === 2, trial = w.map.zone === 'trial', run = `${w.run}.${w.at}`;
    for (const p of all) if (p.uid) {
      const b = { cid: p.cid, run, xp, gold, ...(end ? { s: w.took, n: all.length, k: w.kills, trial } : {}) }, tell = (ok, ticket) => { if (end) try { this.socks.get(p.id)?.ws.send(JSON.stringify({ t: 'saved', ok, ticket })); } catch { } }; const go = async n => { try { const r = await ask(this.env, 'u:' + p.acct, 'gain', b); tell(r.ok ? 1 : 0, r.ticket); } catch { if (n < 6) setTimeout(() => go(n + 1), 1000 * 2 ** n); else tell(0); } }; go(0);
    }
    // 기록판: 로그인한 사람이 한 명이라도 있는 팀만
    if (end && !trial && all.some(p => p.uid)) { const b = { s: w.took, p: all.map(p => ({ u: p.uid || null, c: p.c, lv: p.lv, n: p.uid && p.show ? p.n : null })) }, go = async n => { try { await ask(this.env, 'board', 'post', b); } catch { if (n < 4) setTimeout(() => go(n + 1), 1000 * 2 ** n); } }; go(0); }
  }
  alive() { return this.socks.size > 0 || Date.now() < this.keep; }
  async fetch(req) {
    const url = new URL(req.url);
    if (url.pathname === '/claim') { if (this.alive()) return new Response('taken', { status: 409 }); this.game = this.open(); this.keep = Date.now() + HOLD; return new Response('ok'); }
    if (url.pathname === '/kick') { this.out(url.searchParams.get('u')); return new Response('ok'); }
    const town = req.headers.get('x-town') === '1'; if (town && !this.town) { this.town = true; this.game = this.open(); }
    const [client, ws] = Object.values(new WebSocketPair()); ws.accept();
    let who = null; try { who = JSON.parse(decodeURIComponent(req.headers.get('x-who') || 'null')); } catch { }
    const s = { ws, id: 0, seen: Date.now(), sec: 0, n: 0 }, fresh = town || url.searchParams.get('new') === '1', late = setTimeout(() => { if (!s.id) this.shut(s, 1000, 'greet'); }, GREET);
    ws.addEventListener('message', e => {
      if (typeof e.data !== 'string') return; const now = Date.now(), sec = now / 1000 | 0; if (sec !== s.sec) { s.sec = sec; s.n = 0; } if (++s.n > FLOOD) return this.drop(s, true); s.seen = now;
      if (s.id) return e.data === '{"t":"bye"}' ? this.drop(s, true) : this.game.receive(s.id, e.data); if (s.over) return;
      let hello; try { hello = JSON.parse(e.data); } catch { } if (hello?.t !== 'join' || e.data.length > 400) return this.shut(s, 1000, 'greet'); clearTimeout(late); this.enter(s, hello, fresh, who);
    });
    ws.addEventListener('close', () => this.drop(s)); ws.addEventListener('error', () => this.drop(s)); return new Response(null, { status: 101, webSocket: client });
  }
  // 같은 아이디가 다른 곳에서 들어왔거나 계정이 바뀌면 여기 있던 캐릭터를 내보낸다
  out(uid, but) { for (const p of [...this.game.players.values()]) if (p.uid === uid && p.cid !== but) { const s = this.socks.get(p.id); this.socks.delete(p.id); this.game.leave(p.id); if (s) this.shut(s, 4001, 'moved'); } this.rest(); }
  rest() { if (!this.socks.size && this.timer) { this.keep = Date.now() + HOLD; clearInterval(this.timer); this.timer = null; } }
  enter(s, hello, fresh, who) {
    if (who?.error) { s.ws.send(JSON.stringify({ t: who.error })); return this.shut(s, 1000, who.error); }
    if (!this.alive()) { if (!fresh && !hello.key) { s.ws.send('{"t":"none"}'); return this.shut(s, 1000, 'none'); } this.game = this.open(); }
    if (who) this.out(who.uid, who.cid); const id = this.game.join(t => { try { s.ws.send(t); } catch { this.drop(s); } }, hello, who); if (!id) return this.shut(s, 1000, 'full');
    const old = this.socks.get(id); s.id = id; this.socks.set(id, s); if (old) this.shut(old, 4001, 'moved'); this.run();   // 같은 사람이 다시 들어오면 옛 연결을 닫는다
  }
  shut(s, code, why) { s.over = true; try { s.ws.close(code, why); } catch { } }
  // gone: 스스로 나간 경우. 아니면 캐릭터를 남겨 두고 돌아오기를 기다린다
  drop(s, gone) {
    if (s.over) return; this.shut(s, 1000, 'bye'); if (!s.id || this.socks.get(s.id) !== s) return; this.socks.delete(s.id); if (gone) this.game.leave(s.id); else this.game.lost(s.id);
    this.rest(); if (!this.socks.size) this.keep = Date.now() + HOLD;
  }
  // 사람이 있을 때만 돈다. 아무도 없으면 멈춰서 무료 사용량을 아낀다
  run() {
    if (this.timer) return; let last = Date.now(), acc = 0;
    this.timer = setInterval(() => { const now = Date.now(); acc += Math.min(250, now - last); last = now; while (acc >= SIM.STEP) { acc -= SIM.STEP; this.game.step(); } for (const s of [...this.socks.values()]) if (now - s.seen > SILENT) this.drop(s); }, SIM.STEP);
  }
}
