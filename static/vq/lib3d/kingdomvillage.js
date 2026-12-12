// Làng Vương quốc theo cảnh mẫu cổng núi: chỉ nhà cổ trang (kientruc.js), sân lát đá giữa làng, giếng đá - thay cho makeVillage (nhà tranh kiểu cũ).
//   import { makeKingdomVillage } from "./lib3d/kingdomvillage.js";
//   const v = makeKingdomVillage({ radius: 85, gates: [Math.PI / 2], seed: 3, level: 1 });
//   v.group (gốc ở giữa làng, đất phẳng y = 0) · v.hall · v.buildings (nhà riêng từng cái, để làm quân "building") · v.plaza · v.update(t)
//   Phố cổ dọc đường từ sân ra cổng gates[0]; phía còn lại để trống cho người chơi xây.
// Trả về giống makeVillage (village.js) để realm.js đổi qua lại được.
import { THREE, mergeStatic } from "../../lib3d/core.js";
import { cliff } from "../../lib3d/scenery.js";
import { rng } from "../../lib3d/nature.js";
import { makeNoise } from "../../lib3d/terrain.js";
import { KINGDOM, house, pagoda } from "../../lib3d/kientruc.js";
import { surface, SCALE } from "../../lib3d/surfaces.js";

// Vừa nhà vào ô w x d (giống fit trong kientruc.js nhưng cho nhà dựng riêng)
function fitTo(obj, w, d) {
  const [fw, fd] = obj.userData.foot, s = Math.min(1, (w * 1.15) / fw, (d * 1.15) / fd);
  obj.scale.setScalar(s);
  const g = new THREE.Group();
  g.add(obj);
  g.userData = { en: obj.userData.en, vi: obj.userData.vi, foot: [fw * s, fd * s] };
  return g;
}

// Vòng vách đá vôi quanh làng (như cảnh mẫu: thung lũng kín), chừa khe rộng ở các cổng / đường đi. Gộp thành 1 lệnh vẽ.
//   kingdomCliffs({ heightAt, x, z, gates, r0: 130, r1: 190, seed, open }) -> Group (toạ độ thật). Quân không đi xuyên được: nhớ chặn trên lưới đường đi.
//   open: [góc, ...] mở thêm khe nhưng giữ nguyên chỗ các trụ còn lại (thêm cổng vào gates thì cả vòng xếp lại khác)
export function kingdomCliffs({ heightAt, x: X = 0, z: Z = 0, gates = [], r0 = 130, r1 = 190, gap = 0.32, seed = 5, open = [] } = {}) {
  const R = rng(seed), g = new THREE.Group(), spots = [], solids = [];
  for (let a = 0; a < Math.PI * 2; a += 0.09 + R() * 0.07) {
    if (gates.some((ga) => Math.abs(Math.atan2(Math.sin(a - ga), Math.cos(a - ga))) < gap)) continue;
    for (let row = 0; row < 2; row++) {
      if (row && R() < 0.4) continue;
      const d = r0 + row * (r1 - r0) * 0.6 + R() * (r1 - r0) * 0.4, x = X + Math.cos(a) * d, z = Z + Math.sin(a) * d;
      const r = 9 + R() * 7, m = cliff({ r, h: (row ? 45 : 26) + R() * 30, seed: Math.floor(R() * 1000), lean: [(R() - 0.5) * 8, (R() - 0.5) * 8] });
      m.position.set(x, heightAt(x, z) - 4, z);
      m.rotation.y = R() * Math.PI * 2;
      if (open.some((ga) => Math.abs(Math.atan2(Math.sin(a - ga), Math.cos(a - ga))) < gap)) continue;
      g.add(m);
      spots.push([x, z]); solids.push([x, z, r * 1.1]);
    }
  }
  mergeStatic(g);
  g.userData.spots = spots; g.userData.solids = solids;          // solids: [[x, z, bán kính chân]] - chặn lưới đường đi
  return g;
}

