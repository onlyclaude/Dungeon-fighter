// 가입, 로그인, 캐릭터 칸 네 개. 비밀번호는 보내고 나면 바로 지우고, 기기에 저장하지 않는다.
const $ = i => document.getElementById(i), min = s => s > 90 ? Math.ceil(s / 60) + '분' : s + '초';
const WHY = {
  taken: () => '이미 있는 아이디입니다. 다른 아이디로 해 주세요.', id: () => '아이디는 영어와 숫자로 4자에서 12자까지입니다.', pin: () => '비밀번호는 숫자 6자리입니다.', name: () => '별명을 적어 주세요.',
  weak: () => '너무 쉬운 번호입니다. 123456, 111111, 121212처럼 누구나 떠올리는 번호는 쓸 수 없습니다.', twice: () => '비밀번호 두 개가 서로 다릅니다.', code: () => '아이디나 복구 코드가 다릅니다.',
  wrong: r => '아이디나 비밀번호가 다릅니다.' + (r.left ? ` ${r.left}번 더 틀리면 5분 넘게 잠깁니다.` : ''), locked: r => `여러 번 틀려서 잠겼습니다. ${min(r.wait)} 뒤에 다시 하거나, 복구 코드로 새 비밀번호를 정하세요.`,
  busy: r => `이곳에서 너무 많이 시도했습니다. ${min(r.wait || 60)} 뒤에 다시 해 주세요.`, login: () => '로그인이 풀렸습니다. 다시 로그인해 주세요.', slot: () => '캐릭터 칸이 바뀌었습니다. 다시 확인해 주세요.', net: () => '서버에 연결하지 못했습니다. 인터넷을 확인해 주세요.',
};
export const why = r => (WHY[r.error] || (() => '문제가 생겼습니다. 잠시 뒤 다시 해 주세요.'))(r);
export function makeAccount({ SPR, CLASSES, choose, say, draw, mem, save }) {
  const A = { who: 'none', me: null, slot: 0, mode: 'login' }, digits = e => e.target.value = e.target.value.replace(/\D/g, '');
  const call = async (op, b = {}) => { try { const r = await fetch('/api/' + op, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(b) }); return await r.json(); } catch { return { error: 'net' }; } };
  A.char = () => A.who === 'me' ? A.me.ch[A.slot] : null; A.ready = () => A.who === 'guest' || !!A.char();
  const set = me => { A.who = 'me'; A.me = me; const s = mem.slot; A.slot = me.ch[s] ? s : Math.max(0, me.ch.findIndex(Boolean)); };
  A.start = async () => { const r = await call('me'); if (r.me) set(r.me); };
  A.refresh = async () => { if (A.who !== 'me') return; const r = await call('me'); if (r.me) A.me = r.me; else if (r.error === 'login') { A.out(); say(why(r)); } };
  A.guest = () => { A.who = 'guest'; A.render(); }; A.out = () => { A.who = 'none'; A.me = null; A.mode = 'login'; A.render(); };
  A.pick = s => { A.slot = s; save({ slot: s }); A.render(); };
  // 화면 그리기: 로그인 전, 손님, 내 캐릭터
  const T = { login: ['로그인', '로그인'], signup: ['회원가입', '가입하기'], recover: ['비밀번호 다시 정하기', '새 비밀번호로 바꾸기'] };
  A.render = () => {
    const none = A.who === 'none', me = A.who === 'me', c = A.char(), empty = me && !c; $('gate').hidden = !none; $('guest').hidden = A.who !== 'guest'; $('mine').hidden = !me; $('jobs').hidden = none || !!c; $('fields').hidden = none || empty; $('about').hidden = none; $('nickbox').hidden = me; $('makechar').hidden = !empty; $('fields').classList.toggle('solo1', me);
    if (none) { const m = A.mode; document.querySelectorAll('#gate [data-m]').forEach(b => b.setAttribute('aria-pressed', b.dataset.m === m)); $('gt').textContent = T[m][0]; $('go').textContent = T[m][1]; $('pwt').textContent = m === 'recover' ? '새 비밀번호 (숫자 6자리)' : '비밀번호 (숫자 6자리)'; for (const e of document.querySelectorAll('#gate [data-in]')) e.hidden = !e.dataset.in.includes(m); $('pw').autocomplete = m === 'login' ? 'current-password' : 'new-password'; }
    if (me) {
      $('mename').textContent = A.me.name; $('slots').replaceChildren(...A.me.ch.map((q, i) => { const b = document.createElement('button'), C = q && CLASSES[q.c]; b.className = 'job slot' + (q ? '' : ' none'); b.dataset.s = i; b.setAttribute('aria-pressed', i === A.slot); if (q) { b.style.setProperty('--k', C.bg); const v = document.createElement('canvas'); v.width = 110; v.height = 100; draw(v, C.id); const s = document.createElement('small'); s.textContent = q.clears ? `던전 ${q.clears}번 클리어` : '아직 기록 없음'; b.append(v, C.name, s); } else { const p = document.createElement('i'); p.textContent = '+'; b.append(p, '새 캐릭터'); } return b; }));
      $('rec').hidden = !c; if (c) { const t = s => `${s / 60 | 0}분 ${s % 60}초`, B = Object.entries(c.best).map(([n, s]) => `${n}명 ${t(s)}`).join(', '); $('rect').textContent = `던전 클리어 ${c.clears}번 · 처치 ${c.kills.toLocaleString('ko')}` + (B ? ` · 최고 기록 ${B}` : ''); $('delch').textContent = '캐릭터 지우기'; $('delch').sure = 0; }
    }
    if (c) choose(c.c); else if (!none) choose(mem.c >= 0 && mem.c < 10 ? mem.c : 0);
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
  $('makego').onclick = async e => { wait(e.target, true); const r = await call('create', { slot: A.slot, c: A.job() }); wait(e.target, false); if (r.error) { if (r.error === 'login') A.out(); return say(why(r)); } A.me = r.me; say(`${CLASSES[A.char().c].name} 캐릭터를 만들었습니다.`); A.render(); };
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
