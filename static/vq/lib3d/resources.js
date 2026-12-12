// Chỗ khai thác tài nguyên cho map chiến thuật (gather.js dùng): mỏ vàng, mỏ đá, ruộng lúa, kho, bó đồ nông dân vác.
//   goldMine({ seed }) · stoneQuarry({ seed }) -> group, userData.setAmount(0..1): còn ít thì đá / vàng vơi dần
//   field({ seed, w, d }) -> ruộng: userData.setCrop(growth 0..1, ripe, left 0..1)  (mọc dần, chín vàng, gặt tới đâu vơi tới đó)
//   storehouse() -> kho (nhà mái tranh không vách, chất thùng, bao, thùng gỗ)
//   bundle(res) -> bó đồ mang trên vai: "wood" khúc gỗ · "stone" tảng đá · "gold" bao vàng · "food" bao lúa / thịt
// Mọi vật: userData.en / vi (tên), userData.radius (bán kính chiếm chỗ, m)
import { THREE, paint, box, cyl, sphere, mergeStatic } from "../../lib3d/core.js";
import { rng } from "../../lib3d/nature.js";

const M = (c, rough = 0.9, metal = 0) => paint(c, { rough, metal });
const WOOD = M(0x7a5634), WOOD_D = M(0x5a3d24), THATCH = M(0xc9a85a, 1), ROCK = M(0x8a8178, 0.95), ROCK_D = M(0x6d655c, 0.95);
const STONE_CUT = M(0xc9c4ba, 0.9), GOLD = paint(0xffc61a, { rough: 0.3, metal: 0.85 }), SOIL = M(0x6b4a2e, 1), SOIL_D = M(0x553a22, 1);
const SACK = M(0xd8c39a, 1), MEAT = M(0xb5413a, 0.7), DARK = M(0x1e1a16, 1);

const named = (g, en, vi, radius) => { Object.assign(g.userData, { en, vi, radius }); return g; };
const shade = (g) => { g.traverse((m) => { if (m.isMesh) { m.castShadow = true; m.receiveShadow = true; } }); return g; };
function rock(R, s, mat) {
  const m = new THREE.Mesh(new THREE.DodecahedronGeometry(s, 0), mat);
  m.scale.set(1 + R() * 0.4, 0.6 + R() * 0.4, 1 + R() * 0.4);
  m.rotation.set(R() * 3, R() * 3, R() * 3);
  return m;
}
// Các mảnh "vơi dần" theo lượng còn lại: phần tử cuối danh sách biến mất trước
function shrinking(items) {
  return (left) => { const n = Math.ceil(items.length * Math.max(0, left)); items.forEach((o, i) => { o.visible = i < n; }); };
}

// ---------- Mỏ vàng: đồi đá, cửa hầm khung gỗ, vỉa vàng lấp lánh, xe goòng chở vàng ----------
export function goldMine({ seed = 1 } = {}) {
  const R = rng(seed), g = new THREE.Group();
  for (let i = 0; i < 9; i++) {
    const a = (i / 9) * Math.PI * 2, d = 2 + R() * 1.6, r = rock(R, 1.6 + R() * 1, i % 2 ? ROCK : ROCK_D);
    r.position.set(Math.cos(a) * d, 0.7, Math.sin(a) * d);
    g.add(r);
  }
  const top = rock(R, 2.6, ROCK); top.position.set(0, 1.6, 0); g.add(top);
  // cửa hầm phía +x
  g.add(box(0.3, 2.4, 0.3, WOOD, 3.6, 1.2, -1), box(0.3, 2.4, 0.3, WOOD, 3.6, 1.2, 1), box(0.4, 0.3, 2.6, WOOD_D, 3.6, 2.45, 0));
  g.add(box(0.2, 2.1, 1.7, DARK, 3.45, 1.05, 0));
  mergeStatic(g);
  // vàng: vỉa trên đá + xe goòng (vơi dần khi đào)
  const nuggets = [];
  for (let i = 0; i < 14; i++) {
    const a = R() * Math.PI * 2, d = 1.5 + R() * 2.2, n = new THREE.Mesh(new THREE.IcosahedronGeometry(0.22 + R() * 0.2, 0), GOLD);
    n.position.set(Math.cos(a) * d, 0.8 + R() * 1.6, Math.sin(a) * d);
    g.add(n); nuggets.push(n);
  }
  const cart = new THREE.Group();
  cart.add(box(1.4, 0.6, 0.9, WOOD_D, 0, 0.55, 0));
  [-0.5, 0.5].forEach((x) => [-0.5, 0.5].forEach((z) => cart.add(cyl(0.2, 0.08, DARK, x, 0.2, z, { axis: "z", seg: 10 }))));
  const load = [];
  for (let i = 0; i < 5; i++) { const n = new THREE.Mesh(new THREE.IcosahedronGeometry(0.2, 0), GOLD); n.position.set(-0.4 + i * 0.2, 0.95, (i % 2) * 0.2 - 0.1); cart.add(n); load.push(n); }
  cart.position.set(5, 0, 1.6); cart.rotation.y = 0.3;
  g.add(cart);
  g.userData.setAmount = shrinking([...load, ...nuggets]);
  return named(shade(g), "gold mine", "mỏ vàng", 4.2);
}

