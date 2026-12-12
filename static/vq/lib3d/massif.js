// Thư viện khối núi lớn (massif): dãy đỉnh nối nhau thành sống núi, sườn lõm kiểu núi thật (dốc gắt gần đỉnh, thoải dần ra chân),
// sườn có mỏm / khe theo nhiễu, đá lởm chởm trên cao; đường đi qua thì xẻ đèo (yên ngựa) cho đường leo lên với độ dốc vừa phải.
//   const M = makeMassif({ ridge: [[x, z, h], ...], radius: 430, seed: 5, pass: { dist: (x, z) => m tới đường, floor: 72 } });
//   M.height(x, z) -> độ cao núi cộng thêm (0 ngoài chân núi)
//   M.k(x, z)      -> 0..1: mức cao so với đỉnh gần nhất (sương / mây / cây thưa dần theo cái này)
//   M.peaks        -> [[x, z, h], ...] các đỉnh (đặt mây quấn đỉnh)
//   M.bounds       -> [x0, x1, z0, z1] khung chân núi
//   bowls: [{ x, z, r, level, lip }] -> lòng chảo cho hồ trên núi: đáy phẳng ở mực nước level (m, tuyệt đối) trong bán kính r, gờ cao hơn mặt nước lip m
//     outlet: { angle, w } -> khe xả nước xẻ qua gờ theo hướng angle (rad, 0 = +x, π/2 = +z), rộng w m: nước tràn ra đổ xuống sườn (thác)
//     bao quanh (chắn nước, phía dốc xuống thành đập tự nhiên), xa dần trả về dáng núi; M.lakes -> [{ x, z, r, level }] để createTerrain khoét lòng hồ + vẽ mặt nước
//   falls: [{ x, z, r, bottom, wall }] -> lòng chảo chân thác: đáy phẳng cao bottom (m) trong bán kính r, quanh là vách gần dựng đứng (wall: m cao / m ngang, 6)
//     -> nước từ khe xả rơi tự do xuống (waterfall.js), sau màn nước có khoảng trống
//   Dùng trong createTerrain({ massifs: [M] }) (đắp núi trước khi khoét sông / hồ) -> mặt đất = max mềm(đất cũ, núi)
import { makeNoise } from "../../lib3d/terrain.js";

const smooth = (a, b, v) => { const t = Math.max(0, Math.min(1, (v - a) / (b - a))); return t * t * (3 - 2 * t); };

