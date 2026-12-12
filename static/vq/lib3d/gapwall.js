// Tường chắn khe: vòng trụ đá / vách núi quanh làng hở vài khe (chỗ đường ra) -> tính chỗ đặt tường thẳng nối 2 trụ đá 2 bên khe,
// cổng ở chỗ đường cắt qua, 2 tháp canh 2 bên cổng. Chỉ tính toạ độ; đặt nhà bằng build.js (tường lên cấp được, bị phá được).
//   import { planGapWall, sealRing } from "./lib3d/gapwall.js";
//   const W = planGapWall({ solids, angle: Math.PI / 2, path: [[x, z], ...] })
//     -> { a: [x, z], b: [x, z], gate: [x, z, rot], towers: [[x, z, rot], ...], walls: [[x, z, len, rot, nửa], ...], halves: [[đầu, cuối], [đầu, cuối]] }
//        nửa: 0 = từ a tới tháp trái, 1 = từ tháp phải tới b (mỗi nửa là 1 bức tường thẳng - rampart.js addSection)
//   sealRing(nav, solids, slack): chặn lưới đường đi giữa các trụ đứng gần nhau (khe hẹp giữa 2 trụ: người không lách qua)
// solids: [[x, z, r]] chân các trụ (kingdomCliffs userData.solids) · angle: hướng khe nhìn từ tâm (cx, cz) · rot: như rotation.y (trục x của vật chạy dọc tường)
const wrap = (a) => Math.atan2(Math.sin(a), Math.cos(a));

export function planGapWall({ solids, angle, path = null, cx = 0, cz = 0, rIn = 175, gateW = 12, towerOff = 9.5, seg = 6 }) {
  // trụ hàng trong sát mép khe mỗi bên: mép trụ (góc tâm trụ trừ nửa bề ngang nhìn từ tâm) gần hướng khe nhất
  const edge = (side) => {
    let best = null, bd = Infinity;
    for (const [x, z, r] of solids) {
      const d = Math.hypot(x - cx, z - cz);
      if (d > rIn) continue;
      const da = wrap(Math.atan2(z - cz, x - cx) - angle) * side;
      if (da <= 0 || da > 1.2) continue;
      const e = da - Math.asin(Math.min(1, r / d));
      if (e < bd) { bd = e; best = [x, z, r]; }
    }
    return best;
  };
  const L = edge(1), R = edge(-1);
  if (!L || !R) return null;
  // đầu tường: lùi từ tâm trụ về phía khe 0,4 bán kính (đầu tường cắm vào chân trụ, không hở)
  const dx = R[0] - L[0], dz = R[1] - L[1], len = Math.hypot(dx, dz), ux = dx / len, uz = dz / len;
  const a = [L[0] + ux * L[2] * 0.4, L[1] + uz * L[2] * 0.4], b = [R[0] - ux * R[2] * 0.4, R[1] - uz * R[2] * 0.4];
  const span = Math.hypot(b[0] - a[0], b[1] - a[1]), rot = -Math.atan2(uz, ux);
  // cổng: chỗ đường cắt qua (không có đường: giữa khe)
  let t = 0.5;
  if (path) for (let i = 1; i < path.length; i++) {
    const [px, pz] = path[i - 1], qx = path[i][0] - px, qz = path[i][1] - pz;
    const den = ux * span * qz - uz * span * qx;
    if (Math.abs(den) < 1e-6) continue;
    const s = ((px - a[0]) * qz - (pz - a[1]) * qx) / den, k = ((px - a[0]) * uz * span - (pz - a[1]) * ux * span) / den;
    if (s > 0 && s < 1 && k >= 0 && k <= 1) { t = s; break; }
  }
  const gm = Math.min(span - towerOff - 2, Math.max(towerOff + 2, t * span));   // cổng cách 2 đầu đủ chỗ cho tháp
  const at = (m) => [a[0] + ux * m, a[1] + uz * m];
  const towers = [-1, 1].map((sg) => [...at(gm + sg * towerOff), rot]);
  // tường: từ đầu a tới sát tháp trái, từ sát tháp phải tới đầu b; chia đoạn ~seg m (mỗi đoạn là 1 nhà "wall")
  const walls = [], gap = towerOff + 2;
  const halves = [[0, gm - gap], [gm + gap, span]];
  halves.forEach(([m0, m1], h) => {
    const n = Math.max(1, Math.round((m1 - m0) / seg));
    for (let j = 0; j < n; j++) {
      const p0 = m0 + ((m1 - m0) * j) / n, p1 = m0 + ((m1 - m0) * (j + 1)) / n;
      walls.push([...at((p0 + p1) / 2), p1 - p0 + 0.25, rot, h]);
    }
  });
  return { a, b, gate: [...at(gm), rot], towers, walls, halves: halves.map(([m0, m1]) => [at(m0), at(m1)]) };
}

