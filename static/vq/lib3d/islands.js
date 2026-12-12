// Thư viện ĐẢO GIỮA BIỂN (kiểu hải đảo tu tiên): mỗi đảo là 1 lưới riêng (không thuộc terrain), lưới tròn nhiều vòng quanh tâm,
// bờ lượn theo góc, cao độ theo kiểu đảo, màu đỉnh: cát ướt / bãi cát / cỏ / vách đá vân lớp; chân đảo chìm sâu xuống ~-40 m.
//   import { createIslands, teleportArray } from "./lib3d/islands.js";
//   const isl = createIslands({ level: -1.5, list: [{ x, z, r, h, kind, seed, palms, decor }], queue });
//     kind: "sand" (đảo cát thấp, đồi nhỏ giữa) · "flat" (nền phẳng cao h - xây nhà) · "spire" (núi đá dựng vách đứng, đỉnh bằng) · "hill" (đồi cao, sườn thoải)
//     decor: "pagoda" (lầu tháp trên đỉnh) · "array" (trận truyền tống) · "market" (phố chợ + cầu tàu) · "" ; palms: số cây cọ (palms.js)
//     far: true -> bóng đảo rất xa (ít lưới, không bọt, không đồ)
//   scene.add(isl.group);  mỗi khung: isl.update(t, camera.position, controls.target)
//   isl.heightAt(x, z) -> cao độ đáy / mặt đảo (-Infinity nếu không có đảo) - gộp vào heightAt nước (shoreline.js) -> nước nông xanh ngọc quanh đảo
//   isl.docks: [[x, z, yaw], ...] chỗ neo thuyền cạnh cầu tàu đảo chợ · isl.items[i].decor: nhóm đồ trên đảo (ẩn khi máy quay xa > 1500 m)
//   teleportArray({ r: 8, color }) -> trận truyền tống: đài đá tròn, 2 vòng phù văn sáng xoay ngược, 8 trụ đá đội tinh thạch, cột sáng; group.userData.update(t)
import { THREE, mergeStatic } from "../../lib3d/core.js";
import { rng } from "../../lib3d/nature.js";
import { makeNoise } from "../../lib3d/terrain.js";
import { beachPalms } from "../../lib3d/palms.js";
import { rock } from "../../lib3d/rocks.js";
import { house, hall, pagoda, mergeBuildings } from "../../lib3d/kientruc.js";
import { pier } from "../../lib3d/boats.js";

const sm = THREE.MathUtils.smoothstep;

// ---------- dáng đảo ----------
// t = 1 - d (d = khoảng cách / bán kính bờ theo góc): t = 0 ở mép nước, t = 1 ở tâm, t < 0 ngoài biển
const PROFILE = {
  sand: (t, n, h) => 0.9 * sm(t, 0, 0.12) + h * Math.pow(sm(t, 0.12, 0.95), 1.4) * (0.75 + 0.5 * n),
  flat: (t, n, h) => 1.0 * sm(t, 0, 0.08) + h * sm(t, 0.08, 0.22) + 0.25 * n * sm(t, 0.2, 0.4),
  spire: (t, n, h) => 0.8 * sm(t, 0, 0.05) + h * Math.pow(sm(t, 0.06, 0.5 + 0.12 * n), 0.55) * (0.7 + 0.45 * n),   // vách đứng, đỉnh nhấp nhô, rãnh dọc theo nhiễu
  hill: (t, n, h) => 1.0 * sm(t, 0, 0.1) + h * Math.pow(sm(t, 0.08, 1), 1.15) * (0.7 + 0.6 * n),
};
const under = (dd) => -Math.min(38.5, 0.4 + dd * 0.2 + dd * dd * 0.005);   // dd: số mét ra biển tính từ mép nước

