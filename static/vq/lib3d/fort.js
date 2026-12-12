// Nhà quân sự + phòng thủ cho map chiến thuật (build.js dùng). Gốc nhà ở (0, 0, 0), cửa / mặt trước hướng +z.
//   barracks() doanh trại · archeryRange() trường bắn · stable() chuồng ngựa · beastPen() chuồng thú · smithy() lò rèn
//   garage() bãi xe (biển + chòi gác) · tower(level 1..3) tháp gỗ / tháp đá / tháp nỏ lớn (userData.muzzle: chỗ bắn ra)
//   wallPiece(level 1..3, len) đoạn tường: rào cọc gỗ / tường đá / tường đá dày có lỗ châu mai
//   gate(level 1..3, width) cổng · hallDecor(level 1..5) đồ thêm cho nhà chính theo cấp (cờ, tường đá, tháp góc, chóp vàng)
//   scaffold(w, d, h) giàn giáo khi đang xây
// Mọi vật: userData.en / vi (tên)
import { THREE, paint, glow, box, cyl, cone, sphere, mergeStatic } from "../../lib3d/core.js";
import { rng } from "../../lib3d/nature.js";

const M = (c, rough = 0.9, metal = 0) => paint(c, { rough, metal });
const WOOD = M(0x7a5634), WOOD_D = M(0x5a3d24), WOOD_L = M(0x9c7448), THATCH = M(0xc9a85a, 1), THATCH_D = M(0xa88a45, 1);
const STONE = M(0x9a948a, 0.95), STONE_D = M(0x77716a, 0.95), STONE_L = M(0xb9b3a8, 0.95), IRON = paint(0x5b6168, { rough: 0.5, metal: 0.7 });
const STRAW = M(0xe0c070, 1), RED = M(0xc62828, 0.8), BLUE = M(0x2a6fdb, 0.8), WHITE = M(0xf1efe8, 0.9), GOLD = paint(0xffc61a, { rough: 0.3, metal: 0.85 });
const DARK = M(0x2b2118, 1), HAY = M(0xd9b850, 1);

const named = (g, en, vi) => { g.userData.en = en; g.userData.vi = vi; return g; };
const shade = (g) => { g.traverse((m) => { if (m.isMesh) { m.castShadow = true; m.receiveShadow = true; } }); return g; };
const done = (g, en, vi) => { mergeStatic(g); return named(shade(g), en, vi); };

// Mái 2 mái dài len theo x, rộng w, cao h, đặt ở độ cao y
function gable(len, w, h, y, mat = THATCH) {
  const s = new THREE.Shape();
  s.moveTo(-w / 2, 0); s.lineTo(w / 2, 0); s.lineTo(0, h); s.closePath();
  const m = new THREE.Mesh(new THREE.ExtrudeGeometry(s, { depth: len, bevelEnabled: false }).translate(0, 0, -len / 2).rotateY(Math.PI / 2), mat);
  m.position.y = y;
  return m;
}
// Tường gỗ ghép khúc nằm ngang (hộp len x h, dày 0.35) dọc theo x
function logWall(g, len, h, x, z, rotY = 0) {
  for (let y = 0.25, i = 0; y < h; y += 0.45, i++) {
    const b = box(len, 0.42, 0.35, i % 2 ? WOOD : WOOD_D, 0, y + 0.2, 0);
    const p = new THREE.Group(); p.add(b); p.position.set(x, 0, z); p.rotation.y = rotY;
    p.updateMatrixWorld(true);
    b.applyMatrix4(p.matrix);
    g.add(b);
  }
}
function flag(g, x, y, z, mat = BLUE, h = 3) {
  g.add(cyl(0.06, h, WOOD_D, x, y + h / 2, z, { seg: 6 }));
  const f = box(1.1, 0.7, 0.03, mat, x + 0.55, y + h - 0.4, z);
  f.userData.keep = true;
  g.add(f);
}
function crenels(g, len, y, z, mat, w = 0.5, gap = 0.5, dz = 0.5) {
  for (let x = -len / 2 + w / 2; x <= len / 2 - w / 2 + 1e-6; x += w + gap) g.add(box(w, 0.5, dz, mat, x, y + 0.25, z));
}

