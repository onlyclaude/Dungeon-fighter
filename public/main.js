// 처음 화면, 조작, 접속을 잇는다.
import { SPR } from './sprites.js';
import { CLASSES } from './classes.js';
import { SIM } from './sim.js';
import { RoomServer } from './server.js';
import { GameClient, NetLink, SlowLink, Wanderer } from './client.js';
import { makeView } from './view.js';
import { makeAccount } from './account.js';

const $ = i => document.getElementById(i), V = makeView($('g')), touch = matchMedia('(hover:none)').matches;
let mem = {}; try { mem = JSON.parse(localStorage.getItem('dot-dungeon') || '{}'); } catch { }
const save = o => { Object.assign(mem, o); try { localStorage.setItem('dot-dungeon', JSON.stringify(mem)); } catch { } };
const show = {}; let job = mem.c >= SIM.YOUNG && mem.c < CLASSES.length ? mem.c : SIM.YOUNG, G = null;                 // G: 지금 하는 판 { link, g, code } 또는 연습 { srv, bots }

/* ---------- 직업 고르기 ---------- */
const card = (c, i) => `<button class="job" data-c="${i}" style="--k:${c.bg}"><canvas width="110" height="100"></canvas>${c.name}</button>`;
$('pick').innerHTML = CLASSES.map(card).join(''); $('jobs').innerHTML = CLASSES.map(card).slice(SIM.YOUNG).join('');   // 처음에는 네 견습만 고른다. 연습에서는 모두 써 볼 수 있다
const choose = c => { job = c; if (!G) save({ c }); G?.g.setClass(c); $('cn').textContent = CLASSES[c].name; document.documentElement.style.setProperty('--c', CLASSES[c].bg); document.querySelectorAll('.job[data-c]').forEach(b => b.setAttribute('aria-pressed', b.dataset.c == c)); kit(c); };
// 직업 설명과 스킬 버튼
const SK = 'KLUIOQ', has = c => !!SIM.KIT[c].sk, able = c => [...SK].filter(k => CLASSES[c].skills.some(s => s[0] === k));
function kit(c) {
  const C = CLASSES[c], S = k => C.skills.find(s => s[0] === k), row = (k, s) => `<li><b>${k}</b><span>${s[1]}. ${s[3]}</span></li>`; for (const k in show) delete show[k];
  const art = SPR.big(C.id); $('about').className = art ? 'art' : ''; $('about').innerHTML = (art ? `<img src="${art}" alt="${C.name}">` : '') + `<div><p><b>${C.kind}</b> · ${C.weapon} · ${C.role}</p>` + (has(c) ? `<p>${C.gauge[0] ? C.gauge[0] + ': ' + C.gauge[1] : C.look}</p><ul>${row('J', S('J'))}${able(c).map(k => row(k, S(k))).join('')}${row('스페이스', S('Space'))}</ul>` : '') + '</div>';
  const cell = (k, n, s) => `<span data-s="${s}"><b>${k}</b>${n}<i class="cool"></i><em class="left"></em></span>`; $('keys').innerHTML = cell('J', '공격', 'a') + able(c).map(k => cell(k, S(k)[1], SK.indexOf(k) + 1)).join('') + cell('스페이스', '회피', 'd');
  $('ps').innerHTML = has(c) ? able(c).map(k => `<button data-s="${SK.indexOf(k) + 1}">${S(k)[1]}<i class="cool"></i><em class="left"></em></button>`).join('') : ''; $('gauge').hidden = c >= SIM.YOUNG; $('gauge').className = c === 1 ? 'pips' : ''; $('gauge').lastElementChild.innerHTML = c === 0 || c === 4 || c === 5 ? '<i></i><u></u>' : c > 2 ? '<i></i>' : '';
}
for (const p of ['jobs', 'pick']) $(p).onclick = e => { const b = e.target.closest('button'); if (!b) return; choose(+b.dataset.c); if (e.detail) b.blur(); if (p === 'pick' && innerWidth < 640) $('bp').click(); };

const face = (v, id) => { const x = v.getContext('2d'); if (!SPR.card(x, id, 110, 100, 55, 30)) x.drawImage(SPR.frame(id, 'idle', 0, ''), 34, 28, 110, 100, 0, 0, 110, 100); };
const ACC = makeAccount({ SIM, SPR, CLASSES, choose, say: t => say(t), draw: face, mem, save }), known = ACC.start(); ACC.job = () => job;

