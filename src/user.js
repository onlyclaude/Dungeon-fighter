// 아이디 하나마다 User가 하나씩 생긴다. 비밀번호, 로그인한 기기, 캐릭터 네 명, 던전 기록을 이 안에 저장한다.
// 비밀번호와 로그인 표는 되돌릴 수 없는 모양으로 바꿔서만 저장한다.
const enc = new TextEncoder(), hex = b => [...new Uint8Array(b)].map(v => v.toString(16).padStart(2, '0')).join(''), rand = n => hex(crypto.getRandomValues(new Uint8Array(n))), sha = async s => hex(await crypto.subtle.digest('SHA-256', enc.encode(s)));
const TURNS = 100000;                                      // Cloudflare가 허락하는 가장 큰 반복 횟수
export const stretch = async (pw, salt, turns = TURNS) => hex(await crypto.subtle.deriveBits({ name: 'PBKDF2', hash: 'SHA-256', salt: enc.encode(salt), iterations: turns }, await crypto.subtle.importKey('raw', enc.encode(pw), 'PBKDF2', false, ['deriveBits']), 256));
const same = (a, b) => { let d = a.length ^ b.length; for (let i = 0; i < a.length; i++) d |= a.charCodeAt(i) ^ b.charCodeAt(i); return d === 0; };
import { SIM } from '../public/sim.js';
export const ID = /^[a-z0-9]{4,12}$/, PIN = /^\d{6}$/;
// 누구나 먼저 눌러 보는 번호: 한 숫자, 차례대로, 두세 자리 반복, 두 개씩 짝
export const weak = (pw, id = '') => { const d = [...pw].map(Number), st = d.slice(1).map((v, i) => v - d[i]); return st.every(v => v === st[0]) && Math.abs(st[0]) < 2 || pw.slice(0, 3) === pw.slice(3) || pw.slice(0, 2).repeat(3) === pw || d[0] === d[1] && d[2] === d[3] && d[4] === d[5] || pw === '123321' || id.includes(pw); };
export const clean = s => [...String(s ?? '').normalize('NFC').replace(/[\p{C}\p{Z}\s]+/gu, ' ').trim()].slice(0, 10).join('').trim();
const LET = '23456789ABCDEFGHJKLMNPQRSTUVWXYZ', newCode = () => [...crypto.getRandomValues(new Uint8Array(12))].map((v, i) => (i && i % 4 === 0 ? '-' : '') + LET[v & 31]).join(''), plain = s => String(s ?? '').toUpperCase().replace(/[^0-9A-Z]/g, '');
const MIN = 60000, DAY = 86400000, KEEP = 180 * DAY, SLOTS = 4, KEYS = 160;

