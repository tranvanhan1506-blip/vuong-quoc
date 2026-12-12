// Trại người heo: lều da thú dựng trên cọc, hàng rào cọc nhọn chĩa ra ngoài, lửa trại (đá kê + than + lửa + tàn lửa bay), cột vật tổ đầu lâu,
// đống xương, giá phơi da. Mỗi trại gộp 1 khối (1 lệnh vẽ, màu theo đỉnh) + lửa (embers.js). Thư viện: gọi từng món hoặc pigCamp() dựng cả trại.
//   import { pigCamp, pigHut, pigHall, palisade, totem, campfire } from "./lib3d/pigvillage.js";
//   pigHall({ w, d, h }) -> NHÀ DÀI của tù trưởng (làng lớn): nền gỗ, vách gỗ súc, mái da dốc 2 mái, đầu hồi cắm cặp nanh cong, cửa có đầu lâu heo
//   const c = pigCamp({ x, z, r: 12, heightAt, seed, size: "small" | "big" }); scene.add(c.group); mỗi khung c.update(dt)
//   c.solids: [[x, z, r]] chặn lưới đường đi (lều, cọc rào, vật tổ) · c.fire: [x, y, z] · c.douse(): tắt lửa (trại đã bị dẹp)
import { THREE } from "../../lib3d/core.js";
import { mergeGeometries } from "three/addons/utils/BufferGeometryUtils.js";
import { createEmbers } from "../../lib3d/embers.js";

const C = { hide: 0x8a6a4a, hide2: 0x6e5236, hide3: 0x9a7b55, pole: 0x4a3524, bone: 0xd9cfb4, stone: 0x5d5a55, coal: 0x1c1512, paint: 0x7a1d14 };
function col(geo, hex, jit = 0.08, R = Math.random) {
  const g = geo.index ? geo.toNonIndexed() : geo, n = g.attributes.position.count, c = new Float32Array(n * 3), cc = new THREE.Color(hex);
  for (let i = 0; i < n; i += 3) { const k = 1 + (R() - 0.5) * jit * 2; for (let j = 0; j < 3; j++) c.set([cc.r * k, cc.g * k, cc.b * k], (i + j) * 3); }
  g.setAttribute("color", new THREE.BufferAttribute(c, 3));
  if (g.attributes.uv) g.deleteAttribute("uv");
  return g;
}
const at = (g, x, y, z, ry = 0, rx = 0, rz = 0) => { g.rotateZ(rz); g.rotateX(rx); g.rotateY(ry); g.translate(x, y, z); return g; };

