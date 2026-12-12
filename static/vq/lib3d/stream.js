// Bờ đá cho suối chảy trong khe (khe + mặt nước do terrain.js khoét: createTerrain({ river: points, riverShape: { w, ... } })):
// đá tảng chen nhau dọc 2 bờ (trụ đá thấp có rêu - scenery.js cliff, ít mặt), vài hòn nhô giữa dòng có bọt trắng quanh chân.
//   import { streamBanks } from "./lib3d/stream.js";
//   const banks = streamBanks({ points, heightAt, w: 4, bank: 7, level: (t) => mựcNước, skip: (x, z) => gần cầu? });
//   rocks: 0..1 tỉ lệ chỗ có đá dọc bờ (0,85 = bờ đá dày; 0,1 = bờ cỏ, lác đác vài hòn thấp), low: đá thấp (không dựng tới miệng khe)
//   scene.add(banks.group); banks.near(x, z) -> khoảng cách tới tim suối (để cây cỏ / trụ đá tránh, dồn bụi ven suối)
// Gộp theo ô chunk x chunk m: mỗi ô vài lệnh vẽ, ô ngoài khung hình bỏ qua.
import { THREE, mergeStatic } from "../../lib3d/core.js";
import { rng } from "../../lib3d/nature.js";
import { cliff } from "../../lib3d/scenery.js";

let foamTex = null;
function foamTexture() {                                          // vòng bọt trắng loang lổ (trong suốt ở giữa + ngoài rìa)
  if (foamTex) return foamTex;
  const S = 128, c = Object.assign(document.createElement("canvas"), { width: S, height: S }), g = c.getContext("2d"), R = rng(17);
  for (let k = 0; k < 260; k++) {
    const a = R() * Math.PI * 2, d = S * (0.3 + R() * 0.17), r = 2 + R() * 6;
    const x = S / 2 + Math.cos(a) * d, y = S / 2 + Math.sin(a) * d, q = g.createRadialGradient(x, y, 0, x, y, r);
    q.addColorStop(0, `rgba(240,245,240,${0.35 + R() * 0.4})`); q.addColorStop(1, "rgba(240,245,240,0)");
    g.fillStyle = q; g.fillRect(x - r, y - r, r * 2, r * 2);
  }
  foamTex = new THREE.CanvasTexture(c);
  foamTex.colorSpace = THREE.SRGBColorSpace;
  return foamTex;
}

