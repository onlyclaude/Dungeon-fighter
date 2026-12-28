// 처음 화면, 조작, 접속을 잇는다.
import { SPR } from './sprites.js';
import { CLASSES } from './classes.js';
import { SIM } from './sim.js';
import { RoomServer } from './server.js';
import { GameClient, NetLink, SlowLink, Wanderer } from './client.js';
import { makeView } from './view.js';

const $ = i => document.getElementById(i), V = makeView($('g')), touch = matchMedia('(hover:none)').matches;
let mem = {}; try { mem = JSON.parse(localStorage.getItem('dot-dungeon') || '{}'); } catch { }
const save = o => { Object.assign(mem, o); try { localStorage.setItem('dot-dungeon', JSON.stringify(mem)); } catch { } };
let job = mem.c >= 0 && mem.c < 10 ? mem.c : 8, G = null;                 // G: 지금 하는 판 { link, g, code } 또는 연습 { srv, bots }

/* ---------- 직업 고르기 ---------- */
const card = (c, i) => `<button class="job" data-c="${i}" style="--k:${c.bg}"><canvas width="110" height="100"></canvas>${c.name}</button>`;
$('jobs').innerHTML = $('pick').innerHTML = CLASSES.map(card).join('');
const choose = c => { job = c; save({ c }); G?.g.setClass(c); $('cn').textContent = CLASSES[c].name; document.documentElement.style.setProperty('--c', CLASSES[c].bg); document.querySelectorAll('.job').forEach(b => b.setAttribute('aria-pressed', b.dataset.c == c)); };
for (const p of ['jobs', 'pick']) $(p).onclick = e => { const b = e.target.closest('button'); if (!b) return; choose(+b.dataset.c); if (e.detail) b.blur(); if (p === 'pick' && innerWidth < 640) $('bp').click(); };

/* ---------- 들어가고 나가기 ---------- */
const WHY = { none: '그 번호의 방이 없습니다. 코드를 다시 확인해 주세요.', full: '방이 꽉 찼습니다. 한 방에는 4명까지 들어갑니다.', fail: '서버에 연결하지 못했습니다. 와이파이가 막는 것일 수 있으니 다른 연결로 해 보세요.', slow: '서버가 대답하지 않습니다. 잠시 뒤 다시 해 주세요.', lost: '연결이 끊겼습니다.', busy: '방을 만들지 못했습니다. 잠시 뒤 다시 해 주세요.' };
const say = t => $('say').textContent = t, busy = v => { for (const b of ['make', 'join', 'solo']) $(b).disabled = v; }, nick = () => { const n = $('nick').value.trim().slice(0, 10) || '모험가'; save({ n: $('nick').value.trim() }); return n; };
const start = () => { $('home').hidden = $('msg').hidden = true; $('top').hidden = false; document.querySelectorAll('.solo').forEach(e => e.hidden = !G.srv); $('copy').hidden = !G.code; $('tip').style.opacity = 1; $('tip').off = 0; V.reset(); choose(job); $('g').focus(); };
const home = t => { leave(); $('home').hidden = false; $('top').hidden = $('msg').hidden = true; $('tip').style.opacity = 0; busy(false); say(t || ''); };
const leave = () => { if (!G) return; const g = G; G = null; for (const o of [g.link, ...(g.bots || []).map(b => b.l)]) o.close(); };
function enter(code, fresh) {
  busy(true); say('들어가는 중'); const name = nick(), url = `${location.protocol === 'https:' ? 'wss' : 'ws'}://${location.host}/ws/${code}${fresh ? '?new=1' : ''}`;
  const link = new NetLink(url, { onopen: () => { leave(); G = { link, g, code }; history.replaceState(null, '', '#' + code); busy(false); say(''); start(); }, onend: (why, was) => { if (why === 'left') return; if (!was) { busy(false); if (!$('msg').hidden) { $('mt').textContent = WHY[why === 'lost' ? 'fail' : why]; } else say(WHY[why === 'lost' ? 'fail' : why]); return; } if (G?.link === link) { $('msg').hidden = false; $('mt').textContent = WHY.lost; $('msg').code = code; } } }), g = new GameClient(link, name, job);
}
async function make() { busy(true); say('방 만드는 중'); try { const r = await fetch('/api/new', { method: 'POST' }), j = await r.json(); if (!r.ok) throw 0; enter(j.code, true); } catch { busy(false); say(WHY[navigator.onLine === false ? 'fail' : 'busy']); } }
const tryJoin = () => { const c = $('code').value.trim(); if (!/^\d{4}$/.test(c)) return say('방 코드는 숫자 4자리입니다.'); enter(c); };
$('make').onclick = make; $('join').onclick = tryJoin; $('code').oninput = e => e.target.value = e.target.value.replace(/\D/g, ''); $('code').onkeydown = e => { if (e.key === 'Enter' && !e.isComposing) tryJoin(); };
$('out').onclick = () => { history.replaceState(null, '', location.pathname); home(); }; $('back').onclick = $('out').onclick; $('again').onclick = () => { const c = $('msg').code; $('mt').textContent = '다시 들어가는 중'; enter(c, true); };
$('copy').onclick = async e => { const t = `${location.origin}/#${G.code}`; try { await navigator.clipboard.writeText(t); e.target.textContent = '복사했습니다'; } catch { e.target.textContent = '방 코드 ' + G.code; } setTimeout(() => e.target.textContent = '초대 링크 복사', 1800); e.target.blur(); };
setInterval(() => { if (G?.code) G.g.ping(performance.now()); }, 2000);