export class User {
  constructor(ctx, env) { this.s = ctx.storage; this.env = env; this.line = Promise.resolve(); this.now = () => Date.now(); }
  // 한 번에 하나씩만 처리한다. 동시에 여러 번 맞혀 보거나 두 기기가 함께 저장해도 순서대로 들어간다
  fetch(req) { const run = async () => { const op = new URL(req.url).pathname.slice(1), b = await req.json(); return Response.json(OPS.has(op) ? await this[op](b) : { error: 'op' }); }; const r = this.line.then(run); this.line = r.catch(() => { }); return r; }
  async alarm() { const g = await this.s.get('gate'); if (g) await this.s.deleteAll(); }
  // 한 곳에서 너무 많이 시도하는 것을 막는 문지기. 인터넷 주소마다 하나씩 따로 쓴다
  async gate({ kind, max, span }) { const t = this.now(), g = await this.s.get('gate') || {}, q = g[kind]?.t > t ? g[kind] : { n: 0, t: t + span }; q.n++; g[kind] = q; if (q.n <= max + 1) { await this.s.put('gate', g); await this.s.setAlarm(t + Math.max(span, 60 * MIN)); } return { ok: q.n <= max, wait: Math.ceil((q.t - t) / 1000) }; }
  async signup({ id, pw, name, keep }) {
    if (await this.s.get('acc')) return { error: 'taken' }; const salt = rand(16), code = newCode(), acc = { id, uid: rand(8), name, salt, turns: TURNS, hash: await stretch(pw, salt), rec: await sha(plain(code)), fails: 0, until: 0, made: this.now() };
    await this.s.put({ acc, ch: Array(SLOTS).fill(null), runs: [], tok: [] }); return { ...await this.ticket(acc, keep), code };
  }
  // 비밀번호 확인. 틀린 횟수를 먼저 적고 계산하므로 한꺼번에 여러 번 보내도 다섯 번을 넘길 수 없다
  async check(acc, pw) {
    const t = this.now(); if (acc.until > t) return { error: 'locked', wait: Math.ceil((acc.until - t) / 1000) }; acc.fails++; if (acc.fails % 5 === 0) acc.until = t + Math.min(60, 5 * 2 ** (acc.fails / 5 - 1)) * MIN; await this.s.put('acc', acc);
    if (!same(await stretch(pw, acc.salt, acc.turns), acc.hash)) return acc.until > t ? { error: 'locked', wait: Math.ceil((acc.until - t) / 1000) } : { error: 'wrong', left: 5 - acc.fails % 5 };
    acc.fails = 0; acc.until = 0; await this.s.put('acc', acc); return null;
  }
  async login({ pw, keep }) { const acc = await this.s.get('acc'); if (!acc) { await stretch(pw, 'nobody'); return { error: 'wrong' }; } return await this.check(acc, pw) || this.ticket(acc, keep); }
  // 로그인 표를 새로 만든다. 기기 다섯 대까지 로그인해 둘 수 있다
  async ticket(acc, keep) { const t = this.now(), token = rand(24), L = (await this.s.get('tok') || []).filter(k => k.t > t).slice(-4); L.push({ h: await sha(token), t: t + (keep ? KEEP : DAY), keep: keep ? 1 : 0 }); await this.s.put('tok', L); return { token, keep: !!keep, me: await this.card(acc) }; }
  async who(token) { const acc = await this.s.get('acc'); if (!acc || !token) return null; const h = await sha(token); return (await this.s.get('tok') || []).some(k => k.t > this.now() && same(k.h, h)) ? acc : null; }
  async card(acc) { return { id: acc.id, name: acc.name, show: !!acc.show, ch: (await this.s.get('ch')).map(c => c && { cid: c.cid, c: c.c, lv: c.lv, xp: c.xp || 0, need: SIM.need(c.lv), gold: c.gold, clears: c.clears, kills: c.kills, best: c.best, bag: c.bag || {}, base: c.base ?? null, trial: c.trial || 0 }) }; }
  async me({ token }) { const acc = await this.who(token); if (!acc) return { error: 'login' }; const L = await this.s.get('tok'), h = await sha(token), k = L.find(q => q.h === h); if (k.keep && k.t < this.now() + KEEP - 7 * DAY) { k.t = this.now() + KEEP; await this.s.put('tok', L); return { me: await this.card(acc), token, keep: true }; } return { me: await this.card(acc) }; }
  async logout({ token }) { if (!await this.who(token)) return { ok: 1 }; const h = await sha(token); await this.s.put('tok', (await this.s.get('tok')).filter(k => k.h !== h)); return { ok: 1 }; }
  async rename({ token, name }) { const acc = await this.who(token); if (!acc) return { error: 'login' }; acc.name = name; await this.s.put('acc', acc); if (acc.show) await this.face(acc); return { me: await this.card(acc) }; }
  // 번호를 바꾸면 다른 기기는 모두 로그아웃된다
  async setPin(acc, pw, more = {}) { const salt = rand(16); Object.assign(acc, { salt, turns: TURNS, hash: await stretch(pw, salt), fails: 0, until: 0, ...more }); await this.s.put({ acc, tok: [] }); await this.kick(acc); }
  async repin({ token, old, pw, keep }) { const acc = await this.who(token); if (!acc) return { error: 'login' }; const bad = await this.check(acc, old); if (bad) return bad; await this.setPin(acc, pw); return this.ticket(acc, keep); }
  // 복구 코드로 새 비밀번호 정하기. 잠겨 있어도 된다. 쓴 코드는 버리고 새로 준다
  async recover({ code, pw, keep }) { const acc = await this.s.get('acc'); if (!acc || !same(await sha(plain(code)), acc.rec)) return { error: 'code' }; const next = newCode(); await this.setPin(acc, pw, { rec: await sha(plain(next)) }); return { ...await this.ticket(acc, keep), code: next }; }
  async create({ token, slot, c }) { const acc = await this.who(token); if (!acc) return { error: 'login' }; const ch = await this.s.get('ch'); if (ch[slot]) return { error: 'slot' }; ch[slot] = { cid: rand(6), c, lv: 1, xp: 0, gold: 0, clears: 0, kills: 0, best: {}, bag: {}, made: this.now() }; await this.s.put('ch', ch); return { me: await this.card(acc) }; }
  async erase({ token, slot, cid }) { const acc = await this.who(token); if (!acc) return { error: 'login' }; const ch = await this.s.get('ch'); if (ch[slot]?.cid !== cid) return { error: 'slot' }; ch[slot] = null; await this.s.put('ch', ch); await this.kick(acc, cid); return { me: await this.card(acc) }; }
  // 1차 전직: 티켓을 한 장 쓰고, 견습에 맞는 직업으로만, 한 번만
  async advance({ token, slot, cid, to }) {
    const acc = await this.who(token); if (!acc) return { error: 'login' }; const ch = await this.s.get('ch'), p = ch[slot]; if (!p || p.cid !== cid) return { error: 'slot' }; if (!SIM.ADV[p.c]?.includes(to)) return { error: 'job' }; if (!(p.bag?.t1 > 0)) return { error: 'ticket' };
    p.base = p.c; p.c = to; if (!--p.bag.t1) delete p.bag.t1; await this.s.put('ch', ch); await this.kick(acc); return { me: await this.card(acc) };
  }
  async remove({ token, pw }) { const acc = await this.who(token); if (!acc) return { error: 'login' }; const bad = await this.check(acc, pw); if (bad) return bad; await this.kick(acc); acc.show = false; await this.face(acc); await this.s.deleteAll(); return { ok: 1 }; }
  // 방에 들어가기. 같은 아이디로 다른 방에 있던 캐릭터는 먼저 나오게 한다
  async enter({ token, slot, room }) { const acc = await this.who(token); if (!acc) return { error: 'login' }; const p = (await this.s.get('ch'))[slot]; if (!p) return { error: 'slot' }; const at = await this.s.get('at'); if (at && at !== room) await this.kick(acc); if (at !== room) await this.s.put('at', room); return { uid: acc.uid, acct: acc.id, cid: p.cid, c: p.c, n: acc.name, lv: p.lv, xp: p.xp || 0, gold: p.gold, show: !!acc.show }; }
  async kick(acc) { const at = await this.s.get('at'); if (!at || !this.env?.ROOMS) return; await this.s.delete('at'); try { await this.env.ROOMS.get(this.env.ROOMS.idFromName(at)).fetch('https://room/kick?u=' + acc.uid); } catch { } }
  // 던전 기록 저장. 방이 실패하면 다시 보내므로, 이미 받은 판(run)은 한 번만 더한다
  async gain({ cid, run, s, n, k, trial, xp = 0, gold = 0 }) {
    const ch = await this.s.get('ch'), runs = await this.s.get('runs') || [], p = ch?.find(q => q?.cid === cid); if (!p) return { error: 'gone' }; const key = run + cid; if (runs.includes(key)) return { ok: 1, again: 1, ticket: trial && p.bag?.t1 ? 1 : 0 };
    SIM.grow(p, xp); p.gold += gold; if (s === undefined) { runs.push(key); await this.s.put({ ch, runs: runs.slice(-KEYS) }); return { ok: 1 }; }   // 방 하나를 깬 몫만
    // 수련장: 견습이 처음 깼을 때만 티켓 한 장
    if (trial) { const give = p.c >= SIM.YOUNG && !p.trial ? 1 : 0; if (give) { p.trial = 1; (p.bag ||= {}).t1 = 1; } runs.push(key); await this.s.put({ ch, runs: runs.slice(-KEYS) }); return { ok: 1, ticket: give }; }
    p.clears++; p.kills += k; if (!p.best[n] || s < p.best[n]) p.best[n] = s; runs.push(key); await this.s.put({ ch, runs: runs.slice(-KEYS) }); return { ok: 1 };
  }
  /* ---------- 기록판 ---------- 'board'라는 이름의 저장소 하나에 인원수마다 빠른 열 팀을 둔다. 별명은 보이겠다고 한 사람만 적는다 */
  async post({ s, p }) { const top = await this.s.get('top') || {}, n = p.length, key = p.map(q => q.u || '').sort().join(), L = (top[n] ||= []), i = L.findIndex(q => q.key === key); if (i >= 0) { if (L[i].s <= s) return { ok: 1 }; L.splice(i, 1); } L.push({ key, s, at: this.now(), p }); top[n] = L.sort((a, b) => a.s - b.s || a.at - b.at).slice(0, 10); await this.s.put('top', top); return { ok: 1 }; }
  async top({ uid }) { const top = await this.s.get('top') || {}, out = {}; for (const n of [1, 2, 3, 4]) out[n] = (top[n] || []).map(q => ({ s: q.s, me: !!uid && q.p.some(m => m.u === uid), p: q.p.map(m => ({ c: m.c, lv: m.lv, n: m.n || null })) })); return { top: out }; }
  async named({ uid, name }) { const top = await this.s.get('top') || {}; for (const L of Object.values(top)) for (const q of L) for (const m of q.p) if (m.u === uid) m.n = name || null; await this.s.put('top', top); return { ok: 1 }; }
  async face(acc) { try { await this.env?.USERS?.get(this.env.USERS.idFromName('board')).fetch(new Request('https://user/named', { method: 'POST', body: JSON.stringify({ uid: acc.uid, name: acc.show ? acc.name : null }) })); } catch { } }
  async uid({ token }) { const acc = await this.who(token); return { uid: acc?.uid }; }
  async show({ token, on }) { const acc = await this.who(token); if (!acc) return { error: 'login' }; acc.show = !!on; await this.s.put('acc', acc); await this.face(acc); return { me: await this.card(acc) }; }
  // 서버가 제대로 저장하고 계산하는지 스스로 확인한다
  async health() { const t = Date.now(), k = await this.s.get('health'); if (k?.t > t - MIN) return { ...k.r, cached: 1 }; const v = rand(4); await this.s.put('probe', v); const h = await stretch('123456', 'health'), r = { ok: await this.s.get('probe') === v && h === await stretch('123456', 'health') }; await this.s.put('health', { t, r }); return r; }
}
const OPS = new Set(['gate', 'signup', 'login', 'me', 'logout', 'rename', 'repin', 'recover', 'create', 'erase', 'advance', 'remove', 'enter', 'gain', 'health', 'post', 'top', 'named', 'uid', 'show']);
