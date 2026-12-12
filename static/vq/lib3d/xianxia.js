// Đồ vật tu tiên cho map chiến thuật (cultivation.js, heroes.js, realm.js dùng). Gốc ở (0, 0, 0), mặt trước hướng +z.
//   spiritVein({ seed })  -> linh mạch: đá đen nứt, tinh thể linh thạch xanh phát sáng (userData.setAmount(0..1): đào tới đâu vơi tới đó)
//   herbPatch({ seed })   -> bãi linh thảo hoang: mấy khóm cỏ lạ có nụ phát sáng (setAmount)
//   herbField({ seed })   -> ruộng linh thảo (như ruộng lúa resources.js nhưng cây xanh ngọc, chín thì nụ tím sáng) + cọc đá bùa
//   alchemyHall()         -> Luyện Đan Phòng: nhà mái cong ngói đỏ, lò đan đồng 3 chân đỏ lửa trước sân (userData.update(t): lửa lập loè)
//   artifactPavilion()    -> Luyện Khí Các: lầu 3 tầng, chóp vàng, thanh kiếm sáng xoay trên nóc (userData.update(t))
//   ruin({ seed })        -> di tích cổ: cột đá gãy quanh bệ đá, userData.pedestal = chỗ đặt bảo vật
//   greenBottle()         -> bình nhỏ màu xanh (bảo vật): thuỷ tinh xanh lục, nút gỗ, ánh sáng nhẹ
//   flyingSword({ color }) · gourd({ color }) · bell({ color }) · pill({ color }) -> pháp bảo / đan dược (nhỏ, bay quanh anh hùng)
// Mọi vật: userData.en / vi (tên), userData.radius (bán kính chiếm chỗ)
import { THREE, paint, glow, box, cyl, cone, sphere, mergeStatic } from "../../lib3d/core.js";
import { mergeGeometries } from "three/addons/utils/BufferGeometryUtils.js";
import { rng } from "../../lib3d/nature.js";
import { field } from "./resources.js";

const M = (c, rough = 0.9, metal = 0) => paint(c, { rough, metal });
const ROCK_D = M(0x3a3a44, 0.95), ROCK = M(0x55555f, 0.95), STONE = M(0xb7b0a2, 0.95), STONE_D = M(0x8f877a, 0.95);
const RED = M(0xa4161a, 0.7), RED_D = M(0x6a040f, 0.8), TILE = M(0x7b2d26, 0.8), TILE_D = M(0x4a1c18, 0.85), WOOD = M(0x6b4423);
const BRONZE = paint(0xb08d57, { rough: 0.35, metal: 0.8 }), GOLD = paint(0xffc61a, { rough: 0.3, metal: 0.85 }), JADE = M(0x5fb49c, 0.4);
const CRYSTAL = glow(0x5ce1e6, 1.4), FIRE = glow(0xff7b25, 2.2), STEM = M(0x2d6a4f, 0.8);

