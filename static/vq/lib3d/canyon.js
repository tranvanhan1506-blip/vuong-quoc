// Hẻm núi: lòng hẻm uốn lượn theo đường giữa (rộng hẹp thay đổi, có chỗ thắt), cuối hẻm mở ra lòng chảo tròn.
// Trả về 1 "đường viền" kín (polyOutline, giống abyssOutline) -> canyonWall() / edgeWall() dựng vách đá quanh, đất ngoài viền nâng thành cao nguyên.
//   import { canyonOutline, canyonWall, polyOutline } from "./lib3d/canyon.js";
//   const C = canyonOutline({ line: [[0, -560], [30, -470], ...], half: (t) => 22, basin: { x: 0, z: 360, r: 230 } });
//   const ramps = [{ ...C.edgeNear(x, z), w: 34, run: 140 }];        // sườn dốc lên cao nguyên (chỗ vách hở): w bề ngang, run dài theo hướng ra ngoài
//   const shape = C.shape(65, { ramps, hills: (x, z) => 15 * noise }); createTerrain({ ..., shape });   // shape.rampAt(x, z): 0..1 đang ở sườn dốc
//   scene.add(canyonWall({ outline: C, heightAt: land.heightAt, height: 72, back: 45, gaps: ramps }));
//   C.sd(x, z): > 0 ngoài lòng hẻm (m), < 0 trong · C.line: điểm đường giữa (mỗi 5 m) · C.halfAt(i) · C.walk(step) cho vách · C.edgeNear(x, z): điểm viền gần nhất + pháp tuyến ra ngoài
// polyOutline(poly, { jag }): viền từ đa giác bất kỳ (vd rìa map hình chữ nhật bo góc) - cùng các hàm sd / walk / shape / edgeNear
import { THREE } from "../../lib3d/core.js";
import { makeNoise } from "../../lib3d/terrain.js";
import { surfaceTexture } from "../../lib3d/surfaces.js";

export function canyonOutline({ line, half = () => 22, basin = null, jag = 4, seed = 7, cell = 4 } = {}) {
  const N = makeNoise(seed), hw = typeof half === "number" ? () => half : half;
  // đường giữa: nội suy mượt (Catmull-Rom) mỗi ~5 m
  const C = [];
  for (let i = 0; i < line.length - 1; i++) {
    const p0 = line[Math.max(0, i - 1)], p1 = line[i], p2 = line[i + 1], p3 = line[Math.min(line.length - 1, i + 2)];
    const n = Math.max(2, Math.ceil(Math.hypot(p2[0] - p1[0], p2[1] - p1[1]) / 5));
    for (let k = 0; k < n; k++) {
      const t = k / n, t2 = t * t, t3 = t2 * t, f = (a, b, c, d) => 0.5 * (2 * b + (-a + c) * t + (2 * a - 5 * b + 4 * c - d) * t2 + (-a + 3 * b - 3 * c + d) * t3);
      C.push([f(p0[0], p1[0], p2[0], p3[0]), f(p0[1], p1[1], p2[1], p3[1])]);
    }
  }
  C.push(line[line.length - 1].slice());
  const M = C.length, nor = C.map((p, i) => {                        // pháp tuyến phải của đường giữa
    const a = C[Math.max(0, i - 1)], b = C[Math.min(M - 1, i + 1)], dx = b[0] - a[0], dz = b[1] - a[1], l = Math.hypot(dx, dz) || 1;
    return [dz / l, -dx / l];
  });
  const halfAt = (i) => hw(i / (M - 1));
  // đa giác viền: bờ phải đi lên -> vòng quanh lòng chảo -> bờ trái đi xuống (đầu nam: cạnh đóng sau cổng)
  const inBasin = (p, pad) => basin && Math.hypot(p[0] - basin.x, p[1] - basin.z) < basin.r + pad;
  const R = [], L = [];
  for (let i = 0; i < M; i++) {
    const p = C[i], h = halfAt(i), r = [p[0] + nor[i][0] * h, p[1] + nor[i][1] * h], l = [p[0] - nor[i][0] * h, p[1] - nor[i][1] * h];
    if (basin && inBasin(r, -6) && inBasin(l, -6)) break;              // cả 2 bờ đã vào lòng chảo: dừng
    if (!inBasin(r, -6)) R.push(r);
    if (!inBasin(l, -6)) L.push(l);
  }
  let poly = [...R];
  if (basin) {                                                        // cung lòng chảo: từ bờ phải vòng phía xa về bờ trái (mép lượn nhẹ)
    const ang = (p) => Math.atan2(p[1] - basin.z, p[0] - basin.x);
    const a0 = ang(R[R.length - 1]), a1 = ang(L[L.length - 1]);
    let da = a1 - a0; while (da <= 0) da += Math.PI * 2;               // đi ngược chiều kim (đi về phía xa đường giữa)
    const mid = ang(C[0]);                                            // hướng về đầu hẻm: cung không được đi qua phía này
    const through = (from, d) => { let m = mid - from; while (m < 0) m += Math.PI * 2; return m < d; };
    if (through(a0, da)) da -= Math.PI * 2;                           // đi chiều kia
    const n = Math.ceil(Math.abs(da) * basin.r / 8);
    for (let k = 1; k < n; k++) {
      const a = a0 + (da * k) / n, rr = basin.r * (1 + 0.12 * N.fbm(Math.cos(a) * 2 + 4, Math.sin(a) * 2, 3));
      poly.push([basin.x + Math.cos(a) * rr, basin.z + Math.sin(a) * rr]);
    }
  }
  poly.push(...L.reverse());
  return { ...polyOutline(poly, { jag, seed, cell, N }), line: C, halfAt, basin };
}

