// 가입, 로그인, 캐릭터 칸 네 개. 비밀번호는 보내고 나면 바로 지우고, 기기에 저장하지 않는다.
const $ = i => document.getElementById(i), min = s => s > 90 ? Math.ceil(s / 60) + '분' : s + '초';
const WHY = {
  taken: () => '이미 있는 아이디입니다. 다른 아이디로 해 주세요.', id: () => '아이디는 영어와 숫자로 4자에서 12자까지입니다.', pin: () => '비밀번호는 숫자 6자리입니다.', name: () => '별명을 적어 주세요.',
  weak: () => '너무 쉬운 번호입니다. 123456, 111111, 121212처럼 누구나 떠올리는 번호는 쓸 수 없습니다.', twice: () => '비밀번호 두 개가 서로 다릅니다.', code: () => '아이디나 복구 코드가 다릅니다.',
  wrong: r => '아이디나 비밀번호가 다릅니다.' + (r.left ? ` ${r.left}번 더 틀리면 5분 넘게 잠깁니다.` : ''), locked: r => `여러 번 틀려서 잠겼습니다. ${min(r.wait)} 뒤에 다시 하거나, 복구 코드로 새 비밀번호를 정하세요.`,
  busy: r => `이곳에서 너무 많이 시도했습니다. ${min(r.wait || 60)} 뒤에 다시 해 주세요.`, login: () => '로그인이 풀렸습니다. 다시 로그인해 주세요.', ticket: () => '티켓이 없습니다. 이미 썼는지 확인해 주세요.', job: () => '이 캐릭터는 그 직업으로 전직할 수 없습니다.', slot: () => '캐릭터 칸이 바뀌었습니다. 다시 확인해 주세요.', net: () => '서버에 연결하지 못했습니다. 인터넷을 확인해 주세요.',
};
export const why = r => (WHY[r.error] || (() => '문제가 생겼습니다. 잠시 뒤 다시 해 주세요.'))(r);
const TICKET = `<svg viewBox="0 0 32 20" width="96" height="60" shape-rendering="crispEdges" aria-hidden="true"><path fill="#5a3a14" d="M1 2h30v5h-2v6h2v5H1v-5h2V7H1z"/><path fill="#e8b858" d="M2 3h28v3h-2v8h2v3H2v-3h2V6H2z"/><path fill="#fff0b8" d="M2 3h28v1H2z"/><path fill="#a8742c" d="M9 3h1v2H9zM9 7h1v2H9zM9 11h1v2H9zM9 15h1v2H9z"/><path fill="#7a2430" d="M18 5h2v2h2v2h2v2h-2v2h-2v2h-2v-2h-2v-2h-2V9h2V7h2z"/><path fill="#ffe9a0" d="M18 8h2v4h-2z"/></svg>`;
export function makeAccount({ SIM, SPR, CLASSES, choose, say, draw, mem, save }) {
  const A = { who: 'none', me: null, slot: 0, mode: 'login' }, digits = e => e.target.value = e.target.value.replace(/\D/g, '');
  const call = async (op, b = {}) => { try { const r = await fetch('/api/' + op, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(b) }); return await r.json(); } catch { return { error: 'net' }; } };
  A.tickets = () => A.char()?.bag.t1 || 0; A.char = () => A.who === 'me' ? A.me.ch[A.slot] : null; A.ready = () => A.who === 'guest' || !!A.char();
  const set = me => { A.who = 'me'; A.me = me; const s = mem.slot; A.slot = me.ch[s] ? s : Math.max(0, me.ch.findIndex(Boolean)); };
  A.start = async () => { const r = await call('me'); if (r.me) set(r.me); };
  A.refresh = async () => { if (A.who !== 'me') return; const was = A.me, r = await call('me'); if (A.me !== was) return; if (r.me) A.me = r.me; else if (r.error === 'login') { A.out(); say(why(r)); } };
  A.guest = () => { A.who = 'guest'; A.render(); }; A.out = () => { A.who = 'none'; A.me = null; A.mode = 'login'; A.render(); };
  A.pick = s => { A.slot = s; save({ slot: s }); A.render(); };
  // 화면 그리기: 로그인 전, 손님, 내 캐릭터
  const T = { login: ['로그인', '로그인'], signup: ['회원가입', '가입하기'], recover: ['비밀번호 다시 정하기', '새 비밀번호로 바꾸기'] };
  A.render = () => {
    const none = A.who === 'none', me = A.who === 'me', c = A.char(), empty = me && !c; $('about').hidden = none; $('totown').textContent = me ? '마을로 가기' : '마을로 가기 (손님)'; $('bagn').textContent = A.tickets() ? `가방 (${A.tickets()})` : '가방'; $('gate').hidden = !none; $('guest').hidden = A.who !== 'guest'; $('mine').hidden = !me; $('jobs').hidden = none || !!c; $('fields').hidden = none || empty; $('about').hidden = none; $('nickbox').hidden = me; $('makechar').hidden = !empty; $('fields').classList.toggle('solo1', me);
    if (none) { const m = A.mode; document.querySelectorAll('#gate [data-m]').forEach(b => b.setAttribute('aria-pressed', b.dataset.m === m)); $('gt').textContent = T[m][0]; $('go').textContent = T[m][1]; $('pwt').textContent = m === 'recover' ? '새 비밀번호 (숫자 6자리)' : '비밀번호 (숫자 6자리)'; for (const e of document.querySelectorAll('#gate [data-in]')) e.hidden = !e.dataset.in.includes(m); $('pw').autocomplete = m === 'login' ? 'current-password' : 'new-password'; }
    if (me) {
      $('mename').textContent = A.me.name; $('slots').replaceChildren(...A.me.ch.map((q, i) => { const b = document.createElement('button'), C = q && CLASSES[q.c]; b.className = 'job slot' + (q ? '' : ' none'); b.dataset.s = i; b.setAttribute('aria-pressed', i === A.slot); if (q) { b.style.setProperty('--k', C.bg); const v = document.createElement('canvas'); v.width = 110; v.height = 100; draw(v, C.id); const s = document.createElement('small'); s.textContent = `레벨 ${q.lv} · ` + (q.bag.t1 ? '전직할 수 있음' : q.c >= SIM.YOUNG ? '수련 중' : q.clears ? `던전 ${q.clears}번` : '1차 전직'); b.append(v, C.name, s); } else { const p = document.createElement('i'); p.textContent = '+'; b.append(p, '새 캐릭터'); } return b; }));
      $('rec').hidden = !c; if (c) { const t = s => `${s / 60 | 0}분 ${s % 60}초`, B = Object.entries(c.best).map(([n, s]) => `${n}명 ${t(s)}`).join(', '); $('rect').textContent = `레벨 ${c.lv}${c.lv < SIM.LVMAX ? ` (${c.xp} / ${c.need})` : ''} · 골드 ${c.gold.toLocaleString('ko')} · 던전 클리어 ${c.clears}번 · 처치 ${c.kills.toLocaleString('ko')}` + (B ? ` · 최고 기록 ${B}` : ''); $('delch').textContent = '캐릭터 지우기'; $('delch').sure = 0; }
    }
    if (c) choose(c.c); else if (!none) choose(mem.c >= SIM.YOUNG && mem.c < CLASSES.length ? mem.c : SIM.YOUNG);
  };
  const wait = (b, v) => { b.disabled = v; }, wipe = () => { for (const i of ['pw', 'pw2', 'old', 'npw', 'npw2', 'dpw', 'rc']) $(i).value = ''; };
  document.querySelectorAll('#gate [data-m]').forEach(b => b.onclick = () => { A.mode = b.dataset.m; say(''); A.render(); }); for (const i of ['pw', 'pw2', 'old', 'npw', 'npw2', 'dpw']) $(i).oninput = digits;
  const gave = (code, then) => { $('codebox').hidden = false; $('gate').hidden = $('mine').hidden = $('jobs').hidden = $('fields').hidden = $('about').hidden = $('makechar').hidden = $('guest').hidden = true; $('codev').textContent = code; $('codeok').onclick = () => { $('codebox').hidden = true; $('codev').textContent = ''; then(); }; };
  $('gate').onsubmit = async e => {
    e.preventDefault(); const m = A.mode, b = { id: $('uid').value.trim().toLowerCase(), pw: $('pw').value, keep: $('keep').checked, name: $('uname').value.trim(), code: $('rc').value }; if (!/^[a-z0-9]{4,12}$/.test(b.id)) return say(why({ error: 'id' })); if (!/^\d{6}$/.test(b.pw)) return say(why({ error: 'pin' })); if (m !== 'login' && b.pw !== $('pw2').value) return say(why({ error: 'twice' })); if (m === 'signup' && !b.name) return say(why({ error: 'name' }));
    wait($('go'), true); say('확인하는 중'); const r = await call(m, b); wait($('go'), false); if (r.error) { $('pw').value = $('pw2').value = ''; return say(why(r)); } wipe(); say(''); mem.slot = undefined; set(r.me); if (r.code) gave(r.code, A.render); else A.render();
  };
  $('asguest').onclick = () => { say(''); A.guest(); }; $('tologin').onclick = () => { say(''); A.out(); };
  $('codecopy').onclick = async e => { try { await navigator.clipboard.writeText($('codev').textContent); e.target.textContent = '복사했습니다'; } catch { e.target.textContent = '복사가 안 되면 적어 주세요'; } setTimeout(() => e.target.textContent = '복사', 1800); };
  $('slots').onclick = e => { const b = e.target.closest('button'); if (b) { say(''); A.pick(+b.dataset.s); } };
  /* ---------- 가방과 1차 전직 ---------- */
  const shut = () => { $('bag').hidden = $('adv').hidden = $('board').hidden = true; }, P = (t, c) => { const p = document.createElement('p'); p.textContent = t; if (c) p.className = c; return p; }, B = (t, f, c) => { const b = document.createElement('button'); b.textContent = t; b.onclick = f; if (c) b.className = c; return b; };
  A.shut = shut; A.open = () => !$('bag').hidden || !$('adv').hidden || !$('board').hidden;
  /* ---------- 기록판 ---------- */
  let size = 1, top = null; const clock = s => `${s / 60 | 0}분 ${s % 60}초`;
  const table = () => {
    document.querySelectorAll('#bseg button').forEach(b => b.setAttribute('aria-pressed', +b.dataset.v === size)); const L = $('blist'), me = A.who === 'me', mine = A.char()?.best[size]; $('bmine').textContent = me ? mine ? `이 캐릭터의 ${size}명 최고 기록: ${clock(mine)}` : `이 캐릭터는 아직 ${size}명 기록이 없습니다.` : '손님의 기록은 남지 않습니다.'; $('bshow').hidden = !me; $('bshow').textContent = A.me?.show ? '내 별명 숨기기' : '내 별명 보이기'; $('bnote').textContent = me ? A.me.show ? '기록판에 내 별명이 모두에게 보입니다.' : '지금은 별명 대신 이름 없는 모험가로 나옵니다.' : '';
    if (!top) return L.replaceChildren(P('불러오는 중')); if (!top[size]?.length) return L.replaceChildren(P('아직 기록이 없습니다. 첫 번째 기록을 남겨 보세요.'));
    L.replaceChildren(...top[size].map((q, i) => { const d = document.createElement('div'), n = document.createElement('b'), t = document.createElement('span'), w = document.createElement('div'); d.className = 'rec' + (q.me ? ' me' : ''); n.textContent = i + 1; t.textContent = clock(q.s); for (const m of q.p) { const s = document.createElement('span'), C = CLASSES[m.c] || CLASSES[0]; s.textContent = `${m.n || '이름 없는 모험가'} (${C.name} ${m.lv})`; s.style.color = C.bg; w.append(s); } d.append(n, t, w); return d; }));
  };
  A.board = async () => { $('board').hidden = false; top = null; const c = A.char(), n = Object.keys(c?.best || {}).map(Number); size = n.length ? Math.max(...n) : 1; table(); const [r] = await Promise.all([call('board'), A.refresh()]); if (r.error) return $('blist').replaceChildren(P(why(r))); top = r.top; table(); };
  $('bseg').onclick = e => { const b = e.target.closest('button'); if (b) { size = +b.dataset.v; table(); } }; $('boardx').onclick = () => { $('board').hidden = true; };
  $('bshow').onclick = async e => { wait(e.target, true); const r = await call('show', { on: !A.me.show }); wait(e.target, false); if (r.error) { $('bnote').textContent = why(r); return; } A.me = r.me; const q = await call('board'); if (q.top) top = q.top; table(); };
  A.bag = async () => { $('adv').hidden = true; $('bag').hidden = false; const L = $('items'); L.replaceChildren(P('여는 중')); await A.refresh(); if ($('bag').hidden) return; const c = A.char(); if (!c) return L.replaceChildren(P('손님은 가방을 쓸 수 없습니다. 가입하면 티켓을 받아 전직할 수 있습니다.')); if (!c.bag.t1) return L.replaceChildren(P(c.c >= SIM.YOUNG ? '비어 있습니다. 수련의 문에서 튜토리얼을 깨면 1차 전직 티켓을 받습니다.' : '비어 있습니다.')); const d = document.createElement('div'), t = document.createElement('div'); d.className = 'item'; d.innerHTML = TICKET; const h = document.createElement('b'); h.textContent = '1차 전직 티켓'; t.append(h, P(`${CLASSES[c.c].name}에서 새 직업으로 전직합니다. 한 번 전직하면 다른 직업으로 바꿀 수 없습니다.`, 'dim')); d.append(t, B('사용하기', () => A.adv(), 'main')); L.replaceChildren(d); };
  A.adv = () => {
    const c = A.char(); if (!c?.bag.t1 || !SIM.ADV[c.c]) return A.bag(); $('bag').hidden = true; $('adv').hidden = false; $('advs').textContent = `${CLASSES[c.c].name}가 될 수 있는 직업입니다. 한 번 고르면 바꿀 수 없으니, 먼저 써 보고 정하세요.`; $('advm').textContent = '';
    $('advl').replaceChildren(...SIM.ADV[c.c].map(to => { const C = CLASSES[to], d = document.createElement('div'), g = document.createElement('img'), h = document.createElement('h3'); d.className = 'cand'; d.style.setProperty('--k', C.bg); g.src = SPR.big(C.id); g.alt = ''; h.textContent = C.name; const go = B('이 직업으로 전직', async () => { if (!go.sure) { document.querySelectorAll('#advl .main').forEach(b => { b.sure = 0; b.textContent = '이 직업으로 전직'; }); go.sure = 1; go.textContent = '되돌릴 수 없습니다. 전직할까요?'; return; } go.disabled = true; A.leave(); const r = await call('advance', { slot: A.slot, cid: c.cid, to }); if (r.error) { shut(); if (r.error === 'login') A.out(); say(why(r)); return A.render(); } A.me = r.me; shut(); A.render(); A.became(to); }, 'main'); d.append(g, h, P(`${C.weapon} · ${C.role}`, 'dim'), P(C.look), P('스킬: ' + C.skills.filter(s => 'KLUIO'.includes(s[0])).map(s => s[1]).join(', '), 'dim'), B('써 보기', () => { shut(); A.trying(to); }), go); return d; }));
  };
  $('bagx').onclick = $('advx').onclick = shut; $('bagn').onclick = () => A.bag();
  $('makego').onclick = async e => { wait(e.target, true); const r = await call('create', { slot: A.slot, c: A.job() }); wait(e.target, false); if (r.error) { if (r.error === 'login') A.out(); return say(why(r)); } A.me = r.me; say(''); A.render(); A.born(); };
  // 두 번 눌러야 지운다
  $('delch').onclick = async e => { const b = e.target; if (!b.sure) { b.sure = 1; b.textContent = '정말 지웁니다. 되돌릴 수 없습니다'; setTimeout(() => { if (b.sure) { b.sure = 0; b.textContent = '캐릭터 지우기'; } }, 4000); return; } b.sure = 0; const r = await call('erase', { slot: A.slot, cid: A.char().cid }); if (r.error) { if (r.error === 'login') A.out(); return say(why(r)); } A.me = r.me; say('캐릭터를 지웠습니다.'); A.render(); };
  $('acct').onclick = e => { const o = $('set').hidden; $('set').hidden = !o; e.target.setAttribute('aria-expanded', o); $('newname').value = A.me.name; };
  const done = (r, t) => { if (r.error) { if (r.error === 'login') A.out(); return say(why(r)), false; } wipe(); say(t); return true; };
  $('fname').onsubmit = async e => { e.preventDefault(); const r = await call('rename', { name: $('newname').value }); if (done(r, '별명을 바꿨습니다.')) { A.me = r.me; A.render(); } };
  $('fpin').onsubmit = async e => { e.preventDefault(); if ($('npw').value !== $('npw2').value) return say(why({ error: 'twice' })); const r = await call('repin', { old: $('old').value, pw: $('npw').value, keep: true }); done(r, '비밀번호를 바꿨습니다. 다른 기기는 모두 로그아웃됐습니다.'); };
  $('logout').onclick = async () => { await call('logout'); $('set').hidden = true; A.out(); say('로그아웃했습니다.'); };
  $('fdel').onsubmit = async e => { e.preventDefault(); const r = await call('remove', { pw: $('dpw').value }); if (done(r, '계정과 캐릭터를 모두 지웠습니다.')) { $('set').hidden = true; A.out(); } };
  return A;
}
