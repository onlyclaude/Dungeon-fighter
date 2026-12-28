// 서버 시험: Cloudflare의 부품을 흉내 내어 worker.js를 그대로 돌리고 진짜 시간으로 접속해 본다
import assert from 'node:assert/strict';
import { SIM } from '../public/sim.js';
import { GameClient, Wanderer } from '../public/client.js';
class Sock { constructor() { this.L = {}; this.dead = false; this.q = []; this.on = false; } accept() { this.on = true; this.q.splice(0).forEach(([t, e]) => this.fire(t, e)); } addEventListener(t, f) { (this.L[t] ||= []).push(f); } fire(t, e) { if (!this.on) return this.q.push([t, e]); for (const f of this.L[t] || []) f(e); } send(d) { if (this.dead) throw new Error('closed'); setTimeout(() => this.peer.fire('message', { data: d }), 20 + Math.random() * 10); } close(code, reason) { if (this.dead) return; this.dead = this.peer.dead = true; setTimeout(() => this.peer.fire('close', { code, reason }), 40); } }
globalThis.WebSocketPair = class { constructor() { this[0] = new Sock(); this[1] = new Sock(); this[0].peer = this[1]; this[1].peer = this[0]; } };
const Real = Response; globalThis.Response = class extends Real { constructor(b, i = {}) { super(b, i.status === 101 ? { ...i, status: 200 } : i); if (i.webSocket) this.webSocket = i.webSocket; } };
const { default: worker, Room } = await import('../src/worker.js');
const rooms = new Map(), env = { ROOMS: { idFromName: n => n, get(n, o) { assert.equal(o.locationHint, 'apac-ne'); if (!rooms.has(n)) rooms.set(n, new Room()); const r = rooms.get(n); return { fetch: q => r.fetch(typeof q === 'string' ? new Request(q) : q) }; } } };
const call = (p, h, method = 'GET') => worker.fetch({ url: 'https://game.test' + p, method, headers: new Headers(h) }, env), wait = ms => new Promise(r => setTimeout(r, ms));
const join = async (code, i, q = '') => { const r = await call('/ws/' + code + q, { upgrade: 'websocket', origin: 'https://game.test' }), s = r.webSocket, link = { box: [], got: [], send: d => s.send(d) }; s.accept(); s.addEventListener('message', e => { link.got.push(e.data); link.box.push([e.data, performance.now()]); }); s.addEventListener('close', e => link.closed = e.reason); const c = new GameClient(link, '사람' + i, i); return { link, s, c, w: new Wanderer(c) }; };
const pump = o => { for (const [m, t] of o.link.box.splice(0)) o.c.recv(JSON.parse(m), t); };

const { code } = await (await call('/api/new', {}, 'POST')).json(); assert.match(code, /^\d{4}$/); console.log('방 만들기', code);
assert.equal((await call('/ws/' + code, {})).status, 426); assert.equal((await call('/ws/12', { upgrade: 'websocket' })).status, 400); assert.equal((await call('/ws/' + code, { upgrade: 'websocket', origin: 'https://bad.test' })).status, 403); assert.equal((await call('/api/new', {})).status, 405); console.log('잘못된 요청 거절');
const none = await join(code === '9999' ? '9998' : '9999', 9); await wait(120); assert.equal(JSON.parse(none.link.got[0]).t, 'none'); console.log('없는 방 거절');
const P = []; for (let i = 0; i < 4; i++) P.push(await join(code, i)); const five = await join(code, 5); await wait(120); assert.equal(JSON.parse(five.link.got[0]).t, 'full'); console.log('다섯 번째 거절');
let last = performance.now(), acc = 0; const t0 = last; while (performance.now() - t0 < 6000) { await wait(8); const n = performance.now(); acc += n - last; last = n; P.forEach(pump); while (acc >= SIM.STEP) { acc -= SIM.STEP; for (const o of P) o.c.step(n - t0 > 5000 ? 0 : o.w.dir(), n); } } P.forEach(pump);
const room = rooms.get(code); for (const o of P) { const s = room.game.players.get(o.c.id), v = P[0].c.view(performance.now(), 1, .016).find(p => p.id === o.c.id); assert.equal(s.x, o.c.me.x); assert.equal(s.y, o.c.me.y); assert.ok(Math.hypot(v.x - s.x, v.y - s.y) < .01); assert.equal(o.c.stat.fix, 0); } assert.equal(new Set(P.map(o => o.c.id)).size, 4); console.log('4명이 서로 같은 위치를 봄, 보정 0번');
P[1].s.close(1000, 'x'); await wait(200); assert.equal(room.socks.size, 3); pump(P[0]); assert.ok(!P[0].c.snaps.at(-1).p.has(P[1].c.id)); console.log('나간 사람 사라짐');
for (let i = 0; i < 200; i++) P[2].s.send('{"t":"ping","a":1}'); await wait(200); assert.equal(room.socks.size, 2); console.log('메시지 폭탄 차단');
P[0].s.close(); P[3].s.close(); await wait(200); assert.equal(room.timer, null); const back = await join(code, 1); await wait(120); assert.equal(JSON.parse(back.link.got[0]).t, 'hi'); back.s.close(); await wait(100); console.log('빈 방은 멈추고, 1분 안에는 다시 들어갈 수 있음');
room.keep = 0; const gone = await join(code, 1); await wait(120); assert.equal(JSON.parse(gone.link.got[0]).t, 'none'); console.log('오래 빈 방은 닫힘'); process.exit(0);