// ---------- Mỏ đá: bãi đá tảng xám + các khối đá đã đẽo vuông xếp chồng ----------
export function stoneQuarry({ seed = 1 } = {}) {
  const R = rng(seed), g = new THREE.Group(), parts = [];
  for (let i = 0; i < 12; i++) {
    const a = R() * Math.PI * 2, d = R() * 3.2, r = rock(R, 0.8 + R() * 0.9, i % 3 ? STONE_CUT : ROCK);
    r.position.set(Math.cos(a) * d, 0.5, Math.sin(a) * d);
    g.add(r); parts.push(r);
  }
  for (let i = 0; i < 6; i++) {
    const b = box(1.1, 0.6, 0.8, STONE_CUT, 3.6 + (i % 3) * 1.15, 0.3 + Math.floor(i / 3) * 0.6, -1 + (i % 2) * 0.1);
    g.add(b); parts.push(b);
  }
  g.userData.setAmount = shrinking(parts.reverse());
  return named(shade(g), "stone quarry", "mỏ đá", 4);
}

// ---------- Ruộng: đất cày thành luống, lúa mọc theo hàng (1 InstancedMesh) ----------
const stalkGeo = (() => {
  const a = new THREE.ConeGeometry(0.09, 1, 4).translate(0, 0.5, 0);
  const b = new THREE.SphereGeometry(0.13, 5, 4).scale(0.8, 1.6, 0.8).translate(0, 1, 0);        // bông lúa ở ngọn
  const g = new THREE.BufferGeometry();
  const ga = a.toNonIndexed(), gb = b.toNonIndexed();
  const pos = new Float32Array([...ga.attributes.position.array, ...gb.attributes.position.array]);
  g.setAttribute("position", new THREE.BufferAttribute(pos, 3));
  g.computeVertexNormals();
  return g;
})();
export function field({ seed = 1, w = 14, d = 10 } = {}) {
  const R = rng(seed), g = new THREE.Group();
  g.add(box(w, 0.12, d, SOIL, 0, 0.06, 0));
  const rows = Math.floor(d / 0.9);
  for (let i = 0; i < rows; i++) g.add(box(w - 0.6, 0.12, 0.35, SOIL_D, 0, 0.16, -d / 2 + 0.6 + i * 0.9));
  // bờ ruộng
  g.add(box(w + 0.5, 0.25, 0.3, M(0x7d8a3f, 1), 0, 0.12, d / 2 + 0.1), box(w + 0.5, 0.25, 0.3, M(0x7d8a3f, 1), 0, 0.12, -d / 2 - 0.1));
  g.add(box(0.3, 0.25, d, M(0x7d8a3f, 1), w / 2 + 0.1, 0.12, 0), box(0.3, 0.25, d, M(0x7d8a3f, 1), -w / 2 - 0.1, 0.12, 0));
  mergeStatic(g);
  const cols = Math.floor(w / 0.7), n = rows * cols;
  const mat = new THREE.MeshStandardMaterial({ color: 0x6aa84f, roughness: 0.9 });
  const crop = new THREE.InstancedMesh(stalkGeo, mat, n);
  const base = [], m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), s = new THREE.Vector3(), p = new THREE.Vector3();
  for (let i = 0; i < rows; i++) for (let j = 0; j < cols; j++) {
    base.push([-w / 2 + 0.5 + j * 0.7 + (R() - 0.5) * 0.15, -d / 2 + 0.6 + i * 0.9, R() * Math.PI * 2, 0.85 + R() * 0.3]);
  }
  // xếp ngẫu nhiên để gặt vơi đều cả ruộng
  for (let i = base.length - 1; i > 0; i--) { const k = Math.floor(R() * (i + 1)); [base[i], base[k]] = [base[k], base[i]]; }
  crop.castShadow = true;
  g.add(crop);
  const GREEN = new THREE.Color(0x5f9e3f), GOLDEN = new THREE.Color(0xe2b84b);
  g.userData.setCrop = (growth, ripe, left = 1) => {
    const h = 0.08 + 1.05 * growth;
    base.forEach(([x, z, ry, k], i) => {
      q.setFromAxisAngle(THREE.Object3D.DEFAULT_UP, ry);
      m4.compose(p.set(x, 0.2, z), q, s.set(1, h * k, 1));
      crop.setMatrixAt(i, m4);
    });
    crop.count = Math.ceil(n * Math.max(0, Math.min(1, left)));
    crop.instanceMatrix.needsUpdate = true;
    mat.color.copy(GREEN).lerp(GOLDEN, ripe ? 1 : growth * 0.25);
  };
  g.userData.setCrop(0, false, 0);
  g.userData.size = [w, d];
  return named(shade(g), "rice field", "ruộng lúa", Math.min(w, d) / 2);
}