/* ---------- 들어가고 나가기 ---------- */
const WHY = { login: '로그인이 풀렸습니다. 처음 화면에서 다시 로그인해 주세요.', slot: '캐릭터를 찾지 못했습니다. 처음 화면에서 다시 골라 주세요.', none: '그 번호의 방이 없습니다. 코드를 다시 확인해 주세요.', full: '방이 꽉 찼습니다. 한 방에는 4명까지 들어갑니다.', fail: '서버에 연결하지 못했습니다. 와이파이가 막는 것일 수 있으니 다른 연결로 해 보세요.', slow: '서버가 대답하지 않습니다. 잠시 뒤 다시 해 주세요.', lost: '연결이 끊겼습니다.', busy: '방을 만들지 못했습니다. 잠시 뒤 다시 해 주세요.', moved: '같은 아이디로 다른 곳에서 접속했습니다. 그쪽에서 이어서 하면 됩니다.', greet: '서버가 대답하지 않습니다. 새로고침해 주세요.' };
const say = t => { $('say').textContent = $('csay').textContent = t; if (t && !G) $('say').scrollIntoView({ block: 'nearest' }); }, busy = v => { for (const b of ['make', 'join', 'solo', 'totown', 'cmake', 'cjoin']) $(b).disabled = v; }, nick = () => { const n = $('nick').value.trim().slice(0, 10) || '모험가'; save({ n: $('nick').value.trim() }); return n; };
const start = () => { for (const k in show) delete show[k]; $('win').hidden = $('boss').hidden = true; document.body.classList.remove('won'); $('home').hidden = $('msg').hidden = true; $('top').hidden = $('hud').hidden = $('pads').hidden = $('wave').hidden = false; document.querySelectorAll('.solo').forEach(e => e.hidden = !G.srv); document.querySelectorAll('.net').forEach(e => e.hidden = !G.code); const T = G.code === 'town'; $('copy').hidden = !G.code || T; $('bp').hidden = !G.srv; if (!G.srv) $('pick').hidden = true; $('tbag').hidden = !T; $('ttown').hidden = !!G.srv; $('cave').hidden = true; ACC.shut(); $('tip').style.opacity = 1; $('tip').off = 0; V.reset(); choose(job); tip(); $('g').focus(); };
const home = t => { $('prompt').hidden = $('cave').hidden = true; if (G?.code !== 'town') ACC.shut(); document.body.classList.remove('won'); leave(); band(''); $('home').hidden = false; $('top').hidden = $('msg').hidden = $('hud').hidden = $('pads').hidden = $('wave').hidden = $('win').hidden = $('boss').hidden = true; $('title').classList.remove('go'); $('tip').style.opacity = 0; busy(false); say(t || ''); ACC.render(); ACC.refresh().then(() => { if (!G) ACC.render(); }); };
const leave = () => { if (!G) return; const g = G; G = null; for (const o of [g.link, ...(g.bots || []).map(b => b.l)]) o.close(); };
// 이 창에서 하던 판을 적어 둔다. 새로고침해도 1분 안이면 같은 캐릭터로 이어진다
const SEAT = 'dot-dungeon-seat', seatOf = () => { try { const s = JSON.parse(sessionStorage.getItem(SEAT)); return s && Date.now() - s.t < 60000 ? s : null; } catch { return null; } }, keepSeat = s => { try { s ? sessionStorage.setItem(SEAT, JSON.stringify(s)) : sessionStorage.removeItem(SEAT); } catch { } };
const band = t => { $('band').hidden = !t; $('band').textContent = t || ''; };
function enter(code, fresh, key) {
  const ch = ACC.char() ? ACC.slot : null, town = code === 'town'; let q = ch === null ? '' : '?ch=' + ch; if (town && ch === null) q = '?g=' + (key && mem.g ? mem.g : (save({ g: Array.from({ length: 16 }, () => 'abcdefghjkmnpqrstuvwxyz23456789'[Math.random() * 31 | 0]).join('') }), mem.g));
  busy(true); say(key ? '하던 방으로 돌아가는 중' : '들어가는 중'); let lost = 0, away = 0;
  const link = new NetLink(`${location.protocol === 'https:' ? 'wss' : 'ws'}://${location.host}/ws/${code}${q}`, fresh, (state, why) => {
    if (state === 'on') { band(''); if (G?.link === link) { if (lost) { band('다시 연결됐습니다'); setTimeout(() => G?.link === link && link.state === 'on' && band(''), 1400); } lost = 0; return; } leave(); G = { link, g, code, ch }; history.replaceState(null, '', town ? location.pathname : '#' + code); busy(false); say(''); start(); }
    if (state === 'retry') { lost = 1; band('연결이 끊겨 다시 잇는 중입니다. 자리는 1분 동안 지켜 둡니다.'); }
    if (state === 'end' && why !== 'left') { band(''); if (G?.link === link) { $('msg').hidden = false; $('mt').textContent = WHY[why] || WHY.lost; $('msg').code = code; if (why === 'moved') G.code = null; } else { busy(false); if (key) keepSeat(null); if (!$('msg').hidden) $('mt').textContent = WHY[why] || WHY.fail; else say(key && why === 'none' ? '' : WHY[why] || WHY.fail); } }
  }), g = new GameClient(link, nick(), job); g.key = key || null; link.hello = () => g.hello();
}
async function make() { busy(true); say('방 만드는 중'); try { const r = await fetch('/api/new', { method: 'POST' }), j = await r.json(); if (!r.ok) throw 0; enter(j.code, true); } catch { busy(false); say(WHY[navigator.onLine === false ? 'fail' : 'busy']); } }
const tryJoin = () => { const c = $('code').value.trim(); if (!/^\d{4}$/.test(c)) return say('방 코드는 숫자 4자리입니다.'); enter(c); };
$('make').onclick = $('cmake').onclick = make; $('join').onclick = tryJoin;
/* ---------- 마을 ---------- */
const toTown = () => { say(''); enter('town', true); }; $('totown').onclick = toTown; $('cx').onclick = () => { $('cave').hidden = true; }; $('cjoin').onclick = () => { $('code').value = $('ccode').value; tryJoin(); }; $('ccode').oninput = e => e.target.value = e.target.value.replace(/\D/g, ''); $('ccode').onkeydown = e => { if (e.key === 'Enter' && !e.isComposing) $('cjoin').click(); };
$('tbag').onclick = $('wbag').onclick = e => { e.target.blur(); drop(); ACC.bag(); }; $('ttown').onclick = $('wtown').onclick = e => { e.target.blur(); if (G?.code === 'town') { G.g.send({ t: 'go', to: 'town' }); $('win').hidden = true; } else toTown(); };
Object.assign(ACC, { born: toTown, leave: () => { if (G) { keepSeat(null); leave(); band(''); home(); } }, became: to => { $('gimg').src = SPR.big(CLASSES[to].id); $('gname').textContent = CLASSES[to].name; $('gname').style.color = CLASSES[to].bg; $('grew').hidden = false; $('gok').focus(); }, trying: to => { ACC.leave(); practice(to, 0); G.trying = 1; } }); $('gok').onclick = () => { $('grew').hidden = true; toTown(); };
// 마을의 문 앞에 서면 들어갈 수 있다
let door = null; const nearDoor = () => { const S = G?.g.world.stage, m = G?.g.me; if (!m || S?.open !== 3 || !$('cave').hidden || ACC.open()) return null; const R = SIM.ROOMS[S.at]; return R.doors?.find(d => Math.abs(m.x - R.ox - d.x) < 78 && m.y < 116) || null; };
const useDoor = () => { if (!door) return; drop(); if (door.k === 'trial') G.g.send({ t: 'go', to: 'trial' }); else { say(''); $('cave').hidden = false; } }; $('prompt').onclick = useDoor; $('code').oninput = e => e.target.value = e.target.value.replace(/\D/g, ''); $('code').onkeydown = e => { if (e.key === 'Enter' && !e.isComposing) tryJoin(); };
$('out').onclick = () => { const t = G?.trying; keepSeat(null); history.replaceState(null, '', location.pathname); home(); if (t) ACC.adv(); }; $('back').onclick = $('out').onclick; $('again').onclick = () => { const c = $('msg').code; $('mt').textContent = '다시 들어가는 중'; enter(c, true, G?.g.key); };
$('copy').onclick = async e => { const t = `${location.origin}/#${G.code}`; try { await navigator.clipboard.writeText(t); e.target.textContent = '복사했습니다'; } catch { e.target.textContent = '방 코드 ' + G.code; } setTimeout(() => e.target.textContent = '초대 링크 복사', 1800); e.target.blur(); };
setInterval(() => { if (!G?.code || G.link.state === 'end') return; G.link.check(); if (G.link.state === 'on') { G.g.ping(performance.now()); keepSeat({ code: G.code, key: G.g.key, ch: G.ch, t: Date.now() }); if (G.g.ver && G.g.ver !== SIM.VER) band('새 버전이 나왔습니다. 새로고침해 주세요.'); } }, 1000);
const wake = () => { if (G?.code && !document.hidden) G.link.wake(); }; addEventListener('online', wake); document.addEventListener('visibilitychange', wake); addEventListener('pageshow', wake);
$('cut').onclick = e => { G.link.cut(3000); e.target.blur(); };