// lều da: chóp nón lệch trên 7-9 cọc, cọc thò lên đỉnh, mảnh da vá màu khác, cửa lều hở + vạt da hất lên
export function pigHut({ r = 3, h = 4.2, R = Math.random } = {}) {
  const parts = [], n = 7 + Math.floor(R() * 3);
  const cone = new THREE.ConeGeometry(r, h, n, 3, true, 0.5, Math.PI * 2 - 1.0);       // chừa cửa lều (khoảng hở ~57°)
  const p = cone.attributes.position;
  for (let i = 0; i < p.count; i++) { const y = p.getY(i); if (y < h / 2 - 0.1) { const s = 1 + (R() - 0.5) * 0.12; p.setX(i, p.getX(i) * s); p.setZ(i, p.getZ(i) * s); } }   // da chùng không đều
  parts.push(col(at(cone, 0, h / 2, 0), C.hide, 0.12, R));
  const inner = new THREE.ConeGeometry(r * 0.97, h * 0.97, n, 1, true, 0.5, Math.PI * 2 - 1.0);
  inner.scale(-1, 1, 1);                                                                 // mặt trong (tối)
  parts.push(col(at(inner, 0, h / 2 * 0.97, 0), 0x3a2a1c, 0.05, R));
  for (let i = 0; i < n; i++) {                                                          // cọc
    const a = (i / n) * Math.PI * 2 + 0.3, len = h * 1.32;
    const g = new THREE.CylinderGeometry(0.06, 0.09, len, 5);
    const tilt = Math.atan2(r, h);
    parts.push(col(at(g, Math.sin(a) * r * 0.42, len / 2 - 0.1, Math.cos(a) * r * 0.42, a, tilt * 0.98), C.pole, 0.1, R));
  }
  for (let i = 0; i < 3; i++) {                                                          // mảnh da vá
    const a = 1.5 + R() * 3.5, y = 0.6 + R() * h * 0.4, rr = r * (1 - y / h) + 0.04;
    const g = new THREE.PlaneGeometry(0.9 + R() * 0.6, 0.7 + R() * 0.5);
    parts.push(col(at(g, Math.sin(a) * rr, y, Math.cos(a) * rr, a, -Math.atan2(r, h) * 0.9), [C.hide2, C.hide3, C.paint][i % 3], 0.1, R));
  }
  const flap = new THREE.PlaneGeometry(1.2, 1.6);                                        // vạt cửa hất lên
  parts.push(col(at(flap, Math.sin(0) * r * 0.8, h * 0.32, r * 0.8, 0, -0.9), C.hide2, 0.1, R));
  return mergeGeometries(parts);
}
// nhà dài tù trưởng: cửa hướng +z. Dài d theo z, rộng w theo x
export function pigHall({ w = 7, d = 11, h = 6, R = Math.random } = {}) {
  const parts = [], wallH = 1.7, ivory = 0xe8dcc0, log2 = 0x5a4130;
  parts.push(col(at(new THREE.BoxGeometry(w + 0.6, 0.45, d + 0.6), 0, 0.22, 0), C.pole, 0.1, R));                      // nền gỗ
  for (const sx of [-1, 1]) for (let k = 0; k < 4; k++) {                                                          // vách gỗ súc 2 bên
    const g = new THREE.CylinderGeometry(0.22, 0.24, d, 7); g.rotateX(Math.PI / 2);
    parts.push(col(at(g, sx * w / 2, 0.65 + k * 0.4, 0), k % 2 ? C.pole : log2, 0.12, R));
  }
  parts.push(col(at(new THREE.BoxGeometry(w, wallH, 0.35), 0, 0.45 + wallH / 2, -d / 2), log2, 0.1, R));          // vách hậu
  for (const sx of [-1, 1]) parts.push(col(at(new THREE.BoxGeometry(w / 2 - 1, wallH, 0.35), sx * (w / 4 + 0.5), 0.45 + wallH / 2, d / 2), log2, 0.1, R));   // vách trước chừa cửa
  // mái 2 dốc (da căng trên khung), chìa ra 0,8 m
  const top = 0.45 + wallH, rise = h - top, half = w / 2 + 0.8, slope = Math.hypot(half, rise), ang = Math.atan2(rise, half);
  for (const sx of [-1, 1]) {
    const g = new THREE.BoxGeometry(slope, 0.18, d + 1.6, 6, 1, 6), p = g.attributes.position;
    for (let i = 0; i < p.count; i++) p.setY(i, p.getY(i) + (R() - 0.5) * 0.12);                                   // da chùng
    parts.push(col(at(g, sx * half / 2, top + rise / 2 - 0.25, 0, 0, 0, -sx * ang), sx > 0 ? C.hide3 : C.hide, 0.14, R));
  }
  // đầu hồi tam giác (2 đầu)
  const tri = new THREE.Shape([new THREE.Vector2(-w / 2, 0), new THREE.Vector2(w / 2, 0), new THREE.Vector2(0, rise - 0.2)]);
  for (const sz of [-1, 1]) { const g = new THREE.ExtrudeGeometry(tri, { depth: 0.2, bevelEnabled: false }); parts.push(col(at(g, 0, top, sz * d / 2 - 0.1), C.hide2, 0.1, R)); }
  const ridge = new THREE.CylinderGeometry(0.2, 0.2, d + 2.2, 6); ridge.rotateX(Math.PI / 2); parts.push(col(at(ridge, 0, h - 0.05, 0), C.pole, 0.1, R));
  // cặp nanh cong chéo nhau ở 2 đầu nóc
  for (const sz of [-1, 1]) for (const sx of [-1, 1]) {
    const g = new THREE.TorusGeometry(1.3, 0.13, 6, 12, Math.PI * 0.55); g.rotateZ(sx > 0 ? 0.2 : Math.PI - 0.75);
    parts.push(col(at(g, sx * 0.35, h - 0.4, sz * (d / 2 + 0.9)), ivory, 0.06, R));
  }
  // cột cửa + đầu lâu heo có nanh trên cửa + rèm da đỏ
  for (const sx of [-1, 1]) parts.push(col(at(new THREE.CylinderGeometry(0.18, 0.22, wallH + 0.9, 6), sx * 1.05, 0.45 + (wallH + 0.9) / 2, d / 2 + 0.25), C.pole, 0.1, R));
  const skull = new THREE.SphereGeometry(0.42, 8, 6); skull.scale(1, 0.8, 1.25); parts.push(col(at(skull, 0, 0.45 + wallH + 0.75, d / 2 + 0.45), C.bone, 0.06, R));
  for (const sx of [-1, 1]) parts.push(col(at(new THREE.ConeGeometry(0.08, 0.6, 5), sx * 0.3, 0.45 + wallH + 0.6, d / 2 + 0.85, 0, 1.2, -sx * 0.6), ivory, 0.05, R));
  parts.push(col(at(new THREE.PlaneGeometry(1.9, wallH + 0.4), 0, 0.45 + (wallH + 0.4) / 2, d / 2 + 0.05), C.paint, 0.1, R));
  return mergeGeometries(parts);
}
// hàng rào cọc nhọn theo cung tròn (chừa lối vào), cọc nghiêng ra ngoài, buộc dây ngang
export function palisade({ r = 12, from = 0.4, to = Math.PI * 2 - 0.4, gap = 0.9, h = 2.6, R = Math.random } = {}) {
  const parts = [], posts = [], step = gap / r;
  for (let a = from; a < to; a += step) {
    const hh = h * (0.8 + R() * 0.4), x = Math.sin(a) * r, z = Math.cos(a) * r;
    const g = new THREE.ConeGeometry(0.16, hh, 5);
    parts.push(col(at(g, x, hh / 2 - 0.3, z, a, 0.25 + (R() - 0.5) * 0.12), C.pole, 0.15, R));
    posts.push([x, z]);
  }
  for (const y of [0.7, 1.5]) for (let a = from; a < to - step; a += step * 4) {          // dây buộc ngang
    const a2 = Math.min(to, a + step * 4), len = 2 * r * Math.sin((a2 - a) / 2), m = (a + a2) / 2;
    const g = new THREE.BoxGeometry(len, 0.06, 0.06);
    parts.push(col(at(g, Math.sin(m) * (r + y * 0.25), y, Math.cos(m) * (r + y * 0.25), m + Math.PI / 2), 0x5a4630, 0.1, R));
  }
  return { geo: mergeGeometries(parts), posts };
}
// cột vật tổ: cọc cao, đầu lâu thú + sừng, dải da đỏ
export function totem({ h = 4, R = Math.random } = {}) {
  const parts = [];
  parts.push(col(at(new THREE.CylinderGeometry(0.14, 0.2, h, 6), 0, h / 2, 0), C.pole, 0.1, R));
  const skull = new THREE.SphereGeometry(0.42, 7, 5); skull.scale(1, 0.8, 1.25);
  parts.push(col(at(skull, 0, h + 0.1, 0.1), C.bone, 0.06, R));
  for (const s of [-1, 1]) parts.push(col(at(new THREE.ConeGeometry(0.1, 0.9, 5), s * 0.42, h + 0.4, 0, 0, 0, -s * 0.9), C.bone, 0.06, R));
  parts.push(col(at(new THREE.BoxGeometry(0.5, 0.06, 0.1), 0, h - 0.4, 0.15), C.paint, 0.1, R));
  for (let i = 0; i < 3; i++) parts.push(col(at(new THREE.PlaneGeometry(0.18, 0.9), (i - 1) * 0.16, h - 0.9, 0.2), [C.paint, C.hide2, C.paint][i], 0.15, R));
  return mergeGeometries(parts);
}
// lửa trại: vòng đá + củi chéo + than (lửa = embers + đốm sáng)
export function campfire({ R = Math.random } = {}) {
  const parts = [];
  for (let i = 0; i < 9; i++) { const a = (i / 9) * Math.PI * 2, g = new THREE.DodecahedronGeometry(0.28 + R() * 0.1, 0); g.scale(1, 0.7, 1); parts.push(col(at(g, Math.sin(a) * 0.95, 0.12, Math.cos(a) * 0.95, R() * 3), C.stone, 0.12, R)); }
  for (let i = 0; i < 4; i++) parts.push(col(at(new THREE.CylinderGeometry(0.08, 0.1, 1.5, 5), 0, 0.35, 0, i * 0.8, 0, 1.1), C.pole, 0.1, R));
  parts.push(col(at(new THREE.CylinderGeometry(0.75, 0.8, 0.12, 8), 0, 0.06, 0), C.coal, 0.1, R));
  return mergeGeometries(parts);
}
const bones = ({ R = Math.random } = {}) => {
  const parts = [];
  for (let i = 0; i < 7; i++) parts.push(col(at(new THREE.CylinderGeometry(0.05, 0.06, 0.8 + R() * 0.6, 4), (R() - 0.5) * 1.2, 0.1, (R() - 0.5) * 1.2, R() * 3, Math.PI / 2), C.bone, 0.08, R));
  const sk = new THREE.SphereGeometry(0.3, 6, 4); sk.scale(1, 0.8, 1.3);
  parts.push(col(at(sk, 0.2, 0.2, 0.1, R() * 3), C.bone, 0.06, R));
  return mergeGeometries(parts);
};
const rack = ({ R = Math.random } = {}) => {                                             // giá phơi da: 2 cọc + xà + tấm da
  const parts = [];
  for (const s of [-1, 1]) parts.push(col(at(new THREE.CylinderGeometry(0.06, 0.08, 2.2, 5), s * 0.9, 1.1, 0), C.pole, 0.1, R));
  parts.push(col(at(new THREE.CylinderGeometry(0.05, 0.05, 2.1, 5), 0, 2.05, 0, 0, 0, Math.PI / 2), C.pole, 0.1, R));
  parts.push(col(at(new THREE.PlaneGeometry(1.4, 1.3), 0, 1.35, 0.02), C.hide3, 0.1, R));
  return mergeGeometries(parts);
};