// Cụm trụ đá vôi rải rác khắp vùng ("xứ đá"): mỗi cụm 1-4 trụ cao thấp khác nhau đứng sát nhau, có trụ đổ nghiêng.
// Chia ô chunk m, mỗi ô gộp 1 lệnh vẽ (ô ngoài khung hình bỏ qua).
//   stonePillars({ heightAt, area: [x0, x1, z0, z1], avoid: (x, z) => bool, count: số cụm, seed }) -> Group; userData.spots = [[x, z], ...] tâm cụm, userData.solids = [[x, z, r], ...] chân từng trụ
export function stonePillars({ heightAt, area, avoid = () => false, count = 30, seed = 9, chunk = 160 } = {}) {
  const R = rng(seed), [x0, x1, z0, z1] = area, group = new THREE.Group(), spots = [], solids = [], parts = new Map();
  for (let tries = 0, n = 0; n < count && tries < count * 30; tries++) {
    const cx = x0 + R() * (x1 - x0), cz = z0 + R() * (z1 - z0);
    if (avoid(cx, cz) || spots.some(([x, z]) => Math.hypot(x - cx, z - cz) < 45)) continue;
    n++;
    const big = R() < 0.35, k = big ? 2 + Math.floor(R() * 3) : 1 + Math.floor(R() * 2);
    for (let i = 0; i < k; i++) {
      const a = R() * Math.PI * 2, d = i ? 6 + R() * 9 : 0, x = cx + Math.cos(a) * d, z = cz + Math.sin(a) * d;
      if (i && avoid(x, z)) continue;
      const r = (big ? 7 : 5) + R() * 5, h = (i ? 0.45 + R() * 0.4 : 1) * ((big ? 38 : 18) + R() * 30);
      const m = cliff({ r, h, seed: Math.floor(R() * 1000), lean: [(R() - 0.5) * h * 0.18, (R() - 0.5) * h * 0.18], seg: 18 });
      m.position.set(x, heightAt(x, z) - 2.5, z);
      m.rotation.y = R() * Math.PI * 2;
      solids.push([x, z, r * 1.1]);
      const key = `${Math.floor(x / chunk)},${Math.floor(z / chunk)}`;
      if (!parts.has(key)) parts.set(key, new THREE.Group());
      parts.get(key).add(m);
    }
    spots.push([cx, cz]);
  }
  for (const g of parts.values()) { mergeStatic(g); group.add(...g.children); }
  group.userData.spots = spots; group.userData.solids = solids;  // solids: [[x, z, bán kính chân]] từng trụ
  return group;
}

// Dải vách đá vôi dọc 2 vách một thung lũng (terrain.js valleys): vách đá chồng nhau thành dải liền, đỉnh nhấp nhô (có đỉnh, có yên ngựa),
// hàng trước bám chân vách, hàng sau cao hơn lùi lên sườn, mỏm đá thấp lác đác phía trước. Chia đoạn chunk m (mỗi đoạn 1 lệnh vẽ) -> đoạn ngoài khung hình bỏ qua.
//   valleyCliffs({ heightAt, valley: { x, z, angle, inner, len }, from, to, keep: (x, z) => bool, seed })
//   from / to: đoạn dọc trục (m, so với tâm thung) · keep(x, z) = false: bỏ chỗ đó (khe đường đi, cổng...)
//   -> Group; userData.spots = [[x, z], ...] chân vách (để rải cây bụi). Quân không đi xuyên được: nhớ chặn trên lưới đường đi.
export function valleyCliffs({ heightAt, valley: V, from = -400, to = 400, keep = () => true, seed = 5, chunk = 160 } = {}) {
  const R = rng(seed), N = makeNoise(seed + 3), group = new THREE.Group(), spots = [], parts = new Map();
  const c = Math.cos(V.angle), s = Math.sin(V.angle), inner = V.inner ?? 330;
  const at = (along, perp) => [V.x + c * along - s * perp, V.z + s * along + c * perp];
  const add = (x, z, opt) => {
    const k = `${Math.floor(x / chunk)},${Math.floor(z / chunk)}`;
    if (!parts.has(k)) parts.set(k, new THREE.Group());
    const m = cliff(opt);
    m.position.set(x, heightAt(x, z) - 3, z);
    m.rotation.y = R() * Math.PI * 2;
    parts.get(k).add(m);
  };
  for (const side of [-1, 1]) {
    // chân vách: đi từ trong ra tới chỗ đất bắt đầu dựng lên (vách địa hình có mép lởm chởm theo nhiễu)
    const foot = (along) => {
      const [bx, bz] = at(along, side * (inner - 90)), base = heightAt(bx, bz);
      for (let p = inner - 90; p < inner + 160; p += 4) { const [x, z] = at(along, side * p); if (heightAt(x, z) > base + 7) return p; }
      return inner + 20;
    };
    for (let along = from; along <= to; along += 11 + R() * 6) {
      const ridge = 0.5 + 0.5 * N.fbm(along / 130 + side * 7, 0.5, 3);                  // đỉnh / yên ngựa dọc dải
      const p = foot(along) + 4 + R() * 6, [x, z] = at(along, side * p);
      if (!keep(x, z)) continue;
      add(x, z, { r: 11 + R() * 6, h: 30 + ridge * 45 + R() * 12, seed: Math.floor(R() * 1000), lean: [(R() - 0.5) * 7, (R() - 0.5) * 7], seg: 20 });
      spots.push([x, z]);
      if (R() < 0.75) {                                                                  // hàng sau: lùi lên sườn, cao hơn
        const [bx, bz] = at(along + (R() - 0.5) * 8, side * (p + 22 + R() * 16));
        if (keep(bx, bz)) add(bx, bz, { r: 14 + R() * 7, h: 45 + ridge * 55 + R() * 15, seed: Math.floor(R() * 1000), seg: 14, step: 6 });
      }
      if (R() < 0.18) {                                                                  // mỏm đá thấp phía trước
        const [fx, fz] = at(along + (R() - 0.5) * 10, side * (p - 16 - R() * 14));
        if (keep(fx, fz)) add(fx, fz, { r: 4 + R() * 3, h: 7 + R() * 10, seed: Math.floor(R() * 1000), seg: 14 });
      }
    }
  }
  for (const g of parts.values()) { mergeStatic(g); group.add(...g.children); }
  group.userData.spots = spots;
  return group;
}