const named = (g, en, vi, radius) => { Object.assign(g.userData, { en, vi, radius }); return g; };
const shade = (g) => { g.traverse((m) => { if (m.isMesh) { m.castShadow = true; m.receiveShadow = true; } }); return g; };
function shrinking(items) {
  return (left) => { const n = Math.ceil(items.length * Math.max(0, left)); items.forEach((o, i) => { o.visible = i < n; }); };
}
// như shrinking nhưng gộp hết items (theo vật liệu) thành vài khối trong g -> vài lệnh vẽ thay vì hàng chục;
// vơi dần = chỉ vẽ phần đầu khối (setDrawRange), items gỡ khỏi g. Trả về setAmount(left 0..1)
function mergeShrinking(g, items) {
  const byMat = new Map(), m4 = new THREE.Matrix4();
  g.updateMatrixWorld(true);
  const inv = g.matrixWorld.clone().invert();
  items.forEach((it, i) => {
    it.updateMatrixWorld(true);
    it.traverse((m) => {
      if (!m.isMesh) return;
      let e = byMat.get(m.material);
      if (!e) byMat.set(m.material, (e = { geos: [], ends: new Array(items.length).fill(0), cur: 0 }));
      let geo = m.geometry.clone().applyMatrix4(m4.multiplyMatrices(inv, m.matrixWorld));
      if (geo.index) geo = geo.toNonIndexed();
      e.geos.push(geo); e.cur += geo.attributes.position.count; e.ends[i] = e.cur;
    });
    g.remove(it);
  });
  const parts = [];
  byMat.forEach((e, mat) => {
    let last = 0;
    const ends = e.ends.map((v) => (last = Math.max(last, v)));            // khóm không có vật liệu này: giữ mốc trước
    const mesh = new THREE.Mesh(mergeGeometries(e.geos), mat);
    g.add(mesh); parts.push([mesh, ends]);
  });
  return (left) => {
    const n = Math.ceil(items.length * Math.max(0, left));
    for (const [mesh, ends] of parts) { const c = n ? ends[n - 1] : 0; mesh.geometry.setDrawRange(0, c); mesh.visible = c > 0; }
  };
}
function rock(R, s, mat) {
  const m = new THREE.Mesh(new THREE.DodecahedronGeometry(s, 0), mat);
  m.scale.set(1 + R() * 0.4, 0.6 + R() * 0.5, 1 + R() * 0.4);
  m.rotation.set(R() * 3, R() * 3, R() * 3);
  return m;
}
// mái cong kiểu đình chùa: chóp 4 mái + mép hất lên (4 sừng góc)
function curvedRoof(w, d, h, y, mat = TILE, edge = TILE_D) {
  const g = new THREE.Group();
  const r = new THREE.Mesh(new THREE.ConeGeometry(Math.SQRT1_2, 1, 4, 1).rotateY(Math.PI / 4), mat);
  r.scale.set(w * 1.15, h, d * 1.15); r.position.y = y + h / 2;
  g.add(r);
  g.add(box(w + 1.2, 0.18, d + 1.2, edge, 0, y + 0.05, 0));
  [[-1, -1], [1, -1], [-1, 1], [1, 1]].forEach(([a, b]) => {                   // sừng góc hất lên
    const c = cone(0.16, 1.1, edge, a * (w / 2 + 0.75), y + 0.35, b * (d / 2 + 0.75), 5);
    c.rotation.set(b * 0.9, 0, -a * 0.9);
    g.add(c);
  });
  return g;
}

// ---------- Linh mạch ----------
export function spiritVein({ seed = 1 } = {}) {
  const R = rng(seed), g = new THREE.Group();
  for (let i = 0; i < 10; i++) {
    const a = (i / 10) * Math.PI * 2, d = 1.8 + R() * 1.4, r = rock(R, 1.1 + R() * 0.9, i % 2 ? ROCK : ROCK_D);
    r.position.set(Math.cos(a) * d, 0.5, Math.sin(a) * d);
    g.add(r);
  }
  const top = rock(R, 1.9, ROCK_D); top.position.set(0, 1.2, 0); g.add(top);
  mergeStatic(g);
  const crystals = [];
  for (let i = 0; i < 16; i++) {
    const a = R() * Math.PI * 2, d = 0.6 + R() * 2.6, h = 0.6 + R() * 1.3;
    const c = new THREE.Mesh(new THREE.OctahedronGeometry(0.28, 0).scale(1, h / 0.5, 1), CRYSTAL);
    c.position.set(Math.cos(a) * d, 0.7 + R() * 1.4, Math.sin(a) * d);
    c.rotation.set((R() - 0.5) * 0.9, R() * 6, (R() - 0.5) * 0.9);
    g.add(c); crystals.push(c);
  }
  g.userData.setAmount = mergeShrinking(g, crystals);                     // 16 tinh thể -> 1 lệnh vẽ
  return named(shade(g), "spirit vein", "linh mạch", 3.4);
}