export function sealRing(nav, solids, slack = 12, w = 3) {
  for (let i = 0; i < solids.length; i++) for (let j = i + 1; j < solids.length; j++) {
    const [x0, z0, r0] = solids[i], [x1, z1, r1] = solids[j], d = Math.hypot(x1 - x0, z1 - z0);
    if (d > r0 + r1 + slack) continue;
    nav.block((x0 + x1) / 2, (z0 + z1) / 2, d, w, -Math.atan2(z1 - z0, x1 - x0));
  }
}

// VÒNG TƯỜNG KÍN quanh làng (2026-11-21 người dùng: "chỉ có 2 bức tường thành??"): vòng tròn bán kính r quanh (cx, cz), cổng ở chỗ các đường cắt qua,
// tháp 2 bên mỗi cổng + rải đều mỗi ~towerEvery m (lùi vào trong 4 m), tường chia đoạn dây cung ~seg m.
//   planRingWall({ r: 122, paths: [[[x, z], ...], ...] }) -> { gates: [[x, z, rot]], walls: [[x, z, len, rot]], towers: [[x, z, rot]] }
export function planRingWall({ r = 122, paths = [], cx = 0, cz = 0, seg = 12, gateW = 12, towerEvery = 62 }) {
  const P = (a, rr = r) => [cx + Math.cos(a) * rr, cz + Math.sin(a) * rr];
  const tan = (a) => -Math.atan2(Math.cos(a), -Math.sin(a));          // rot: trục x của vật chạy theo tiếp tuyến
  // góc các đường cắt vòng tròn
  const cut = [];
  for (const pts of paths) for (let i = 1; i < pts.length; i++) {
    const [ax, az] = pts[i - 1], [bx, bz] = pts[i], ra = Math.hypot(ax - cx, az - cz), rb = Math.hypot(bx - cx, bz - cz);
    if ((ra - r) * (rb - r) > 0) continue;
    const t = (r - ra) / (rb - ra || 1), x = ax + (bx - ax) * t, z = az + (bz - az) * t, a = Math.atan2(z - cz, x - cx);
    if (!cut.some((c) => Math.abs(wrap(c - a)) < 0.3)) cut.push(a);
    break;
  }
  cut.sort((p, q) => p - q);
  const half = (gateW / 2 + 0.4) / r;
  const gates = cut.map((a) => [...P(a), tan(a)]), walls = [], towers = [], runs = [];   // runs: mỗi cung { pts: đỉnh, walls: chỉ số } - lối đi trên tường (rampart.js)
  cut.forEach((a) => [-1, 1].forEach((s) => towers.push([...P(a + s * (half + 3.5 / r), r - 4.5), tan(a)])));
  // các cung giữa 2 cổng liền nhau (không có cổng: cả vòng)
  const arcs = cut.length ? cut.map((a, i) => [a + half, (i + 1 < cut.length ? cut[i + 1] : cut[0] + Math.PI * 2) - half]) : [[0, Math.PI * 2]];
  for (const [a0, a1] of arcs) {
    const L = (a1 - a0) * r, n = Math.max(1, Math.round(L / seg)), run = { pts: [P(a0)], walls: [] };
    runs.push(run);
    for (let j = 0; j < n; j++) {
      const p0 = a0 + ((a1 - a0) * j) / n, p1 = a0 + ((a1 - a0) * (j + 1)) / n, [x0, z0] = P(p0), [x1, z1] = P(p1);
      run.walls.push(walls.length); run.pts.push([x1, z1]);
      walls.push([(x0 + x1) / 2, (z0 + z1) / 2, Math.hypot(x1 - x0, z1 - z0) + 0.3, -Math.atan2(z1 - z0, x1 - x0)]);
    }
    const nt = Math.floor(L / towerEvery);                              // tháp rải giữa cung (không tính 2 tháp cạnh cổng)
    for (let j = 1; j <= nt; j++) { const a = a0 + ((a1 - a0) * j) / (nt + 1); towers.push([...P(a, r - 4.5), tan(a)]); }
  }
  return { gates, walls, towers, runs };
}
