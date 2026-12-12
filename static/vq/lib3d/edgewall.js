// Rìa bản đồ kiểu tường đá: vách đá dựng đứng cao height m chạy theo đường rìa (abyss.js abyssOutline: vuông bo góc, lởm chởm),
// chân vách lẫn vào đất có rêu, mặt vách vân đá xếp lớp, trên đỉnh là dải núi đá gồ ghề lùi ra sau back m (máy quay cao không thấy hết đất).
//   import { abyssOutline } from "./lib3d/abyss.js";
//   import { edgeWall } from "./lib3d/edgewall.js";
//   const edge = abyssOutline({ half: 1232, round: 160, jag: 18 });     // edge.sd(x, z) > 0: ngoài rìa (chặn đường đi)
//   scene.add(edgeWall({ outline: edge, heightAt: land.heightAt, gaps: [{ x: 1232, z: 0, w: 320 }] }));   // gaps: cửa mở trên vách (vách thấp dần xuống tới cửa)
//   scene.add(rockRidge({ points: [[x, z], ...], heightAt, height: [70, 15] }));   // sống đá (mũi đá chạy ra biển 2 bên cửa), cao thấp dần từ đầu tới mút
// Cả vòng là 1 khối (1 lệnh vẽ), mặt phẳng từng mảnh (đá góc cạnh).
import { THREE } from "../../lib3d/core.js";
import { makeNoise } from "../../lib3d/terrain.js";

export function edgeWall({ outline, heightAt, height = 110, back = 300, step = 5, rows = 14, seed = 9, gaps = [], taper = 140 } = {}) {
  const N = makeNoise(seed), cols = outline.walk(step), C = cols.length, keep = [];
  // cách cửa gần nhất (m, < 0: trong cửa) -> bỏ cột trong cửa, vách thấp dần sát cửa
  const gapD = (x, z) => gaps.reduce((d, g) => Math.min(d, Math.hypot(x - g.x, z - g.z) - g.w / 2), Infinity);
  const pos = [], col = [], idx = [], c = new THREE.Color();
  const rock = new THREE.Color(0x8f897d), light = new THREE.Color(0xa8a294), moss = new THREE.Color(0x4f5444), shade = new THREE.Color(0x4a4843);
  let P = 0;
  cols.forEach(([x0, z0, nx, nz], j) => {
    const e = outline.jagAt(x0, z0), x = x0 + nx * e, z = z0 + nz * e;
    const g = heightAt(x - nx * 4, z - nz * 4), u = j * 0.37;
    // cao vách: thay đổi chậm dọc rìa + mỏm nhọn (ridged)
    const gd = gapD(x0, z0); keep[j] = gd > 0;
    const H = (height * (0.75 + 0.35 * N.fbm(u * 0.05 + 3, 1.3, 3)) + Math.max(0, N.ridged(u * 0.12, 4.1, 3) - 0.45) * height * 0.9) * Math.max(0.04, Math.min(1, gd / taper)) ** 0.7;
    const prof = [[-4, g - 0.8, 0], [-1, g + 0.5, 0]];                 // [lệch ra ngoài so với mép, độ cao, loại: 0 chân / 1 vách / 2 đỉnh]
    for (let k = 1; k <= rows; k++) {
      const t = k / rows;                                              // vách đứng: lệch ngang chút ít theo nhiễu (gờ, hốc), hơi ngả vào trong lên cao
      prof.push([1 + N.fbm(u * 0.9 + 5, t * 6, 3) * 5 + N.n2(u * 3.1, t * 17) * 1.6 + t * 4, g + H * t, 1]);
    }
    const thick = gaps.length ? Math.max(0.1, Math.min(1, gd / 220)) : 1;   // sát cửa: dải núi mỏng lại (đầu vách cắt gọn, mũi đá che)
    const kb = Math.min(1, back / 300);                                   // dải núi mỏng (back < 300, vd vách hẻm): đỉnh lùi ra sau ít hơn (khúc cua không đâm nhau)
    for (const [o, f] of [[12, 1.04], [30, 1.1], [70, 1.18], [140, 1.12], [back, 0.9]])   // đỉnh: núi đá gồ ghề lùi ra sau
      prof.push([Math.max(8, o * thick * (o === back ? 1 : kb)) + N.n2(u * 0.7, o) * 6 * kb, g + H * f + N.fbm(u * 0.25 + o, o * 0.02, 3) * H * 0.35, 2]);
    prof.push([(back + 60) * thick, g - 30, 2]);                                  // sau lưng dải núi: đổ xuống (biển / đất thấp)
    for (const [o, y, kind] of prof) {
      pos.push(x + nx * o, y, z + nz * o);
      const band = 0.84 + 0.16 * Math.sin((y - g) * 0.3 + N.n2(u * 0.4, y * 0.04) * 3);   // vân đá xếp lớp
      c.copy(kind === 2 ? light : rock).multiplyScalar(band * (0.9 + 0.2 * N.n2(u * 2, y * 0.2)));
      if (y - g < 12) c.lerp(moss, 0.45 * (1 - (y - g) / 12));          // chân vách: rêu
      else if (kind === 1) c.lerp(shade, 0.25 * Math.max(0, N.n2(u * 1.3, y * 0.1)));   // vệt tối chảy dọc vách
      col.push(c.r, c.g, c.b);
    }
    P = prof.length;
  });
  for (let j = 0; j < C; j++) {
    if (!keep[j] || !keep[(j + 1) % C]) continue;                    // cửa: không nối
    const a = j * P, b = ((j + 1) % C) * P;
    for (let k = 0; k < P - 1; k++) idx.push(a + k, a + k + 1, b + k, b + k, a + k + 1, b + k + 1);
  }
  let geo = new THREE.BufferGeometry();
  geo.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3));
  geo.setAttribute("color", new THREE.Float32BufferAttribute(col, 3));
  geo.setIndex(idx);
  geo = geo.toNonIndexed(); geo.computeVertexNormals();
  const m = new THREE.Mesh(geo, new THREE.MeshLambertMaterial({ vertexColors: true, side: THREE.DoubleSide }));
  m.name = "edge-wall"; m.userData.noCast = true;
  return m;
}