// ---------- Khóm linh thảo: thân mảnh, lá dài, nụ sáng ----------
const HERB_GLOW = [0xb388ff, 0x64dfdf, 0xffd166, 0xff8fab], HERB_MAT = new Map();   // nụ cùng màu dùng chung vật liệu (gộp được)
function herbPlant(R, scale = 1) {
  const g = new THREE.Group(), col = HERB_GLOW[Math.floor(R() * HERB_GLOW.length)];
  for (let i = 0; i < 5; i++) {
    const leaf = new THREE.Mesh(new THREE.SphereGeometry(0.12, 6, 4).scale(0.5, 0.15, 2.2), STEM);
    const a = (i / 5) * Math.PI * 2 + R();
    leaf.position.set(Math.cos(a) * 0.18, 0.1, Math.sin(a) * 0.18);
    leaf.rotation.set(0, -a + Math.PI / 2, 0.5);
    g.add(leaf);
  }
  g.add(cyl(0.025, 0.7, STEM, 0, 0.35, 0, { seg: 5 }));
  const bud = new THREE.Mesh(new THREE.IcosahedronGeometry(0.11, 0), HERB_MAT.get(col) ?? HERB_MAT.set(col, glow(col, 1.6)).get(col));
  bud.position.y = 0.74; g.add(bud);
  g.scale.setScalar(scale);
  return g;
}
export function herbPatch({ seed = 1 } = {}) {
  const R = rng(seed), g = new THREE.Group(), plants = [];
  for (let i = 0; i < 9; i++) {
    const a = R() * Math.PI * 2, d = R() * 1.6, p = herbPlant(R, 1.1 + R() * 0.8);
    p.position.set(Math.cos(a) * d, 0, Math.sin(a) * d);
    g.add(p); plants.push(p);
  }
  g.add(rock(R, 0.5, ROCK));
  g.userData.setAmount = mergeShrinking(g, plants);                       // 9 khóm x 7 mảnh -> lá + thân 1 khối, nụ 1 khối / màu
  return named(shade(g), "spirit herbs", "linh thảo", 1.6);
}

// ---------- Ruộng linh thảo ----------
export function herbField({ seed = 1 } = {}) {
  const g = field({ seed, w: 10, d: 8 });
  let crop = null;
  g.traverse((m) => { if (m.isInstancedMesh) crop = m; });
  crop.material = new THREE.MeshStandardMaterial({ color: 0x3fbf9f, roughness: 0.6, emissive: 0x000000 });
  const JADE_C = new THREE.Color(0x3fbf9f), RIPE = new THREE.Color(0xb388ff), base = g.userData.setCrop;
  g.userData.setCrop = (growth, ripe, left = 1) => {
    base(growth, ripe, left);
    crop.material.color.copy(JADE_C).lerp(RIPE, ripe ? 1 : growth * 0.2);
    crop.material.emissive.copy(ripe ? RIPE : JADE_C).multiplyScalar(ripe ? 0.55 : 0.15);
  };
  [[-1, -1], [1, -1], [-1, 1], [1, 1]].forEach(([a, b]) => {                 // 4 cọc đá có bùa vàng ở góc ruộng
    g.add(box(0.35, 1.3, 0.35, STONE, a * 5.3, 0.65, b * 4.3));
    const t = box(0.04, 0.5, 0.22, glow(0xffd166, 0.6), a * 5.3 + a * 0.2, 0.9, b * 4.3);
    t.userData.keep = true; g.add(t);
  });
  g.userData.setCrop(0, false, 0);
  Object.assign(g.userData, { en: "spirit herb field", vi: "ruộng linh thảo" });
  return shade(g);
}