function makeShape({ x, z, r, h, kind = "sand", seed = 1, stretch = [1, 1] }) {
  const R = rng(seed), N = makeNoise(seed * 7 + 3), NS = kind === "spire" ? 14 : 45, ph = [R() * 6.3, R() * 6.3, R() * 6.3, R() * 6.3], prof = PROFILE[kind] ?? PROFILE.sand;
  const rr = (a) => r * (1 + 0.13 * Math.sin(2 * a + ph[0]) + 0.08 * Math.sin(3 * a + ph[1]) + 0.045 * Math.sin(5 * a + ph[2]) + 0.025 * Math.sin(9 * a + ph[3]));
  const local = (lx, lz) => {                                             // cao độ so với mặt nước
    const sx = lx / stretch[0], sz = lz / stretch[1], a = Math.atan2(sz, sx), R0 = rr(a), dist = Math.hypot(sx, sz), t = 1 - dist / R0;
    if (t < 0) return under(dist - R0);
    return prof(t, 0.5 + 0.5 * N.fbm(lx / NS, lz / NS, 3), h);
  };
  return { x, z, r, h, kind, rr, local, maxR: r * 1.3 * Math.max(...stretch) + 60, stretch };
}

// ---------- lưới đảo + màu đỉnh ----------
const C = { wet: new THREE.Color(0xa8946c), sand: new THREE.Color(0xdccb9e), grass: new THREE.Color(0x5b7d34), grass2: new THREE.Color(0x3f5f28), rock: new THREE.Color(0x7a756b), rock2: new THREE.Color(0x58544d), deep: new THREE.Color(0x6e6450) };
let islandMat = null;
function islandMaterial() {
  return (islandMat ??= new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.95, metalness: 0 }));
}
function islandMesh(S, level, { far = false } = {}) {
  const segs = far ? 40 : Math.min(128, Math.max(56, Math.round(S.r * 0.75)));
  const D = far ? [0, 0.3, 0.55, 0.75, 0.9, 1, 1.15, 1.6] : [0, 0.08, 0.16, 0.24, 0.32, 0.4, 0.48, 0.56, 0.63, 0.7, 0.76, 0.81, 0.85, 0.88, 0.91, 0.935, 0.955, 0.97, 0.985, 1, 1.015, 1.035, 1.06, 1.1, 1.16, 1.25, 1.4, 1.6, 1.8];
  const pos = [], col = [], idx = [], N = makeNoise(S.x * 3 + 11), c = new THREE.Color();
  const ring = D.length;
  for (let j = 0; j < segs; j++) {
    const a = (j / segs) * Math.PI * 2;
    for (let i = 0; i < ring; i++) {
      const R0 = S.rr(a), lx = Math.cos(a) * R0 * D[i] * S.stretch[0], lz = Math.sin(a) * R0 * D[i] * S.stretch[1];
      let y = i === ring - 1 ? -38.5 : S.local(lx, lz);
      const e = 1.2, gx = (S.local(lx + e, lz) - S.local(lx - e, lz)) / (2 * e), gz = (S.local(lx, lz + e) - S.local(lx, lz - e)) / (2 * e), slope = Math.hypot(gx, gz);
      const n = 0.5 + 0.5 * N.fbm(lx / 14, lz / 14, 3);
      // màu: dưới nước sẫm -> cát ướt -> bãi cát -> cỏ (2 tông theo nhiễu) ; dốc -> đá (vân lớp ngang)
      if (y < -0.2) c.copy(C.wet).lerp(C.deep, sm(-y, 0.2, 6));
      else {
        c.copy(C.sand).lerp(C.wet, 1 - sm(y, 0, 0.5));
        const g = sm(y, 1.0 + n * 0.8, 2.2 + n * 1.2);
        if (g > 0) c.lerp(new THREE.Color().copy(C.grass).lerp(C.grass2, n), g);
        const rk = sm(slope, 0.65, 1.1) * sm(y, 0.6, 2.5);
        if (rk > 0) c.lerp(new THREE.Color().copy(C.rock).lerp(C.rock2, 0.5 + 0.5 * Math.sin(y * 1.4 + n * 3)), rk);
      }
      c.multiplyScalar(0.9 + 0.2 * n);
      pos.push(S.x + lx, level + y, S.z + lz); col.push(c.r, c.g, c.b);
    }
  }
  for (let j = 0; j < segs; j++) {
    const j2 = (j + 1) % segs;
    for (let i = 0; i < ring - 1; i++) { const a = j * ring + i, b = j2 * ring + i; idx.push(a, b, a + 1, b, b + 1, a + 1); }   // mặt quay lên
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute("color", new THREE.Float32BufferAttribute(col, 3));
  g.setIndex(idx); g.computeVertexNormals(); g.computeBoundingSphere();
  const m = new THREE.Mesh(g, islandMaterial()); m.receiveShadow = true; m.name = far ? "island-far" : "island";
  return m;
}

// ---------- viền bọt sóng quanh đảo (dải mỏng trên mặt nước, sóng lăn vào bờ) ----------
const FOAM_VS = `attribute float aV; attribute float aA; varying float vV; varying float vA;
#include <fog_pars_vertex>
void main() { vV = aV; vA = aA; vec4 mvPosition = modelViewMatrix * vec4(position, 1.0); gl_Position = projectionMatrix * mvPosition;
#include <fog_vertex>
}`;
const FOAM_FS = `uniform float uTime; varying float vV; varying float vA;
#include <fog_pars_fragment>
void main() {
  float edge = pow(1.0 - vV, 2.2) * (0.55 + 0.25 * sin(vA * 23.0 + uTime * 1.3));             // bọt sát bờ
  float w = fract(uTime * 0.12 + sin(vA * 5.0) * 0.15), band = 1.0 - smoothstep(0.0, 0.1, abs(vV - (1.0 - w)));
  float roll = band * (1.0 - w) * (0.5 + 0.5 * sin(vA * 41.0 - uTime));                      // ngấn sóng chạy vào
  float a = clamp(edge + roll * 0.6, 0.0, 0.9);
  gl_FragColor = vec4(vec3(0.97, 0.99, 1.0), a);
  #include <fog_fragment>
}`;
function foamRing(S, level, mat) {
  const segs = Math.min(160, Math.max(64, Math.round(S.r))), pos = [], av = [], aa = [], idx = [];
  for (let j = 0; j <= segs; j++) {
    const a = (j / segs) * Math.PI * 2, R0 = S.rr(a);
    for (const [k, off] of [[0, -1.2], [0.5, 3], [1, 9]]) {
      const rr = R0 + off; pos.push(S.x + Math.cos(a) * rr * S.stretch[0], level + 0.06, S.z + Math.sin(a) * rr * S.stretch[1]); av.push(k); aa.push(a);
    }
  }
  for (let j = 0; j < segs; j++) for (let i = 0; i < 2; i++) { const a = j * 3 + i, b = a + 3; idx.push(a, b, a + 1, a + 1, b, b + 1); }
  const g = new THREE.BufferGeometry();
  g.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute("aV", new THREE.Float32BufferAttribute(av, 1)); g.setAttribute("aA", new THREE.Float32BufferAttribute(aa, 1));
  g.setIndex(idx); g.computeBoundingSphere();
  const m = new THREE.Mesh(g, mat); m.renderOrder = 4; m.userData.noCast = true; m.name = "island-foam";
  return m;
}

// ---------- trận truyền tống ----------
function runeTexture(seed, rings) {
  const S = 512, c = document.createElement("canvas"); c.width = c.height = S; const g = c.getContext("2d"), R = rng(seed), m = S / 2;
  g.strokeStyle = "#fff"; g.fillStyle = "#fff"; g.lineCap = "round";
  for (const [r, lw] of rings) { g.lineWidth = lw; g.beginPath(); g.arc(m, m, r * m, 0, Math.PI * 2); g.stroke(); }
  // phù văn: nét gãy ngẫu nhiên xếp vòng giữa 2 vòng ngoài
  const r0 = rings[0][0] * m, r1 = rings[1][0] * m, rm = (r0 + r1) / 2, hgt = (r0 - r1) * 0.6, n = 36;
  g.lineWidth = 3;
  for (let k = 0; k < n; k++) {
    const a = (k / n) * Math.PI * 2; g.save(); g.translate(m + Math.cos(a) * rm, m + Math.sin(a) * rm); g.rotate(a + Math.PI / 2);
    g.beginPath(); let px = (R() - 0.5) * hgt * 0.6, py = -hgt / 2; g.moveTo(px, py);
    for (let s = 0; s < 4; s++) { px = (R() - 0.5) * hgt * 0.7; py += hgt / 4; g.lineTo(px, py); }
    if (R() < 0.5) { g.moveTo(-hgt * 0.3, 0); g.lineTo(hgt * 0.3, 0); }
    g.stroke(); g.restore();
  }
  // lục mang tinh (2 tam giác) trong cùng
  g.lineWidth = 4; const r2 = rings[rings.length - 1][0] * m;
  for (const off of [0, Math.PI]) { g.beginPath(); for (let k = 0; k <= 3; k++) { const a = off - Math.PI / 2 + (k * Math.PI * 2) / 3; g[k ? "lineTo" : "moveTo"](m + Math.cos(a) * r2, m + Math.sin(a) * r2); } g.stroke(); }
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t;
}
let beamTex = null;
function beamTexture() {
  if (beamTex) return beamTex;
  const c = document.createElement("canvas"); c.width = 4; c.height = 128; const g = c.getContext("2d"), gr = g.createLinearGradient(0, 0, 0, 128);
  gr.addColorStop(0, "rgba(255,255,255,0)"); gr.addColorStop(0.6, "rgba(255,255,255,0.35)"); gr.addColorStop(1, "rgba(255,255,255,1)");
  g.fillStyle = gr; g.fillRect(0, 0, 4, 128);
  return (beamTex = new THREE.CanvasTexture(c));
}
export function teleportArray({ r = 8, color = 0x7fe0ff, seed = 3 } = {}) {
  const g = new THREE.Group(), R = rng(seed), col = new THREE.Color(color);
  const stone = new THREE.MeshStandardMaterial({ color: 0x8d8a84, roughness: 0.9 });
  const base = new THREE.Mesh(new THREE.CylinderGeometry(r + 1.2, r + 1.8, 0.9, 40), stone); base.position.y = 0.45; g.add(base);
  const top = new THREE.Mesh(new THREE.CylinderGeometry(r + 0.2, r + 0.6, 0.35, 40), new THREE.MeshStandardMaterial({ color: 0x6d6a66, roughness: 0.8 })); top.position.y = 1.05; g.add(top);
  for (let k = 0; k < 4; k++) {                                          // 4 bậc lên đài
    const a = (k / 4) * Math.PI * 2 + Math.PI / 4, st = new THREE.Mesh(new THREE.BoxGeometry(3, 0.45, 1.4), stone);
    st.position.set(Math.cos(a) * (r + 2.3), 0.22, Math.sin(a) * (r + 2.3)); st.rotation.y = -a + Math.PI / 2; g.add(st);
  }
  const glow = (tex, size, y) => {
    const m = new THREE.Mesh(new THREE.PlaneGeometry(size, size).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ map: tex, color: col, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, toneMapped: false }));
    m.position.y = y; m.userData.noCast = true; g.add(m); return m;
  };
  const outer = glow(runeTexture(seed, [[0.96, 6], [0.78, 4], [0.74, 2], [0.7, 0]]), r * 2, 1.25);
  const inner = glow(runeTexture(seed + 5, [[0.95, 5], [0.72, 3], [0.68, 2], [0.66, 0]]), r * 1.25, 1.27);
  const crystals = [];
  for (let k = 0; k < 8; k++) {
    const a = (k / 8) * Math.PI * 2, x = Math.cos(a) * (r - 0.3), z = Math.sin(a) * (r - 0.3);
    const p = new THREE.Mesh(new THREE.BoxGeometry(0.8, 3.4, 0.8), stone); p.position.set(x, 2.9, z); p.rotation.y = -a; g.add(p);
    const cap = new THREE.Mesh(new THREE.ConeGeometry(0.75, 0.6, 4), stone); cap.position.set(x, 4.9, z); cap.rotation.y = -a + Math.PI / 4; g.add(cap);
    const cr = new THREE.Mesh(new THREE.OctahedronGeometry(0.42), new THREE.MeshStandardMaterial({ color, emissive: color, emissiveIntensity: 1.6, roughness: 0.2, toneMapped: false }));
    cr.position.set(x, 6, z); cr.scale.y = 1.7; g.add(cr); crystals.push(cr);
  }
  const beam = new THREE.Mesh(new THREE.CylinderGeometry(r * 0.5, r * 0.62, 46, 32, 1, true).translate(0, 23 + 1.2, 0),
    new THREE.MeshBasicMaterial({ map: beamTexture(), color: col, transparent: true, opacity: 0.35, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide, toneMapped: false }));
  beam.material.map.rotation = 0; beam.userData.noCast = true; g.add(beam);
  g.userData = { en: "teleport array", vi: "trận truyền tống", radius: r + 1.8,
    update(t) {
      outer.rotation.y = t * 0.15; inner.rotation.y = -t * 0.3;
      const p = 0.75 + 0.25 * Math.sin(t * 2.2);
      outer.material.opacity = p; inner.material.opacity = 0.6 + 0.4 * Math.sin(t * 2.2 + 1);
      beam.material.opacity = 0.22 + 0.13 * Math.sin(t * 1.4);
      crystals.forEach((c, i) => { c.position.y = 6 + Math.sin(t * 1.6 + i) * 0.25; c.rotation.y = t * 0.8 + i; });
    } };
  g.traverse((m) => { if (m.isMesh && !m.userData.noCast) m.castShadow = true; });
  return g;
}