export function makeKingdomVillage({ radius = 85, gates = [Math.PI / 2], seed = 3, level = 1, queue = null, onBuilt = () => {} } = {}) {
  const R = rng(seed), group = new THREE.Group(), buildings = [];
  // queue (buildqueue.js): nhà là nhóm rỗng đặt sẵn chỗ (cây cỏ tránh được ngay), thân nhà dựng sau theo hàng đợi; xong gọi onBuilt(nhà)
  const place = (make, x, z, ry = 0) => {
    const slot = new THREE.Group();
    slot.position.set(x, 0, z); slot.rotation.y = ry;
    group.add(slot); buildings.push(slot);
    const build = () => { const o = make(); slot.add(o); Object.assign(slot.userData, o.userData); slot.updateMatrixWorld(true); onBuilt(slot); };   // Object.assign: giữ userData.unit (nhà đã thành quân "building" trước khi thân nhà dựng xong -> bấm chọn được)
    if (queue) queue.add(build, x, z); else build();
    return slot;
  };
  const hall = place(() => KINGDOM.hall(level), 0, -16);

  // sân lát đá giữa làng (ảnh đá khối ashlar), mép sân viền đá sẫm, lối lát đá lên nhà chính
  const plaza = { x: 0, z: 10 };
  const stone = (color) => { const m = surface("ashlar").clone(); m.color.set(color); return m; };
  const paved = (geo, mat, x, y, z) => {
    const uv = geo.attributes.uv, p = geo.attributes.position;
    for (let i = 0; i < p.count; i++) uv.setXY(i, (p.getX(i) + x) / SCALE.ashlar, (p.getZ(i) + z) / SCALE.ashlar);   // ảnh theo toạ độ thật: các mảnh khớp nhau
    const m = new THREE.Mesh(geo, mat);
    m.position.set(x, y, z); m.receiveShadow = true;
    group.add(m);
  };
  paved(new THREE.CircleGeometry(11, 40).rotateX(-Math.PI / 2), stone(0xc4c0b6), plaza.x, 0.05, plaza.z);
  paved(new THREE.RingGeometry(11, 12, 40).rotateX(-Math.PI / 2), stone(0x8a867e), plaza.x, 0.06, plaza.z);
  paved(new THREE.PlaneGeometry(4, 9).rotateX(-Math.PI / 2), stone(0xb8b4aa), 0, 0.055, -2.5);

  // phố cổ dọc đường chính (từ sân ra cổng đầu tiên): nhà 2 bên đường quay mặt ra phố, hàng sau lệch nhịp; đường lát đá.
  // Hai bên còn lại của làng để trống cho người chơi xây.
  const ga = gates[0], dx = Math.cos(ga), dz = Math.sin(ga), sx = -dz, sz = dx;      // hướng phố, hướng sang ngang
  const at = (along, side) => [plaza.x + dx * along + sx * side, plaza.z + dz * along + sz * side];
  {
    const len = radius - 14, [cx, cz] = at(12 + len / 2, 0);
    const geo = new THREE.PlaneGeometry(4.5, len).rotateX(-Math.PI / 2).rotateY(Math.atan2(dx, dz));
    paved(geo, stone(0xb0aca2), cx, 0.055, cz);
  }
  let k = 0;
  for (let along = 20; along <= radius - 8; along += 10.5) for (const side of [-1, 1]) for (const row of [0, 1]) {
    if (row && R() < 0.35) continue;                                              // hàng sau thưa, có chỗ trống
    const [x, z] = at(along + row * 4 * side, side * (9 + row * 11));
    const big = row === 0 && R() < 0.3, floors = row === 0 && R() < 0.45 ? 2 : 1, hs = seed * 31 + k++;
    place(() => fitTo(house({ bays: big ? 3 : 2, floors, seed: hs }), big ? 10 : 7.5, 7.5), x, z, Math.atan2(-sx * side, -sz * side));   // mặt nhà quay ra phố
  }
  // lầu tháp nhỏ sau nhà chính (điểm nhấn như cảnh mẫu)
  place(() => fitTo(pagoda({ floors: 3, width: 4 }), 7, 7), -24, -30);

  return {
    group, hall, buildings, plaza, parking: null,
    fence: { radius, gates, gateW: 14 },
    update() {},
  };
}