// Viền kín từ đa giác [[x, z], ...]: sd (khoảng cách có dấu, tính sẵn trên lưới), jagAt (lồi lõm mép), walk (đi vòng cho vách), shape (dáng đất), edgeNear
export function polyOutline(poly, { jag = 4, seed = 7, cell = 4, pad = 200, N = makeNoise(seed) } = {}) {
  // diện tích có dấu -> chiều đi; pháp tuyến hướng ra ngoài
  let area = 0;
  for (let i = 0; i < poly.length; i++) { const a = poly[i], b = poly[(i + 1) % poly.length]; area += a[0] * b[1] - b[0] * a[1]; }
  const sgn = area > 0 ? 1 : -1;

  const jagAt = (x, z) => N.fbm(x / 35 + 9, z / 35, 3) * jag + N.n2(x / 9, z / 9) * jag * 0.35;
  // khoảng cách có dấu tới đa giác (tính sẵn trên lưới cell m rồi nội suy -> nhanh)
  const xs = poly.map((p) => p[0]), zs = poly.map((p) => p[1]);
  const X0 = Math.min(...xs) - pad, X1 = Math.max(...xs) + pad, Z0 = Math.min(...zs) - pad, Z1 = Math.max(...zs) + pad;
  const GW = Math.ceil((X1 - X0) / cell) + 1, GH = Math.ceil((Z1 - Z0) / cell) + 1, G = new Float32Array(GW * GH);
  const exact = (x, z) => {
    let d = Infinity, inside = false;
    for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
      const [ax, az] = poly[j], [bx, bz] = poly[i], vx = bx - ax, vz = bz - az, t = Math.max(0, Math.min(1, ((x - ax) * vx + (z - az) * vz) / (vx * vx + vz * vz || 1)));
      d = Math.min(d, Math.hypot(x - ax - vx * t, z - az - vz * t));
      if ((az > z) !== (bz > z) && x < ax + ((z - az) * vx) / vz) inside = !inside;
    }
    return inside ? -d : d;
  };
  for (let k = 0; k < GH; k++) for (let i = 0; i < GW; i++) G[k * GW + i] = exact(X0 + i * cell, Z0 + k * cell);
  const inside0 = 1;                                                 // ngoài khung lưới: coi như xa ngoài viền
  const raw = (x, z) => {
    const fx = (x - X0) / cell, fz = (z - Z0) / cell;
    if (fx < 0 || fz < 0 || fx >= GW - 1 || fz >= GH - 1) return inside0 * pad;
    const i = Math.floor(fx), k = Math.floor(fz), u = fx - i, v = fz - k, a = G[k * GW + i], b = G[k * GW + i + 1], c = G[(k + 1) * GW + i], d = G[(k + 1) * GW + i + 1];
    return (a * (1 - u) + b * u) * (1 - v) + (c * (1 - u) + d * u) * v;
  };
  const sd = (x, z) => raw(x, z) - jagAt(x, z);

  // đi vòng theo viền mỗi step m: [x, z, nx, nz] (pháp tuyến ra ngoài, làm mượt ở góc) - cho edgeWall
  const walk = (step) => {
    const out = [];
    for (let i = 0; i < poly.length; i++) {
      const a = poly[i], b = poly[(i + 1) % poly.length], dx = b[0] - a[0], dz = b[1] - a[1], l = Math.hypot(dx, dz);
      if (l < 1e-6) continue;
      const n = Math.max(1, Math.round(l / step));
      for (let k = 0; k < n; k++) out.push([a[0] + (dx * k) / n, a[1] + (dz * k) / n, (sgn * dz) / l, (-sgn * dx) / l]);
    }
    const S = out.length, sm = out.map((_, j) => {                   // làm mượt pháp tuyến ±7 điểm (góc gắt không xoắn vách)
      let nx = 0, nz = 0;
      for (let o = -7; o <= 7; o++) { const q = out[(j + o + S) % S]; nx += q[2]; nz += q[3]; }
      const l = Math.hypot(nx, nz) || 1; return [nx / l, nz / l];
    });
    return out.map((p, j) => [p[0], p[1], sm[j][0], sm[j][1]]);
  };
  // điểm viền gần (x, z) nhất: { x, z, nx, nz } (pháp tuyến ra ngoài) - vd chọn chỗ mở sườn dốc
  let W5 = null;
  const edgeNear = (x, z) => { W5 ??= walk(5); let best = null, bd = Infinity; for (const p of W5) { const d = Math.hypot(p[0] - x, p[1] - z); if (d < bd) { bd = d; best = p; } } return { x: best[0], z: best[1], nx: best[2], nz: best[3] }; };
  // dáng đất: ngoài viền dâng lên cao nguyên rise m (sau vách - vách che chỗ nối) + gò đồi hills(x, z) trên cao nguyên;
  // ramps: chỗ vách hở thành sườn dốc thẳng từ đáy lên cao nguyên (dốc đều rise / run), 2 bên thoải dần vào cao nguyên
  const SS = THREE.MathUtils.smoothstep;
  const shape = (rise = 65, { ramps = [], hills = null } = {}) => {
    const plate = (x, z) => { const d = sd(x, z); return rise * SS(d, 6, 45) + (hills ? hills(x, z) * SS(d, 40, 120) : 0); };
    const rk = (r, x, z) => {
      const dx = x - r.x, dz = z - r.z, al = dx * r.nx + dz * r.nz, lat = Math.abs(-dx * r.nz + dz * r.nx);
      return [(1 - SS(lat, r.w / 2, r.w / 2 + (r.side ?? 80))) * (1 - SS(al, r.run + 10, r.run + 50)) * SS(al, -40, -10), al];
    };
    const fn = (x, z, h) => {
      let y = plate(x, z);
      for (const r of ramps) {
        const [k, al] = rk(r, x, z);
        if (k <= 0) continue;
        r.top ??= plate(r.x + r.nx * (r.run + 20), r.z + r.nz * (r.run + 20));
        y += (r.top * Math.max(0, Math.min(1, (al + 2) / r.run)) - y) * k;
      }
      return h + y;
    };
    fn.rampAt = (x, z) => ramps.reduce((m, r) => Math.max(m, rk(r, x, z)[0]), 0);
    fn.plate = plate;
    return fn;
  };
  return { sd, jagAt, walk, shape, edgeNear, poly, half: Math.max(X1 - X0, Z1 - Z0) / 2 };
}