/* ---------- 혼자 연습 ---------- */
const NET = [{ rtt: 0, jitter: 0 }, { rtt: 150, jitter: 12 }, { rtt: 300, jitter: 25 }, { rtt: 120, jitter: 60, stall: 1 }], cfg = { ...NET[1] };
const press = (id, v) => [...$(id).children].forEach(b => b.setAttribute('aria-pressed', b.dataset.v == v));
const seat = (srv, n, c) => { const l = new SlowLink(srv, cfg), g = new GameClient(l, n, c); l.open(g.hello()); return { l, g }; };
const practice = (c, n) => { const srv = new RoomServer(), me = seat(srv, nick(), c); choose(c); G = { srv, link: me.l, g: me.g, bots: [], a: 0 }; press('rtt', NET.findIndex(n => n.rtt === cfg.rtt)); crew(n); start(); };
const crew = n => { const B = G.bots; while (B.length > n) B.pop().l.close(); while (B.length < n) { const b = seat(G.srv, '동료 ' + (B.length + 1), [0, 7, 3, 6].filter(c => c !== job)[B.length]); b.w = new Wanderer(b.g); B.push(b); } press('bots', n); };
$('solo').onclick = () => practice(job, 3);
$('rtt').onclick = e => { const b = e.target.closest('button'); if (!b) return; for (const k in cfg) delete cfg[k]; Object.assign(cfg, NET[b.dataset.v]); press('rtt', b.dataset.v); G.g.stat.fix = 0; b.blur(); };
$('bots').onclick = e => { const b = e.target.closest('button'); if (b) { crew(+b.dataset.v); b.blur(); } };
const fold = (b, p, q, r) => $(b).onclick = e => { const o = $(p).hidden; $(p).hidden = !o; $(b).setAttribute('aria-expanded', o); if (o && innerWidth < 640) { $(r).hidden = true; $(q).setAttribute('aria-expanded', false); } if (e.detail) $(b).blur(); }; fold('bp', 'pick', 'bl', 'lab'); fold('bl', 'lab', 'bp', 'pick');

