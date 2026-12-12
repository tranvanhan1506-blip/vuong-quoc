// Thư viện làng kiểu chiến thuật (Warcraft): nhà tranh, nhà chính, hàng rào cọc gỗ, tháp canh, giếng, đống lửa,
// đống rơm + dấu hiệu lãnh địa rồng. Mọi vật có userData.en / userData.vi (để bấm vào đọc tên).
//   import { makeVillage, lairMark, hut, townHall } from "./lib3d/village.js";
//   const v = makeVillage({ radius: 130, gates: [0, Math.PI / 2] });  scene.add(v.group);
import { THREE, paint, glow, box, cyl, cone, sphere, mergeStatic } from "../../lib3d/core.js";
import { rng, makeTree, makeBush } from "../../lib3d/nature.js";

const WOOD = paint(0x7a5634, { rough: 0.9, metal: 0 }), WOOD_D = paint(0x5a3d24, { rough: 0.9, metal: 0 });
const MUD = paint(0xc7a77a, { rough: 1, metal: 0 }), STONE = paint(0x8f8a82, { rough: 0.95, metal: 0 });
const THATCH = paint(0xc9a85a, { rough: 1, metal: 0 }), THATCH_D = paint(0xa88a45, { rough: 1, metal: 0 });
const DOOR = paint(0x3b2a1c, { rough: 0.9, metal: 0 });

const named = (g, en, vi) => { g.userData.en = en; g.userData.vi = vi; return g; };
const shade = (g) => { g.traverse((m) => { if (m.isMesh) { m.castShadow = true; m.receiveShadow = true; } }); return g; };

// Mái tranh hình nón: nón chính + 2 vành tranh xếp lớp bên dưới (nhìn ra từng lớp rơm)
function thatchCone(r, h, y) {
  const g = new THREE.Group();
  g.add(cone(r, h, THATCH, 0, y + h / 2, 0, 18));
  g.add(cyl(r * 1.02, 0.25, THATCH_D, 0, y + 0.1, 0, { seg: 18, rTop: r * 0.9 }));
  g.add(cyl(r * 0.72, 0.22, THATCH_D, 0, y + h * 0.32, 0, { seg: 18, rTop: r * 0.64 }));
  g.add(cyl(0.18, 0.6, WOOD_D, 0, y + h + 0.1, 0, { seg: 6 }));     // chóp buộc rơm
  return g;
}

// Mái tranh 2 mái (hình lăng trụ tam giác) dài `len` theo trục x, rộng `w`, cao `h`
function gableRoof(len, w, h, mat = THATCH) {
  const s = new THREE.Shape();
  s.moveTo(-w / 2, 0); s.lineTo(w / 2, 0); s.lineTo(0, h); s.closePath();
  const geo = new THREE.ExtrudeGeometry(s, { depth: len, bevelEnabled: false });
  geo.translate(0, 0, -len / 2).rotateY(Math.PI / 2);
  return new THREE.Mesh(geo, mat);
}

// ---------- Nhà tranh tròn (nhà dân) ----------
export function hut({ seed = 1, size = 1 } = {}) {
  const R = rng(seed), g = new THREE.Group(), r = 2.6 + R() * 0.8, wall = 2.2 + R() * 0.4;
  g.add(cyl(r, wall, MUD, 0, wall / 2, 0, { seg: 18 }));
  g.add(cyl(r + 0.05, 0.35, STONE, 0, 0.17, 0, { seg: 18 }));                 // chân tường đá
  g.add(box(1.1, 1.8, 0.3, DOOR, 0, 0.9, r - 0.05));                          // cửa
  g.add(box(1.4, 0.18, 0.4, WOOD, 0, 1.88, r));                               // thanh gỗ trên cửa
  g.add(box(0.6, 0.5, 0.2, DOOR, r * 0.7, 1.5, r * 0.7).rotateY(Math.PI / 4)); // cửa sổ
  g.add(thatchCone(r + 1.1, 2.6 + R() * 0.8, wall - 0.1));
  mergeStatic(g);
  g.scale.setScalar(size);
  return named(shade(g), "hut", "nhà tranh");
}

