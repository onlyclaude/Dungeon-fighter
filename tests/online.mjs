// 서버 시험: Cloudflare의 부품을 흉내 내어 worker.js를 그대로 돌리고 진짜 시간으로 접속해 본다
import assert from 'node:assert/strict';
import { SIM } from '../public/sim.js';
import { GameClient, Wanderer } from '../public/client.js';
class Sock { constructor() { this.L = {}; this.dead = false; this.q = []; this.on = false; } accept() { this.on = true; this.q.splice(0).forEach(([t, e]) => this.fire(t, e)); } addEventListener(t, f) { (this.L[t] ||= []).push(f); } fire(t, e) { if (!this.on) return this.q.push([t, e]); for (const f of this.L[t] || []) f(e); } send(d) { if (this.dead) throw new Error('closed'); if (this.mute) return; setTimeout(() => this.peer.fire('message', { data: d }), 25); } close(code, reason) { if (this.dead) return; this.dead = this.peer.dead = true; setTimeout(() => this.peer.fire('close', { code, reason }), 30); } }
globalThis.WebSocketPair = class { constructor() { this[0] = new Sock(); this[1] = new Sock(); this[0].peer = this[1]; this[1].peer = this[0]; } };
const Real = Response; globalThis.Response = class extends Real { constructor(b, i = {}) { super(b, i.status === 101 ? { ...i, status: 200 } : i); if (i.webSocket) this.webSocket = i.webSocket; } };
const { default: worker, Room } = await import('../src/worker.js');
const rooms = new Map(), env = { ROOMS: { idFromName: n => n, get(n, o) { assert.equal(o.locationHint, 'apac-ne'); if (!rooms.has(n)) rooms.set(n, new Room()); const r = rooms.get(n); return { fetch: q => r.fetch(typeof q === 'string' ? new Request(q) : q) }; } } };
const call = (p, h, method = 'GET') => worker.fetch({ url: 'https://game.test' + p, method, headers: new Headers(h) }, env), wait = ms => new Promise(r => setTimeout(r, ms));
const plug = async (o, code, q = '') => { const s = (await call('/ws/' + code + q, { upgrade: 'websocket', origin: 'https://game.test' })).webSocket; o.s = s; o.got = []; o.closed = null; s.accept(); s.addEventListener('message', e => { if (o.s !== s) return; o.got.push(e.data); o.box.push([e.data, performance.now()]); }); s.addEventListener('close', e => o.closed = e); s.send(JSON.stringify(o.c.hello())); return o; };
const join = (code, i, q) => { const o = { box: [] }; o.link = { send: d => { try { o.s.send(d); } catch { } } }; o.c = new GameClient(o.link, '사람' + i, i); o.w = new Wanderer(o.c); return plug(o, code, q); };
const pump = o => { for (const [m, t] of o.box.splice(0)) o.c.recv(JSON.parse(m), t); }, type = (o, i = 0) => JSON.parse(o.got[i]).t;
const play = async (P, ms, stop = 700) => { let last = performance.now(), acc = 0, pt = 0; const t0 = last; while (performance.now() - t0 < ms) { await wait(8); const n = performance.now(); acc += n - last; last = n; P.forEach(pump); if (n - pt > 1000) { pt = n; P.forEach(o => o.c.ping(n)); } while (acc >= SIM.STEP) { acc -= SIM.STEP; for (const o of P) o.c.step(n - t0 > ms - stop ? 0 : o.w.dir(), n); } } P.forEach(pump); };