/* ---------- 혼자 연습 ---------- */
const NET = [{ rtt: 0, jitter: 0 }, { rtt: 150, jitter: 12 }, { rtt: 300, jitter: 25 }, { rtt: 120, jitter: 60, stall: 1 }], cfg = { ...NET[1] };
const press = (id, v) => [...$(id).children].forEach(b => b.setAttribute('aria-pressed', b.dataset.v == v));
const seat = (srv, n, c) => { const l = new SlowLink(srv, cfg), g = new GameClient(l, n, c); l.open(); return { l, g }; };
const crew = n => { const B = G.bots; while (B.length > n) B.pop().l.close(); while (B.length < n) { const b = seat(G.srv, '동료 ' + (B.length + 1), [0, 3, 9][B.length] === job ? 4 : [0, 3, 9][B.length]); b.w = new Wanderer(b.g); B.push(b); } press('bots', n); };
$('solo').onclick = () => { const srv = new RoomServer(), me = seat(srv, nick(), job); G = { srv, link: me.l, g: me.g, bots: [], a: 0 }; press('rtt', NET.findIndex(n => n.rtt === cfg.rtt)); crew(3); start(); };
$('rtt').onclick = e => { const b = e.target.closest('button'); if (!b) return; for (const k in cfg) delete cfg[k]; Object.assign(cfg, NET[b.dataset.v]); press('rtt', b.dataset.v); G.g.stat.fix = 0; b.blur(); };
$('bots').onclick = e => { const b = e.target.closest('button'); if (b) { crew(+b.dataset.v); b.blur(); } };
const fold = (b, p, q, r) => $(b).onclick = e => { const o = $(p).hidden; $(p).hidden = !o; $(b).setAttribute('aria-expanded', o); if (o && innerWidth < 640) { $(r).hidden = true; $(q).setAttribute('aria-expanded', false); } if (e.detail) $(b).blur(); }; fold('bp', 'pick', 'bl', 'lab'); fold('bl', 'lab', 'bp', 'pick');

/* ---------- 조작 ---------- 한글 입력 상태에서도 되도록 글자 대신 키 위치를 본다 */
const held = {}, K = { KeyW: [0, -1], KeyS: [0, 1], KeyA: [-1, 0], KeyD: [1, 0] }, J = $('joy'); let joy = null;
const hint = () => { if (!$('tip').off) { $('tip').off = 1; setTimeout(() => $('tip').style.opacity = 0, 1500); } }, end = () => { joy = null; J.style.display = 'none'; }, drop = () => { for (const k in held) delete held[k]; end(); };
addEventListener('keydown', e => { if (!G || e.target.tagName === 'INPUT' && e.target.type === 'text' || !K[e.code] || e.ctrlKey || e.metaKey || e.altKey) return; held[e.code] = 1; e.preventDefault(); hint(); }); addEventListener('keyup', e => delete held[e.code]); addEventListener('blur', drop); document.addEventListener('visibilitychange', drop);
$('g').addEventListener('pointerdown', e => { $('g').focus(); if (!G || e.pointerType === 'mouse' || joy) return; joy = { id: e.pointerId, x: e.clientX, y: e.clientY, dx: 0, dy: 0 }; try { $('g').setPointerCapture(e.pointerId); } catch { } J.style.display = 'block'; J.style.left = e.clientX + 'px'; J.style.top = e.clientY + 'px'; J.firstChild.style.transform = ''; });
$('g').addEventListener('pointermove', e => { if (!joy || e.pointerId !== joy.id) return; const x = e.clientX - joy.x, y = e.clientY - joy.y, l = Math.hypot(x, y), m = Math.min(1, 46 / (l || 1)); J.firstChild.style.transform = `translate(${x * m}px,${y * m}px)`; joy.dx = l > 12 ? x : 0; joy.dy = l > 12 ? y : 0; hint(); });
for (const t of ['pointerup', 'pointercancel']) $('g').addEventListener(t, e => { if (joy && e.pointerId === joy.id) end(); });
const dir = () => { if (joy) return SIM.dirOf(joy.dx, joy.dy); let x = 0, y = 0; for (const k in held) { x += K[k][0]; y += K[k][1]; } return SIM.dirOf(x, y); };
$('tip').textContent = touch ? '화면 아무 곳이나 누른 채 끌면 그쪽으로 움직입니다' : 'W A S D로 움직이세요';