// ---------- Kho: sàn gỗ, 4 cột, mái tranh 2 mái, thùng + bao + thùng tô-nô chất bên trong ----------
export function storehouse({ seed = 1 } = {}) {
  const R = rng(seed), g = new THREE.Group(), L = 7, W = 5, H = 2.8;
  g.add(box(L + 0.6, 0.3, W + 0.6, WOOD_D, 0, 0.15, 0));
  [[-1, -1], [1, -1], [-1, 1], [1, 1]].forEach(([a, b]) => g.add(box(0.3, H, 0.3, WOOD, a * L / 2, H / 2 + 0.3, b * W / 2)));
  const s = new THREE.Shape(); s.moveTo(-W / 2 - 0.7, 0); s.lineTo(W / 2 + 0.7, 0); s.lineTo(0, 1.8); s.closePath();
  const roof = new THREE.Mesh(new THREE.ExtrudeGeometry(s, { depth: L + 1, bevelEnabled: false }).translate(0, 0, -(L + 1) / 2).rotateY(Math.PI / 2), THATCH);
  roof.position.y = H + 0.3; g.add(roof);
  for (let i = 0; i < 5; i++) g.add(box(0.8, 0.8, 0.8, WOOD, -2.6 + i * 1.1, 0.7, -1.4 + (i % 2) * 0.3));
  for (let i = 0; i < 4; i++) { const sk = sphere(0.45, SACK, -2 + i * 1.2, 0.65, 1.2, 8); sk.scale.set(1, 0.8, 0.75); g.add(sk); }
  g.add(cyl(0.4, 0.95, WOOD_D, 2.7, 0.78, 1.3, { seg: 10 }), cyl(0.4, 0.95, WOOD_D, 2.6, 0.78, 0.3, { seg: 10 }));
  void R;
  mergeStatic(g);
  return named(shade(g), "storehouse", "kho", 4.2);
}

// ---------- Bó đồ nông dân vác trên vai ----------
export function bundle(res) {
  const g = new THREE.Group();
  if (res === "wood") { g.add(cyl(0.09, 0.9, WOOD, 0, 0, -0.06, { axis: "x", seg: 6 }), cyl(0.08, 0.85, WOOD_D, 0, 0.1, 0.06, { axis: "x", seg: 6 })); }
  else if (res === "stone") g.add(rock(rng(3), 0.2, ROCK));
  else if (res === "gold") { const s = sphere(0.18, SACK, 0, 0, 0, 8); g.add(s); g.add(sphere(0.08, GOLD, 0, 0.16, 0, 6)); }
  else if (res === "meat") { const s = sphere(0.18, MEAT, 0, 0, 0, 8); s.scale.set(1.4, 0.8, 0.9); g.add(s); }
  else { const s = sphere(0.2, SACK, 0, 0, 0, 8); s.scale.set(1, 1.2, 0.9); g.add(s); }
  g.traverse((m) => { if (m.isMesh) m.castShadow = true; });
  return g;
}