// ---------- Doanh trại: nhà gỗ dài, mái tranh, giá giáo, khiên treo, cờ ----------
export function barracks() {
  const g = new THREE.Group(), L = 13, W = 8, H = 3.2;
  g.add(box(L + 1, 0.5, W + 1, STONE, 0, 0.25, 0));
  logWall(g, L, H, 0, W / 2 - 0.2); logWall(g, L, H, 0, -W / 2 + 0.2);
  logWall(g, W - 0.6, H, L / 2 - 0.2, 0, Math.PI / 2); logWall(g, W - 0.6, H, -L / 2 + 0.2, 0, Math.PI / 2);
  g.add(gable(L + 1.2, W + 1.6, 2.6, H + 0.5));
  g.add(box(2.2, 2.4, 0.2, DARK, 0, 1.7, W / 2 + 0.01));
  // giá giáo trước cửa
  g.add(box(3, 0.15, 0.15, WOOD_D, 4, 1.6, W / 2 + 1.2), box(0.15, 1.6, 0.15, WOOD_D, 2.6, 0.8, W / 2 + 1.2), box(0.15, 1.6, 0.15, WOOD_D, 5.4, 0.8, W / 2 + 1.2));
  for (let i = 0; i < 5; i++) { g.add(cyl(0.035, 2.6, WOOD_L, 2.8 + i * 0.6, 1.3, W / 2 + 1.25, { seg: 5 })); g.add(cone(0.07, 0.3, IRON, 2.8 + i * 0.6, 2.75, W / 2 + 1.25, 4)); }
  // khiên tròn treo tường
  [-4.5, -2.5].forEach((x) => { const s = cyl(0.55, 0.08, x < -3 ? RED : BLUE, x, 2.1, W / 2 + 0.25, { axis: "z", seg: 14 }); g.add(s); g.add(sphere(0.12, IRON, x, 2.1, W / 2 + 0.3, 6)); });
  flag(g, -L / 2 - 0.6, 0, W / 2 + 0.6, BLUE, 4.5);
  return done(g, "barracks", "doanh trại");
}

// ---------- Trường bắn: mái che, 3 bia rơm có vòng đỏ trắng, giá cung ----------
export function archeryRange() {
  const g = new THREE.Group();
  g.add(box(13, 0.2, 9, M(0xb79a68, 1), 0, 0.1, 0));
  [[-4, 3.2], [4, 3.2], [-4, -0.2], [4, -0.2]].forEach(([x, z]) => g.add(box(0.3, 3, 0.3, WOOD, x, 1.5, z)));
  g.add(gable(9, 4.6, 1.6, 3));
  g.add(box(6, 0.15, 0.15, WOOD_D, 0, 1.3, 2.6));
  for (let i = 0; i < 6; i++) { const b = new THREE.Mesh(new THREE.TorusGeometry(0.5, 0.03, 5, 12, Math.PI * 0.62), WOOD_L); b.position.set(-2.5 + i, 1.3, 2.7); b.rotation.z = -0.95; g.add(b); }
  [-4, 0, 4].forEach((x) => {
    g.add(box(0.12, 1.6, 0.12, WOOD_D, x - 0.5, 0.8, -3.8), box(0.12, 1.6, 0.12, WOOD_D, x + 0.5, 0.8, -3.8));
    g.add(cyl(0.8, 0.4, STRAW, x, 1.5, -3.7, { axis: "z", seg: 16 }));
    g.add(cyl(0.55, 0.42, WHITE, x, 1.5, -3.69, { axis: "z", seg: 16 }), cyl(0.32, 0.44, RED, x, 1.5, -3.68, { axis: "z", seg: 16 }));
  });
  flag(g, 6, 0, 4, RED, 3.5);
  return done(g, "archery range", "trường bắn");
}

