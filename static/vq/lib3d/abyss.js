// Rìa bản đồ: vách đá dựng đứng + vực sâu vạn trượng. Đường rìa = hình vuông bo góc, mép lởm chởm theo nhiễu;
// dọc mép là gờ đá cao vài mét (che chỗ đất cắt), từ gờ là vách đứng sâu drop m có vân đá, càng xuống càng tối;
// lòng vực phủ vài lớp sương tối -> nhìn xuống không thấy đáy.
//   import { abyssOutline, abyssCliffs, abyssSpires, abyssMist } from "./lib3d/abyss.js";
//   const edge = abyssOutline({ half: 1230, round: 160, jag: 14 });     // edge.sd(x, z): > 0 ngoài rìa (m), < 0 trong
//   createTerrain({ ..., shape: (x, z, h) => (edge.sd(x, z) > 6 ? -320 : h) });   // đất ngoài rìa tụt xuống (vách che chỗ cắt)
//   scene.add(abyssCliffs({ outline: edge, heightAt: land.heightAt, drop: 320 }));
//   scene.add(abyssSpires({ outline: edge, drop: 320 }), abyssMist({ half: 1230 }));
// Cả vòng vách là 1 khối (1 lệnh vẽ), sương 3 tấm.
import { THREE } from "../../lib3d/core.js";
import { makeNoise } from "../../lib3d/terrain.js";

// rìa hình vuông bo góc nửa cạnh half, góc bo round, mép lồi lõm ±jag m (nhiễu theo góc nhìn từ tâm)
export function abyssOutline({ half = 1230, round = 160, jag = 14, seed = 5 } = {}) {
  const N = makeNoise(seed), b = half - round;
  const jagAt = (x, z) => { const a = Math.atan2(z, x), c = Math.cos(a), s = Math.sin(a); return N.fbm(c * 4 + 3, s * 4 - 2, 3) * jag + N.n2(c * 40, s * 40) * jag * 0.4 + N.n2(c * 130 + 7, s * 130) * jag * 0.3; };   // + vịnh nhỏ: thấy mặt vách
  const raw = (x, z) => { const qx = Math.abs(x) - b, qz = Math.abs(z) - b; return Math.hypot(Math.max(qx, 0), Math.max(qz, 0)) + Math.min(Math.max(qx, qz), 0) - round; };
  // đi vòng theo rìa (không lồi lõm) mỗi step m: [x, z, nx, nz] (n: pháp tuyến hướng ra ngoài)
  const walk = (step) => {
    const out = [], L = [b * 2, Math.PI * round / 2];               // 4 cạnh thẳng + 4 góc 1/4 vòng
    for (let side = 0; side < 4; side++) {
      const a0 = side * Math.PI / 2, nx = Math.cos(a0), nz = Math.sin(a0), tx = -nz, tz = nx;   // cạnh ra hướng (nx, nz), chạy theo (tx, tz)
      for (let s = 0; s < L[0]; s += step) out.push([nx * half + tx * (s - b), nz * half + tz * (s - b), nx, nz]);
      const cx = (nx + tx) * b, cz = (nz + tz) * b;                 // tâm góc bo
      for (let s = 0; s < L[1]; s += step) { const a = a0 + s / round; out.push([cx + Math.cos(a) * round, cz + Math.sin(a) * round, Math.cos(a), Math.sin(a)]); }
    }
    return out;
  };
  return { half, sd: (x, z) => raw(x, z) - jagAt(x, z), jagAt, walk };
}

// vách đá quanh rìa: gờ đá (rim) + mặt vách đứng xuống -drop
export function abyssCliffs({ outline, heightAt, drop = 320, step = 5, rows = 22, seed = 9 } = {}) {
  const N = makeNoise(seed), cols = outline.walk(step), C = cols.length;
  // mặt cắt ngang 1 cột: [lệch ra ngoài so với mép (m), độ cao] - gờ đá rồi vách
  const pos = [], col = [], idx = [], c = new THREE.Color(), rock = new THREE.Color(0x938d81), dark = new THREE.Color(0x1d1f1f), moss = new THREE.Color(0x4f5040);
  let P = 0;
  cols.forEach(([x0, z0, nx, nz], j) => {
    const e = outline.jagAt(x0, z0), x = x0 + nx * e, z = z0 + nz * e;
    const g = heightAt(x - nx * 5, z - nz * 5), u = j * 0.37;
    const r = (k) => Math.max(0, N.fbm(u * 0.4 + k, k * 1.7, 3) + 0.25);  // nhấp nhô gờ đá
    const T = (k) => Math.max(0, N.n2(u * 1.9 + k * 5, k) + 0.15) * (0.5 + r(k + 6) * 1.5);   // răng đá nhọn từng cột
    const prof = [[-5, g - 0.6], [-1, g + 1 + r(1) * 3], [4, g + 3 + T(2) * 13], [10, g + 2 + T(3) * 11], [16, g + 1 + r(4) * 4]];
    for (let k = 1; k <= rows; k++) {
      const t = k / rows, y = g - (drop + g) * t ** 1.15;
      prof.push([20 + N.fbm(u * 0.8 + 5, t * 9, 3) * 6 + N.n2(u * 3, t * 30) * 1.5 + t * 6, y]);   // vách lởm chởm, hơi choãi ra dưới sâu
    }
    for (const [o, y] of prof) {
      pos.push(x + nx * o, y, z + nz * o);
      const depthK = Math.min(1, Math.max(0, (g - y) / drop) * 1.6);
      const band = 0.82 + 0.18 * Math.sin(y * 0.35 + N.n2(u * 0.5, y * 0.05) * 3);   // vân đá xếp lớp
      c.copy(rock).multiplyScalar(band * (0.9 + 0.2 * N.n2(u * 2, y * 0.3)));
      if (o < 17) c.lerp(moss, 0.2);                                // mặt gờ: rêu khô
      c.lerp(dark, depthK);
      col.push(c.r, c.g, c.b);
    }
    P = prof.length;
  });
  for (let j = 0; j < C; j++) {
    const a = j * P, b = ((j + 1) % C) * P;
    for (let k = 0; k < P - 1; k++) idx.push(a + k, b + k, a + k + 1, b + k, b + k + 1, a + k + 1);
  }
  let geo = new THREE.BufferGeometry();
  geo.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3));
  geo.setAttribute("color", new THREE.Float32BufferAttribute(col, 3));
  geo.setIndex(idx);
  geo = geo.toNonIndexed(); geo.computeVertexNormals();             // mặt phẳng từng mảnh: đá góc cạnh
  const m = new THREE.Mesh(geo, new THREE.MeshLambertMaterial({ vertexColors: true, side: THREE.DoubleSide }));
  m.name = "abyss"; m.userData.noCast = true;
  return m;
}