export function streamBanks({ points, heightAt, w = 4, bank = 7, level = () => 0, seed = 3, chunk = 160, skip = () => false, gap = 4.5, mid = 22, rocks = 0.85, low = false, queue = null, onBuilt = () => {} } = {}) {
  const R = rng(seed), group = new THREE.Group();
  const curve = new THREE.CatmullRomCurve3(points.map(([x, z]) => new THREE.Vector3(x, 0, z)));
  const L = curve.getLength(), n = Math.ceil(L / 2), S = curve.getSpacedPoints(n);
  const parts = new Map(), foam = new Map();
  const part = (M, x, z) => { const k = `${Math.floor(x / chunk)},${Math.floor(z / chunk)}`; if (!M.has(k)) M.set(k, new THREE.Group()); return M.get(k); };
  const foamMat = new THREE.MeshBasicMaterial({ map: foamTexture(), transparent: true, depthWrite: false, fog: true });
  const at = (s) => {                                             // điểm + hướng ngang tại quãng s (m) dọc suối
    const i = Math.min(n - 1, Math.max(0, Math.round(s / 2))), a = S[i], b = S[Math.min(n, i + 1)], l = Math.hypot(b.x - a.x, b.z - a.z) || 1;
    return { x: a.x, z: a.z, nx: -(b.z - a.z) / l, nz: (b.x - a.x) / l, t: i / n };
  };
  // đá: ghi lại thông số (rút số ngẫu nhiên ngay cho dáng cố định), dựng hình theo từng ô sau (queue: dựng dần, gần máy quay trước)
  const rock = (x, z, r, h, y) => {
    const o = { x, y, z, r, h, seed: Math.floor(R() * 1e4), lean: [(R() - 0.5) * r * 1.2, (R() - 0.5) * r * 1.2], sz: 0.6 + R() * 0.5, ry: R() * Math.PI * 2 };
    const k = `${Math.floor(x / chunk)},${Math.floor(z / chunk)}`;
    if (!parts.has(k)) parts.set(k, []);
    parts.get(k).push(o);
  };
  const buildChunk = (list) => {
    const g = new THREE.Group();
    for (const o of list) {
      const m = cliff({ r: o.r, h: o.h, seed: o.seed, lean: o.lean, seg: 10, step: Math.max(1, o.h / 3) });
      m.scale.set(1, 1, o.sz);                                    // dẹt bớt 1 chiều
      m.position.set(o.x, o.y, o.z); m.rotation.y = o.ry;
      g.add(m);
    }
    mergeStatic(g);
    const made = [...g.children];
    group.add(...made); group.updateMatrixWorld(true);
    made.forEach((m) => onBuilt(m));
  };
  const spots = [];
  // 2 bờ: đá tảng cao thấp chen nhau, chân cắm xuống mép nước
  for (let s = 0; s < L; s += gap * (0.6 + R() * 0.8)) {
    const p = at(s);
    for (const side of [-1, 1]) {
      if (R() > rocks) continue;                                  // chừa chỗ trống (bờ đất, cỏ, dương xỉ)
      const off = w + 0.3 + R() * 2.5, x = p.x + p.nx * off * side, z = p.z + p.nz * off * side;
      if (skip(x, z)) continue;
      const y = level(p.t) - 0.6, rim = heightAt(p.x + p.nx * (w + bank) * side, p.z + p.nz * (w + bank) * side);   // miệng khe
      const h = low ? 0.9 + R() * 0.9 : Math.max(1.4, (rim - y) * (R() < 0.3 ? 1.1 : 0.45 + R() * 0.5));   // đá cao tới miệng khe thành vách, xen hòn thấp (low: hòn thấp nằm ven bờ)
      const r = 1 + h * (0.45 + R() * 0.4);                                        // bè ra theo độ cao: tảng đá, không thành cột
      rock(x + p.nx * side * r * 0.4, z + p.nz * side * r * 0.4, r, h, y);
      spots.push([x, z]);
    }
  }
  // giữa dòng: hòn đá nhô lên + vòng bọt quanh chân
  for (let s = mid * 0.5; s < L; s += mid * (0.6 + R() * 0.8)) {
    const p = at(s), off = (R() - 0.5) * w, x = p.x + p.nx * off, z = p.z + p.nz * off;
    if (skip(x, z)) continue;
    const r = 0.6 + R() * 0.8, y = level(p.t);
    rock(x, z, r, 0.8 + R() * 0.9, y - 0.5);
    const f = new THREE.Mesh(new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2), foamMat);
    f.scale.set(r * 4.2, 1, r * 4.2 * (1.3 + R() * 0.4)); f.rotation.y = Math.atan2(p.nx, p.nz);   // kéo dài xuôi dòng
    f.position.set(x, y + 0.04, z);
    part(foam, x, z).add(f);
  }
  for (const list of parts.values()) { const cx = list.reduce((a, o) => a + o.x, 0) / list.length, cz = list.reduce((a, o) => a + o.z, 0) / list.length; if (queue) queue.add(() => buildChunk(list), cx, cz); else buildChunk(list); }
  for (const g of foam.values()) { mergeStatic(g); g.children.forEach((m) => { m.renderOrder = 2; m.userData.noCast = true; }); group.add(...g.children); }
  // khoảng cách tới tim suối: chia dải điểm theo ô 32 m, chỉ xét ô quanh (x, z); xa hơn 64 m thì trả Infinity (gọi hàng chục nghìn lần lúc trồng cây)
  const C = 32, cells = new Map();
  S.forEach((q) => { const k = `${Math.floor(q.x / C)},${Math.floor(q.z / C)}`; if (!cells.has(k)) cells.set(k, []); cells.get(k).push(q); });
  const near = (x, z) => {
    const i0 = Math.floor(x / C), k0 = Math.floor(z / C);
    let d = Infinity;
    for (let i = i0 - 2; i <= i0 + 2; i++) for (let k = k0 - 2; k <= k0 + 2; k++) for (const q of cells.get(`${i},${k}`) ?? []) d = Math.min(d, Math.hypot(q.x - x, q.z - z));
    return d;
  };
  group.userData.spots = spots;
  return { group, near, spots, length: L, at };                   // at(s): { x, z, nx, nz, t } tại quãng s (m) dọc suối
}
