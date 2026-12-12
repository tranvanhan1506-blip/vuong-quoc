// Thư viện CẢNG BIỂN cổ trang (cảng "Tinh Hải" - kiểu Loạn Tinh Hải): quảng trường lát đá cuối đường, cổng chào chữ Hán,
// lầu tháp + đại điện quanh quảng trường, dãy nhà ven biển trên bệ đá (quay mặt ra biển), cột đèn lồng, cầu tàu gỗ chạy ra biển.
// Biển ở phía +x, đường bộ tới từ phía -x. Đơn vị mét.
//   import { createHarbor } from "./lib3d/harbor.js";
//   const hb = createHarbor({ heightAt, level: -1.5, shoreX: (z) => 1360, at: [1235, 0], piers: [-40, 0, 40], queue, onBuilt });
//   scene.add(hb.group)
//   hb.piers: [{ a: {x,z}, b: {x,z}, hw, y }] -> land.addDeck(a, b, hw, y, y) + nav.unblock (quân đi được trên cầu tàu)
//   hb.docks: [[x, z, yaw], ...] chỗ neo thuyền 2 bên đầu cầu tàu · hb.blocks: [[x, z, w, d, rot], ...] chân nhà / lầu (chặn lưới đường đi)
//   hb.contains(x, z, pad) -> trong khu cảng (cọ, bụi tránh ra) · hb.solids: [[x, z, r]] chân cổng, cột đèn
import { THREE, mergeStatic } from "../../lib3d/core.js";
import { rng } from "../../lib3d/nature.js";
import { house, hall, pagoda, terrace, mergeBuildings } from "../../lib3d/kientruc.js";
import { gate } from "../../lib3d/scenery.js";
import { pier } from "../../lib3d/boats.js";
import { teleportArray } from "./islands.js";

const lampMat = () => new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.8 });
function paint(geo, color) {
  const n = geo.attributes.position.count, c = new THREE.Color(color), a = new Float32Array(n * 3);
  for (let i = 0; i < n; i++) a.set([c.r, c.g, c.b], i * 3);
  geo.setAttribute("color", new THREE.BufferAttribute(a, 3));
  if (!geo.attributes.uv) geo.setAttribute("uv", new THREE.BufferAttribute(new Float32Array(n * 2), 2));
  return geo;
}
// cột đèn lồng đá: chân đá, trụ, mũ mái nhỏ, đèn lồng đỏ treo
export function lanternPost({ h = 3.2 } = {}) {
  const g = new THREE.Group(), m = lampMat();
  const add = (geo, color, x, y, z) => { const o = new THREE.Mesh(paint(geo, color), m); o.position.set(x, y, z); g.add(o); };
  add(new THREE.BoxGeometry(0.7, 0.4, 0.7), 0x8a8780, 0, 0.2, 0);
  add(new THREE.CylinderGeometry(0.13, 0.16, h, 6), 0x3a2a1e, 0, h / 2 + 0.4, 0);
  add(new THREE.BoxGeometry(1.2, 0.1, 0.12), 0x3a2a1e, 0.3, h + 0.2, 0);
  add(new THREE.SphereGeometry(0.3, 8, 6).scale(1, 1.3, 1), 0xd8322a, 0.75, h - 0.25, 0);
  add(new THREE.ConeGeometry(0.42, 0.3, 4), 0x2a2a2e, 0.75, h + 0.15, 0);
  mergeStatic(g);
  return g;
}