// ---------- đồ trên đảo ----------
function rocksAround(S, level, n, R, { inner = 0.92, outer = 1.08, size = [2, 40], kinds = ["boulder", "block", "split", "slab"] } = {}) {
  const g = new THREE.Group();
  for (let k = 0; k < n; k++) {
    const a = R() * Math.PI * 2, d = inner + R() * (outer - inner), R0 = S.rr(a), lx = Math.cos(a) * R0 * d * S.stretch[0], lz = Math.sin(a) * R0 * d * S.stretch[1];
    const V = size[0] + Math.pow(R(), 2.5) * (size[1] - size[0]);
    const m = rock({ kind: kinds[Math.floor(R() * kinds.length)], volume: V, seed: Math.floor(R() * 1e5), moss: R() < 0.4 });
    m.position.set(S.x + lx, level + S.local(lx, lz) - Math.cbrt(V) * 0.25, S.z + lz); m.rotation.y = R() * 6.3; g.add(m);
  }
  mergeStatic(g);
  return g;
}
// điểm cao nhất gần tâm (đặt lầu / trận pháp)
function summit(S, level) {
  let best = [0, 0, -1e9];
  for (let a = 0; a < 6.28; a += 0.5) for (const d of [0, 0.08, 0.16]) { const lx = Math.cos(a) * S.r * d, lz = Math.sin(a) * S.r * d, y = S.local(lx, lz); if (y > best[2]) best = [lx, lz, y]; }
  return [S.x + best[0], level + best[2], S.z + best[1]];
}
function market(S, level, R, docks) {
  const g = new THREE.Group(), list = [];
  const hy = (lx, lz) => level + S.local(lx, lz);
  const big = hall({ level: 3, text: "萬 寶 閣" }); big.position.set(S.x, hy(0, 0), S.z); big.rotation.y = -Math.PI / 2; list.push(big);   // mặt tiền nhìn về đất liền (-x)
  const pg = pagoda({ floors: 5 }); pg.position.set(S.x + 26, hy(26, -22), S.z - 22); list.push(pg);
  // 2 dãy phố chợ chạy từ cầu tàu (phía tây) vào đại điện, nhà quay mặt ra đường giữa
  for (let k = 0; k < 6; k++) for (const s of [-1, 1]) {
    const lx = -S.r * 0.72 + 6 + k * 13, lz = s * 13;
    if (S.local(lx, lz) < 0.8) continue;
    const h = house({ bays: 2 + Math.floor(R() * 2), floors: R() < 0.4 ? 2 : 1, seed: Math.floor(R() * 999) }); h.position.set(S.x + lx, hy(lx, lz), S.z + lz); h.rotation.y = s > 0 ? Math.PI : 0; list.push(h);
  }
  for (let k = 0; k < 7; k++) {                                          // nhà rải quanh
    const a = 0.6 + k * 0.72 + R() * 0.2, d = 0.42 + R() * 0.22, lx = Math.cos(a) * S.rr(a) * d, lz = Math.sin(a) * S.rr(a) * d;
    if (Math.abs(lz) < 22 && lx < 10) continue;
    const h = house({ bays: 3, floors: R() < 0.5 ? 2 : 1, seed: Math.floor(R() * 999) }); h.position.set(S.x + lx, hy(lx, lz), S.z + lz); h.rotation.y = Math.atan2(-lx, -lz); list.push(h);
  }
  g.add(mergeBuildings(list));
  // cầu tàu: từ mép tây đảo chạy ra biển (về phía đất liền), thuyền neo 2 bên
  const R0 = S.rr(Math.PI) * S.stretch[0], len = 46;
  for (const dz of [-9, 9]) {
    const p = pier({ len, w: 4.5, h: 1.6, seed: 5 + dz }); p.position.set(S.x - R0 + 6, level, S.z + dz); p.rotation.y = Math.PI; g.add(p);
    docks.push([S.x - R0 - len * 0.55, S.z + dz * 1.9, Math.PI + (R() - 0.5) * 0.2], [S.x - R0 - len * 0.95, S.z + dz * 1.6, Math.PI / 2 * Math.sign(dz)]);
  }
  return g;
}