// ---------- Luyện Đan Phòng ----------
export function alchemyHall() {
  const g = new THREE.Group(), L = 9, W = 7, H = 3.4;
  g.add(box(L + 2, 0.6, W + 2, STONE_D, 0, 0.3, 0), box(L + 1.2, 0.3, W + 1.2, STONE, 0, 0.75, 0));
  g.add(box(L, H, W, M(0xe9dcc5, 0.9), 0, 0.9 + H / 2, 0));
  [[-1, -1], [1, -1], [-1, 1], [1, 1]].forEach(([a, b]) => g.add(cyl(0.28, H, RED, a * (L / 2 + 0.1), 0.9 + H / 2, b * (W / 2 + 0.1), { seg: 10 })));
  g.add(box(2, 2.6, 0.15, RED_D, 0, 0.9 + 1.3, W / 2 + 0.05));
  [-3, 3].forEach((x) => g.add(box(1.4, 1.2, 0.1, M(0x2b2118), x, 2.8, W / 2 + 0.05)));   // cửa sổ
  g.add(curvedRoof(L, W, 2.4, 0.9 + H));
  g.add(cone(0.35, 0.9, GOLD, 0, 0.9 + H + 2.6, 0, 8));
  // lò đan đồng 3 chân trước sân
  const pot = new THREE.Group();
  const body = new THREE.Mesh(new THREE.SphereGeometry(1.1, 18, 12, 0, Math.PI * 2, 0, Math.PI * 0.62), BRONZE); body.rotation.x = Math.PI; body.position.y = 1.75;
  pot.add(body, cyl(1.15, 0.25, BRONZE, 0, 1.75, 0, { seg: 18 }));
  [0, 1, 2].forEach((i) => { const a = (i / 3) * Math.PI * 2, l = cyl(0.12, 1.2, BRONZE, Math.cos(a) * 0.7, 0.6, Math.sin(a) * 0.7, { seg: 6 }); l.rotation.set(Math.sin(a) * 0.25, 0, -Math.cos(a) * 0.25); pot.add(l); });
  [-1, 1].forEach((s) => { const e = new THREE.Mesh(new THREE.TorusGeometry(0.3, 0.07, 6, 12), BRONZE); e.position.set(s * 1.2, 2.0, 0); e.rotation.y = Math.PI / 2; pot.add(e); });
  const fire = new THREE.Mesh(new THREE.ConeGeometry(0.55, 1.1, 7), FIRE); fire.position.y = 0.55; fire.userData.keep = true; pot.add(fire);
  const smoke = new THREE.Mesh(new THREE.SphereGeometry(0.5, 8, 6), new THREE.MeshBasicMaterial({ color: 0xd8f3dc, transparent: true, opacity: 0.35, depthWrite: false }));
  smoke.position.y = 2.6; smoke.userData.keep = true; pot.add(smoke);
  pot.position.set(0, 0.9, W / 2 + 2.6);
  g.add(pot);
  mergeStatic(g);
  g.userData.update = (t) => {
    const k = 1 + Math.sin(t * 9) * 0.15 + Math.sin(t * 23) * 0.08;
    fire.scale.set(1 / k, k, 1 / k);
    const s = (t * 0.4) % 1; smoke.position.y = 2.4 + s * 2.2; smoke.scale.setScalar(0.6 + s * 1.4); smoke.material.opacity = 0.4 * (1 - s);
  };
  return named(shade(g), "alchemy hall", "Luyện Đan Phòng", 6);
}

// ---------- Luyện Khí Các: lầu 3 tầng ----------
export function artifactPavilion() {
  const g = new THREE.Group();
  g.add(box(9, 0.6, 9, STONE_D, 0, 0.3, 0), box(8, 0.3, 8, STONE, 0, 0.75, 0));
  let y = 0.9;
  [[6, 3], [4.6, 2.4], [3.4, 2]].forEach(([w, h], i) => {
    g.add(box(w, h, w, i ? M(0xe9dcc5, 0.9) : M(0xd8c8a8, 0.9), 0, y + h / 2, 0));
    [[-1, -1], [1, -1], [-1, 1], [1, 1]].forEach(([a, b]) => g.add(cyl(0.2, h, RED, a * (w / 2 + 0.05), y + h / 2, b * (w / 2 + 0.05), { seg: 8 })));
    if (!i) g.add(box(1.6, 2.2, 0.12, RED_D, 0, y + 1.1, w / 2 + 0.03));
    g.add(curvedRoof(w, w, 1.2 + i * 0.1, y + h, TILE, TILE_D));
    y += h + 1.0;
  });
  g.add(cyl(0.08, 1.6, GOLD, 0, y + 0.6, 0, { seg: 6 }), sphere(0.3, GOLD, 0, y + 1.5, 0, 10));
  mergeStatic(g);
  const sword = flyingSword({ color: 0x8be9fd, len: 2.2 });
  sword.position.set(0, y + 3, 0); sword.rotation.z = Math.PI / 2;
  g.add(sword);
  g.userData.update = (t) => { sword.rotation.y = t * 1.2; sword.position.y = y + 3 + Math.sin(t * 2) * 0.3; };
  return named(shade(g), "artifact pavilion", "Luyện Khí Các", 4.6);
}

// ---------- Di tích cổ ----------
export function ruin({ seed = 1 } = {}) {
  const R = rng(seed), g = new THREE.Group(), MOSS = M(0x6b7d4a, 1);
  g.add(cyl(5.5, 0.4, STONE_D, 0, 0.2, 0, { seg: 12 }));
  for (let i = 0; i < 8; i++) {
    const a = (i / 8) * Math.PI * 2, h = R() < 0.4 ? 0.8 + R() : 2.5 + R() * 2.5;
    g.add(cyl(0.45, h, i % 2 ? STONE : STONE_D, Math.cos(a) * 4.6, 0.4 + h / 2, Math.sin(a) * 4.6, { seg: 8 }));
    if (h > 3) g.add(box(1.2, 0.35, 1.2, STONE, Math.cos(a) * 4.6, 0.4 + h + 0.17, Math.sin(a) * 4.6));
    if (R() < 0.5) g.add(box(0.9, 0.12, 0.9, MOSS, Math.cos(a) * 4.6, 0.46, Math.sin(a) * 4.6));
  }
  const fallen = cyl(0.42, 4, STONE_D, 2.2, 0.8, -6.2, { seg: 8 }); fallen.rotation.z = Math.PI / 2; fallen.rotation.y = 0.5; g.add(fallen);
  g.add(box(1.8, 1, 1.8, STONE, 0, 0.9, 0), box(1.2, 0.2, 1.2, JADE, 0, 1.5, 0));
  mergeStatic(g);
  g.userData.pedestal = new THREE.Vector3(0, 1.6, 0);
  return named(shade(g), "ancient ruin", "di tích cổ", 5.5);
}