// ---------- Nhà chính (như Town Hall): nhà dài gỗ trên nền đá, mái tranh cao, cờ 2 bên ----------
export function townHall({ color = 0x2a6fdb } = {}) {
  const g = new THREE.Group();
  const L = 16, W = 10, H = 4.2;
  g.add(box(L + 1.6, 0.8, W + 1.6, STONE, 0, 0.4, 0));                       // nền đá
  g.add(box(4, 0.4, 2.2, STONE, 0, 0.2, W / 2 + 1.8));                        // bậc thềm
  // tường gỗ ghép từ các khúc gỗ nằm ngang
  for (let y = 1; y < H + 0.8; y += 0.5) {
    g.add(box(L, 0.46, 0.4, y % 1 ? WOOD : WOOD_D, 0, y, W / 2 - 0.2));
    g.add(box(L, 0.46, 0.4, y % 1 ? WOOD : WOOD_D, 0, y, -W / 2 + 0.2));
    g.add(box(0.4, 0.46, W, y % 1 ? WOOD : WOOD_D, L / 2 - 0.2, y, 0));
    g.add(box(0.4, 0.46, W, y % 1 ? WOOD : WOOD_D, -L / 2 + 0.2, y, 0));
  }
  [[-1, -1], [1, -1], [-1, 1], [1, 1]].forEach(([a, b]) => g.add(cyl(0.45, H + 1, WOOD_D, a * L / 2, (H + 1) / 2 + 0.5, b * W / 2, { seg: 8 })));
  g.add(box(2.6, 3.2, 0.3, DOOR, 0, 2.4, W / 2 + 0.05));                     // cổng lớn
  const roof = gableRoof(L + 2.4, W + 3, 5.5);
  roof.position.y = H + 0.75;
  g.add(roof);
  g.add(box(L + 2.6, 0.5, 0.6, WOOD_D, 0, H + 6.2, 0));                      // nóc mái
  // đầu hồi có sừng gỗ chéo (kiểu nhà Bắc Âu / Warcraft)
  [-1, 1].forEach((s) => {
    g.add(box(0.3, 2.2, 0.3, WOOD_D, s * (L / 2 + 1.2), H + 6.6, 0.5).rotateX(0.5));
    g.add(box(0.3, 2.2, 0.3, WOOD_D, s * (L / 2 + 1.2), H + 6.6, -0.5).rotateX(-0.5));
  });
  mergeStatic(g);
  // cột cờ 2 bên cổng
  const flagMat = new THREE.MeshStandardMaterial({ color, roughness: 0.8, side: THREE.DoubleSide });
  [-1, 1].forEach((s) => {
    g.add(cyl(0.12, 9, WOOD_D, s * 4.2, 4.5, W / 2 + 2.2, { seg: 6 }));
    const flag = new THREE.Mesh(new THREE.PlaneGeometry(2.2, 3, 6, 1), flagMat);
    flag.position.set(s * 4.2 + 1.1, 7.2, W / 2 + 2.2);
    flag.userData.flag = true;
    g.add(flag);
  });
  return named(shade(g), "town hall", "nhà chính");
}

// ---------- Tháp canh gỗ (đứng 2 bên cổng làng) ----------
export function watchtower() {
  const g = new THREE.Group(), H = 7;
  [[-1, -1], [1, -1], [-1, 1], [1, 1]].forEach(([a, b]) => g.add(cyl(0.18, H, WOOD_D, a * 1.3, H / 2, b * 1.3, { seg: 6 })));
  g.add(box(3.6, 0.3, 3.6, WOOD, 0, H, 0));                                  // sàn
  [[0, 1.75, 3.6, 0.2], [0, -1.75, 3.6, 0.2], [1.75, 0, 0.2, 3.6], [-1.75, 0, 0.2, 3.6]].forEach(([x, z, w, d]) => g.add(box(w, 1, d, WOOD, x, H + 0.6, z)));
  g.add(box(2.6, 0.12, 0.12, WOOD_D, 0, H / 2, 1.3).rotateZ(0.9));          // thanh giằng chéo
  g.add(box(2.6, 0.12, 0.12, WOOD_D, 0, H / 2, -1.3).rotateZ(-0.9));
  g.add(cone(2.9, 2.2, THATCH, 0, H + 2.6, 0, 4).rotateY(Math.PI / 4));
  [[-1, -1], [1, -1], [-1, 1], [1, 1]].forEach(([a, b]) => g.add(cyl(0.1, 1.5, WOOD_D, a * 1.6, H + 1.3, b * 1.6, { seg: 5 })));
  mergeStatic(g);
  return named(shade(g), "watchtower", "tháp canh");
}

export function well() {
  const g = new THREE.Group();
  g.add(cyl(1.3, 0.9, STONE, 0, 0.45, 0, { seg: 14 }));
  g.add(cyl(1.0, 0.05, paint(0x24527a, { rough: 0.1, metal: 0.2 }), 0, 0.8, 0, { seg: 14 }));
  [-1, 1].forEach((s) => g.add(box(0.2, 2.4, 0.2, WOOD_D, s * 1.1, 1.2, 0)));
  g.add(cyl(0.12, 2.4, WOOD, 0, 2.2, 0, { axis: "x", seg: 6 }));
  g.add(gableRoof(2.8, 3, 1.1).translateY(2.4));
  mergeStatic(g);
  return named(shade(g), "well", "giếng nước");
}