// ---------- Chuồng ngựa: nhà gỗ thấp, 4 ô chuồng mở, máng cỏ, đống rơm, rào ----------
export function stable() {
  const g = new THREE.Group(), L = 13, W = 7;
  g.add(box(L, 0.2, W, M(0x8a6f4a, 1), 0, 0.1, 0));
  logWall(g, L, 2.6, 0, -W / 2 + 0.2);
  logWall(g, W - 0.6, 2.6, L / 2 - 0.2, 0, Math.PI / 2); logWall(g, W - 0.6, 2.6, -L / 2 + 0.2, 0, Math.PI / 2);
  for (let i = -1; i <= 1; i++) g.add(box(0.25, 1.4, W - 1, WOOD_D, i * 3.2, 0.7, -0.2));
  for (let i = -2; i <= 2; i++) g.add(box(0.3, 2.8, 0.3, WOOD, i * 3.2, 1.4, W / 2 - 0.2));
  g.add(gable(L + 1, W + 1.4, 2.2, 2.8, THATCH_D));
  for (let i = 0; i < 4; i++) g.add(box(2, 0.5, 0.6, WOOD_D, -4.8 + i * 3.2, 0.55, -W / 2 + 0.8), box(1.8, 0.2, 0.5, HAY, -4.8 + i * 3.2, 0.85, -W / 2 + 0.8));
  const hs = sphere(1.2, HAY, L / 2 + 1.6, 0.9, 2, 10); hs.scale.y = 0.8; g.add(hs);
  for (let x = -L / 2; x <= L / 2; x += 2.2) g.add(box(0.15, 1.2, 0.15, WOOD, x, 0.6, W / 2 + 3));
  g.add(box(L, 0.12, 0.1, WOOD_L, 0, 1, W / 2 + 3), box(L, 0.12, 0.1, WOOD_L, 0, 0.55, W / 2 + 3));
  return done(g, "stable", "chuồng ngựa");
}

// ---------- Chuồng thú: rào cọc tròn có cổng, chòi che, máng ăn có thịt, xương ----------
export function beastPen() {
  const g = new THREE.Group(), r = 6.5, n = 34;
  for (let i = 0; i < n; i++) {
    const a = (i / n) * Math.PI * 2;
    if (Math.abs(Math.atan2(Math.sin(a - Math.PI / 2), Math.cos(a - Math.PI / 2))) < 0.3) continue;   // cổng phía +z
    const h = 2 + (i % 3) * 0.25, p = cyl(0.14, h, WOOD, Math.cos(a) * r, h / 2, Math.sin(a) * r, { seg: 6 });
    g.add(p); g.add(cone(0.14, 0.35, WOOD_D, Math.cos(a) * r, h + 0.17, Math.sin(a) * r, 6));
  }
  g.add(box(2.2, 0.15, 0.15, WOOD_D, 0, 1.8, r));
  [[-2.5, -2.5], [1.5, -2.5], [-2.5, -0.5], [1.5, -0.5]].forEach(([x, z]) => g.add(box(0.2, 2.2, 0.2, WOOD_D, x, 1.1, z)));
  g.add(gable(4.8, 3, 1.2, 2.2, THATCH_D).translateX(-0.5).translateZ(-1.5));
  g.add(box(2.4, 0.4, 0.8, WOOD_D, 2.5, 0.2, 2), box(2.2, 0.15, 0.6, M(0xb5413a, 0.7), 2.5, 0.45, 2));
  for (let i = 0; i < 3; i++) g.add(cyl(0.05, 0.6, WHITE, -1 + i * 0.5, 0.06, 2.5, { axis: "x", seg: 5 }));
  g.add(box(0.8, 0.8, 0.1, WOOD_L, 1.4, 2.2, r + 0.2), sphere(0.22, M(0xd4a017, 0.8), 1.4, 2.25, r + 0.27, 8));   // biển hình móng thú
  return done(g, "beast pen", "chuồng thú");
}