// ---------- Bình nhỏ màu xanh ----------
export function greenBottle() {
  const g = new THREE.Group();
  const pts = [[0, 0], [0.16, 0.02], [0.22, 0.12], [0.2, 0.26], [0.1, 0.36], [0.07, 0.46], [0.09, 0.5], [0, 0.5]].map(([x, y]) => new THREE.Vector2(x, y));
  const glass = new THREE.MeshStandardMaterial({ color: 0x2ecc71, emissive: 0x1b9e4b, emissiveIntensity: 0.9, roughness: 0.15, metalness: 0.1, transparent: true, opacity: 0.85 });
  g.add(new THREE.Mesh(new THREE.LatheGeometry(pts, 18), glass));
  g.add(cyl(0.06, 0.1, WOOD, 0, 0.53, 0, { seg: 8 }));
  g.scale.setScalar(1.6);
  return named(g, "small green bottle", "bình nhỏ màu xanh", 0.4);
}

// ---------- Pháp bảo nhỏ ----------
export function flyingSword({ color = 0x8be9fd, len = 1.2 } = {}) {
  const g = new THREE.Group(), blade = new THREE.MeshStandardMaterial({ color: 0xe9f5ff, emissive: color, emissiveIntensity: 1.2, metalness: 0.9, roughness: 0.2 });
  const s = new THREE.Shape(); s.moveTo(0, -0.05); s.lineTo(len, -0.03); s.lineTo(len + 0.2, 0); s.lineTo(len, 0.03); s.lineTo(0, 0.05); s.closePath();
  const b = new THREE.Mesh(new THREE.ExtrudeGeometry(s, { depth: 0.015, bevelEnabled: false }).translate(0, 0, -0.0075), blade);
  g.add(b, box(0.05, 0.3, 0.06, GOLD, 0, 0, 0), cyl(0.03, 0.3, M(0x3a2618), -0.16, 0, 0, { axis: "x", seg: 6 }), sphere(0.045, GOLD, -0.32, 0, 0, 6));
  return named(g, "flying sword", "phi kiếm", 0.2);
}
export function gourd({ color = 0xc0392b } = {}) {
  const g = new THREE.Group(), m = paint(color, { rough: 0.5, metal: 0.1 });
  g.add(sphere(0.22, m, 0, 0.22, 0, 12), sphere(0.15, m, 0, 0.52, 0, 12), cyl(0.04, 0.1, WOOD, 0, 0.7, 0, { seg: 6 }));
  const band = new THREE.Mesh(new THREE.TorusGeometry(0.08, 0.02, 6, 12), GOLD); band.rotation.x = Math.PI / 2; band.position.y = 0.4; g.add(band);
  return named(g, "gourd", "hồ lô", 0.25);
}
export function bell({ color = 0xb08d57 } = {}) {
  const pts = [[0, 0.5], [0.08, 0.48], [0.14, 0.38], [0.18, 0.15], [0.26, 0.02], [0.24, 0], [0, 0.04]].map(([x, y]) => new THREE.Vector2(x, y));
  const g = new THREE.Group(), m = paint(color, { rough: 0.35, metal: 0.8 });
  g.add(new THREE.Mesh(new THREE.LatheGeometry(pts, 16), m));
  const ring = new THREE.Mesh(new THREE.TorusGeometry(0.05, 0.015, 5, 10), m); ring.position.y = 0.54; g.add(ring);
  return named(g, "bell", "chuông", 0.25);
}
export function pill({ color = 0xffd166 } = {}) {
  return named(new THREE.Mesh(new THREE.SphereGeometry(0.12, 12, 8), glow(color, 1.2)), "pill", "đan", 0.1);
}
