// Rừng sồi (vùng phía tây): sồi tán rộng nhiều cỡ (sồi già to, sồi trung, sồi non), bụi thấp, khúc gỗ đổ, nấm; vạt rậm xen trảng trống.
//   import { oakForest } from "./lib3d/oakforest.js";
//   const f = oakForest({ heightAt, slopeAt, area: [x0, x1, z0, z1], density: (x, z) => 0..1, avoid: (x, z) => bool, trees: 3200, queue, onTree });
//   scene.add(f.group); mỗi khung: f.update(controls.target, dt) (ô gần chỗ máy quay nhìn vẽ bản chi tiết, ô xa bản nhẹ)
//   Mỗi cây sồi có 1 vật rỗng (proxy: vị trí, userData.trunkRadius, setAmount) -> onTree(proxy) khi ô dựng xong: chặt được
//     (gather.js addNode("tree", proxy)); proxy có khối trụ ẩn để bấm chuột trúng. Hết gỗ: gather xoay ngã / hạ proxy -> f.update chép
//     vào hình vẽ hàng loạt; proxy bị gỡ khỏi cảnh -> cây mất.
//   f.spots: [[x, z, r]] gốc cây (chặn lưới đường đi) · f.near(x, z) -> khoảng cách tới gốc cây gần nhất (m)
// Mỗi ô chunk m: mỗi loại 1 khối vẽ hàng loạt (InstancedMesh) bản chi tiết + 1 bản nhẹ (chunkfield.js).
import { THREE } from "../../lib3d/core.js";
import { rng } from "../../lib3d/nature.js";
import { makeNoise, colored, at, mergeGeos, PROTOS } from "../../lib3d/terrain.js";
import { skin, treeSkin } from "../../lib3d/treetex.js";
import { leafCardTexture } from "../../lib3d/bigtree.js";
import { chunkField } from "../../lib3d/chunkfield.js";