// ---------- Lò rèn: nhà đá mở mặt trước, lò lửa đỏ, ống khói, đe sắt, thùng nước ----------
export function smithy() {
  const g = new THREE.Group(), L = 8, W = 6;
  g.add(box(L + 0.8, 0.4, W + 0.8, STONE_D, 0, 0.2, 0));
  g.add(box(L, 3, 0.6, STONE, 0, 1.9, -W / 2 + 0.3), box(0.6, 3, W, STONE, -L / 2 + 0.3, 1.9, 0), box(0.6, 3, W, STONE, L / 2 - 0.3, 1.9, 0));
  g.add(gable(L + 0.8, W + 1.2, 1.8, 3.4, WOOD_D));
  g.add(box(2, 1.2, 1.6, STONE_D, -2.2, 1, -1.6), box(1.2, 0.3, 1, glow(0xff5a1f, 2.2), -2.2, 1.65, -1.4));
  g.add(box(1, 4.5, 1, STONE_D, -2.2, 3.6, -2.4));
  g.add(box(0.9, 0.35, 0.4, IRON, 1.3, 1, 0.8), box(0.4, 0.6, 0.35, IRON, 1.3, 0.6, 0.8));
  g.add(cyl(0.45, 0.8, WOOD_D, 3, 0.8, 1.6, { seg: 10 }));
  for (let i = 0; i < 3; i++) g.add(box(0.08, 1, 0.08, IRON, 3.6, 2, -1 + i * 0.5));
  return done(g, "smithy", "lò rèn");
}

// ---------- Bãi xe (cấp 5): biển "BÃI XE", chòi gác có barie ----------
export function garage() {
  const g = new THREE.Group();
  g.add(box(2.6, 2.4, 2.4, WHITE, 0, 1.2, 0), box(3, 0.25, 2.8, BLUE, 0, 2.5, 0), box(1.6, 0.9, 0.05, M(0x90caf9, 0.2), 0, 1.5, 1.21));
  g.add(box(0.25, 1, 0.25, M(0xe63946, 0.6), 1.6, 0.5, 1), box(5, 0.12, 0.12, M(0xffd166, 0.6), 4.1, 1, 1));
  g.add(cyl(0.08, 3.4, IRON, -2, 1.7, 1, { seg: 6 }), box(2.4, 1, 0.08, BLUE, -2, 3.2, 1));
  const c = document.createElement("canvas"); c.width = 256; c.height = 96;
  const x = c.getContext("2d"); x.fillStyle = "#1f5fbf"; x.fillRect(0, 0, 256, 96); x.fillStyle = "#fff"; x.font = "bold 56px sans-serif"; x.textAlign = "center"; x.textBaseline = "middle"; x.fillText("BÃI XE", 128, 50);
  const tex = new THREE.CanvasTexture(c); tex.colorSpace = THREE.SRGBColorSpace;
  const sign = new THREE.Mesh(new THREE.PlaneGeometry(2.3, 0.9), new THREE.MeshBasicMaterial({ map: tex }));
  sign.position.set(-2, 3.2, 1.05); sign.userData.keep = true; g.add(sign);
  return done(g, "garage", "bãi xe");
}