let MAT = null;
const mat = () => (MAT ??= new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.95, side: THREE.DoubleSide }));

// cả trại: lều quanh lửa, rào cọc (trại lớn), vật tổ, xương, giá da. Đồ đặt theo heightAt (chân chôn xuống 0,2 m)
export function pigCamp({ x, z, r = 12, heightAt, seed = 1, size = "small", fence = size === "big", gateAng = null } = {}) {
  let s = seed * 9301 + 49297;
  const R = () => ((s = (s * 16807) % 2147483647) / 2147483647);
  const parts = [], solids = [], g = new THREE.Group();
  const put = (geo, lx, lz, ry = 0, sink = 0.2) => { const wx = x + lx, wz = z + lz; geo.rotateY(ry); geo.translate(wx, heightAt(wx, wz) - sink, wz); parts.push(geo); };
  const fy = heightAt(x, z);
  put(campfire({ R }), 0, 0, 0, 0.05);
  const huts = size === "big" ? 5 + Math.floor(R() * 3) : 2 + Math.floor(R() * 2);
  for (let i = 0; i < huts; i++) {
    const a = (i / huts) * Math.PI * 2 + R() * 0.5, d = r * (0.5 + R() * 0.25), hr = (size === "big" && i === 0 ? 4 : 2.6 + R() * 0.8);
    const lx = Math.sin(a) * d, lz = Math.cos(a) * d;
    if (size === "big" && i === 0) {                                                     // làng lớn: nhà dài tù trưởng, cửa quay vào lửa
      put(pigHall({ R }), lx, lz, a + Math.PI, 0.1);
      for (let k = -2; k <= 2; k++) solids.push([x + lx + Math.sin(a) * k * 2.2, z + lz + Math.cos(a) * k * 2.2, 3.6]);
      continue;
    }
    put(pigHut({ r: hr, h: hr * 1.5, R }), lx, lz, a + Math.PI);                     // cửa lều quay vào lửa
    solids.push([x + lx, z + lz, hr * 0.9]);
  }
  const ta = R() * Math.PI * 2;
  put(totem({ h: size === "big" ? 5.5 : 3.8, R }), Math.sin(ta) * 3.2, Math.cos(ta) * 3.2, R() * 6);
  solids.push([x + Math.sin(ta) * 3.2, z + Math.cos(ta) * 3.2, 0.5]);
  put(bones({ R }), Math.sin(ta + 1.3) * 2.6, Math.cos(ta + 1.3) * 2.6, R() * 6, 0.05);
  put(rack({ R }), Math.sin(ta + 2.4) * r * 0.35, Math.cos(ta + 2.4) * r * 0.35, ta + 2.4, 0.2);
  if (fence) {
    const ga = gateAng ?? R() * Math.PI * 2, P = palisade({ r: r + 2, from: ga + 0.35, to: ga + Math.PI * 2 - 0.35, R });
    const geo = P.geo, pos = geo.attributes.position;
    for (let i = 0; i < pos.count; i++) { const px = pos.getX(i), pz = pos.getZ(i), ca = Math.cos(ga), sa = Math.sin(ga); const rx = px * ca + pz * sa, rz = -px * sa + pz * ca; pos.setXYZ(i, x + rx, pos.getY(i) + heightAt(x + rx, z + rz) - 0.2, z + rz); }
    parts.push(geo);
    for (let k = 0; k < P.posts.length; k += 2) { const [px, pz] = P.posts[k], ca = Math.cos(ga), sa = Math.sin(ga); solids.push([x + px * ca + pz * sa, z - px * sa + pz * ca, 0.6]); }
  }
  const mesh = new THREE.Mesh(mergeGeometries(parts), mat());
  mesh.castShadow = true; mesh.receiveShadow = true; mesh.name = "pig-camp";
  g.add(mesh);
  const fire = [x, fy + 0.3, z];
  const E = createEmbers({ count: size === "big" ? 40 : 22, rise: [1.5, 3.5], life: [0.8, 2], size: [0.12, 0.28], swirl: 0.5, spawn: (v) => v.set(x + (Math.random() - 0.5) * 0.8, fy + 0.3, z + (Math.random() - 0.5) * 0.8) });
  const flame = new THREE.Mesh(new THREE.ConeGeometry(0.45, 1.3, 7, 1, true), new THREE.MeshBasicMaterial({ color: 0xff8a2a, transparent: true, opacity: 0.85, blending: THREE.AdditiveBlending, depthWrite: false }));
  flame.position.set(x, fy + 0.7, z);
  g.add(E.points, flame);
  let t = R() * 10, out = false;
  return { group: g, solids, fire, douse() { out = true; flame.visible = false; E.points.visible = false; }, update(dt) { if (out) return; t += dt; E.update(dt); flame.scale.set(1 + 0.12 * Math.sin(t * 13), 0.85 + 0.25 * Math.sin(t * 9.3) * Math.sin(t * 4.1), 1 + 0.12 * Math.cos(t * 11)); } };
}