const UP = new THREE.Vector3(0, 1, 0);
// đoạn cành từ a theo hướng dir dài L, bán kính r0 -> r1
function limb(a, dir, L, r0, r1, color, seg = 5) {
  const g = new THREE.CylinderGeometry(r1, r0, L, seg, 1, true).translate(0, L / 2, 0);
  g.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(UP, dir.clone().normalize())).translate(a.x, a.y, a.z);
  return skin(colored(g, color), "bark");
}
// Sồi: thân to ngắn gốc loe phủ rêu, 3-4 cành chính vươn xiên rộng, tán xoè rộng hơn cao do nhiều chùm lá dẹt
// (chùm dưới sẫm, trên sáng) đặt ở đầu cành + giữa + ngọn -> ~280 tam giác
function oakGeo(R) {
  const parts = [], bark = 0x4a3c2e, H = 3.6 + R() * 0.8;
  parts.push(skin(colored(at(new THREE.CylinderGeometry(0.66, 1.05, 1.0, 7, 1, true), 0, 0.4, 0), 0x3f4a2c), "bark"));   // gốc loe rêu
  parts.push(skin(colored(at(new THREE.CylinderGeometry(0.5, 0.68, H, 7, 1, true), 0, H / 2 + 0.4, 0), bark), "bark"));
  const top = H + 0.3, n = 3 + Math.floor(R() * 2), ends = [];
  for (let k = 0; k < n; k++) {
    const a = (k / n) * Math.PI * 2 + R() * 0.8, el = 0.45 + R() * 0.35, L = 3.4 + R() * 1.4;
    const dir = new THREE.Vector3(Math.cos(a) * Math.cos(el), Math.sin(el), Math.sin(a) * Math.cos(el));
    const from = new THREE.Vector3(0, top - R() * 0.8, 0);
    parts.push(limb(from, dir, L, 0.34, 0.14, bark));
    ends.push(from.clone().addScaledVector(dir, L));
  }
  parts.push(limb(new THREE.Vector3(0, top - 0.2, 0), new THREE.Vector3((R() - 0.5) * 0.3, 1, (R() - 0.5) * 0.3), 3.2, 0.3, 0.12, bark));   // ngọn
  const clumps = [...ends.map((e) => [e.x, e.y + 0.6, e.z, 3.0 + R() * 0.7]), [0, top + 3.6, 0, 3.5 + R() * 0.5]];
  for (let k = 0; k < 5; k++) {                                            // chùm lấp chỗ trống giữa các cành
    const a = R() * Math.PI * 2, d = 1.5 + R() * 2.2;
    clumps.push([Math.cos(a) * d, top + 1.2 + R() * 2.2, Math.sin(a) * d, 2.5 + R() * 0.7]);
  }
  const yMin = Math.min(...clumps.map((c) => c[1])), yMax = Math.max(...clumps.map((c) => c[1]));
  const dark = new THREE.Color(0x1c3014), lite = new THREE.Color(0x2f4a20), c = new THREE.Color();   // lõi tán sẫm (tấm lá phủ ngoài)
  clumps.forEach(([x, y, z, r], k) => {
    c.copy(dark).lerp(lite, (y - yMin) / (yMax - yMin || 1) * 0.8 + R() * 0.2);
    parts.push(skin(colored(at(new THREE.IcosahedronGeometry(r * 0.78, 0).scale(1, 0.66, 1).rotateY(k * 1.3).rotateX((R() - 0.5) * 0.5), x, y, z), c.getHex()), "leaf"));
  });
  return { solid: mergeGeos(parts), cards: cardsGeo(R, clumps, yMin, yMax) };
}
// Tấm lá (ảnh chùm lá thật, nền trong suốt) phủ quanh mặt các chùm lá: pháp tuyến = hướng từ tâm chùm ra (sáng như mặt khối tán, không như tấm phẳng)
function cardsGeo(R, clumps, yMin, yMax) {
  const pos = [], nor = [], uv = [], col = [], q = new THREE.Quaternion(), e = new THREE.Euler(), v = new THREE.Vector3(), d = new THREE.Vector3();
  const C = [[-0.5, -0.5, 0, 0], [0.5, -0.5, 1, 0], [0.5, 0.5, 1, 1], [-0.5, -0.5, 0, 0], [0.5, 0.5, 1, 1], [-0.5, 0.5, 0, 1]];
  for (const [x, y, z, r] of clumps) {
    const n = Math.round(r * r * 2.4);
    for (let k = 0; k < n; k++) {
      d.set(R() * 2 - 1, R() * 1.6 - 0.45, R() * 2 - 1).normalize();          // hướng ra ngoài, lệch lên trên (đỉnh tán kín hơn đáy)
      const s = 2.4 + R() * 1.3, f = 0.7 + R() * 0.3, cx = x + d.x * r * f, cy = y + d.y * r * 0.62 * f, cz = z + d.z * r * f;
      q.setFromEuler(e.set(R() * 6.28, R() * 6.28, R() * 6.28));
      const li = 0.62 + 0.38 * ((cy - yMin) / (yMax - yMin + 3)) + 0.12 * Math.max(0, d.y) + (R() - 0.5) * 0.12;   // dưới sẫm, trên sáng
      for (const [a, b, u, w] of C) {
        v.set(a * s, b * s, 0).applyQuaternion(q);
        pos.push(cx + v.x, cy + v.y, cz + v.z); nor.push(d.x, d.y, d.z); uv.push(u, w); col.push(li * 0.92, li, li * 0.86);
      }
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute("normal", new THREE.Float32BufferAttribute(nor, 3));
  g.setAttribute("uv", new THREE.Float32BufferAttribute(uv, 2));
  g.setAttribute("color", new THREE.Float32BufferAttribute(col, 3));
  return g;
}
// bản nhẹ (ở xa): thân 3 mặt + 2 khối tán dẹt
function oakLite(R) {
  return mergeGeos([
    colored(at(new THREE.CylinderGeometry(0.45, 0.8, 5, 3, 1, true), 0, 2.5, 0), 0x4a3c2e),
    colored(at(new THREE.IcosahedronGeometry(1, 0).scale(6.2, 3.0, 6.2).rotateY(R()), 0, 7.4, 0), 0x1f3a16),
    colored(at(new THREE.IcosahedronGeometry(1, 0).scale(4.0, 2.4, 4.0), 0.4, 9.4, -0.3), 0x2b4a1c),
  ]);
}
// Bụi rừng: 3 khối lá dẹt màu ô liu sẫm (dưới tán)
function bushGeo(R) {
  return mergeGeos([[0, 0.6, 0, 1.1], [0.8, 0.5, 0.4, 0.8], [-0.6, 0.45, -0.5, 0.75]].map(([x, y, z, r], k) =>
    skin(colored(at(new THREE.IcosahedronGeometry(r, 0).scale(1.2, 0.75, 1.1).rotateY(k + R()), x, y, z), [0x3a5a2c, 0x46683a, 0x324f27][k]), "leaf")));
}
// Nấm: cụm 3-5 cây nấm mũ đỏ đốm trắng / nâu mọc quanh gốc, khúc gỗ mục
function mushroomGeo(R) {
  const parts = [];
  for (let k = 0; k < 4; k++) {
    const a = R() * 6.28, d = R() * 0.5, h = 0.12 + R() * 0.18, red = R() < 0.5;
    parts.push(colored(at(new THREE.CylinderGeometry(0.03, 0.04, h, 5), Math.cos(a) * d, h / 2, Math.sin(a) * d), 0xe8e0cc));
    parts.push(colored(at(new THREE.SphereGeometry(0.1 + R() * 0.06, 6, 3, 0, Math.PI * 2, 0, Math.PI / 2).scale(1, 0.7, 1), Math.cos(a) * d, h, Math.sin(a) * d), red ? 0xb83a26 : 0x8a5a34));
  }
  return mergeGeos(parts);
}

export function oakForest({ heightAt, slopeAt = () => 0, area, density = () => 1, avoid = () => false, trees = 4200, bushes = 2200, logs = 160, mushrooms = 260, seed = 23, chunk = 100, nearR = 170, queue = null, onTree = () => {}, onBuilt = () => {} } = {}) {
  const R = rng(seed), N = makeNoise(seed + 5), [x0, x1, z0, z1] = area, spots = [];
  const oak = () => { const o = oakGeo(R); return { near: o.solid, lite: oakLite(R), cards: o.cards, cast: true, tree: true }; };
  const KINDS = {
    oak0: oak(), oak1: oak(), oak2: oak(),
    bush: { near: bushGeo(R), small: true }, log: { near: PROTOS.log() }, shroom: { near: mushroomGeo(R), small: true },
  };
  const mat = treeSkin(new THREE.MeshLambertMaterial({ vertexColors: true }), { bark: 1.4, leaf: 1.6 });
  const matLite = new THREE.MeshLambertMaterial({ vertexColors: true });
  const tex = leafCardTexture("oval");
  const matCard = new THREE.MeshLambertMaterial({ map: tex, vertexColors: true, alphaTest: 0.45, side: THREE.DoubleSide });
  matCard.onBeforeCompile = (sh) => {                                      // 2 mặt tấm lá sáng như nhau (pháp tuyến khối tán)
    sh.fragmentShader = sh.fragmentShader.replace("#include <normal_fragment_begin>", THREE.ShaderChunk.normal_fragment_begin.replace("normal *= faceDirection;", ""));
  };
  matCard.customProgramCacheKey = () => "oak-card";
  const cardDepth = new THREE.MeshDepthMaterial({ depthPacking: THREE.RGBADepthPacking, map: tex, alphaTest: 0.45, side: THREE.DoubleSide });
  const field = chunkField({ kinds: KINDS, mats: { solid: mat, lite: matLite, card: matCard, cardDepth }, chunk, nearR, queue, onTree, onBuilt, name: "oak-forest" });
  // ô lưới 6 m để dò chỗ trống nhanh
  const G = new Map(), gk = (x, z) => `${Math.floor(x / 6)},${Math.floor(z / 6)}`;
  const near = (x, z) => {
    let d = Infinity;
    for (let i = -2; i <= 2; i++) for (let k = -2; k <= 2; k++) for (const [sx, sz, sr] of G.get(`${Math.floor(x / 6) + i},${Math.floor(z / 6) + k}`) ?? []) d = Math.min(d, Math.hypot(x - sx, z - sz) - sr);
    return d;
  };
  const addSpot = (x, z, r) => { spots.push([x, z, r]); const key = gk(x, z); if (!G.has(key)) G.set(key, []); G.get(key).push([x, z, r]); };
  const ok = (x, z) => x > x0 && x < x1 && z > z0 && z < z1 && !avoid(x, z) && slopeAt(x, z) < 0.55;
  const put = (kind, x, z, s) => field.put(kind, { x, y: heightAt(x, z), z, s, ry: R() * 6.28 });
  // sồi: đám rậm (nhiễu) xen trảng thưa; cây to cách xa nhau hơn, cây non chen vào khe
  for (let i = 0, n = 0; i < trees * 10 && n < trees; i++) {
    const x = x0 + R() * (x1 - x0), z = z0 + R() * (z1 - z0);
    const k = density(x, z) * (0.25 + 0.75 * THREE.MathUtils.smoothstep(N.fbm(x / 110, z / 110, 3), -0.5, 0.1));
    if (R() > k || !ok(x, z)) continue;
    const s = R() < 0.18 ? 1.45 + R() * 0.45 : R() < 0.3 ? 0.7 + R() * 0.2 : 1.05 + R() * 0.35;
    if (near(x, z) < 3.4 * s) continue;
    n++;
    put(`oak${Math.floor(R() * 3)}`, x, z, s);
    addSpot(x, z, 0.55 * s);
  }
  for (let i = 0, n = 0; i < bushes * 6 && n < bushes; i++) {          // bụi: dưới tán, mép trảng
    const x = x0 + R() * (x1 - x0), z = z0 + R() * (z1 - z0);
    if (R() > density(x, z) || !ok(x, z) || near(x, z) < 1.2) continue;
    n++; put("bush", x, z, 0.9 + R() * 1.1);
  }
  for (let i = 0, n = 0; i < logs * 8 && n < logs; i++) {               // khúc gỗ đổ
    const x = x0 + R() * (x1 - x0), z = z0 + R() * (z1 - z0);
    if (R() > density(x, z) || !ok(x, z) || near(x, z) < 3) continue;
    n++; put("log", x, z, 0.9 + R() * 0.6); addSpot(x, z, 1.2);
  }
  for (let i = 0, n = 0; i < mushrooms * 6 && n < mushrooms; i++) {     // nấm: sát gốc cây
    const x = x0 + R() * (x1 - x0), z = z0 + R() * (z1 - z0), d = near(x, z);
    if (d < 0.3 || d > 2.5 || !ok(x, z)) continue;
    n++; put("shroom", x, z, 0.8 + R() * 0.8);
  }

  field.start();
  return { group: field.group, spots, near, update: field.update, materials: [mat, matLite, matCard] };
}