// ---------- Vách hẻm chi tiết (thay edgeWall cho hẻm): lưới dày ~2,5 m, đá phân tầng (mỗi tầng nhô / thụt khác nhau, chân tầng khoét lõm thành gờ),
// trụ đá lồi, khe nứt dọc, đỉnh vách lùi ra sau lởm chởm; ảnh đá dán 3 phía theo toạ độ thế giới (không kéo giãn), rêu phủ mặt gờ hướng lên,
// màu đỉnh: chân vách tối ẩm, hốc / khe tối, các tầng đá ngả màu khác nhau. 1 khối = 1 lệnh vẽ.
//   scene.add(canyonWall({ outline: C, heightAt: land.heightAt, height: 72, back: 45 }));
//   step: m giữa 2 cột dọc viền · rowH: m giữa 2 hàng theo chiều cao · moss: 0..1 rêu trên gờ · lite: bản thưa (step x2, rowH x2)
//   gaps: [{ x, z, w }] chỗ vách hở (sườn dốc / lối lên): vách thấp dần tới chỗ hở trong taper m
//   clear(x, z) -> m: khoảng cách tới thứ vách không được đè lên (vd cầu thang; < 0 = trong vùng cấm) - cột vách đè lên thì bỏ, gần thì thấp dần
export function canyonWall({ outline, heightAt, height = 72, back = 45, step = 2.5, rowH = 2, seed = 23, moss = 0.8, lite = false, gaps = [], taper = 28, clear = null } = {}) {
  if (lite) { step *= 2; rowH *= 2; }
  const N = makeNoise(seed), cols = outline.walk(step), C = cols.length;
  const hash = (a, b) => { const s = Math.sin(a * 127.1 + b * 311.7) * 43758.5453; return s - Math.floor(s); };
  const pos = [], col = [], idx = [], keep = [];
  const gapD = (x, z) => gaps.reduce((d, g) => Math.min(d, Math.hypot(x - g.x, z - g.z) - g.w / 2), Infinity);
  let P = 0;
  const cDark = new THREE.Color(0x4c4238), cBase = new THREE.Color(0xffffff), cWarm = new THREE.Color(0xffd9b0), cCool = new THREE.Color(0xe6dccf), c = new THREE.Color();
  cols.forEach(([x0, z0, nx, nz], j) => {
    const e = outline.jagAt(x0, z0), x = x0 + nx * e, z = z0 + nz * e, u = j * step;
    const g = heightAt(x - nx * 4, z - nz * 4);
    let gd = gapD(x0, z0);
    let crown = 1;
    if (clear) {
      for (const o of [-3, 0, 4, 10, 18]) gd = Math.min(gd, clear(x0 + nx * o, z0 + nz * o));   // mặt vách đè lên -> bỏ cột
      for (const o of [28, back, back + 50]) crown = Math.min(crown, Math.max(0.12, (clear(x0 + nx * o, z0 + nz * o) + 4) / (o + 4)));   // đỉnh vách lùi sau đè lên -> rút ngắn
    }
    const tk = Math.max(0.03, Math.min(1, gd / taper)) ** 0.7, thin = Math.max(0.12, Math.min(1, gd / 60, crown));
    keep[j] = gd > 0;
    const H = tk * (height * (0.78 + 0.32 * N.fbm(u * 0.006 + 3, 1.3, 3)) + Math.max(0, N.ridged(u * 0.015, 4.1, 3) - 0.45) * height * 0.7);
    const Ls = 5 + 2.5 * (0.5 + 0.5 * N.n2(u * 0.004 + 1, 7)), phase = 4 * N.n2(u * 0.008, 3);     // bề dày tầng đá đổi chậm dọc vách, tầng hơi nghiêng
    const prof = [[-3, g - 1.5, 0.55, 0]];                            // [lệch vào trong đá (m), độ cao, độ sáng, tầng]: chân chôn dưới đất
    const rows = Math.max(6, Math.round(H / rowH));
    for (let k = 0; k <= rows; k++) {
      const y = (k / rows) * H, t = y / H;
      const yw = y + 3.5 * N.fbm(u * 0.012 + 7, y * 0.04, 2);                               // tầng đá lượn méo, dày mỏng không đều
      const ly = (yw + phase) / Ls, li = Math.floor(ly), f = Math.pow(ly - li, 0.6 + 0.9 * hash(li, 1.9));
      const shelf = 1.7 * Math.pow(1 - f, 2.5) * (0.5 + hash(li, Math.floor(u / 40)));       // chân mỗi tầng khoét lõm -> gờ nhô ở đỉnh tầng dưới
      const layer = 2.2 * N.n2(li * 1.7 + 0.3, u * 0.02);                                    // mỗi tầng nhô / thụt khác nhau
      const bulge = 5.5 * N.fbm(u * 0.02 + 3, y * 0.012, 3);                                 // trụ đá lồi, vịnh lõm lớn
      const crackV = Math.max(0, (N.ridged(u * 0.11, y * 0.008 + 2, 2) - 0.58) / 0.42);      // khe nứt dọc
      const fine = 0.45 * N.n2(u * 0.7, y * 0.55) + 0.25 * N.n2(u * 1.9 + 5, y * 1.7);
      const o = Math.max(-3.5, 1 + shelf + layer + bulge + crackV * 4 + fine + t * t * 7);
      const light = (0.62 + 0.38 * Math.min(1, y / 10)) * (1 - 0.3 * crackV) * (1 - 0.18 * shelf / 1.7);   // chân vách ẩm tối, khe / hốc tối
      prof.push([o, g + y, light, li]);
    }
    const last = prof[prof.length - 1][0];
    for (const [d, f] of [[3, 1.03], [9, 1.07], [18, 1.1], [30, 1.06], [back, 0.98]])        // đỉnh vách: lùi ra sau lởm chởm
      prof.push([last + (d + N.n2(u * 0.3, d) * 2.5) * thin, g + H * f + N.fbm(u * 0.03 + d, d * 0.05, 3) * H * 0.12, 1.08, -1]);
    prof.push([last + (back + 50) * thin, g + H * 0.6, 1, -1]);
    for (const [o, y, light, li] of prof) {
      pos.push(x + nx * o, y, z + nz * o);
      if (li < 0) c.copy(cCool); else c.copy(cBase).lerp(hash(li, 3.3) > 0.5 ? cWarm : cCool, 0.3 + 0.4 * hash(li, 7.1));   // tầng đá ngả màu
      c.multiplyScalar(light).lerp(cDark, li >= 0 && light < 0.7 ? (0.7 - light) * 1.2 : 0);
      col.push(c.r, c.g, c.b);
    }
    P = Math.max(P, prof.length);
    cols[j].len = prof.length;
  });
  // số hàng mỗi cột khác nhau (vách cao thấp) -> nối 2 cột theo tỉ lệ: mỗi cột kéo cho đủ P điểm (lặp điểm cuối)
  const fixed = [], fcol = [];
  let o = 0;
  for (let j = 0; j < C; j++) {
    const n = cols[j].len;
    for (let k = 0; k < P; k++) {
      const s = Math.min(n - 1, Math.round((k / (P - 1)) * (n - 1)));
      fixed.push(pos[(o + s) * 3], pos[(o + s) * 3 + 1], pos[(o + s) * 3 + 2]);
      fcol.push(col[(o + s) * 3], col[(o + s) * 3 + 1], col[(o + s) * 3 + 2]);
    }
    o += n;
  }
  for (let j = 0; j < C; j++) {
    if (!keep[j] || !keep[(j + 1) % C]) continue;                    // chỗ hở: không nối
    const a = j * P, b = ((j + 1) % C) * P;
    for (let k = 0; k < P - 1; k++) idx.push(a + k, a + k + 1, b + k, b + k, a + k + 1, b + k + 1);
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute("position", new THREE.Float32BufferAttribute(fixed, 3));
  geo.setAttribute("color", new THREE.Float32BufferAttribute(fcol, 3));
  geo.setIndex(idx);
  geo.computeVertexNormals();
  const mat = triplanarRock({ moss });
  const m = new THREE.Mesh(geo, mat);
  m.name = "canyon-wall"; m.receiveShadow = true; m.castShadow = true;
  return m;
}

// Vật liệu đá dán 3 phía theo toạ độ thế giới (không cần UV, không kéo giãn) + rêu phủ mặt hướng lên + nhân màu đỉnh (vertexColors).
// Dùng chung cho vách hẻm, bậc thang đá...: triplanarRock({ tex: "rock" | "ashlar", moss: 0..1, sc: 1 / cỡ ảnh (m) })
const TRI = {};
export function triplanarRock({ tex = "rock", moss = 0.8, sc = 1 / 9, bright = 1.5 } = {}) {
  const key = `${tex}|${moss}|${sc}|${bright}`;
  if (TRI[key]) return TRI[key];
  const rock = surfaceTexture(tex).map, mossT = surfaceTexture("moss").map;
  const mat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.95, metalness: 0, side: THREE.DoubleSide });
  mat.onBeforeCompile = (s) => {
    Object.assign(s.uniforms, { rockMap: { value: rock }, mossMap: { value: mossT }, sc: { value: sc }, mossK: { value: moss }, bright: { value: bright } });
    s.vertexShader = "varying vec3 vTP;\nvarying vec3 vTN;\n" + s.vertexShader.replace("#include <begin_vertex>",
      "#include <begin_vertex>\nvTP = (modelMatrix * vec4(transformed, 1.0)).xyz;\nvTN = normalize(mat3(modelMatrix) * objectNormal);");
    s.fragmentShader = "uniform sampler2D rockMap, mossMap;\nuniform float sc, mossK, bright;\nvarying vec3 vTP;\nvarying vec3 vTN;\n" + s.fragmentShader.replace("#include <map_fragment>", `#include <map_fragment>
vec3 bw = pow(abs(vTN), vec3(4.0)); bw /= (bw.x + bw.y + bw.z);
vec3 tex = texture2D(rockMap, vTP.zy * sc).rgb * bw.x + texture2D(rockMap, vTP.xz * sc).rgb * bw.y + texture2D(rockMap, vTP.xy * sc).rgb * bw.z;
tex = mix(tex, texture2D(rockMap, vTP.xy * sc * 0.23 + 0.5).rgb, 0.3);
vec3 mo = texture2D(mossMap, vTP.xz * sc * 1.7).rgb;
float up = smoothstep(0.32, 0.7, vTN.y + (mo.g - 0.12) * 1.6) * mossK;
diffuseColor.rgb *= mix(tex * bright, mo * 1.1, up);`);
  };
  mat.customProgramCacheKey = () => "tri|" + key;
  return (TRI[key] = mat);
}