const { code } = await (await call('/api/new', {}, 'POST')).json(); assert.match(code, /^\d{4}$/); console.log('방 만들기', code);
assert.equal((await call('/ws/' + code, {})).status, 426); assert.equal((await call('/ws/12', { upgrade: 'websocket' })).status, 400); assert.equal((await call('/ws/' + code, { upgrade: 'websocket', origin: 'https://bad.test' })).status, 403); assert.equal((await call('/api/new', {})).status, 405); console.log('잘못된 요청 거절');
const none = await join(code === '9999' ? '9998' : '9999', 9); await wait(120); assert.equal(type(none), 'none'); console.log('없는 방 거절');
const P = []; for (let i = 0; i < 4; i++) P.push(await join(code, i)); const five = await join(code, 5); await wait(120); assert.equal(type(five), 'full'); console.log('다섯 번째 거절');
const room = rooms.get(code), same = () => { for (const o of P) { const s = room.game.players.get(o.c.id); assert.equal(s.x, o.c.me.x); assert.equal(s.y, o.c.me.y); for (const q of P) { let v; for (let i = 0; i < 40; i++) v = q.c.view(performance.now(), 1, .1).find(p => p.id === o.c.id); assert.ok(Math.hypot(v.x - s.x, v.y - s.y) < .01); } } };
await play(P, 4000); same(); assert.ok(P.every(o => o.c.stat.fix === 0)); assert.equal(P[0].c.who.get(P[2].c.id).n, '사람2'); console.log('4명이 서로 같은 위치를 봄, 보정 0번');
// 갑자기 끊겼다가 같은 자리로
const me = P[1], id = me.c.id, at = { ...room.game.players.get(id) }; me.s.close(1006, ''); await wait(150); pump(P[0]); assert.equal(room.game.players.size, 4); assert.equal(P[0].c.who.get(id).away, 1); const six = await join(code, 6); await wait(120); assert.equal(type(six), 'full'); console.log('끊긴 사람의 자리를 지킴');
await plug(me, code); await wait(150); pump(me); pump(P[0]); assert.equal(me.c.id, id); assert.equal(me.c.me.x, at.x); assert.equal(me.c.me.y, at.y); assert.equal(P[0].c.who.get(id).away, 0); await play(P, 2500); same(); console.log('같은 캐릭터, 같은 자리로 돌아와 계속 움직임');
// 옛 연결이 살아 있는 채로 새로 들어옴(와이파이에서 데이터로 바뀐 경우)
const old = me.s; let oldEnd; old.addEventListener('close', e => oldEnd = e); await plug(me, code); await wait(200); pump(me); assert.equal(oldEnd.code, 4001); assert.equal(room.socks.size, 4); assert.equal(room.game.players.get(id).away, 0); await play(P, 1500); same(); console.log('옛 연결만 정리됨');
// 소리 없이 끊긴 연결
P[3].s.mute = true; const t0 = performance.now(); while (!room.game.players.get(P[3].c.id).away && performance.now() - t0 < 9000) await play(P.slice(0, 3), 300, 0); assert.ok(room.game.players.get(P[3].c.id).away); console.log('조용히 끊긴 것도 알아챔', Math.round((performance.now() - t0) / 1000) + '초');
P[3].s.send = () => { }; P[2].s.send('{"t":"bye"}'); await wait(200); assert.equal(room.game.players.size, 3); pump(P[0]); assert.ok(!P[0].c.who.has(P[2].c.id)); console.log('스스로 나가면 바로 사라짐');
room.game.players.get(P[3].c.id).away -= 61000; room.game.sweep(); assert.equal(room.game.players.size, 2); console.log('60초가 지나면 자리를 비움');
for (let i = 0; i < 200; i++) P[0].s.send('{"t":"ping","a":1}'); await wait(200); assert.equal(room.socks.size, 1); console.log('메시지 폭탄 차단');
me.s.close(1006, ''); await wait(200); assert.equal(room.timer, null); const k = me.c.key; await plug(me, code); await wait(150); pump(me); assert.equal(me.c.key, k); console.log('모두 끊겨도 90초 안에는 이어짐');
me.s.close(1006, ''); await wait(100); room.keep = 0; const gone = await join(code, 1); await wait(120); assert.equal(type(gone), 'none'); await plug(me, code); await wait(150); assert.equal(type(me), 'hi'); console.log('서버가 새로 켜져도 하던 사람은 같은 번호로 다시 들어감'); process.exit(0);
