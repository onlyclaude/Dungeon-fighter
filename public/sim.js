// 이동과 싸움 규칙. 화면이나 브라우저 기능을 쓰지 않으므로 서버와 기기가 똑같은 파일을 쓴다.
export const SIM = (() => {
  const RATE = 30, STEP = 1000 / RATE;              // 1초에 30번 계산
  const Q = v => Math.round(v * 64) / 64;           // 양쪽 계산이 정확히 같도록 1/64 단위로 맞춘다
  const VX = 150, VY = 102;                         // 초당 이동 거리(가로, 세로)
  const DIR = [[0, 0]]; for (let i = 0; i < 16; i++) { const a = i * Math.PI / 8; DIR.push([Q(Math.cos(a) * VX / RATE), Q(Math.sin(a) * VY / RATE)]); }
  // 방: x는 가로, y는 뒷벽에서 앞쪽으로 떨어진 거리. 막힌 곳은 [종류, 가운데x, 앞끝y, 폭, 깊이]
  const ROOM = {
    w: 1360, d: 430, spawn: [[640, 300], [720, 300], [600, 340], [760, 340]],
    solids: [['pillar', 340, 160, 58, 24], ['pillar', 1020, 160, 58, 24], ['pillar', 340, 345, 58, 24], ['pillar', 1020, 345, 58, 24], ['coffin', 165, 265, 112, 36], ['coffin', 1195, 265, 112, 36], ['brazier', 520, 100, 28, 12], ['brazier', 840, 100, 28, 12], ['rubble', 480, 405, 78, 20], ['rubble', 900, 268, 60, 18]],
  };
  const RX = 13, RY = 5, hitAt = (x, y) => ROOM.solids.some(([, cx, by, w, h]) => Math.abs(x - cx) < w / 2 + RX && y > by - h - RY && y < by + RY);
  const clampX = x => Math.max(34, Math.min(ROOM.w - 34, x)), clampY = y => Math.max(16, Math.min(ROOM.d - 8, y));
  // 한 칸 이동. 가로와 세로를 따로 확인해서 벽에 비스듬히 부딪히면 미끄러진다
  function shift(p, vx, vy) { const x = Q(clampX(p.x + vx)), y = Q(clampY(p.y + vy)); if (!hitAt(x, p.y)) p.x = x; if (!hitAt(p.x, y)) p.y = y; }
  function move(p, dir, k = 1) { const v = DIR[dir] || DIR[0]; if (!v[0] && !v[1]) return false; shift(p, v[0] * k, v[1] * k); if (k === 1 && Math.abs(v[0]) > .5) p.f = v[0] > 0 ? 1 : -1; return true; }

  /* ---------- 싸움 ---------- 시간은 모두 칸(1/30초) 단위다
     기본 공격 한 번 = len 전체 길이, hit 맞는 순간, dmg 피해. 가까운 공격은 reach 거리와 dep 앞뒤 폭, 먼 공격은 sp 속도와 range 거리 */
  const near = (len, hit, reach, dep, dmg, o) => ({ len, hit, reach, dep, dmg, ...o }), far = (len, hit, k, dmg, sp, range, o) => ({ len, hit, k, dmg, sp: sp / RATE, range, ...o });
  const KIT = [
    { hp: 160, cd: 5, go: .2, atk: [near(19, 9, 96, 34, 26), near(19, 9, 96, 34, 26), near(25, 12, 108, 42, 42, { push: 48, big: 1 })] },                       // 디스트로이어
    { hp: 100, cd: 4, go: .55, back: 1, atk: [far(5, 1, 'bullet', 7, 660, 330), far(5, 1, 'bullet', 7, 660, 330), far(5, 1, 'bullet', 7, 660, 330), far(11, 1, 'bullet', 9, 660, 330)] },   // 건슬링어
    { hp: 100, cd: 5, go: .45, atk: [far(15, 6, 'orb', 18, 330, 360, { splash: 38 })] },                                                                        // 엘리멘탈마스터
    { hp: 100, cd: 6, go: .45, atk: [far(14, 6, 'skull', 17, 300, 350)] },                                                                                      // 사령술사
    { hp: 120, cd: 4, go: .3, atk: [near(17, 8, 114, 40, 24, { push: -26 }), near(17, 8, 114, 40, 28, { push: -26 })] },                                        // 소울이터
    { hp: 100, cd: 5, go: .45, atk: [far(13, 5, 'needle', 15, 450, 360)] },                                                                                     // 디멘션 워커
    { hp: 160, cd: 3, go: .35, atk: [near(8, 3, 74, 24, 11), near(8, 3, 74, 24, 11), near(8, 3, 74, 24, 11), near(15, 6, 84, 28, 24, { push: 24, big: 1 })] }, // 인파이터
    { hp: 100, cd: 5, go: .4, back: 1, atk: [far(21, 10, 'arrow', 26, 620, 470, { pierce: 1 })] },                                                              // 호크아이
    { hp: 120, cd: 4, go: .3, atk: [near(9, 4, 88, 28, 16), near(12, 5, 92, 28, 19)] },                                                                         // 블레이드
    { hp: 120, cd: 4, go: .3, atk: [near(12, 5, 94, 28, 18), near(12, 5, 94, 28, 18), near(17, 8, 106, 34, 28, { push: 16 })] },                                // 웨펀마스터
  ];
  const ATK = 32, DODGE = 64, ROLL = 8, SAFE = 9, AIMS = 128;                                             // 입력 번호: 방향(0~16) + 공격 + 회피 + 조준 각도
  const pack = (dir, atk, dod, ang) => dir | (atk ? ATK : 0) | (dod ? DODGE : 0) | (Math.round(ang / 6.283185 * AIMS) & (AIMS - 1)) << 7, aimOf = n => n / AIMS * 6.283185;
  const newBody = (x, y) => ({ x, y, f: 1, m: 0, act: 0, at: 0, co: 0, aim: 0, hp: 1, dead: 0, ct: 0, cd: 0, dd: 0 });
  // 한 사람의 한 칸. 서버와 기기가 같은 입력으로 같은 결과를 낸다. 공격이 맞는 순간에는 그 공격을 돌려준다
  function act(p, n, c) {
    if (p.dead > 0) { p.m = 0; p.act = 0; return null; } const K = KIT[c] || KIT[0], dir = n & 31; if (p.cd > 0) p.cd--; if (p.ct > 0) p.ct--; else if (!p.act) p.co = 0;
    if (p.act !== 2 && n & DODGE && !p.cd) { p.act = 2; p.at = 0; p.dd = dir || (p.f * (K.back ? -1 : 1) > 0 ? 1 : 9); p.cd = K.cd * RATE; p.co = 0; }
    if (p.act === 2) { p.at++; { const f = p.f; move(p, p.dd, 2.85); p.f = f; } if (!(K.back && !dir) && Math.abs(DIR[p.dd][0]) > .5 && !(K.back && DIR[p.dd][0] * p.f < 0)) p.f = DIR[p.dd][0] > 0 ? 1 : -1; p.m = 1; if (p.at >= ROLL) p.act = 0; return null; }
    if (!p.act && n & ATK) { p.act = 1; p.at = 0; p.aim = n >> 7 & AIMS - 1; p.f = Math.cos(aimOf(p.aim)) >= 0 ? 1 : -1; p.co %= K.atk.length; }
    if (p.act === 1) { const A = K.atk[p.co]; p.at++; p.m = move(p, dir, K.go) ? 1 : 0; let out = null; if (p.at === A.hit) { out = A; if (A.reach) shift(p, p.f * (A.big ? 10 : 5), 0); } if (p.at >= A.len) { p.act = 0; p.co = (p.co + 1) % K.atk.length; p.ct = 14; } return out; }
    p.m = move(p, dir) ? 1 : 0; return null;
  }
  const busy = p => p.act || p.cd > 0 || p.ct > 0;
  // 적에게 닿는지: 몸 크기는 가로 16, 앞뒤 12
  const slashHits = (p, A, e) => { const d = (e.x - p.x) * p.f; return d > -20 && d < A.reach + 12 && Math.abs(e.y - p.y) < A.dep + 8; }, shotHits = (s, e, r = 0) => Math.abs(e.x - s.x) < 18 + r && Math.abs(e.y - s.y) < 14 + r * .7;
  const wallAt = (x, y) => x < 8 || x > ROOM.w - 8 || y < 0 || y > ROOM.d + 6 || ROOM.solids.some(([k, cx, by, w, h]) => k === 'pillar' && Math.abs(x - cx) < w / 2 - 6 && y > by - h && y < by);
  const newShot = (p, A) => { const a = aimOf(p.aim); return { x: p.x + Math.cos(a) * 26, y: p.y + Math.sin(a) * 8, vx: Math.cos(a) * A.sp, vy: Math.sin(a) * A.sp, left: A.range, A }; };
  // 갑옷 병사: 예고 0.8초, 빈틈 0.9초, 맞는 자리는 앞쪽 타원
  const FOE = { hp: 120, dmg: 18, wind: 24, rest: 27, speed: 80 / RATE, stroll: 30 / RATE, ox: 46, rx: 58, ry: 25 };
  const strikeHits = (z, p) => ((p.x - z.x) / FOE.rx) ** 2 + ((p.y - z.y) / FOE.ry) ** 2 < 1;
  const dirOf = (dx, dy) => !dx && !dy ? 0 : (Math.round(Math.atan2(dy, dx) / (Math.PI / 8)) + 16) % 16 + 1;
  return { VER: 5, RATE, STEP, ROOM, KIT, FOE, SAFE, ATK, DODGE, DIR, move, shift, act, busy, pack, aimOf, newBody, newShot, slashHits, shotHits, strikeHits, wallAt, dirOf, hitAt, Q };
})();