// Đống lửa: vòng đá + củi + ngọn lửa phát sáng (userData.flame để làm lửa bập bùng)
export function campfire() {
  const g = new THREE.Group();
  for (let k = 0; k < 9; k++) { const a = (k / 9) * Math.PI * 2; g.add(sphere(0.28, STONE, Math.cos(a) * 1.1, 0.15, Math.sin(a) * 1.1, 6)); }
  for (let k = 0; k < 4; k++) g.add(cyl(0.1, 1.6, WOOD_D, 0, 0.35, 0, { seg: 5 }).rotateY((k * Math.PI) / 4).rotateZ(1.2));
  const flame = cone(0.55, 1.4, glow(0xff8c1a, 2.2), 0, 0.9, 0, 7);
  flame.userData.keep = true;
  g.add(flame);
  g.userData.flame = flame;
  return named(shade(g), "campfire", "đống lửa");
}

export function hayStack({ seed = 1 } = {}) {
  const R = rng(seed), g = new THREE.Group(), r = 1 + R() * 0.5;
  const m = sphere(r, THATCH, 0, r * 0.55, 0, 10);
  m.scale.set(1, 0.85, 1);
  g.add(m);
  return named(shade(g), "haystack", "đống rơm");
}

// Hàng rào cọc gỗ nhọn quanh làng (vòng tròn bán kính r), chừa cổng ở các góc `gates` (rad, rộng gateW mét)
export function palisade(r, { gates = [], gateW = 14, spacing = 0.55, height = 3.2 } = {}) {
  const post = new THREE.CylinderGeometry(0.26, 0.28, height, 6).translate(0, height / 2, 0);
  const tip = new THREE.ConeGeometry(0.27, 0.6, 6).translate(0, height + 0.3, 0);
  const n = Math.floor((Math.PI * 2 * r) / spacing);
  const keep = [];
  for (let i = 0; i < n; i++) {
    const a = (i / n) * Math.PI * 2;
    if (gates.some((ga) => Math.abs(Math.atan2(Math.sin(a - ga), Math.cos(a - ga))) * r < gateW / 2)) continue;
    keep.push(a);
  }
  const m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), s = new THREE.Vector3(), p = new THREE.Vector3(), e = new THREE.Euler();
  const g = new THREE.Group();
  [[post, WOOD], [tip, WOOD_D]].forEach(([geo, mat]) => {
    const im = new THREE.InstancedMesh(geo, mat, keep.length);
    const R2 = rng(9);
    keep.forEach((a, i) => {
      const h = 0.85 + R2() * 0.3;
      q.setFromEuler(e.set((R2() - 0.5) * 0.06, R2() * 6, (R2() - 0.5) * 0.06));
      m4.compose(p.set(Math.cos(a) * r, -0.3, Math.sin(a) * r), q, s.set(1, h, 1));
      im.setMatrixAt(i, m4);
    });
    im.castShadow = im.receiveShadow = true;
    g.add(im);
  });
  return named(g, "wooden fence", "hàng rào gỗ");
}

