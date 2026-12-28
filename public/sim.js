// 이동 규칙. 화면이나 브라우저 기능을 쓰지 않으므로 서버와 기기가 똑같은 파일을 쓴다.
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
  function move(p, dir) {
    const v = DIR[dir] || DIR[0]; if (!v[0] && !v[1]) return false; const x = Q(clampX(p.x + v[0])), y = Q(clampY(p.y + v[1]));
    if (!hitAt(x, p.y)) p.x = x; if (!hitAt(p.x, y)) p.y = y; if (Math.abs(v[0]) > .5) p.f = v[0] > 0 ? 1 : -1; return true;
  }
  const dirOf = (dx, dy) => !dx && !dy ? 0 : (Math.round(Math.atan2(dy, dx) / (Math.PI / 8)) + 16) % 16 + 1;
  return { VER: 3, RATE, STEP, ROOM, move, dirOf, hitAt, Q };
})();