/* ---------- 조작 ---------- 한글 입력 상태에서도 되도록 글자 대신 키 위치를 본다 */
const held = {}, K = { KeyW: [0, -1], KeyS: [0, 1], KeyA: [-1, 0], KeyD: [1, 0] }, J = $('joy'); let joy = null;
const hint = () => { if (!$('tip').off) { $('tip').off = 1; setTimeout(() => $('tip').style.opacity = 0, 1500); } }, end = () => { joy = null; J.style.display = 'none'; }, drop = () => { for (const k in held) delete held[k]; end(); hitKey = false; };
let hitKey = false, roll = 0, hits = 0, want = 0, wantT = 0; const pressSkill = s => { if (!SIM.KIT[job].sk?.[s] && (s !== 6 || SIM.KIT[job].one)) return; want = s; wantT = 9; hint(); }; const pressRoll = () => { roll = 7; hint(); };
addEventListener('keydown', e => { if (!G || e.target.tagName === 'INPUT' && e.target.type === 'text' || e.ctrlKey || e.metaKey || e.altKey) return; if (!$('cave').hidden || ACC.open() || !$('grew').hidden) { if (e.code === 'Escape') { ACC.shut(); $('cave').hidden = true; } return; } if (e.code === 'KeyB' && G.code === 'town') { $('tbag').click(); e.preventDefault(); return; } if (e.code === 'KeyJ') { e.preventDefault(); if (door) { if (!e.repeat) useDoor(); return; } hitKey = true; return; } if (e.code === 'Space' && !e.target.closest?.('#top, #msg')) { if (!e.repeat) pressRoll(); e.preventDefault(); return; } const si = SK.indexOf(e.code.slice(3)); if (e.code.startsWith('Key') && si >= 0) { if (!e.repeat) pressSkill(si + 1); e.preventDefault(); return; } if (!K[e.code]) return; held[e.code] = 1; e.preventDefault(); hint(); }); addEventListener('keyup', e => { delete held[e.code]; if (e.code === 'KeyJ') hitKey = false; }); addEventListener('blur', drop); document.addEventListener('visibilitychange', drop);
$('g').addEventListener('pointerdown', e => { $('g').focus(); if (!G || e.pointerType === 'mouse' || joy) return; joy = { id: e.pointerId, x: e.clientX, y: e.clientY, dx: 0, dy: 0 }; try { $('g').setPointerCapture(e.pointerId); } catch { } J.style.display = 'block'; J.style.left = e.clientX + 'px'; J.style.top = e.clientY + 'px'; J.firstChild.style.transform = ''; });
$('g').addEventListener('pointermove', e => { if (!joy || e.pointerId !== joy.id) return; const x = e.clientX - joy.x, y = e.clientY - joy.y, l = Math.hypot(x, y), m = Math.min(1, 46 / (l || 1)); J.firstChild.style.transform = `translate(${x * m}px,${y * m}px)`; joy.dx = l > 12 ? x : 0; joy.dy = l > 12 ? y : 0; hint(); });
for (const t of ['pointerup', 'pointercancel']) $('g').addEventListener(t, e => { if (joy && e.pointerId === joy.id) end(); });
// 폰 버튼: 공격은 누르고 있는 동안, 회피는 누를 때마다
$('ba').onpointerdown = e => { e.preventDefault(); if (door) return useDoor(); hitKey = true; $('ba').classList.add('on'); try { $('ba').setPointerCapture(e.pointerId); } catch { } }; for (const t of ['pointerup', 'pointercancel', 'lostpointercapture']) $('ba').addEventListener(t, () => { hitKey = false; $('ba').classList.remove('on'); }); $('bd').onpointerdown = e => { e.preventDefault(); pressRoll(); }; $('ps').onpointerdown = e => { const b = e.target.closest('button'); if (b) { e.preventDefault(); pressSkill(+b.dataset.s); } }; for (const b of ['ba', 'bd', 'ps']) $(b).oncontextmenu = e => e.preventDefault();
const dir = () => { if (joy) return SIM.dirOf(joy.dx, joy.dy); let x = 0, y = 0; for (const k in held) { x += K[k][0]; y += K[k][1]; } return SIM.dirOf(x, y); };
const tip = () => { $('tip').textContent = touch ? '화면을 누른 채 끌면 움직입니다. 붉은 줄과 바닥은 피하세요' : `W A S D 이동, J 공격, ${able(job).join(' ')} 스킬, 스페이스 회피`; };
// 이번 칸의 입력: 방향, 공격, 회피, 자동 조준
const input = () => { const g = G.g, d = dir(), a = hitKey, r = roll > 0; if (g.me?.act === 2) roll = 0; else if (roll > 0) roll--; 
  // 스킬은 0.3초 동안 기억했다가 쓸 수 있게 되는 순간 나간다
  let s = 0; if (wantT > 0) { const M = g.me; wantT--; if (M && !(M.dead > 0) && M.act !== 3 && !M.cs[want - 1]) { s = want; wantT = 0; } } if (!(d || a || r || s)) return 0; const [ang, far] = a || s ? g.aim(d, s) : [0, 0]; return SIM.pack(d, a, r, ang, s, far); };