/* ---------- 화면 돌리기 ---------- */
let last = 0, cA = 0, fps = 0, sent = 0, tS = 0; const tags = new Map(), IDLE = [{ id: 0, me: 1, x: SIM.ROOM.w / 2, y: 250, f: 1, m: 0, c: job, n: '' }];
const label = (p, x, y) => { let s = tags.get(p.id); if (!s) { s = document.createElement('span'); $('names').append(s); tags.set(p.id, s); } if (s.textContent !== p.n) s.textContent = p.n; s.style.color = CLASSES[p.c].bg; s.style.transform = `translate(${x * V.px}px,${y * V.px}px) translate(-50%,-100%)`; };
function loop(t) {
  requestAnimationFrame(loop); const ms = Math.min(250, t - (last || t)), dt = ms / 1000; last = t; if (!G) { IDLE[0].c = job; V.draw(IDLE, dt); for (const s of tags.values()) s.remove(); tags.clear(); return; }
  const all = [{ l: G.link, g: G.g }, ...(G.bots || [])], now = performance.now(); for (const o of all) o.l.pump(now); if (G.srv) { G.a += ms; while (G.a >= SIM.STEP) { G.a -= SIM.STEP; G.srv.step(); } } cA += ms; while (cA >= SIM.STEP) { cA -= SIM.STEP; G.g.step(dir(), now); for (const b of G.bots || []) b.g.step(b.w.dir(), now); }
  const L = G.g.view(now, cA / SIM.STEP, dt); V.draw(L, dt, $('srv').checked && G.g.srv); const seen = new Set(); for (const [p, x, y] of V.spots) { seen.add(p.id); label(p, x, y); } for (const [i, s] of tags) if (!seen.has(i)) { s.remove(); tags.delete(i); }
  fps++; if (t - tS > 1000) { const q = G.g.stat; if (G.srv) G.g.ping(now); $('who').innerHTML = G.code ? `방 코드 <b>${G.code}</b> · ${L.length}/4명` : '혼자 연습'; $('d1').textContent = (q.rtt / 1000).toFixed(2) + '초'; $('d2').textContent = q.fix + '번'; $('d3').textContent = Math.max(0, q.sent - sent); $('d4').textContent = Math.round(fps * 1000 / (t - tS)); sent = q.sent; fps = 0; tS = t; }
}
// 그림을 미리 만들어 두어 처음 움직일 때 멈칫하지 않게 한다
const jobs = CLASSES.flatMap(c => [...[0, 1, 2, 3].map(i => [c.id, 'idle', i]), ...[0, 1, 2, 3, 4, 5].map(i => [c.id, 'walk', i])]), total = jobs.length;
function prep() {
  const e = performance.now() + 24; while (jobs.length && performance.now() < e) SPR.frame(...jobs.shift(), ''); $('bar').style.width = (1 - jobs.length / total) * 100 + '%'; if (jobs.length) return requestAnimationFrame(prep);
  document.querySelectorAll('.job').forEach(b => b.firstChild.getContext('2d').drawImage(SPR.frame(CLASSES[b.dataset.c].id, 'idle', 0, ''), 34, 28, 110, 100, 0, 0, 110, 100));
  $('load').remove(); $('nick').value = mem.n || ''; const h = location.hash.slice(1); home(/^\d{4}$/.test(h) ? '초대받은 방입니다. 직업과 이름을 정하고 들어가기를 누르세요.' : ''); if (/^\d{4}$/.test(h)) { $('code').value = h; $('join').className = 'main'; $('make').className = ''; } choose(job); requestAnimationFrame(loop);
}
requestAnimationFrame(prep); globalThis.GAME = { get now() { return G; } };