// ---------- Tháp phòng thủ 3 cấp ----------
export function tower(level = 1) {
  const g = new THREE.Group(), muzzle = new THREE.Object3D();
  if (level === 1) {                                           // tháp gỗ: 4 chân, sàn, lan can, mái tranh nhọn
    const H = 6;
    [[-1, -1], [1, -1], [-1, 1], [1, 1]].forEach(([a, b]) => g.add(cyl(0.18, H, WOOD, a * 1.2, H / 2, b * 1.2, { seg: 6, rTop: 0.14 })));
    for (let y = 1.5; y < H - 1; y += 1.6) { g.add(box(2.6, 0.12, 0.12, WOOD_D, 0, y, 1.2), box(2.6, 0.12, 0.12, WOOD_D, 0, y, -1.2), box(0.12, 0.12, 2.6, WOOD_D, 1.2, y, 0), box(0.12, 0.12, 2.6, WOOD_D, -1.2, y, 0)); }
    g.add(box(3.2, 0.25, 3.2, WOOD_D, 0, H, 0));
    [[0, 1.5], [0, -1.5]].forEach(([x, z]) => g.add(box(3.2, 0.9, 0.15, WOOD, x, H + 0.55, z)));
    [[1.5, 0], [-1.5, 0]].forEach(([x, z]) => g.add(box(0.15, 0.9, 3.2, WOOD, x, H + 0.55, z)));
    [[-1, -1], [1, -1], [-1, 1], [1, 1]].forEach(([a, b]) => g.add(box(0.15, 1.8, 0.15, WOOD, a * 1.45, H + 0.9, b * 1.45)));
    g.add(cone(2.6, 1.8, THATCH, 0, H + 2.7, 0, 4).rotateY(Math.PI / 4));
    muzzle.position.set(0, H + 1.1, 0);
  } else {                                                    // tháp đá tròn có răng cưa; cấp 3 cao hơn + nỏ lớn + cờ
    const H = level === 2 ? 7.5 : 9.5, R = level === 2 ? 2 : 2.4;
    g.add(cyl(R + 0.3, 1, STONE_D, 0, 0.5, 0, { seg: 14 }));
    g.add(cyl(R, H, STONE, 0, H / 2, 0, { seg: 14, rTop: R * 0.92 }));
    for (let y = 1.6; y < H - 0.5; y += 1.4) g.add(cyl(R + 0.03, 0.12, STONE_D, 0, y, 0, { seg: 14 }));
    g.add(cyl(R * 1.15, 0.6, STONE_L, 0, H + 0.3, 0, { seg: 14 }));
    for (let i = 0; i < 10; i++) { const a = (i / 10) * Math.PI * 2; g.add(box(0.6, 0.7, 0.45, STONE_L, Math.cos(a) * R * 1.08, H + 0.95, Math.sin(a) * R * 1.08).rotateY(-a)); }
    g.add(box(0.35, 1, 0.1, DARK, 0, H * 0.6, R * 0.93), box(0.35, 1, 0.1, DARK, R * 0.93, H * 0.4, 0).rotateY(Math.PI / 2));
    g.add(box(1, 1.8, 0.2, DARK, 0, 1, R + 0.02));
    if (level === 3) {
      const bal = new THREE.Group();                           // nỏ lớn trên đỉnh
      bal.add(box(2.4, 0.18, 0.25, WOOD_D, 0, 0, 0), box(0.25, 0.18, 2.2, WOOD_D, 0.4, 0.05, 0), box(0.4, 0.5, 0.4, WOOD, -0.6, -0.3, 0));
      bal.add(cyl(0.03, 2.2, M(0xeeeeee, 0.5), 0.9, 0.08, 0, { axis: "z", seg: 4 }));
      bal.position.set(0, H + 1.2, 0);
      g.add(bal);
      flag(g, -R * 0.8, H + 0.6, -R * 0.4, BLUE, 3);
    }
    muzzle.position.set(0, H + 1.3, 0);
  }
  g.add(muzzle);
  g.userData.muzzle = muzzle;
  return done(g, "tower", ["", "tháp gỗ", "tháp đá", "tháp nỏ lớn"][level]);
}

// ---------- Đoạn tường dài len (theo trục x) 3 cấp ----------
export function wallPiece(level = 1, len = 4, seed = 1) {
  const g = new THREE.Group(), R = rng(seed);
  if (level === 1) {                                           // rào cọc gỗ nhọn
    const n = Math.max(2, Math.round(len / 0.5));
    for (let i = 0; i < n; i++) {
      const x = -len / 2 + (i + 0.5) * (len / n), h = 3 + R() * 0.4;
      g.add(cyl(0.22, h, i % 2 ? WOOD : WOOD_D, x, h / 2, 0, { seg: 6 }), cone(0.22, 0.5, WOOD_D, x, h + 0.25, 0, 6));
    }
    g.add(box(len, 0.2, 0.12, WOOD_D, 0, 1.2, 0.25), box(len, 0.2, 0.12, WOOD_D, 0, 2.3, 0.25));
  } else {
    const H = level === 2 ? 3.2 : 4.2, T = level === 2 ? 1.2 : 2;
    g.add(box(len, H, T, STONE, 0, H / 2, 0));
    for (let y = 0.6; y < H; y += 0.6) g.add(box(len + 0.02, 0.06, T + 0.02, STONE_D, 0, y, 0));
    crenels(g, len, H, T / 2 - 0.25, STONE_L);
    if (level === 3) { crenels(g, len, H, -T / 2 + 0.25, STONE_L); g.add(box(len, 0.3, T + 0.4, STONE_D, 0, 0.15, 0)); }
  }
  return done(g, "wall", ["", "rào gỗ", "tường đá", "tường đá dày"][level]);
}