// 체력, 회피 대기, 무리 번호
function hud(L) {
  const p = L[0], K = SIM.KIT[job], set = (k, v, f) => { if (show[k] !== v) { show[k] = v; f(v); } }; if (!p) return; const hp = Math.max(0, p.hp); set('hp', hp + '/' + K.hp, v => { const w = hp / K.hp * 100 + '%', e = $('life').children; e[0].style.width = e[1].style.width = w; e[2].textContent = v.replace('/', ' / '); });
  const cool = (key, sel, left, full, off) => { set(key, Math.round(left / full * 40), v => document.querySelectorAll(sel).forEach(b => b.querySelector('.cool').style.height = v * 2.5 + '%')); set(key + 't', left > 20 ? Math.ceil(left / SIM.RATE) : '', v => document.querySelectorAll(sel).forEach(b => { const e = b.querySelector('.left'); if (e) e.textContent = v; })); set(key + 'o', !!off, v => document.querySelectorAll(sel).forEach(b => b.classList.toggle('no', v))); };
  cool('cd', '#keys [data-s=d], #bd', p.cd, K.cd * SIM.RATE); if (K.sk) { for (let i = 1; i < 6; i++) if (K.sk[i]) cool('s' + i, `#hud [data-s="${i}"], #ps [data-s="${i}"]`, p.cs[i - 1], K.sk[i].cd * SIM.RATE); cool('s6', '#hud [data-s="6"], #ps [data-s="6"]', job === 7 ? p.cs[5] : 0, K.q ? K.q * SIM.RATE : 1, (job === 0 || job === 4) && p.g < SIM.RAGE);
    const G1 = $('gauge'), txt = G1.firstElementChild, bar = G1.lastElementChild; if (job === 0) { set('g', p.fury > 0 ? 'f' + Math.ceil(p.fury / 6) : p.g, () => { bar.firstElementChild.style.width = (p.fury > 0 ? p.fury / SIM.FURY * 100 : p.g) + '%'; bar.style.setProperty('--g', p.fury > 0 ? '#ff3a1c' : p.g >= SIM.RAGE ? '#ff9a3c' : '#a8583a'); txt.textContent = p.fury > 0 ? '격노 중' : p.g >= SIM.RAGE ? '분노 (Q로 격노)' : '분노'; }); }
    if (job === 1) set('g', [p.mode, p.am, Math.ceil(p.load / 10), p.crit].join(), () => { const n = K.mag[p.mode]; txt.textContent = (p.mode ? '라이플' : '쌍권총') + (p.load > 0 ? ' 장전 중' : p.crit ? ' · 다음 발 치명타' : ''); bar.innerHTML = Array.from({ length: n }, (_, i) => `<i class="${i < p.am[p.mode] ? 'f' : ''}"></i>`).join(''); bar.style.setProperty('--g', p.crit ? '#ff9a3c' : '#7ff0e0'); });
    if (job === 2) set('g', p.mode, v => { txt.textContent = '원소: ' + ['불', '얼음', '번개'][v] + ' (Q로 바꾸기)'; bar.innerHTML = '<i style="width:100%"></i>'; bar.style.setProperty('--g', ['#ff7a2c', '#7fd0ff', '#ffe14d'][v]); }); if (job > 2 && job < SIM.YOUNG) set('g', [p.g, p.mode, Math.ceil(p.fury / 6)].join(), () => { const g = p.g, n = G.g.world.pals.filter(q => q.by === G.g.id).length, [t, w, k] = { 3: [`유골 · ${n ? `해골 ${n} (${p.mode ? '수비' : '공격'})` : 'K로 부르기'}`, g, '#6df08a'], 4: p.fury > 0 ? ['영혼의 모습', p.fury / SIM.SOUL * 100, '#e0c8ff'] : [g >= 100 ? '영혼 가득: 낫이 길어짐' : g >= SIM.RAGE ? '영혼 (Q로 변신)' : '영혼', g, g >= SIM.RAGE ? '#a46bff' : '#6a4a9c'], 5: ['시간 조각' + (p.mode ? ' · 자리 기억 중 (Q로 돌아가기)' : g >= 50 ? ' · 되감기 강해짐' : ''), g, '#c78aff'], 6: [(p.mode ? '방어 자세' : '공격 자세') + (g ? ` · 콤보 ${g}` : ''), g, g >= 80 ? '#ff5a2c' : '#ffab2e'], 7: ['집중', g, '#8fb8ff'], 8: [(p.mode ? '흑요' : '백아') + (g >= 100 ? ' · 균형! 다음 스킬 두 번' : ' · 균형'), g, g >= 100 ? '#ffffff' : p.mode ? '#7a4cff' : '#cfc6ff'], 9: [(p.mode ? '대검' : '환도') + (g >= 60 ? ' · 귀신 불' : ' · 귀기'), g, g >= 60 ? '#9fe8ff' : '#3a78b8'] }[job]; txt.textContent = t; bar.firstElementChild.style.width = w + '%'; bar.style.setProperty('--g', k); }); } p.pal = L.some(q => !q.me && q.dead > 0 && !q.away); quest(set, p, L.length);
const S = G.g.world.stage; set('dead', S?.wipe ? '모두 쓰러졌습니다. 이 방을 처음부터 다시 합니다' : p.dead > 0 ? L.length < 2 ? `쓰러졌습니다. ${Math.ceil(p.dead / SIM.RATE)}초 뒤 다시 일어납니다(방마다 한 번)` : p.res ? '친구가 살리는 중입니다' : `쓰러졌습니다. 친구가 곁에 서 있으면 일어납니다(${Math.ceil(p.dead / SIM.RATE)}초 뒤 스스로)` : '', v => { if (v) band(v); else if (/쓰러/.test($('band').textContent)) band(''); });
}