export function makeMassif({ ridge, radius = 430, seed = 5, rough = 1, pass = null, base = 3, bowls = [], falls = [] } = {}) {
  const N = makeNoise(seed);
  const segs = [];
  for (let i = 1; i < ridge.length; i++) segs.push([ridge[i - 1], ridge[i]]);
  const xs = ridge.map((p) => p[0]), zs = ridge.map((p) => p[1]);
  const bounds = [Math.min(...xs) - radius * 1.3, Math.max(...xs) + radius * 1.3, Math.min(...zs) - radius * 1.3, Math.max(...zs) + radius * 1.3];
  // khoảng cách tới sống núi + độ cao sống núi tại điểm gần nhất (nội suy giữa 2 đỉnh, chỗ giữa võng xuống thành yên ngựa)
  function nearRidge(x, z) {
    let best = Infinity, hr = 0;
    for (const [[ax, az, ah], [bx, bz, bh]] of segs) {
      const vx = bx - ax, vz = bz - az, t = Math.max(0, Math.min(1, ((x - ax) * vx + (z - az) * vz) / (vx * vx + vz * vz)));
      const d = Math.hypot(x - ax - vx * t, z - az - vz * t);
      if (d < best) { best = d; hr = ah + (bh - ah) * t - Math.sin(t * Math.PI) * 0.12 * Math.min(ah, bh); }
    }
    return [best, hr];
  }
  // dáng núi trơn (không chi tiết nhỏ): dùng cho đáy đèo
  function smoothH(x, z) {
    const [d, hr] = nearRidge(x, z);
    const t = (d / radius) * (1 + 0.22 * N.fbm(x / 260, z / 260, 3));        // mỏm / khe lớn: lệch bán kính theo nhiễu
    if (t >= 1) return [0, hr];
    return [hr * (1 - t) ** 1.7, hr];
  }
  function height(x, z) {
    if (x < bounds[0] || x > bounds[1] || z < bounds[2] || z > bounds[3]) return 0;
    let [h, hr] = smoothH(x, z);
    if (h <= 0) return 0;
    const k = h / hr;
    // đá lởm chởm: sống đá nhỏ, mạnh dần lên cao; chân núi gần như trơn
    h += hr * 0.09 * rough * (N.ridged(x / 85 + 3, z / 85 - 1, 3) - 0.45) * smooth(0.15, 0.6, k);
    h += 4 * rough * N.fbm(x / 30, z / 30, 2) * smooth(0.05, 0.3, k);
    if (pass) {                                                                // đèo: hạ núi quanh đường, đáy phẳng ~20 m, 2 vách xẻ ~25°
      const d = pass.dist(x, z);
      if (d < 260) {
        const floor = Math.min(smoothH(x, z)[0], pass.floor ?? 70);
        const cap = floor + Math.max(0, d - 10) ** 1.25 * 0.28;
        h = Math.min(h, cap + (h - cap) * smooth(200, 260, d));
      }
    }
    for (const B of bowls) {                                                   // lòng chảo hồ: đáy phẳng + gờ chắn, gờ nhạt dần vào dáng núi
      const d = Math.hypot(x - B.x, z - B.z) * (1 + 0.12 * N.n2(Math.atan2(z - B.z, x - B.x) * 1.6 + 5, 3.3));   // mép lượn không đều
      if (d > B.r * 2.4) continue;
      const floor = B.level - base, top = floor + (B.lip ?? 6);
      const prof = floor + (B.lip ?? 6) * smooth(B.r * 0.95, B.r * 1.35, d);
      if (d < B.r * 1.6) h = Math.max(prof, prof + (h - prof) * smooth(B.r * 1.0, B.r * 1.6, d));
      else h = Math.max(h, top * (1 - smooth(B.r * 1.6, B.r * 2.4, d)) + h * smooth(B.r * 1.6, B.r * 2.4, d));
      if (B.outlet && d > B.r * 0.8) {                                         // khe xả: đáy thấp hơn mặt nước 1 m, 2 bên vách xiên
        const ca = Math.cos(B.outlet.angle), sa = Math.sin(B.outlet.angle), dx = x - B.x, dz = z - B.z;
        const along = dx * ca + dz * sa, perp = Math.abs(-dx * sa + dz * ca), hw = (B.outlet.w ?? 8) / 2;
        if (along > 0) h = Math.min(h, floor - 1 + Math.max(0, perp - hw) * 1.2);
      }
    }
    for (const F of falls) {                                                   // lòng chảo chân thác: vách dốc đứng quanh đáy phẳng (mép lượn theo nhiễu)
      const d = Math.hypot(x - F.x, z - F.z) * (1 + 0.1 * N.n2(Math.atan2(z - F.z, x - F.x) * 2.2 + 9, 1.7));
      if (d < F.r + 60) h = Math.min(h, F.bottom - base + Math.max(0, d - F.r) * (F.wall ?? 6));
    }
    return Math.max(0, h);
  }
  const k = (x, z) => { const [, hr] = nearRidge(x, z); return Math.max(0, Math.min(1, height(x, z) / hr)); };
  // gộp vào mặt đất: max mềm, chân núi liền với đất cũ
  const apply = (x, z, g) => {
    const m = height(x, z);
    if (m <= 0) return g;
    const b = m + base, kk = 10, hh = Math.max(0, Math.min(1, 0.5 + 0.5 * (b - g) / kk));
    return g * (1 - hh) + b * hh + kk * hh * (1 - hh) * 0.5;
  };
  const peaks = ridge.filter((p, i) => (i === 0 || p[2] > ridge[i - 1][2]) && (i === ridge.length - 1 || p[2] > ridge[i + 1][2]));
  const lakes = bowls.map((B) => ({ x: B.x, z: B.z, r: B.r, level: B.level }));
  return { height, k, apply, peaks, ridge, bounds, radius, lakes };
}