export function createHarbor({ heightAt, level = -1.5, shoreX, at = [1235, 0], plaza = [52, 60], piers: PZ = [-40, 0, 40], pierLen = 66, seed = 7, queue = null, onBuilt = () => {} } = {}) {
  const R = rng(seed), group = new THREE.Group(), [cx, cz] = at, [pw, pd] = plaza;
  const piers = [], docks = [], blocks = [], solids = [];
  const maxH = (x, z, w, d) => { let m = -Infinity, n = Infinity; for (let i = -1; i <= 1; i++) for (let k = -1; k <= 1; k++) { const y = heightAt(x + (i * w) / 2, z + (k * d) / 2); m = Math.max(m, y); n = Math.min(n, y); } return [m, n]; };
  // ---------- quảng trường: bệ đá phẳng (mặt trên cao hơn chỗ cao nhất 0,3 m) ----------
  const [pTop, pLow] = maxH(cx, cz, pw, pd), py = pTop + 0.3;
  const base = terrace({ w: pw, d: pd, h: py - pLow + 1.2 }); base.position.set(cx, py, cz); group.add(base);
  // bậc lên quảng trường ở 4 mặt (dốc đá thấp)
  // cổng chào cuối đường (mép tây), đường đi xuyên qua dọc x
  const gt = gate({ span: 12, height: 8, text: "星 海" }); mergeStatic(gt);
  gt.position.set(cx - pw / 2 + 3, py, cz); gt.rotation.y = Math.PI / 2; group.add(gt);
  for (const s of [-1, 1]) solids.push([gt.position.x, cz + s * 6, 1.3]);
  // lầu tháp "Tinh Hải Lâu" góc đông nam, đại điện "星海閣" phía bắc quay mặt vào quảng trường
  const builds = [];
  const pg = pagoda({ floors: 5, width: 7 }); pg.position.set(cx + pw / 2 - 9, py, cz - pd / 2 + 9); builds.push(pg);
  const hl = hall({ level: 4, text: "星 海 閣" }); hl.rotation.y = Math.PI; hl.scale.setScalar(0.9);
  // đại điện đứng ngoài mép bắc quảng trường trên bệ riêng
  const hz = cz + pd / 2 + 16, [hTop, hLow] = maxH(cx, hz, 40, 28), hy = Math.max(hTop, py) + 0.2;
  const ht = terrace({ w: 42, d: 30, h: hy - hLow + 1.2 }); ht.position.set(cx, hy, hz); group.add(ht);
  hl.position.set(cx, hy, hz); builds.push(hl);
  // giữa quảng trường: trận truyền tống nhỏ (đi các đảo)
  const arr = teleportArray({ r: 5.5, seed: 9 }); arr.position.set(cx + 4, py, cz); group.add(arr); solids.push([arr.position.x, cz, 7.5]);
  // cột đèn quanh quảng trường
  for (let k = 0; k < 6; k++) for (const s of [-1, 1]) {
    const l = lanternPost(); l.position.set(cx - pw / 2 + 8 + k * ((pw - 16) / 5), py, cz + s * (pd / 2 - 1.5)); l.rotation.y = s > 0 ? -Math.PI / 2 : Math.PI / 2;
    if (Math.abs(l.position.x - pg.position.x) < 8 && s < 0) continue;
    group.add(l); solids.push([l.position.x, l.position.z, 0.5]);
  }
  // ---------- dãy nhà ven biển (2 bên quảng trường, |z| tới ~115), quay mặt ra biển (+x), mỗi nhà trên bệ đá riêng ----------
  for (const s of [-1, 1]) for (let row = 0; row < 3; row++) for (let col = 0; col < 4; col++) {
    const z = cz + s * (pd / 2 + 30 + row * 22) + (R() - 0.5) * 7, x = cx - pw / 2 - 4 + col * 24 + row * 8 * s + (R() - 0.5) * 8;   // so le, lệch, có lối giữa các nhà
    if (s > 0 && row === 0 && Math.abs(x - cx) < 26) continue;           // chỗ đại điện
    if (R() < 0.22) continue;
    if (heightAt(x + 6, z) < level + 1.4) continue;                      // sát nước: bỏ
    const h = house({ bays: 2 + Math.floor(R() * 2), floors: R() < 0.45 ? 2 : 1, seed: Math.floor(R() * 999) });
    const [w, d] = h.userData.foot ?? [10, 8], [top, low] = maxH(x, z, d + 1, w + 1);
    const y = top + 0.15;
    if (y - low > 0.4) { const t = terrace({ w: d + 1.2, d: w + 1.2, h: y - low + 0.8 }); t.position.set(x, y, z); group.add(t); }
    const ry = Math.PI / 2 + (R() < 0.3 ? s * Math.PI / 2 : 0) + (R() - 0.5) * 0.25;   // phần lớn quay ra biển, vài nhà quay vào lối đi
    h.position.set(x, y, z); h.rotation.y = ry; builds.push(h);
    blocks.push([x, z, w, d, ry]);
  }
  blocks.push([pg.position.x, pg.position.z, 10, 10, 0], [cx, hz, 40, 28, 0]);
  // ---------- cầu tàu ----------
  for (const z of PZ) {
    const x0 = shoreX(z) - 30, y = level + 1.6;
    const p = pier({ len: pierLen, w: 4.5, h: 1.6, seed: 11 + z }); p.position.set(x0, level, z); group.add(p);
    piers.push({ a: { x: x0 - 4, z }, b: { x: x0 + pierLen, z }, hw: 2.25, y: y + 0.07 });
    for (const s of [-1, 1]) docks.push([x0 + pierLen - 10 - R() * 14, z + s * 7.5, (R() - 0.5) * 0.15], [x0 + pierLen + 14, z + s * 9, Math.PI / 2 * s + (R() - 0.5) * 0.3]);
  }
  const done = () => { const merged = mergeBuildings(builds); group.add(merged); onBuilt(merged); };
  queue ? queue.add(done, cx, cz) : done();
  group.userData = { en: "harbor", vi: "cảng Tinh Hải" };
  const X0 = cx - pw / 2 - 12, X1 = Math.max(...PZ.map((z) => shoreX(z) - 30 + pierLen + 30)), Z = pd / 2 + 34 + 2 * 19 + 14;
  return {
    group, piers, docks, blocks, solids, plazaY: py,
    update(t) { arr.userData.update(t); },
    contains: (x, z, pad = 0) => x > X0 - pad && x < X1 + pad && Math.abs(z - cz) < Z + pad,
  };
}