// 던전 진행: 몇 번째 방인지, 남은 적, 문 앞에 모인 사람, 던전 클리어
const FOE = ['병사', '궁수', '사냥개'];
function quest(set, p, n) {
  const W = G.g.world, S = W.stage; if (!S) return; const R = SIM.ROOMS[S.at], Z = SIM.zoneOf(S.at), at = Z.indexOf(R), T = S.open === 3, left = [0, 0, 0]; for (const e of W.foes) if (e.st !== 4 && e.k < 3) left[e.k]++; const B = W.foes.find(e => e.k === 3), down = L => L.some(q => !q.me && q.dead > 0); const some = left.map((v, i) => v ? `${FOE[i]} ${v}` : '').filter(Boolean).join(', ');
  set('room', S.at, v => { $('dots').hidden = T; $('dots').innerHTML = Z.map((_, i) => `<i class="${i < at ? 'done' : i === at ? 'now' : ''}"></i>`).join(''); $('dots').setAttribute('aria-label', `방 ${at + 1} / ${Z.length}`); const t = $('title'); t.innerHTML = `<small>${T ? '마을' : R.zone === 'trial' ? `수련 ${at + 1}단계` : at === Z.length - 1 ? '마지막 방' : at + 1 + '번째 방'}</small>${R.name}`; t.classList.remove('go'); void t.offsetWidth; t.classList.add('go'); });
  const lead = R.boss === 2 ? '수련장의 주인' : '재의 왕', young = job >= SIM.YOUNG;
  set('hint', R.hint && S.open !== 2 ? R.hint : '', v => { $('hint').textContent = v.replace('{J}', touch ? '공격 버튼' : 'J').replace('{S}', touch ? '회피 버튼' : '스페이스').replace('{K}', (touch ? '' : 'K, ') + CLASSES[job].skills.find(s => s[0] === 'K')[1]); });
  set('tt', T || !!G.srv, v => { $('ttown').hidden = v; });
  set('bn', !!B && B.mini, v => { $('bn').textContent = v ? '수련장의 주인' : '재의 왕 벨가르'; $('boss').className = v ? 'mini' : ''; });
  door = nearDoor(); set('door', door ? door.k : '', v => { $('prompt').hidden = !v; $('prompt').textContent = (touch ? '' : 'J  ') + (v === 'trial' ? '수련의 문 들어가기' : '던전 문 열기'); });
  set('w', T ? !young ? '던전 문에서 모험을 떠나세요' : ACC.tickets() ? '가방을 열어 1차 전직 티켓을 쓰세요' : '수련의 문으로 가서 튜토리얼을 깨세요' : V.note && S.open === 1 && !S.go ? V.note : S.open === 2 ? R.zone === 'trial' ? '수련을 마쳤습니다' : '던전 클리어' : S.open ? S.go ? `문 앞에 ${S.near}명 · ${Math.ceil(S.go / SIM.RATE)}초 뒤 함께 이동` : '문이 열렸습니다. 문 앞으로 모이세요' : p.pal ? '쓰러진 친구 곁에 서서 살려 주세요' : B ? `${lead}을 쓰러뜨리세요` + (some ? ` · 부하 ${left[0] + left[1] + left[2]}` : '') : some ? `남은 적: ${some}` : S.part ? '다음 무리가 옵니다' : R.boss ? R.boss === 2 ? '수련장의 주인이 나타납니다' : '왕좌에서 무언가 일어납니다' : '곧 적이 나타납니다', v => $('goal').textContent = v);
  set('boss', !!B && B.st !== 5, v => $('boss').hidden = !v); if (B) { set('bh', B.hp, v => { const w = v / B.max * 100 + '%'; $('bhp').style.width = $('bhp2').style.width = w; $('boss').setAttribute('aria-label', `보스 체력 ${Math.ceil(v / B.max * 100)}%`); }); set('bs', B.st === 6 ? 'g' : Math.round(B.a), v => { $('bst').style.width = (v === 'g' ? 100 : Math.min(100, v)) + '%'; $('bst').className = v === 'g' ? 'g' : ''; }); }
  const E = S.open === 2 && G.g.end; set('win', E ? 'e' + E.s + E.p.length : '', v => { $('win').hidden = !v; document.body.classList.toggle('won', !!v); if (v) results(E); }); set('saved', E ? G.srv ? 's' : G.ch === null ? 'g' : G.g.saved === null ? 'w' : G.g.saved : '', v => { if (R.zone === 'trial') { $('ws').textContent = v === 'g' ? '손님은 티켓을 받을 수 없습니다. 가입하면 전직할 수 있습니다.' : v === 'w' ? '티켓을 받는 중' : v === 1 ? G.g.ticket ? '1차 전직 티켓을 받았습니다. 가방에서 쓰세요.' : '티켓은 처음 깼을 때 한 번만 받습니다.' : v === 0 ? '티켓을 저장하지 못했습니다. 다시 깨면 받을 수 있습니다.' : ''; $('wbag').hidden = !(v === 1 && G.g.ticket); if (v === 1) ACC.refresh(); return; } $('ws').textContent = { s: '혼자 연습은 저장되지 않습니다.', g: '손님이라 기록이 저장되지 않습니다.', w: '기록을 저장하는 중', 1: '기록을 저장했습니다.', 0: '기록을 저장하지 못했습니다.' }[v] || ''; if (v === 1) ACC.refresh(); });
}
// 결과 화면: 사람마다 준 피해, 받은 피해, 쓰러짐, 살림. 인원수마다 가장 빠른 기록을 이 기기에 적어 둔다
const clock = s => (s > 59 ? (s / 60 | 0) + '분 ' : '') + s % 60 + '초';
function results(E) {
  const tr = SIM.ROOMS[G.g.world.stage.at].zone === 'trial'; $('wh').textContent = tr ? '수련 통과' : '던전 클리어'; document.querySelector('.tb').hidden = tr; $('redo').hidden = tr; $('wbag').hidden = true; $('wtown').hidden = !!G.srv; $('wtown').textContent = '마을로'; if (tr) { $('wt').textContent = `${clock(E.s)} 만에 수련장의 주인을 쓰러뜨렸습니다.`; return; }
  const n = E.p.length, mine = G.ch !== null && G.code, best = { ...(mine ? ACC.me?.ch[G.ch]?.best : mem.best) }, old = best[n], fresh = !old || E.s < old; if (fresh && !mine) { best[n] = E.s; save({ best }); }
  $('wt').innerHTML = `${n}명이 <b>${clock(E.s)}</b> 만에 재의 왕을 쓰러뜨렸습니다.<br>${fresh ? old ? `새 기록입니다. 지난 기록 ${clock(old)}` : `${n}명 첫 기록입니다` : `${n}명 최고 기록 ${clock(old)}`} · 처치 ${E.k}`;
  const top = Math.max(...E.p.map(p => p[3])), T = $('rows'); T.replaceChildren(...E.p.slice().sort((a, b) => b[3] - a[3]).map(p => { const r = document.createElement('tr'), c = CLASSES[p[1]]; r.style.setProperty('--k', c.bg); r.append(...[p[2] || '모험가', c.name, p[3], p[4], p[5], p[6]].map((v, i) => { const d = document.createElement(i ? 'td' : 'th'); d.textContent = typeof v === 'number' ? Math.round(v).toLocaleString('ko') : v; if (i === 2 && p[3] === top) d.className = 'top'; return d; })); return r; }));
}
$('redo').onclick = e => { G?.g.again(); e.target.blur(); };