// ---------- Cổng (mở cho quân mình đi qua) rộng width ----------
export function gate(level = 1, width = 8) {
  const g = new THREE.Group(), side = level === 1 ? 0.6 : 1.6, H = level === 1 ? 4.2 : level === 2 ? 5 : 6;
  [-1, 1].forEach((s) => {
    const x = s * (width / 2 + side / 2);
    if (level === 1) { g.add(cyl(0.35, H, WOOD_D, x, H / 2, 0, { seg: 8 })); }
    else { g.add(box(side, H, level === 2 ? 1.6 : 2.4, STONE, x, H / 2, 0)); crenels(g, side, H, 0, STONE_L, 0.45, 0.2, level === 2 ? 1.6 : 2.4); }
  });
  if (level === 1) g.add(box(width + 1.4, 0.4, 0.4, WOOD, 0, H - 0.4, 0));
  else g.add(box(width + 0.2, 1.2, level === 2 ? 1.4 : 2.2, STONE_D, 0, H - 0.6, 0));
  flag(g, -width / 2 - side / 2, H, 0, BLUE, 2.2); flag(g, width / 2 + side / 2, H, 0, BLUE, 2.2);
  return done(g, "gate", ["", "cổng gỗ", "cổng đá", "cổng thành"][level]);
}

// ---------- Đồ thêm cho nhà chính theo cấp (đặt chung gốc với nhà chính 16 x 10) ----------
export function hallDecor(level = 1) {
  const g = new THREE.Group();
  if (level >= 2) [[-9.5, 6.5], [9.5, 6.5]].forEach(([x, z]) => flag(g, x, 0, z, BLUE, 5));                     // cờ trước sân
  if (level >= 3) { g.add(box(20, 1, 0.8, STONE, 0, 0.5, -6.8), box(0.8, 1, 13, STONE, -10.2, 0.5, 0), box(0.8, 1, 13, STONE, 10.2, 0.5, 0)); }   // bờ tường đá thấp
  if (level >= 4) [[-10.2, -6.8], [10.2, -6.8], [-10.2, 6.5], [10.2, 6.5]].forEach(([x, z]) => {                // 4 tháp góc
    g.add(cyl(1.2, 7, STONE, x, 3.5, z, { seg: 10 }), cone(1.6, 2.4, M(0x8e2b2b, 0.8), x, 8.2, z, 10));
  });
  if (level >= 5) { g.add(cyl(0.9, 3, STONE_L, 0, 9.6, 0, { seg: 10 }), cone(1.3, 3.2, GOLD, 0, 12.7, 0, 10), sphere(0.35, GOLD, 0, 14.5, 0, 8)); }   // chóp vàng
  return done(g, "hall decor", "trang trí nhà chính");
}

// ---------- Giàn giáo khi đang xây ----------
export function scaffold(w, d, h) {
  const g = new THREE.Group();
  [[-1, -1], [1, -1], [-1, 1], [1, 1]].forEach(([a, b]) => g.add(box(0.15, h, 0.15, WOOD_L, a * w / 2, h / 2, b * d / 2)));
  for (let y = 1; y < h; y += 1.5) {
    g.add(box(w, 0.1, 0.1, WOOD_L, 0, y, d / 2), box(w, 0.1, 0.1, WOOD_L, 0, y, -d / 2), box(0.1, 0.1, d, WOOD_L, w / 2, y, 0), box(0.1, 0.1, d, WOOD_L, -w / 2, y, 0));
  }
  return done(g, "scaffold", "giàn giáo");
}