// ---------- Cả làng: nhà chính ở giữa, nhà tranh xếp vòng, rào + tháp canh ở cổng, bãi xe ----------
// gates: các hướng mở cổng (rad, đo như Math.atan2(z, x)). Trả về { group, hall, buildings, plaza, parking, people spots, flames }
// fence: false -> không dựng hàng rào + tháp canh (map chiến thuật tự dựng tường / tháp nâng cấp được) · lot: false -> không trải nền bãi xe
export function makeVillage({ radius = 85, gates = [Math.PI / 2], seed = 3, color = 0x2a6fdb, fence = true, lot = true } = {}) {
  const R = rng(seed), group = new THREE.Group(), buildings = [], flames = [], flags = [];
  const hall = townHall({ color });
  hall.position.set(0, 0, -14);
  group.add(hall); buildings.push(hall);
  hall.traverse((o) => { if (o.userData.flag) flags.push(o); });

  const plaza = { x: 0, z: 8 };
  const fire = campfire(); fire.position.set(plaza.x, 0, plaza.z); group.add(fire); flames.push(fire.userData.flame);
  const w = well(); w.position.set(11, 0, 14); group.add(w); buildings.push(w);
  // sân đất giữa làng (quanh đống lửa)
  const yard = new THREE.Mesh(new THREE.CircleGeometry(15, 40), paint(0xb79a68, { rough: 1, metal: 0 }));
  yard.rotation.x = -Math.PI / 2; yard.position.set(plaza.x, 0.04, plaza.z); yard.receiveShadow = true;
  group.add(yard);

  // bãi xe: phía đông nam, gần cổng
  const parking = { x: 40, z: 44, w: 34, d: 20 };
  const lotM = new THREE.Mesh(new THREE.PlaneGeometry(parking.w, parking.d), paint(0x9c8a6a, { rough: 1, metal: 0 }));
  lotM.rotation.x = -Math.PI / 2; lotM.position.set(parking.x, 0.03, parking.z); lotM.receiveShadow = true;
  if (lot) group.add(lotM);

  // nhà tranh: 2 vòng quanh quảng trường, tránh lối đi ra cổng và bãi xe
  const nearGate = (a) => gates.some((ga) => Math.abs(Math.atan2(Math.sin(a - ga), Math.cos(a - ga))) < 0.22);
  const inParking = (x, z) => Math.abs(x - parking.x) < parking.w / 2 + 6 && Math.abs(z - parking.z) < parking.d / 2 + 6;
  [[34, 9], [60, 14]].forEach(([rr, n], ring) => {
    for (let i = 0; i < n; i++) {
      const a = (i / n) * Math.PI * 2 + ring * 0.2 + (R() - 0.5) * 0.12;
      const x = Math.cos(a) * rr, z = Math.sin(a) * rr;
      if (nearGate(a) || inParking(x, z) || Math.hypot(x - hall.position.x, z - hall.position.z) < 17) continue;
      const h = hut({ seed: seed * 31 + ring * 17 + i, size: 0.95 + R() * 0.25 });
      h.position.set(x, 0, z);
      h.rotation.y = Math.atan2(x, z) + Math.PI;                              // cửa quay vào giữa làng
      group.add(h); buildings.push(h);
      if (R() < 0.35) { const hs = hayStack({ seed: i }); hs.position.set(x + (R() - 0.5) * 9, 0, z + (R() - 0.5) * 9); group.add(hs); }
    }
  });

  // cây bóng mát + bụi cây xen giữa các nhà (tránh nhà, sân, bãi xe, lối ra cổng)
  for (let i = 0, placed = 0; i < 200 && placed < 16; i++) {
    const a = R() * Math.PI * 2, d = 20 + R() * (radius - 26), x = Math.cos(a) * d, z = Math.sin(a) * d;
    if (nearGate(a) || inParking(x, z) || buildings.some((b) => Math.hypot(b.position.x - x, b.position.z - z) < (b === hall ? 16 : 7))) continue;
    const t = placed % 3 ? makeBush({ seed: i, size: 1 + R() * 0.6 }) : makeTree(R() < 0.5 ? "round" : "birch", { seed: i, size: 1 + R() * 0.5 });
    t.position.set(x, 0, z);
    group.add(t);
    placed++;
  }

  if (fence) group.add(palisade(radius, { gates }));
  if (fence) gates.forEach((ga) => [-1, 1].forEach((s) => {
    const a = ga + (s * 9.5) / radius, t = watchtower();
    t.position.set(Math.cos(a) * radius, 0, Math.sin(a) * radius);
    t.rotation.y = -a;
    group.add(t); buildings.push(t);
  }));

  return {
    group, hall, buildings, plaza, parking,
    fence: { radius, gates, gateW: 14 },                                    // hàng rào (để chặn đường đi, chừa cổng)
    update(t) {
      flames.forEach((f, i) => { const k = 1 + Math.sin(t * 9 + i) * 0.12 + Math.sin(t * 23) * 0.06; f.scale.set(1 / k, k, 1 / k); });
      flags.forEach((f, i) => {
        const p = f.geometry.attributes.position;
        for (let j = 0; j < p.count; j++) { const x = p.getX(j) + 1.1; p.setZ(j, Math.sin(t * 4 + x * 2 + i) * 0.18 * x); }
        p.needsUpdate = true;
      });
    },
  };
}

// ---------- Dấu hiệu lãnh địa rồng: vòng đá dựng nhọn, bệ đá giữa, tinh thể phát sáng màu của rồng ----------
export function lairMark({ color = 0xe63946, seed = 1, r = 26, en = "dragon land", vi = "lãnh địa rồng" } = {}) {
  const R = rng(seed), g = new THREE.Group();
  const rock = paint(0x5f5a55, { rough: 1, metal: 0 });
  for (let k = 0; k < 9; k++) {
    const a = (k / 9) * Math.PI * 2 + R() * 0.2, h = 6 + R() * 7;
    const m = new THREE.Mesh(new THREE.DodecahedronGeometry(1.4, 0).scale(1, h / 2.4, 1), rock);
    m.position.set(Math.cos(a) * r, h / 2 - 0.6, Math.sin(a) * r);
    m.rotation.set((R() - 0.5) * 0.3, R() * 6, (R() - 0.5) * 0.3);
    g.add(m);
  }
  g.add(cyl(4, 1.2, STONE, 0, 0.4, 0, { seg: 10 }));
  const crystal = new THREE.Mesh(new THREE.OctahedronGeometry(1.6, 0).scale(1, 2.2, 1), glow(color, 1.6));
  crystal.position.y = 4.5;
  crystal.userData.keep = true;
  g.add(crystal);
  g.userData.crystal = crystal;
  return named(shade(g), en, vi);
}
