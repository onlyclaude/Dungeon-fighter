// 이동과 싸움 규칙. 화면이나 브라우저 기능을 쓰지 않으므로 서버와 기기가 똑같은 파일을 쓴다.
export const SIM = (() => {
  const RATE = 30, STEP = 1000 / RATE;              // 1초에 30번 계산
  const Q = v => Math.round(v * 64) / 64;           // 양쪽 계산이 정확히 같도록 1/64 단위로 맞춘다
  const VX = 150, VY = 102;                         // 초당 이동 거리(가로, 세로)
  const DIR = [[0, 0]]; for (let i = 0; i < 16; i++) { const a = i * Math.PI / 8; DIR.push([Q(Math.cos(a) * VX / RATE), Q(Math.sin(a) * VY / RATE)]); }
  /* 던전의 방 다섯. x는 가로, y는 뒷벽에서 앞쪽으로 떨어진 거리. 막힌 곳은 [종류, 가운데x, 앞끝y, 폭, 깊이]
     다섯 방은 긴 자 위에 SPAN 간격으로 놓여 있다. 그래서 x만 보면 어느 방인지 안다. 아래 숫자는 방 안에서의 위치다
     n 뒷벽을 나눈 칸 수, slot 문이 있는 칸, groups 적의 무리: [혼자일 때 [병사, 궁수, 사냥개], 네 명일 때] */
  const SPAN = 2400, PAD = 400, COME = [[150, 86], [212, 86], [128, 132], [234, 132]];
  const ROOMS = [
    { name: '무너진 입구', pay: [30, 10], w: 1360, n: 5, slot: 4, spawn: [[130, 250], [130, 320], [190, 225], [190, 345]], groups: [[[2, 0, 0], [4, 0, 0]], [[3, 0, 0], [6, 0, 0]]],
      solids: [['pillar', 340, 160, 58, 24], ['pillar', 1020, 160, 58, 24], ['pillar', 340, 345, 58, 24], ['pillar', 1020, 345, 58, 24], ['coffin', 600, 180, 112, 36], ['coffin', 1210, 400, 112, 36], ['brazier', 500, 100, 28, 12], ['brazier', 860, 100, 28, 12], ['rubble', 480, 405, 78, 20], ['rubble', 900, 268, 60, 18], ['rubble', 90, 130, 78, 20], ['rubble', 210, 100, 60, 18]] },
    { name: '궁수의 회랑', pay: [40, 15], w: 1600, n: 6, slot: 5, spawn: COME, groups: [[[1, 1, 0], [3, 2, 0]], [[1, 2, 0], [3, 4, 0]]],
      solids: [['pillar', 370, 175, 58, 24], ['pillar', 370, 350, 58, 24], ['pillar', 600, 260, 58, 24], ['pillar', 830, 160, 58, 24], ['pillar', 830, 350, 58, 24], ['pillar', 1060, 250, 58, 24], ['pillar', 1290, 175, 58, 24], ['pillar', 1290, 350, 58, 24], ['rubble', 700, 410, 78, 20], ['rubble', 1180, 100, 60, 18]] },
    { name: '사냥개 우리', pay: [50, 20], w: 1360, n: 5, slot: 4, spawn: COME, groups: [[[0, 0, 2], [0, 0, 5]], [[1, 0, 3], [2, 0, 6]]],
      solids: [['cage', 460, 120, 100, 44], ['cage', 850, 120, 100, 44], ['cage', 330, 410, 100, 44], ['cage', 1010, 410, 100, 44], ['brazier', 655, 90, 28, 12], ['rubble', 1240, 330, 60, 18]] },
    { name: '가시 제단', pay: [60, 25], w: 1360, n: 5, slot: 4, spawn: COME, groups: [[[2, 1, 1], [3, 2, 2]], [[1, 1, 2], [3, 3, 3]]],
      solids: [['altar', 680, 235, 150, 46], ['pillar', 380, 150, 58, 24], ['pillar', 980, 150, 58, 24], ['pillar', 380, 365, 58, 24], ['pillar', 980, 365, 58, 24], ['brazier', 550, 245, 28, 12], ['brazier', 810, 245, 28, 12]],
      spikes: [[540, 345, 200, 70, 0], [820, 345, 200, 70, 75], [540, 125, 200, 70, 75], [820, 125, 200, 70, 0]] },
    { name: '봉인된 문 앞', pay: [70, 30], w: 1360, n: 5, slot: 2, spawn: COME, groups: [[[2, 1, 0], [4, 2, 2]], [[1, 2, 1], [4, 3, 3]], [[2, 1, 2], [5, 2, 3]]],
      solids: [['pillar', 330, 180, 58, 24], ['pillar', 1030, 180, 58, 24], ['pillar', 330, 360, 58, 24], ['pillar', 1030, 360, 58, 24], ['brazier', 520, 95, 28, 12], ['brazier', 840, 95, 28, 12], ['coffin', 1220, 260, 112, 36]] },
    { name: '재의 왕좌', pay: [150, 100], w: 1360, n: 5, slot: 2, boss: 1, spawn: [[600, 385], [680, 385], [760, 385], [840, 385]], groups: [[[0, 0, 0], [0, 0, 0]]],
      solids: [['pillar', 270, 200, 58, 24], ['pillar', 1090, 200, 58, 24], ['pillar', 270, 350, 58, 24], ['pillar', 1090, 350, 58, 24], ['brazier', 500, 80, 28, 12], ['brazier', 860, 80, 28, 12]] },
  ];
  /* 마을과 수련장. zone이 없으면 던전이다. doors 마을의 문, hint 화면에 띄우는 도움말(폰, 키보드) */
  const lone = L => L.map(g => [g, g]); ROOMS.push(
    { name: '잿불 마을', zone: 'town', w: 2000, n: 8, slot: 4, spawn: [[640, 150], [700, 150], [640, 200], [700, 200]], groups: lone([[0, 0, 0]]), doors: [{ k: 'trial', x: 400 }, { k: 'dungeon', x: 1130 }], spots: [{ k: 'board', x: 880, y: 135 }], yard: [[1600, 235], [1800, 165], [1860, 240], [1790, 315]],
      solids: [['well', 770, 255, 96, 34], ['lamp', 250, 130, 18, 10], ['lamp', 560, 130, 18, 10], ['lamp', 950, 130, 18, 10], ['lamp', 1310, 130, 18, 10], ['crate', 150, 210, 70, 30], ['crate', 1400, 330, 70, 30], ['guide', 500, 135, 34, 12], ['board', 880, 135, 92, 12], ['lamp', 1500, 130, 18, 10], ['rack', 1690, 128, 74, 12], ['lamp', 1920, 130, 18, 10], ['crate', 1930, 395, 70, 30]] },
    { name: '첫걸음', pay: [15, 5], zone: 'trial', w: 1100, n: 4, slot: 3, spawn: COME, groups: lone([[1, 0, 0], [2, 0, 0]]), hint: '붉은 바닥은 곧 맞는 자리입니다. 비켜난 다음 {J}로 때리세요',
      solids: [['pillar', 400, 170, 58, 24], ['pillar', 760, 170, 58, 24], ['brazier', 570, 95, 28, 12], ['rubble', 620, 390, 78, 20]] },
    { name: '날아오는 화살', pay: [20, 5], zone: 'trial', w: 1360, n: 5, slot: 4, spawn: COME, groups: lone([[0, 1, 1], [0, 2, 1]]), hint: '붉은 줄이 생기면 {S}로 옆으로 구르세요. 구르는 동안에는 맞지 않습니다',
      solids: [['pillar', 440, 280, 58, 24], ['pillar', 820, 180, 58, 24], ['pillar', 980, 340, 58, 24], ['brazier', 655, 90, 28, 12]] },
    { name: '포위', pay: [25, 10], zone: 'trial', w: 1200, n: 4, slot: 3, spawn: COME, groups: lone([[3, 0, 0], [3, 1, 1]]), hint: '{K}는 여럿을 한꺼번에 때립니다. 적이 모이면 쓰세요',
      solids: [['pillar', 330, 180, 58, 24], ['pillar', 860, 180, 58, 24], ['coffin', 600, 380, 112, 36], ['brazier', 600, 95, 28, 12]] },
    { name: '수련장의 주인', pay: [50, 30], zone: 'trial', w: 1200, n: 4, slot: 3, boss: 2, spawn: [[600, 385], [600, 385], [600, 385], [600, 385]], groups: lone([[0, 0, 0]]), hint: '큰 공격은 구르기로 피하고, 멈춰 있을 때 때리세요. 푸른 고리 안쪽은 안전합니다',
      solids: [['pillar', 250, 200, 58, 24], ['pillar', 950, 200, 58, 24], ['brazier', 420, 85, 28, 12], ['brazier', 780, 85, 28, 12]] });
  const TOWN = 6, TRIAL = 7, zoneOf = i => ROOMS.filter(r => r.zone === ROOMS[i].zone);
  ROOMS.forEach((r, i) => { r.zone ||= 'dungeon'; r.i = i; r.d = 430; r.ox = i * SPAN; r.gate = r.ox + Math.round(54 + (r.slot + .5) * (r.w - 108) / r.n); if (r.doors) r.gate = r.ox + r.doors[1].x; r.spikes ||= []; });
  const ROOM = ROOMS[0], where = x => Math.max(0, Math.min(ROOMS.length - 1, Math.floor((x + PAD) / SPAN))), roomOf = x => ROOMS[where(x)];
  const RX = 13, RY = 5, hitAt = (x, y) => { const r = roomOf(x), u = x - r.ox; return r.solids.some(([, cx, by, w, h]) => Math.abs(u - cx) < w / 2 + RX && y > by - h - RY && y < by + RY); };
  const clampX = (x, r = roomOf(x)) => Math.max(r.ox + 34, Math.min(r.ox + r.w - 34, x)), clampY = y => Math.max(16, Math.min(ROOM.d - 8, y));
  // 문 앞 자리
  const atGate = p => { const r = roomOf(p.x); return Math.abs(p.x - r.gate) < 92 && p.y < 104; };
  // 가시 함정: 0 쉼, 1 곧 솟음(1초 예고), 2 솟음. 칸 번호만으로 정해지므로 따로 보내지 않아도 모두 같은 때를 본다
  const spikeAt = (ph, k) => { const c = ((Math.floor(k) + ph) % 150 + 150) % 150; return c < 84 ? 0 : c < 114 ? 1 : c < 132 ? 2 : 0; }, onSpike = (s, p) => { const u = p.x - roomOf(p.x).ox; return Math.abs(u - s[0]) < s[2] / 2 + 4 && p.y > s[1] - s[3] - 2 && p.y < s[1] + 3; };
  // 한 칸 이동. 가로와 세로를 따로 확인해서 벽에 비스듬히 부딪히면 미끄러진다
  function shift(p, vx, vy) { const x = Q(clampX(p.x + vx, roomOf(p.x))), y = Q(clampY(p.y + vy)); if (!hitAt(x, p.y)) p.x = x; if (!hitAt(p.x, y)) p.y = y; }
  function move(p, dir, k = 1) { const v = DIR[dir] || DIR[0]; if (!v[0] && !v[1]) return false; shift(p, v[0] * k, v[1] * k); if ((k === 1 || k === 1.3) && Math.abs(v[0]) > .5) p.f = v[0] > 0 ? 1 : -1; return true; }
  // 순간 이동: 그 방향으로 갈 수 있는 가장 먼 빈자리로. 기둥 너머로도 간다
  function hop(p, dx, dy) { const r = roomOf(p.x); for (let k = 1; k > .05; k -= .1) { const x = Q(clampX(p.x + dx * k, r)), y = Q(clampY(p.y + dy * k)); if (!hitAt(x, y)) { p.x = x; p.y = y; return; } } }

  /* ---------- 싸움 ---------- 시간은 모두 칸(1/30초) 단위다
     기본 공격 한 번 = len 전체 길이, hit 맞는 순간, dmg 피해. 가까운 공격은 reach 거리와 dep 앞뒤 폭, 먼 공격은 sp 속도와 range 거리 */
  const near = (len, hit, reach, dep, dmg, o) => ({ len, hit, reach, dep, dmg, ...o }), far = (len, hit, k, dmg, sp, range, o) => ({ len, hit, k, dmg, sp: sp / RATE, range, ...o });
  const KIT = [
    { hp: 160, cd: 5, go: .2, atk: [near(19, 9, 96, 34, 26), near(19, 9, 96, 34, 26), near(25, 12, 108, 42, 42, { push: 48, big: 1 })] },                       // 디스트로이어
    { hp: 100, cd: 4, go: .55, back: 1, mag: [12, 4], load: [36, 45], atk: [far(5, 1, 'bullet', 9, 660, 330), far(5, 1, 'bullet', 9, 660, 330), far(5, 1, 'bullet', 9, 660, 330), far(11, 1, 'bullet', 12, 660, 330)],
      alt: [far(22, 2, 'slug', 40, 1200, 540)] },                                                                                                              // 건슬링어: 쌍권총 / 라이플
    { hp: 100, cd: 5, go: .45, modes: 3, atk: [far(15, 6, 'orb', 18, 330, 360, { splash: 38, el: 0 })], alt: [far(15, 6, 'orb', 17, 330, 360, { splash: 26, el: 1 })], alt2: [far(15, 6, 'orb', 18, 420, 360, { el: 2 })] },   // 엘리멘탈마스터: 불 / 얼음 / 번개
    { hp: 100, cd: 6, go: .45, roll: [14, 2.5], g0: 100, atk: [far(14, 6, 'skull', 17, 300, 350)] },                                                                                      // 사령술사
    { hp: 120, cd: 4, go: .3, two: 1, atk: [near(17, 8, 114, 40, 22, { push: -26 }), near(17, 8, 114, 40, 26, { push: -26 })] },                                        // 소울이터
    { hp: 100, cd: 5, go: .45, roll: [6, 0], door: 140, atk: [far(13, 5, 'needle', 17, 450, 360)] },                                                                                     // 디멘션 워커
    { hp: 160, cd: 3, go: .35, atk: [near(8, 3, 74, 24, 9), near(8, 3, 74, 24, 9), near(8, 3, 74, 24, 9), near(15, 6, 84, 28, 21, { push: 24, big: 1 })] }, // 인파이터
    { hp: 100, cd: 5, go: .4, back: 1, tail: 2, atk: [far(21, 10, 'arrow', 26, 620, 470, { pierce: 1 })] },                                                              // 호크아이
    { hp: 120, cd: 4, go: .3, tail: 1, atk: [near(9, 4, 88, 28, 12), near(9, 4, 88, 28, 12), near(11, 5, 92, 28, 16)], alt: [near(17, 9, 100, 34, 23), near(20, 10, 106, 36, 30, { push: 26, big: 1 })] },                                                                         // 블레이드
    { hp: 120, cd: 4, go: .3, atk: [near(12, 5, 94, 28, 15), near(12, 5, 94, 28, 15), near(17, 8, 106, 34, 24, { push: 16 })],
      alt: [near(26, 13, 108, 40, 40, { push: 34, big: 1 })] },                                                                                               // 웨펀마스터: 환도 / 대검
  ];
  /* 스킬 시간표. cd 재사용 대기(초), len 전체 길이, hits 효과가 나가는 순간들, go 쓰는 동안 걷는 빠르기
     leap 뛰어오르는 구간과 한 칸 이동 거리, firm 쓰는 동안 맞지 않음, far 멀리 있는 자리를 고르는 스킬의 최대 거리 */
  const sk = (cd, len, hits, o) => ({ cd, len, hits: [].concat(hits), go: 0, ...o });
  KIT[0].sk = [null, sk(7, 22, 10), sk(10, 36, [6, 14, 22, 30], { go: .7 }), sk(14, 16, 7, { go: .2 }), sk(12, 24, 15, { leap: [3, 15, 8.5] }), sk(60, 40, 24, { firm: 1 })];
  KIT[1].sk = [null, sk(6, 36, [3, 5, 7, 9, 11, 13, 15, 17, 19, 21, 23, 25, 29], { go: .3, gun: 0 }), sk(9, 18, 6, { gun: 1, crit: 1 }), sk(13, 12, 5, { go: .4, gun: 0, far: 240 }), sk(11, 12, 5, { go: .3, gun: 1 }), sk(55, 34, 22, { firm: 1, gun: 1, crit: 1 })];
  KIT[2].sk = [null, sk(7, 16, 8, { far: 280 }), sk(10, 18, 9, { far: 200 }), sk(9, 14, 6), sk(16, 18, 8, { go: .3 }), sk(60, 36, 10, { firm: 1, far: 260 })];
  /* 나머지 일곱 직업. dash 겨눈 곳까지 달려가는 구간과 남기는 거리, blink 겨눈 곳으로 순간 이동하는 때, flat 뛰지 않고 스쳐 지나감
     guard 이 사이에 맞으면 받아친다, burn 모은 콤보를 모두 쓴다, q Q 버튼의 재사용 대기(초), use 자동 동료가 쓰는 거리 */
  KIT[3].sk = [null, sk(8, 18, 9, { use: 400 }), sk(11, 16, 8, { go: .2, far: 240 }), sk(10, 30, [6, 12, 18, 24], { go: .3, use: 240 }), sk(9, 18, 8, { use: 260 }), sk(65, 40, 16, { firm: 1, use: 260 })];
  KIT[4].sk = [null, sk(7, 18, 8, { blink: 5, far: 280 }), sk(9, 20, 7, { go: .3, use: 200 }), sk(12, 14, 6, { go: .3, far: 300 }), sk(10, 26, 14, { leap: [2, 12, 15], flat: 1, use: 130 }), sk(60, 42, 22, { firm: 1, use: 170 })];
  KIT[5].sk = [null, sk(10, 16, 8, { go: .2, far: 220 }), sk(9, 18, 8, { go: .2, far: 260 }), sk(16, 18, 8, { go: .3 }), sk(11, 14, 6, { go: .3, use: 200 }), sk(70, 40, 16, { firm: 1, use: 300 })];
  KIT[6].sk = [null, sk(6, 18, 6, { use: 74 }), sk(9, 36, [4, 7, 10, 13, 16, 19, 22, 29], { go: .3, use: 74 }), sk(8, 28, 2, { guard: [2, 25] }), sk(11, 28, [6, 8, 10, 12, 14, 16, 18], { leap: [4, 18, 11], flat: 1, use: 160 }), sk(55, 46, [10, 16, 22, 31], { firm: 1, burn: 1, use: 100 })];
  KIT[7].sk = [null, sk(6, 18, 8, { go: .2, use: 360 }), sk(11, 18, 8, { go: .2, far: 280 }), sk(9, 16, 6, { go: .3, far: 340 }), sk(12, 14, 6, { go: .3, far: 160 }), sk(60, 62, [14, 18, 22, 26, 30, 34, 38, 48], { firm: 1, air: [5, 54], use: 400 })]; KIT[7].q = 12;
  KIT[8].sk = [null, sk(6, 22, [8, 12, 16], { dash: [2, 8, 36], far: 280 }), sk(8, 26, [7, 12, 18], { go: .2, use: 230 }), sk(9, 24, [6, 13], { use: 84 }), sk(12, 34, [5, 11, 17, 23, 29], { go: .6, use: 90 }), sk(60, 48, 8, { firm: 1, use: 170 })];
  KIT[9].sk = [null, sk(7, 22, 12, { leap: [8, 12, 26], flat: 1, gun: 0, use: 150 }), sk(10, 22, 9, { gun: 1, far: 260 }), sk(8, 26, 2, { guard: [2, 23] }), sk(11, 14, 6, { go: .4, use: 280 }), sk(65, 46, 14, { firm: 1, use: 260 })];
  /* 견습 넷(10~13): 기본 공격, 회피, 스킬 하나. one이면 다른 스킬이 없다. ADV는 1차 전직으로 고를 수 있는 직업 */
  KIT.push({ hp: 140, cd: 5, go: .3, one: 1, atk: [near(14, 6, 76, 26, 14), near(14, 6, 76, 26, 14), near(20, 9, 88, 30, 24, { push: 24, big: 1 })], sk: [null, sk(6, 26, 12, { use: 80 })] },          // 견습 전사
    { hp: 90, cd: 5, go: .45, one: 1, atk: [far(16, 7, 'mana', 18, 340, 350)], sk: [null, sk(7, 20, 10, { far: 240 })] },                                                                              // 견습 마법사
    { hp: 120, cd: 5, go: .3, one: 1, atk: [near(14, 6, 90, 28, 14), near(14, 6, 92, 28, 14), near(20, 9, 98, 32, 24, { push: 14 })], sk: [null, sk(6, 24, 11, { use: 190 })] },                       // 견습 검사
    { hp: 100, cd: 5, go: .4, back: 1, one: 1, atk: [far(20, 9, 'arrow', 21, 600, 430)], sk: [null, sk(6, 24, 12, { use: 380 })] });                                                                   // 견습 헌터
  const YOUNG = 10, ADV = { 10: [0, 6], 11: [2, 3, 5], 12: [9, 8, 4], 13: [7, 1] };
  const RAGE = 50, FURY = 240, SOUL = 180, COMBO = 60;                                                                            // 격노에 필요한 분노, 격노 시간
  const atks = (K, p) => p.mode === 1 && K.alt ? K.alt : p.mode === 2 && K.alt2 ? K.alt2 : K.atk;
  const ATK = 32, DODGE = 64, AIMS = 128, ROLL = [8, 2.85], rollOf = c => KIT[c].roll || ROLL;                                             // 입력 번호: 방향(0~16) + 공격 + 회피 + 조준 각도
  const pack = (dir, atk, dod, ang, skill = 0, dist = 0, flag = 0) => dir | (atk ? ATK : 0) | (dod ? DODGE : 0) | (Math.round(ang / 6.283185 * AIMS) & (AIMS - 1)) << 7 | skill << 14 | Math.max(0, Math.min(15, Math.round(dist / 20))) << 17 | (flag ? 1 << 21 : 0), TOP = 1 << 22, aimOf = n => n / AIMS * 6.283185;
  const newBody = (x, y) => ({ x, y, f: 1, m: 0, act: 0, at: 0, co: 0, aim: 0, hp: 1, dead: 0, res: 0, ct: 0, cd: 0, dd: 0, sk: 0, dst: 0, mode: 0, g: 0, fury: 0, crit: 0, load: 0, am: [12, 4], cs: [0, 0, 0, 0, 0, 0], ch: 0, hot: 0, ax: 0, ay: 0, tp: 0, turn: 0 });
  // 받아치는 자세를 잡고 있는지
  const guard = (p, c) => { const g = p.act === 3 && KIT[c].sk[p.sk]?.guard; return !!g && p.at >= g[0] && p.at <= g[1]; };
  // 한 사람의 한 칸. 서버와 기기가 같은 입력으로 같은 결과를 낸다. 공격이 맞는 순간에는 그 공격을 돌려준다
  function act(p, n, c) {
    if (p.dead > 0) { p.m = 0; p.act = 0; return null; } const K = KIT[c] || KIT[0], dir = n & 31; const S = n >> 14 & 7; if (p.cd > 0) p.cd--; for (let i = 0; i < 6; i++) if (p.cs[i] > 0) p.cs[i]--; if (p.fury > 0) p.fury--; if (p.load > 0 && --p.load === 0) p.am[p.mode] = K.mag[p.mode]; if (p.hot > 0 && --p.hot === 0) p.g = 0; if (p.ct > 0) p.ct--; else if (!p.act) p.co = 0;
    if (p.act !== 2 && n & DODGE && (!p.cd || K.two && p.ch) && !(p.act === 3 && (K.sk[p.sk].firm || K.sk[p.sk].leap || K.sk[p.sk].dash))) { p.ch = K.two && !p.cd ? 1 : 0; if (K.mag) { p.am = [...K.mag]; p.load = 0; } p.act = 2; p.at = 0; p.dd = dir || (p.f * (K.back ? -1 : 1) > 0 ? 1 : 9); p.cd ||= K.cd * RATE; p.co = 0; }
    if (p.act === 2) { p.at++; const [RN, RV] = rollOf(c), from = [p.x, p.y]; { const f = p.f; if (!K.door) move(p, p.dd, RV); else if (p.at === 3) { const v = DIR[p.dd], l = Math.hypot(v[0], v[1]); hop(p, v[0] / l * K.door, v[1] / l * K.door * .75); } p.f = f; } if (!(K.back && !dir) && Math.abs(DIR[p.dd][0]) > .5 && !(K.back && DIR[p.dd][0] * p.f < 0)) p.f = DIR[p.dd][0] > 0 ? 1 : -1; p.m = 1; if (c === 7 && p.g > 0) p.g--; const end = p.at; if (end >= RN) p.act = 0; return end === (K.door ? 3 : K.tail) ? { s: 7, i: 0, from } : null; }
    if (S === 6 && K.sk && !K.one && !p.cs[5] && p.act !== 3) { if (!c || c === 4) { if (p.g >= RAGE) { p.g = c ? p.g - RAGE : 0; p.fury = c ? SOUL : FURY; p.cs[5] = RATE; return { s: 6, i: 0 }; } }
      else if (c === 7) { p.cs[5] = K.q * RATE; return { s: 6, i: 0 }; }
      else if (c === 5) { const back = p.ax && where(p.ax) === where(p.x), from = [p.x, p.y]; p.cs[5] = back ? 90 : 15; p.act = 0; if (back) { p.x = p.ax; p.y = p.ay; p.ax = 0; p.mode = 0; } else { p.ax = p.x; p.ay = p.y; p.mode = 1; } return { s: 6, i: back ? 1 : 0, from }; } else { p.mode = (p.mode + 1) % (K.modes || 2); p.co = 0; p.act = 0; p.cs[5] = 15; if (K.mag) { p.crit = 1; p.load = 0; if (!p.am[p.mode]) p.load = K.load[p.mode]; } return { s: 6, i: 0 }; } }
    if (S > 0 && S < 6 && K.sk?.[S] && !p.cs[S - 1] && p.act !== 3) { p.act = 3; p.at = 0; p.sk = S; p.co = 0; p.cs[S - 1] = K.sk[S].cd * RATE; p.aim = n >> 7 & AIMS - 1; p.dst = n >> 17 & 15; p.turn = n >> 21 & 1; p.f = Math.cos(aimOf(p.aim)) >= 0 ? 1 : -1; if (K.sk[S].gun !== undefined && p.mode !== K.sk[S].gun) { p.mode = K.sk[S].gun; if (K.mag) p.load = p.am[p.mode] ? 0 : K.load[p.mode]; } }
    if (p.act === 3) { const A = K.sk[p.sk]; p.at++; p.m = 0; if (A.dash) { if (p.at > A.dash[0] && p.at <= A.dash[1]) { const a = aimOf(p.aim), v = Math.max(0, p.dst * 20 - A.dash[2]) / (A.dash[1] - A.dash[0]); shift(p, Math.cos(a) * v, Math.sin(a) * v); } } else if (A.blink) { if (p.at === A.blink) { const a = aimOf(p.aim); hop(p, Math.cos(a) * p.dst * 20, Math.sin(a) * p.dst * 20); if (p.turn) p.f = -p.f; } } else if (A.leap) { if (p.at > A.leap[0] && p.at <= A.leap[1]) shift(p, p.f * A.leap[2], (DIR[dir] || DIR[0])[1] * .6); } else if (A.go) p.m = move(p, dir, A.go) ? 1 : 0; const i = A.hits.indexOf(p.at); let out = null; if (i >= 0) { out = { s: p.sk, i, g: p.g }; if (c === 6) { p.g = Math.min(100, p.g + 6); p.hot = COMBO; } if (A.burn && i === A.hits.length - 1) p.g = 0; if (A.crit && p.crit) { out.crit = 1; p.crit = 0; } } if (p.at >= A.len) p.act = 0; return out; }
    if (!p.act && n & ATK && !p.load) { p.act = 1; p.at = 0; p.aim = n >> 7 & AIMS - 1; p.f = Math.cos(aimOf(p.aim)) >= 0 ? 1 : -1; p.co %= atks(K, p).length; if (K.mag) p.am[p.mode]--; }
    if (p.act === 1) { const L = atks(K, p), A = L[p.co % L.length]; p.at++; if (c === 6 && !p.mode && p.g >= 40 && p.at !== A.hit && p.at < A.len && p.at % (p.g >= 90 ? 3 : 4) === 1) p.at++; p.m = move(p, dir, K.go) ? 1 : 0; if (c === 7 && p.m && p.g > 0) p.g--; let out = null; if (p.at === A.hit) { out = A; if (c === 6) { p.g = Math.min(100, p.g + 5); p.hot = COMBO; } if (c === 7) { out = { ...A, dmg: A.dmg * (1 + p.g / 250), range: A.range * (1 + p.g / 400) }; if (!p.m) p.g = Math.min(100, p.g + 12); } if (p.crit) { out = { ...A, crit: 1 }; p.crit = 0; } if (A.reach) shift(p, p.f * (A.big ? 10 : 5), 0); } if (p.at >= A.len) { p.act = 0; p.co = (p.co + 1) % L.length; p.ct = 14; if (K.mag && p.am[p.mode] <= 0) p.load = K.load[p.mode]; } return out; }
    p.m = move(p, dir, c === 4 && p.fury > 0 ? 1.3 : 1) ? 1 : 0; if (c === 7 && p.m && p.g > 0) p.g--; return null;
  }
  const busy = p => p.act || p.cd > 0 || p.ct > 0 || p.fury > 0 || p.load > 0 || p.hot > 0 || p.cs.some(v => v > 0);
  // 스킬을 쓰는 동안 맞지 않는 때: 궁극기 전체, 뛰어오른 동안
  const airy = (p, c) => { const A = p.act === 3 && KIT[c].sk?.[p.sk]; return !!A && (A.firm === 1 || !!A.leap && p.at >= A.leap[0] && p.at <= A.leap[1] + 2); };
  const spotOf = p => { const a = aimOf(p.aim), d = p.dst * 20; return [clampX(p.x + Math.cos(a) * d, roomOf(p.x)), clampY(p.y + Math.sin(a) * d)]; };
  // 번개가 옮겨 붙는 차례
  const chain = (x, y, foes, n, first = 340, hop = 180) => { const out = []; for (let i = 0; i < n; i++) { let b = null, bd = i ? hop : first; for (const e of foes) { if (out.includes(e)) continue; const d = Math.hypot(e.x - x, (e.y - y) * 1.4); if (d < bd) { bd = d; b = e; } } if (!b) break; out.push(b); x = b.x; y = b.y; } return out; };
  // 곧게 뻗는 공격: 선에 닿는 적을 가까운 순서로
  const inLine = (p, len, wide, foes) => { const a = aimOf(p.aim), c = Math.cos(a), s = Math.sin(a); return foes.map(e => { const x = e.x - p.x, y = e.y - p.y; return [x * c + y * s, Math.abs(-x * s + y * c), e]; }).filter(q => q[0] > -10 && q[0] < len && q[1] < wide + (q[2].r || 0) * .7).sort((q, w) => q[0] - w[0]).map(q => q[2]); };
  // 적에게 닿는지: 몸 크기는 가로 16, 앞뒤 12
  const slashHits = (p, A, e) => { const d = (e.x - p.x) * p.f, w = p.c === 4 ? p.g >= 100 ? 1.25 : 1 : p.fury > 0 ? 1.3 : 1, b = e.r || 0; return d > -20 - b && d < A.reach * w + 12 + b && Math.abs(e.y - p.y) < A.dep * w + 8 + b * .4; }, shotHits = (s, e, r = 0) => (r += e.r || 0, Math.abs(e.x - s.x) < 18 + r && Math.abs(e.y - s.y) < 14 + r * .7);
  const wallAt = (x, y) => { const r = roomOf(x), u = x - r.ox; return u < 8 || u > r.w - 8 || y < 0 || y > r.d + 6 || r.solids.some(([k, cx, by, w, h]) => (k === 'pillar' || k === 'altar') && Math.abs(u - cx) < w / 2 - 6 && y > by - h && y < by); };
  const newShot = (p, A) => { const a = aimOf(p.aim); return { x: p.x + Math.cos(a) * 26, y: p.y + Math.sin(a) * 8, vx: Math.cos(a) * A.sp, vy: Math.sin(a) * A.sp, left: A.range, A }; };
  const FOE = { hp: 150, dmg: 18, wind: 24, rest: 27, speed: 80 / RATE, stroll: 30 / RATE, ox: 46, rx: 58, ry: 25 };
  /* 몬스터 셋. wind 예고, rest 빈틈(칸). 0 갑옷 병사: 앞쪽 타원을 벤다. 1 해골 궁수: lock부터 조준이 고정되고 화살이 날아간다. 2 무덤 사냥개: 웅크렸다가 곧게 덮친다
     날아가는 것(화살, 덮치기)은 sp 한 칸에 가는 거리, range 최대 거리, rx와 ry 맞는 크기 */
  const FOES = [FOE, { hp: 85, dmg: 16, wind: 30, lock: 14, rest: 22, speed: 72 / RATE, stroll: 26 / RATE, sp: 15, range: 560, rx: 12, ry: 9, from: 24 }, { hp: 80, dmg: 14, wind: 20, lock: 0, rest: 40, speed: 165 / RATE, stroll: 40 / RATE, sp: 19, range: 171, rx: 21, ry: 14, from: 0 },
    // 3 재의 왕 벨가르(움직임은 boss.js), 4 왕이 쏘는 잿불
    { hp: 2700, dmg: 30, wind: 33, lock: 0, rest: 24, speed: 64 / RATE, stroll: 0, sp: 21, range: 640, rx: 36, ry: 24, from: 0, r: 26 }, { dmg: 15, sp: 9, range: 720, rx: 13, ry: 10, from: 34 },
    // 5 훈련장의 허수아비: 움직이지도 쓰러지지도 않는다
    { hp: 99999, dmg: 0, wind: 0, rest: 0, speed: 0, stroll: 0 }];
  /* ---------- 레벨 ---------- 30까지. 한 레벨마다 처음 체력과 공격의 3%씩 는다. xp는 이번 레벨에서 모은 만큼만 센다 */
  const LVMAX = 30, need = l => Math.round((80 + 30 * l + 1.5 * l * l) / 10) * 10, power = l => 1 + .03 * ((l || 1) - 1), hpOf = (c, l) => Math.round(KIT[c].hp * power(l));
  const grow = (p, x) => { let up = 0; p.lv ||= 1; p.xp = (p.xp || 0) + x; while (p.lv < LVMAX && p.xp >= need(p.lv)) { p.xp -= need(p.lv); p.lv++; up++; } if (p.lv >= LVMAX) p.xp = 0; return up; };
  // 살아서 맞을 수 있는 상태인지: 쓰러짐 4, 나타나는 중 5, 울부짖는 중 7은 아니다
  const alive = e => e.st !== 4 && e.st !== 5 && e.st !== 7;
  // 보스의 예고 자리. s: 0 타원(rx, ry), 1 곧은 길(rx 길이, ry 반 폭, a 각도), 2 고리(안쪽 a배는 안전)
  const inZone = (z, p) => { const dx = p.x - z.x, dy = p.y - z.y; if (z.s === 1) { const c = Math.cos(z.a), s = Math.sin(z.a), u = dx * c + dy * s; return u > -8 && u < z.rx + 8 && Math.abs(-dx * s + dy * c) < z.ry; } const q = (dx / z.rx) ** 2 + (dy / z.ry) ** 2; return q < 1 && (z.s !== 2 || q > z.a * z.a); };
  // 막힐 때까지 갈 수 있는 거리
  const reach = (k, x, y, a) => { const F = FOES[k], c = Math.cos(a), s = Math.sin(a), stop = k === 1 || k === 4 ? wallAt : hitAt, r = roomOf(x); let d = F.from; while (d < F.range) { const X = x + c * (d + 6), Y = y + s * (d + 6); if (stop(X, Y) || (k === 2 || k === 3) && (X < r.ox + 36 || X > r.ox + r.w - 36 || Y < 18 || Y > r.d - 10)) break; d += 6; } return d; };
  // 날아가는 것이 a칸에서 b칸 사이에 p에 닿으면 그때의 거리, 아니면 -1
  const laneHits = (l, a, b, p) => { const F = FOES[l.k]; for (let d = Math.min(l.len, a * F.sp), e = Math.min(l.len, b * F.sp); ; d = Math.min(e, d + 7)) { if (d >= F.from && Math.abs(l.x + Math.cos(l.a) * d - p.x) < F.rx && Math.abs(l.y + Math.sin(l.a) * d - p.y) < F.ry) return d; if (d >= e) return -1; } };
  const clear = (x0, y0, x1, y1) => { const n = Math.ceil(Math.hypot(x1 - x0, y1 - y0) / 10) || 1; for (let i = 1; i < n; i++) if (wallAt(x0 + (x1 - x0) * i / n, y0 + (y1 - y0) * i / n)) return false; return true; };
  const strikeHits = (z, p, in_ = 0) => ((p.x - z.x) / (FOE.rx - in_)) ** 2 + ((p.y - z.y) / (FOE.ry - in_)) ** 2 < 1;
  const dirOf = (dx, dy) => !dx && !dy ? 0 : (Math.round(Math.atan2(dy, dx) / (Math.PI / 8)) + 16) % 16 + 1;
  return { VER: 13, LVMAX, need, power, hpOf, grow, TOWN, TRIAL, zoneOf, YOUNG, ADV, alive, hop, guard, rollOf, SOUL, clampX, clampY, inZone, SAVE: 75, DOWN: 600, RATE, STEP, ROOM, ROOMS, SPAN, where, roomOf, atGate, spikeAt, onSpike, FOES, reach, laneHits, clear, KIT, FOE, ATK, DODGE, TOP, RAGE, FURY, atks, airy, spotOf, chain, inLine, DIR, move, shift, act, busy, pack, aimOf, newBody, newShot, slashHits, shotHits, strikeHits, wallAt, dirOf, hitAt, Q };
})();