// 화면이 느리면(1초에 42번 미만이 4초 계속) 스스로 가벼운 화면으로 바꾼다. 직접 고르면 그대로 둔다
let lag = 0; const lite = v => { V.lite = v; $('lite').checked = v; }; lite(!!mem.lite); $('lite').onchange = e => { lite(e.target.checked); save({ lite: e.target.checked, chose: 1 }); e.target.blur(); };
const slow = f => { if (mem.chose || V.lite || document.hidden) return; lag = f < 42 ? lag + 1 : 0; if (lag >= 4) lite(true); };

/* ---------- 화면 돌리기 ---------- */
let last = 0, cA = 0, fps = 0, sent = 0, tS = 0; const tags = new Map(), IDLE = [{ id: 0, me: 1, x: SIM.ROOM.w / 2, y: 250, f: 1, m: 0, c: job, n: '' }];
const label = (p, x, y) => { let s = tags.get(p.id); if (!s) { s = document.createElement('span'); $('names').append(s); tags.set(p.id, s); } const s1 = V.says.findLast?.(q => q.id === p.id), n = p.dead > 0 ? p.res ? '살리는 중' : p.me ? p.n : `${p.n} 쓰러짐` : p.away ? p.n + ' (연결 끊김)' : s1 && s1.s === '피함' ? '피함!' : p.n; if (s.textContent !== n) s.textContent = n; s.style.color = CLASSES[p.c].bg; s.style.transform = `translate(${x * V.px}px,${y * V.px}px) translate(-50%,-100%)`; };
function loop(t) {
  requestAnimationFrame(loop); const ms = Math.min(250, t - (last || t)), dt = ms / 1000; last = t; if (!G) { IDLE[0].c = job; V.draw(IDLE, dt); for (const s of tags.values()) s.remove(); tags.clear(); return; }
  const all = [{ l: G.link, g: G.g }, ...(G.bots || [])], now = performance.now(); for (const o of all) o.l.pump(now); if (G.g.cls !== job) choose(G.g.cls);   // 직업은 서버가 알려 준 것을 따른다
  if (G.srv) { G.a += ms; while (G.a >= SIM.STEP) { G.a -= SIM.STEP; G.srv.step(); } } cA += ms; while (cA >= SIM.STEP) { cA -= SIM.STEP; const A = G.g.step(input(), now), me = G.g.me; if (A) { const P1 = { ...me, id: G.g.id, c: job, me: 1 }; A.s ? V.cast(P1, A.s, A.i, G.g.world.foes) : V.swing(P1, me.co, G.g.world.foes); } for (const b of G.bots || []) { b.g.view(now, 1, SIM.STEP / 1000); b.g.step(b.w.input(), now); } }
  const L = G.g.view(now, cA / SIM.STEP, dt); V.draw(L, dt, $('srv').checked && G.g.srv, G.g.world); hud(L); const seen = new Set(); for (const [p, x, y] of V.spots) { seen.add(p.id); label(p, x, y); }   // 폭발, 감전, 빙결 글자
  for (const w of V.signs) { let s = tags.get(w.id); if (!s) { s = document.createElement('span'); s.className = 'sign'; s.style.color = w.c; $('names').append(s); tags.set(w.id, s); } const t = w.talk ? ACC.tickets() ? '해냈구나! 가방을 열어 티켓을 쓰면 새 직업을 얻는다.' : job >= SIM.YOUNG ? '왼쪽 수련의 문을 통과해라. 끝까지 이겨 내면 1차 전직 티켓을 주마.' : '훌륭하게 자랐구나. 오른쪽 문 너머에서 재의 왕이 기다린다.' : w.s; if (s.textContent !== t) { s.textContent = t; s.classList.toggle('talk', !!w.talk); } s.style.transform = `translate(${w.x * V.px}px,${w.y * V.px}px) translate(-50%,-100%)`; seen.add(w.id); }
  for (const w of V.words) { let s = tags.get(w.id); if (!s) { s = document.createElement('span'); s.className = 'react'; s.textContent = w.s; s.style.color = w.c; $('names').append(s); tags.set(w.id, s); } s.style.transform = `translate(${w.sx * V.px}px,${w.sy * V.px}px) translate(-50%,-100%)`; s.style.opacity = Math.min(1, (0.9 - w.t) * 4); seen.add(w.id); }
  fps++; if (t - tS > 1000) { const q = G.g.stat; if (G.srv) G.g.ping(now); $('who').innerHTML = G.code === 'town' ? '' : G.code ? `방 코드 <b>${G.code}</b> · ${L.length}/4명` : '혼자 연습'; $('d1').textContent = (q.rtt / 1000).toFixed(2) + '초'; $('d2').textContent = q.fix + '번'; slow(Math.round(fps * 1000 / (t - tS))); $('d5').textContent = q.back + '번'; $('d3').textContent = Math.max(0, q.sent - sent); $('d4').textContent = Math.round(fps * 1000 / (t - tS)); sent = q.sent; fps = 0; tS = t; }
  for (const [i, s] of tags) if (!seen.has(i)) { s.remove(); tags.delete(i); }
}
// 그림을 미리 만들어 두어 처음 움직일 때 멈칫하지 않게 한다
const jobs = [...[0, 1, 2, 3].map(i => ['husk', 'idle', i]), ...[0, 1, 2, 3, 4, 5].map(i => ['husk', 'walk', i]), ...[0, 1, 2].map(i => ['husk', 'atk', i])].concat(['archer', 'hound'].flatMap(k => [...[0, 1, 2, 3].map(i => [k, 'idle', i]), ...[0, 1, 2, 3, 4, 5].map(i => [k, 'walk', i]), ...[0, 1, 2].map(i => [k, 'atk', i])]), SIM.ROOMS.map((_, i) => [i]), CLASSES.flatMap(c => SPR.names(c.id).map(n => ['pose', c.id, n])),  SPR.KING.map(q => ['king', ...q]),CLASSES.flatMap(c => [...(c.id === 'gunslinger' ? [['idle', 4], ['walk', 6], ['atk', 3]].flatMap(([s, n]) => Array.from({ length: n }, (_, i) => [c.id, s, i, 'rifle'])) : []), ...[0, 1, 2].map(i => [c.id, 'atk', i]), ...[0, 1, 2, 3].map(i => [c.id, 'idle', i]), ...[0, 1, 2, 3, 4, 5].map(i => [c.id, 'walk', i])])), total = jobs.length;
function prep() {
  const e = performance.now() + 24; while (jobs.length && performance.now() < e) { const [a, b, i, w] = jobs.shift(); a === 'king' ? SPR.king(b, i) : a === 'pose' ? SPR.posed(b) && SPR.stance(b, i) : b ? SPR.frame(a, b, i, w || '') : V.build(a); } $('bar').style.width = (1 - jobs.length / total) * 100 + '%'; if (jobs.length) return requestAnimationFrame(prep);
  document.querySelectorAll('.job[data-c]').forEach(b => face(b.firstChild, CLASSES[b.dataset.c].id)); Promise.race([known, new Promise(ok => setTimeout(ok, 5000))]).then(open);
}
function open() {
  $('load').remove(); $('nick').value = mem.n || ''; const h = location.hash.slice(1); home(/^\d{4}$/.test(h) ? ACC.who === 'none' ? '초대받은 방입니다. 로그인하거나 손님으로 들어가세요.' : '초대받은 방입니다. 들어가기를 누르세요.' : ''); if (/^\d{4}$/.test(h)) { $('code').value = h; $('join').className = 'main'; $('make').className = ''; } requestAnimationFrame(loop); const s = seatOf(); if (s && (!h || h === s.code) && (s.ch == null || ACC.me?.ch[s.ch])) { if (s.ch == null) ACC.guest(); else ACC.pick(s.ch); enter(s.code, false, s.key); }
}
SPR.ready.then(() => requestAnimationFrame(prep)); globalThis.GAME = { get now() { return G; } };