export function createIslands({ level = -1.5, list = [], queue = null, seed = 5 } = {}) {
  const group = new THREE.Group(), R = rng(seed), items = [], docks = [];
  const foamMat = new THREE.ShaderMaterial({ uniforms: THREE.UniformsUtils.merge([THREE.UniformsLib.fog, { uTime: { value: 0 } }]), vertexShader: FOAM_VS, fragmentShader: FOAM_FS, transparent: true, depthWrite: false, fog: true });
  const shapes = list.map((o) => makeShape({ ...o, seed: o.seed ?? Math.floor(R() * 999) }));
  const heightAt = (x, z) => {
    let y = -Infinity;
    for (const S of shapes) { const dx = x - S.x, dz = z - S.z; if (dx * dx + dz * dz < S.maxR * S.maxR) y = Math.max(y, level + S.local(dx, dz)); }
    return y;
  };
  const slopeAt = (x, z) => Math.hypot(heightAt(x + 1, z) - heightAt(x - 1, z), heightAt(x, z + 1) - heightAt(x, z - 1)) / 2;
  list.forEach((o, i) => {
    const S = shapes[i], it = { ...o, shape: S, decor: new THREE.Group(), palms: null, anim: [] };
    group.add(islandMesh(S, level, { far: o.far }));
    if (!o.far) { group.add(foamRing(S, level, foamMat)); group.add(it.decor); }
    items.push(it);
    if (o.far) return;
    const build = () => {
      const D = it.decor, top = summit(S, level);
      if (o.rocks ?? true) D.add(rocksAround(S, level, o.rocks ?? Math.round(S.r / 6), R, o.kind === "spire" ? { inner: 0.85, outer: 1.12, size: [6, 160] } : {}));
      if (o.kind === "spire") D.add(rocksAround(S, level, 7, R, { inner: 0.95, outer: 1.25, size: [300, 2500], kinds: ["column"] }));   // cột đá dựng nhô khỏi mặt nước quanh chân
      if (o.decor === "pagoda") { const p = pagoda({ floors: 7, width: 6 }); p.position.set(...top); p.rotation.y = R() * 6.3; D.add(p); }
      if (o.decor === "array") { const a = teleportArray({ r: 8, seed: i + 3 }); a.position.set(...top); D.add(a); it.anim.push(a.userData.update); }
      if (o.decor === "market") D.add(market(S, level, R, docks));
      if (o.palms) {
        const clear = o.decor === "market" ? S.r * 0.62 : o.decor ? 16 : 0;
        it.palms = beachPalms({ heightAt, slopeAt, shoreX: () => 1e9, area: [S.x - S.maxR, S.x + S.maxR, S.z - S.maxR, S.z + S.maxR], queue, palms: o.palms,
          stars: Math.round(o.palms * 0.3), shells: Math.round(o.palms * 0.5), stones: Math.round(o.palms * 0.3), drift: Math.round(o.palms * 0.06), seed: 41 + i,
          avoid: (x, z) => { const y = heightAt(x, z) - level; return y < 0.5 || (clear && Math.hypot(x - top[0], z - top[2]) < clear) || (o.decor === "market" && Math.abs(z - S.z) < 20 && x < S.x); } });
        D.add(it.palms.group);
      }
    };
    queue ? queue.add(build, S.x, S.z) : build();
  });
  const cp = new THREE.Vector3();
  return {
    group, items, docks, heightAt, shapes,
    isLand: (x, z) => heightAt(x, z) > level,
    update(t, camPos, target = camPos, dt = 0.016) {
      foamMat.uniforms.uTime.value = t;
      for (const it of items) {
        if (it.far) continue;
        const d = camPos ? Math.hypot(camPos.x - it.x, camPos.z - it.z) : 0;
        it.decor.visible = d < 1500;
        if (!it.decor.visible) continue;
        it.anim.forEach((f) => f(t));
        it.palms?.update(target ?? cp, dt);
      }
    },
  };
}