// sống đá theo đường points [[x, z], ...]: 2 mặt vách dốc đứng + đỉnh lởm chởm, cao height[0] ở đầu -> height[1] ở mút (mũi đá ra biển)
export function rockRidge({ points, heightAt, height = [70, 15], width = 50, step = 5, seed = 17, base = null } = {}) {
  const N = makeNoise(seed), pts = [];
  for (let i = 1; i < points.length; i++) {                             // chia nhỏ đường mỗi step m
    const [ax, az] = points[i - 1], [bx, bz] = points[i], L = Math.hypot(bx - ax, bz - az);
    for (let s = 0; s < L; s += step) pts.push([ax + ((bx - ax) * s) / L, az + ((bz - az) * s) / L]);
  }
  pts.push(points[points.length - 1]);
  const pos = [], col = [], idx = [], c = new THREE.Color(), rock = new THREE.Color(0x8f897d), moss = new THREE.Color(0x4f5444);
  const n = pts.length; let P = 0;
  pts.forEach(([x, z], j) => {
    const [px, pz] = pts[Math.max(0, j - 1)], [qx, qz] = pts[Math.min(n - 1, j + 1)], L = Math.hypot(qx - px, qz - pz) || 1;
    const nx = -(qz - pz) / L, nz = (qx - px) / L, t = j / (n - 1), u = j * 0.37;
    const g = base ?? heightAt(x, z), H = (height[0] + (height[1] - height[0]) * t) * (0.55 + 0.9 * Math.max(0, N.fbm(u * 0.09, 2.2, 3) + 0.35) + Math.max(0, N.ridged(u * 0.2, 7, 3) - 0.5)) * (j === n - 1 ? 0.3 : 1) * Math.min(1, t / 0.18) ** 0.7;   // nhấp nhô + mỏm nhọn; đầu mọc dần lên từ đất
    const hw = width / 2 * (1 - 0.5 * t) * (0.85 + 0.3 * N.n2(u * 0.3, 5));
    const prof = [];
    for (let k = 0; k <= 12; k++) {                                    // -1 .. 1 ngang sống đá: chân - vách dốc - sườn - đỉnh nhọn - sườn - vách - chân
      const s = k / 6 - 1, a = Math.abs(s);
      const y = a > 0.92 ? g - 6 : g + H * Math.min(1, (0.92 - a) / 0.12) * (0.55 + 0.45 * (1 - a * a)) * (0.85 + 0.3 * N.n2(u * 1.7 + k, k));
      prof.push([s * hw * (1 + N.n2(u * 2 + k * 3, 1.7) * 0.15), y]);
    }
    for (const [o, y] of prof) {
      pos.push(x + nx * o, y, z + nz * o);
      c.copy(rock).multiplyScalar(0.84 + 0.16 * Math.sin((y - g) * 0.3 + N.n2(u * 0.4, y * 0.04) * 3));
      if (y - g < 8) c.lerp(moss, 0.4 * (1 - Math.max(0, y - g) / 8));
      col.push(c.r, c.g, c.b);
    }
    P = prof.length;
  });
  for (let j = 0; j < n - 1; j++) for (let k = 0; k < P - 1; k++) {
    const a = j * P + k, b = (j + 1) * P + k;
    idx.push(a, a + 1, b, b, a + 1, b + 1);
  }
  let geo = new THREE.BufferGeometry();
  geo.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3));
  geo.setAttribute("color", new THREE.Float32BufferAttribute(col, 3));
  geo.setIndex(idx);
  geo = geo.toNonIndexed(); geo.computeVertexNormals();
  const m = new THREE.Mesh(geo, new THREE.MeshLambertMaterial({ vertexColors: true, side: THREE.DoubleSide }));
  m.name = "rock-ridge"; m.userData.noCast = true;
  return m;
}
