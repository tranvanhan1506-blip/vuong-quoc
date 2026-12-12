// Cầu thang đá bám sườn dốc: bậc đá xếp theo 1 đường (uốn được), mỗi bậc là khối đá chôn chân xuống đất (không hở gầm),
// mép bậc sứt mẻ nhẹ, 2 bên có đá viền + thỉnh thoảng trụ đá; chiếu nghỉ (bậc dài) mỗi vài chục bậc. Gộp 1 khối (1 lệnh vẽ),
// vật liệu đá dán 3 phía (canyon.js triplanarRock) -> không cần UV.
//   import { slopeStairs } from "./lib3d/stairs.js";
//   const S = slopeStairs({ points: [[x, z], ...], heightAt: land.heightAt, width: 4.5 });   // points: từ chân dốc lên đỉnh
//   scene.add(S.mesh) · S.path: [[x, z], ...] mỗi ~1 m (mở lối trên lưới đường đi) · S.width · S.topAt(x, z): mặt bậc (-Infinity: ngoài cầu thang)
import { THREE } from "../../lib3d/core.js";
import { mergeGeometries } from "three/addons/utils/BufferGeometryUtils.js";
import { triplanarRock } from "./canyon.js";

export function slopeStairs({ points, heightAt, width = 4.5, tread = 0.8, landing = 14, kerb = true, seed = 3 } = {}) {
  let a = seed * 9301 + 49297;
  const R = () => ((a = (a * 16807) % 2147483647) / 2147483647);
  // đường đi: nội suy đều mỗi 0,25 m
  const path = [];
  for (let i = 0; i < points.length - 1; i++) {
    const [ax, az] = points[i], [bx, bz] = points[i + 1], n = Math.max(1, Math.ceil(Math.hypot(bx - ax, bz - az) / 0.25));
    for (let k = 0; k < n; k++) path.push([ax + ((bx - ax) * k) / n, az + ((bz - az) * k) / n]);
  }
  path.push(points[points.length - 1].slice());
  const L = path.length, dirAt = (i) => { const p = path[Math.max(0, i - 2)], q = path[Math.min(L - 1, i + 2)], l = Math.hypot(q[0] - p[0], q[1] - p[1]) || 1; return [(q[0] - p[0]) / l, (q[1] - p[1]) / l]; };
  const parts = [], col = new THREE.Color();
  const put = (geo, x, y, z, rotY, shade) => {
    geo.rotateY(rotY); geo.translate(x, y, z);
    const n = geo.attributes.position.count, c = new Float32Array(n * 3);
    for (let i = 0; i < n; i++) { col.setScalar(shade * (0.92 + 0.08 * Math.sin(i * 1.7))); c.set([col.r, col.g, col.b], i * 3); }
    geo.setAttribute("color", new THREE.BufferAttribute(c, 3));
    parts.push(geo.index ? geo.toNonIndexed() : geo);
  };
  // bậc: đi dọc đường, mỗi tread m 1 bậc; mặt bậc = cao nhất của đất trên đoạn bậc + 0,22 m (đất không trồi lên mặt bậc)
  const STEP = Math.round(tread / 0.25);
  let count = 0;
  const steps = [];                                                   // [cx, cz, dx, dz, nửa rộng, nửa dài, mặt bậc] -> topAt
  for (let i = 0; i < L - 1; i += STEP) {
    const j = Math.min(L - 1, i + STEP), long = count > 0 && count % landing === 0;     // chiếu nghỉ: bậc dài gấp 3
    const j2 = long ? Math.min(L - 1, i + STEP * 3) : j;
    let top = -Infinity, low = Infinity;
    for (let k = i; k <= j2; k++) for (const s of [-1, 0, 1]) {
      const [dx, dz] = dirAt(k), x = path[k][0] - dz * s * width * 0.5, z = path[k][1] + dx * s * width * 0.5, h = heightAt(x, z);
      top = Math.max(top, h); low = Math.min(low, h);
    }
    top += 0.22;
    const m = Math.floor((i + j2) / 2), [dx, dz] = dirAt(m), len = ((j2 - i) * 0.25) + 0.12, hgt = top - low + 0.8;
    const geo = new THREE.BoxGeometry(width * (0.97 + R() * 0.06), hgt, len, 2, 1, 1);
    const p = geo.attributes.position;
    for (let v = 0; v < p.count; v++) if (p.getY(v) > 0) p.setY(v, p.getY(v) + (R() - 0.5) * 0.06);   // mặt bậc mòn không phẳng tắp
    put(geo, path[m][0], top - hgt / 2, path[m][1], Math.atan2(dx, dz), 0.85 + R() * 0.2);
    steps.push([path[m][0], path[m][1], dx, dz, width / 2 + 0.3, len / 2 + 0.05, top]);
    // đá viền 2 bên + trụ đá mỗi ~8 bậc
    if (kerb) for (const s of [-1, 1]) {
      const kx = path[m][0] - dz * s * (width / 2 + 0.35), kz = path[m][1] + dx * s * (width / 2 + 0.35);
      const post = count % 8 === 0, kh = (post ? 1.1 : 0.45) + top - Math.min(low, heightAt(kx, kz)) + 0.4;
      const kg = new THREE.BoxGeometry(post ? 0.8 : 0.6, kh, post ? 0.8 : len + 0.05);
      put(kg, kx, top + (post ? 1.1 : 0.45) - kh / 2, kz, Math.atan2(dx, dz) + (R() - 0.5) * 0.06, 0.72 + R() * 0.15);
    }
    count++;
    if (long) i = j2 - STEP;
  }
  const geo = mergeGeometries(parts);
  geo.computeVertexNormals();
  const mesh = new THREE.Mesh(geo, triplanarRock({ tex: "rock", moss: 0.35, sc: 1 / 4, bright: 1.35 }));
  mesh.name = "slope-stairs"; mesh.castShadow = true; mesh.receiveShadow = true;
  // mặt bậc cao nhất tại (x, z) (-Infinity: không trên bậc nào) -> lính đi trên bậc, không lún vào bậc
  const G = new Map(), key = (i, k) => i * 100003 + k;
  for (const st of steps) { const r = Math.hypot(st[4], st[5]); for (let i = Math.floor((st[0] - r) / 4); i <= Math.floor((st[0] + r) / 4); i++) for (let k = Math.floor((st[1] - r) / 4); k <= Math.floor((st[1] + r) / 4); k++) { const kk = key(i, k); if (!G.has(kk)) G.set(kk, []); G.get(kk).push(st); } }
  const topAt = (x, z) => {
    let best = -Infinity;
    for (const [cx, cz, dx, dz, hw, hl, top] of G.get(key(Math.floor(x / 4), Math.floor(z / 4))) ?? []) {
      const ox = x - cx, oz = z - cz;
      if (Math.abs(ox * dx + oz * dz) <= hl && Math.abs(-ox * dz + oz * dx) <= hw && top > best) best = top;
    }
    return best;
  };
  return { mesh, path: path.filter((_, i) => i % 4 === 0), width, steps: count, topAt };
}