// cột đá nhô lên từ lòng vực ngoài rìa (n cột, cách mép 25..260 m), chân chìm vào sương -> thấy độ sâu
export function abyssSpires({ outline, drop = 320, n = 70, seed = 13 } = {}) {
  const N = makeNoise(seed), cols = outline.walk(10), pos = [], col = [], c = new THREE.Color(), rock = new THREE.Color(0x8a8478), dark = new THREE.Color(0x1d1f1f);
  let s = seed; const R = () => ((s = (s * 16807) % 2147483647) / 2147483647);
  for (let i = 0; i < n; i++) {
    const [x0, z0, nx, nz] = cols[Math.floor(R() * cols.length)], d = 25 + R() ** 1.5 * 235, rad = 6 + R() * 18;
    const cx = x0 + nx * d, cz = z0 + nz * d, top = -60 + R() * 85 - d * 0.12, sides = 6 + Math.floor(R() * 3), rows = 9;
    const ring = (k) => {                                                  // vòng k: từ đỉnh (0) xuống đáy (rows)
      const t = k / rows, y = top - (drop + top + 20) * t ** 1.3, w = rad * (k === 0 ? 0.35 : 0.75 + 0.5 * t);
      return Array.from({ length: sides }, (_, a) => { const ang = (a / sides) * 6.283 + i, j = 1 + 0.25 * N.n2(i * 3 + a, k * 0.7); return [cx + Math.cos(ang) * w * j, y + (k === 0 ? R() * rad * 0.6 : 0), cz + Math.sin(ang) * w * j]; });
    };
    const rings = Array.from({ length: rows + 1 }, (_, k) => ring(k));
    const push = (p) => {
      pos.push(...p);
      const band = 0.8 + 0.2 * Math.sin(p[1] * 0.4 + i);
      c.copy(rock).multiplyScalar(band).lerp(dark, Math.min(1, Math.max(0, (top - p[1]) / drop) * 1.8));
      col.push(c.r, c.g, c.b);
    };
    const tip = [cx, top + rad * 0.9, cz];
    for (let a = 0; a < sides; a++) { const b = (a + 1) % sides; push(tip); push(rings[0][b]); push(rings[0][a]); }
    for (let k = 0; k < rows; k++) for (let a = 0; a < sides; a++) {
      const b = (a + 1) % sides, A = rings[k][a], B = rings[k][b], C = rings[k + 1][a], D = rings[k + 1][b];
      push(A); push(B); push(C); push(B); push(D); push(C);
    }
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3));
  geo.setAttribute("color", new THREE.Float32BufferAttribute(col, 3));
  geo.computeVertexNormals();
  const m = new THREE.Mesh(geo, new THREE.MeshLambertMaterial({ vertexColors: true, side: THREE.DoubleSide }));
  m.name = "abyss-spires"; m.userData.noCast = true;
  return m;
}

// sương lòng vực: các tấm ngang lớn tối dần theo độ sâu (dưới mặt đất chơi thì bị đất che, chỉ hiện ngoài rìa)
export function abyssMist({ half = 1230, levels = [-18, -55, -120, -220], color = 0x2c302f, opacity = 0.42 } = {}) {
  const group = new THREE.Group(), size = half * 2 + 3000;
  levels.forEach((y, i) => {
    const m = new THREE.Mesh(new THREE.PlaneGeometry(size, size).rotateX(-Math.PI / 2),
      new THREE.MeshBasicMaterial({ color: new THREE.Color(color).multiplyScalar(1 - i * 0.18), transparent: true, opacity: opacity + i * 0.12, depthWrite: false, fog: i === 0 }));   // tấm dưới không nhạt theo sương xa: lòng vực tối hẳn
    m.position.y = y; m.renderOrder = -1; m.userData.noCast = true;
    group.add(m);
  });
  group.name = "abyss-mist";
  return group;
}