// Cổng đá đẽo thô (chân cầu thang, lối vào hẻm...): 2 trụ đá to chôn chân + xà đá vồng nhẹ đặt trên + đá chặn đầu xà, mặt đá sứt mẻ (lưới chia nhỏ, đẩy đỉnh theo nhiễu).
// Gốc ở giữa lối đi, mặt cổng vuông góc trục +Z (đi qua cổng theo hướng +Z). 1 khối, vật liệu triplanarRock.
//   const g = stoneGate({ width: 6, height: 6.5 }); g.position.set(x, y, z); g.rotation.y = Math.atan2(dx, dz); scene.add(g)
//   g.userData.posts: [[lx, lz, r]] chân 2 trụ (toạ độ trong cổng) -> chặn lưới đường đi
export function stoneGate({ width = 6, height = 6.5, depth = 2.6, post = 1.7, seed = 1 } = {}) {
  let a = seed * 7919 + 13;
  const R = () => ((a = (a * 16807) % 2147483647) / 2147483647);
  const parts = [], col = new THREE.Color();
  const block = (w, h, d, x, y, z, { rough = 0.12, arch = 0, shade = 1, tilt = 0 } = {}) => {
    const g = new THREE.BoxGeometry(w, h, d, Math.max(2, Math.round(w * 1.5)), Math.max(2, Math.round(h * 1.5)), Math.max(2, Math.round(d * 1.5))).toNonIndexed();
    const p = g.attributes.position, n = p.count, c = new Float32Array(n * 3), cache = new Map();
    for (let i = 0; i < n; i++) {
      const vx = p.getX(i), vy = p.getY(i), vz = p.getZ(i), k = `${vx.toFixed(3)},${vy.toFixed(3)},${vz.toFixed(3)}`;
      if (!cache.has(k)) cache.set(k, [(R() - 0.5) * rough * 2, (R() - 0.5) * rough, (R() - 0.5) * rough * 2]);   // cùng đỉnh -> cùng độ lệch (không hở khe)
      const [jx, jy, jz] = cache.get(k), bend = arch * (1 - (2 * vx / w) ** 2);
      p.setXYZ(i, vx + jx, vy + jy + bend, vz + jz);
      col.setScalar(shade * (0.82 + 0.18 * ((vy + h / 2) / h)));     // chân tối hơn
      c.set([col.r, col.g, col.b], i * 3);
    }
    g.setAttribute("color", new THREE.BufferAttribute(c, 3));
    g.rotateZ(tilt); g.translate(x, y, z);
    parts.push(g);
  };
  const hx = width / 2 + post / 2;
  for (const s of [-1, 1]) {
    block(post * 1.25, 0.9, depth * 1.2, s * hx, 0.2, 0, { rough: 0.18, shade: 0.8 });                    // đế
    block(post, height, depth, s * hx, 0.6 + height / 2, 0, { rough: 0.14, shade: 0.95, tilt: s * 0.015 });   // trụ
    block(post * 1.15, 0.5, depth * 1.08, s * hx, 0.6 + height + 0.15, 0, { rough: 0.1, shade: 1.05 });     // đầu trụ
  }
  const top = 0.6 + height + 0.4;
  block(width + post * 2.6, 1.3, depth * 1.05, 0, top + 0.6, 0, { rough: 0.16, arch: 0.35, shade: 1.05 }); // xà đá vồng
  block(width * 0.55, 0.9, depth * 0.8, 0, top + 1.65, 0, { rough: 0.2, shade: 1.1 });                    // đá chặn giữa xà
  for (const s of [-1, 1]) block(0.9, 0.8, 0.9, s * (width / 2 + post * 1.1), top + 1.6, 0, { rough: 0.25, shade: 1 });   // 2 cục đá đầu xà
  const geo = mergeGeometries(parts);
  geo.computeVertexNormals();
  const m = new THREE.Mesh(geo, triplanarRock({ tex: "rock", moss: 0.5, sc: 1 / 4, bright: 1.3 }));
  m.castShadow = m.receiveShadow = true;
  m.name = "stone-gate";
  m.userData.posts = [[-hx, 0, post * 0.75], [hx, 0, post * 0.75]];
  return m;
}
