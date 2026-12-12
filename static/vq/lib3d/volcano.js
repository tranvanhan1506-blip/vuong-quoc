// Núi lửa: dáng núi cộng vào mặt đất + lưới núi riêng chi tiết (ô 2 m) phủ lên: sườn có gờ đá + khe rãnh toả từ đỉnh xuống (lượn, rẽ nhánh),
// đá bazan xám đen có vệt chảy dọc sườn (gờ sáng, rãnh tối); dung nham CHỈ ở hồ trong miệng núi + vài dòng đỏ cam chảy theo rãnh (rộng dần, rẽ nhánh,
// vảy đá nguội trôi xuôi dòng, mép dòng nguội đen còn khe sáng); khói bốc từ miệng + tàn lửa bay (embers.js).
//   import { volcano } from "./lib3d/volcano.js";
//   const V = volcano({ x: 430, z: -150, R: 220, H: 165, crater: 48, depth: 38, flows: [2.5, 4.4, 0.6] });   // flows: góc (radian) các dòng dung nham
//   createTerrain({ ..., shape: (x, z, h) => base(x, z, h) + V.height(x, z) });     // mặt đất: dáng núi trơn, thấp hơn lưới núi vài m (lưới núi luôn phủ kín)
//   const g = V.build({ heightAt: land.heightAt, camera }); scene.add(g); mỗi khung: V.update(dt)
//   V.heat(x, z): 0..1 độ nóng (> 0,45: dung nham) · V.solid(x, z): trên thân núi (chưa có lối lên -> chặn đường đi) · V.surfaceAt(x, z): mặt núi thật · V.rim
import { THREE } from "../../lib3d/core.js";
import { makeNoise } from "../../lib3d/terrain.js";
import { createEmbers, createSmoke } from "../../lib3d/embers.js";

export function volcano({ x: X, z: Z, R = 220, H = 165, crater = 48, depth = 38, flows = [], seed = 13 } = {}) {
  const N = makeNoise(seed), SS = THREE.MathUtils.smoothstep;
  const cone = (d) => H * Math.pow(Math.max(0, 1 - d / R), 1.6);                 // sườn lõm: đỉnh dốc, chân thoải rộng
  const rimTop = cone(crater) + 6;
  const prof = (d) => d < crater ? rimTop - depth + depth * Math.pow(SS(d, crater * 0.45, crater), 1.4) : cone(d) + 7 * Math.exp(-(((d - crater) / 9) ** 2));
  const wrap = (a) => Math.atan2(Math.sin(a), Math.cos(a));
  // dòng dung nham: tim dòng lượn theo khoảng cách, nửa dưới rẽ thêm 1 nhánh; bề rộng tăng dần xuống chân
  const FLOW_END = R * 0.82;
  const flowAng = (f, d) => f + 0.2 * Math.sin(d / 37 + f * 3) + 0.08 * Math.sin(d / 13 + f);
  const strands = flows.flatMap((f, i) => [[f, 0, 1], [f, (i % 2 ? -1 : 1) * 0.16, 0.85]]);      // [góc, lệch nhánh, độ nóng]
  const flowW = (d) => 4 + 8 * SS(d, crater, FLOW_END);
  const flowNear = (d, a) => {                                                     // { k: 0..1 trong dòng, s: độ nóng nhánh }
    let k = 0, s = 0;
    for (const [f, o, hs] of strands) {
      const br = o * SS(d, R * 0.3, R * 0.65);
      if (o && br === 0) continue;
      const e = Math.abs(wrap(a - flowAng(f, d) - br)) * d, v = Math.exp(-((e / flowW(d)) ** 2));
      if (v * hs > k * s) { k = v; s = hs; }
    }
    return { k, s };
  };
  // gờ + rãnh toả tròn: nhiễu gờ theo góc (cong lượn nhờ lệch góc theo nhiễu), biên độ lớn ở giữa sườn, tắt dần ở chân + sát miệng
  const amp = (d) => 8 * SS(d, crater + 4, crater + 40) * (1 - SS(d, R * 0.55, R * 0.97));
  const detail = (x, z) => {
    const dx = x - X, dz = z - Z, d = Math.hypot(dx, dz);
    if (d > R || d < crater) return 0;
    const a = Math.atan2(dz, dx), w = 0.35 * N.fbm(d / 55, a * 2.5 + 4, 2);
    const ca = Math.cos(a + w), sa = Math.sin(a + w), ring = 7.5;                  // góc -> vòng tròn trong không gian nhiễu (không đứt nối ở góc ±π)
    const rg = N.ridged(ca * ring + d / 160, sa * ring - d / 190, 3);              // 0..~1: gờ nhọn
    const fine = N.fbm(dx / 9, dz / 9, 2);
    let h = amp(d) * (rg * 1.6 - 0.75) + 0.9 * fine * SS(d, crater, crater + 15);
    if (flows.length && d < FLOW_END + 10) h -= 3.2 * flowNear(d, a).k * SS(d, crater, crater + 15) * (1 - SS(d, FLOW_END - 10, FLOW_END + 10));   // dòng chảy theo rãnh
    return h;
  };
  const off = (d) => (amp(d) * 1.2 + 4) * (1 - SS(d, R * 0.9, R));                // mặt đất thấp hơn lưới núi chừng này (không xuyên lên)
  const height = (x, z) => {                                                       // phần cộng vào mặt đất (trơn)
    const d = Math.hypot(x - X, z - Z);
    if (d > R * 1.02) return 0;
    return prof(d) - off(d) + (d < crater ? N.n2((x - X) / 9, (z - Z) / 9) : 0);
  };
  const heat = (x, z) => {
    const dx = x - X, dz = z - Z, d = Math.hypot(dx, dz);
    if (d > R) return 0;
    let k = 0.13 * (1 - SS(d, crater, crater * 1.5));                             // vành miệng còn ấm
    if (d < crater * 0.62) k = 1;                                                  // hồ dung nham
    else if (d < crater) k = Math.max(k, 0.7 * (1 - SS(d, crater * 0.62, crater)));
    if (flows.length && d > crater * 0.8 && d < FLOW_END) { const f = flowNear(d, Math.atan2(dz, dx)); k = Math.max(k, f.k * f.s * (1 - 0.3 * SS(d, R * 0.45, FLOW_END)) * (1 - SS(d, FLOW_END - 25, FLOW_END))); }
    return k;
  };
  const cover = (x, z) => 1 - SS(Math.hypot(x - X, z - Z), R * 0.78, R * 1.0);
  const solid = (x, z) => Math.hypot(x - X, z - Z) < R * 0.88;
  let mat = null, emb = null, smoke = null, t = 0, lakeY = 0, HA = null;
  const surfaceAt = (x, z) => { const d = Math.hypot(x - X, z - Z); return HA ? HA(x, z) + (d < R * 1.02 ? off(d) + detail(x, z) : 0) : 0; };

  function build({ heightAt, camera = null, cell = 2, embers = 360, smokeN = 70 } = {}) {
    HA = heightAt;
    const g = new THREE.Group();
    const S = R * 1.02, n = Math.ceil((2 * S) / cell) + 1, NN = n * n;
    const pos = new Float32Array(NN * 3), ht = new Float32Array(NN), cv = new Float32Array(NN), uv = new Float32Array(NN * 2), rid = new Float32Array(NN), idx = [];
    // toạ độ "trải phẳng" theo sườn: bán kính -> độ dài dọc dáng núi (mảng nứt không bị kéo dãn trên sườn dốc)
    const ND = Math.ceil(S * 1.5) + 2, arc = new Float32Array(ND);
    for (let m = 1; m < ND; m++) arc[m] = arc[m - 1] + Math.hypot(1, prof(m) - prof(m - 1));
    const arcAt = (d) => { const f = Math.min(ND - 1.001, d), m = Math.floor(f); return arc[m] + (arc[m + 1] - arc[m]) * (f - m); };
    for (let k = 0; k < n; k++) for (let i = 0; i < n; i++) {
      const x = X - S + i * cell, z = Z - S + k * cell, j = k * n + i, d = Math.hypot(x - X, z - Z), s2 = d > 0.01 ? arcAt(d) / d : 1;
      const dt = d < R * 1.02 ? detail(x, z) : 0;
      pos.set([x, heightAt(x, z) + (d < R * 1.02 ? off(d) : 0) + dt + 0.25, z], j * 3);
      ht[j] = heat(x, z); cv[j] = cover(x, z); rid[j] = THREE.MathUtils.clamp(dt / 6, -1, 1);
      uv[j * 2] = X + (x - X) * s2; uv[j * 2 + 1] = Z + (z - Z) * s2;
    }
    for (let k = 0; k < n - 1; k++) for (let i = 0; i < n - 1; i++) {
      const a = k * n + i, b = a + 1, c = a + n, d = c + 1;
      if (cv[a] + cv[b] + cv[c] + cv[d] <= 0) continue;
      idx.push(a, c, b, b, c, d);
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute("position", new THREE.BufferAttribute(pos, 3));
    geo.setAttribute("heat", new THREE.BufferAttribute(ht, 1));
    geo.setAttribute("cover", new THREE.BufferAttribute(cv, 1));
    geo.setAttribute("unroll", new THREE.BufferAttribute(uv, 2));
    geo.setAttribute("ridge", new THREE.BufferAttribute(rid, 1));
    geo.setIndex(idx); geo.computeVertexNormals();
    mat = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.88, metalness: 0, transparent: true, depthWrite: true, polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -4 });
    mat.onBeforeCompile = (s) => {
      s.uniforms.time = { value: 0 };
      s.uniforms.ctr = { value: new THREE.Vector3(X, crater, Z) };
      mat.userData.shader = s;
      s.vertexShader = "attribute float heat, cover, ridge;\nattribute vec2 unroll;\nvarying float vHeat, vCover, vRidge;\nvarying vec3 vTP;\nvarying vec2 vFP;\n" + s.vertexShader.replace("#include <begin_vertex>",
        "#include <begin_vertex>\nvHeat = heat; vCover = cover; vRidge = ridge; vTP = (modelMatrix * vec4(transformed, 1.0)).xyz; vFP = unroll;");
      s.fragmentShader = `uniform float time;\nuniform vec3 ctr;\nvarying float vHeat, vCover, vRidge;\nvarying vec3 vTP;\nvarying vec2 vFP;
vec2 hh(vec2 p) { p = vec2(dot(p, vec2(127.1, 311.7)), dot(p, vec2(269.5, 183.3))); return fract(sin(p) * 43758.5453); }
float nz(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f); float a = hh(i).x, b = hh(i + vec2(1, 0)).x, c = hh(i + vec2(0, 1)).x, d = hh(i + vec2(1, 1)).x; return mix(mix(a, b, f.x), mix(c, d, f.x), f.y); }
vec2 vor(vec2 p) { vec2 i = floor(p), f = fract(p); float d1 = 8.0, d2 = 8.0; float id = 0.0;
  for (int y = -1; y <= 1; y++) for (int x = -1; x <= 1; x++) { vec2 g = vec2(x, y), o = hh(i + g); vec2 r = g + o - f; float d = dot(r, r);
    if (d < d1) { d2 = d1; d1 = d; id = dot(i + g, vec2(7.0, 113.0)); } else if (d < d2) d2 = d; }
  return vec2(sqrt(d2) - sqrt(d1), fract(sin(id) * 43758.5453)); }
` + s.fragmentShader
        .replace("#include <map_fragment>", `#include <map_fragment>
float hot = vHeat;
vec2 rel = vTP.xz - ctr.xz; float dc = length(rel), ang = atan(rel.y, rel.x);
vec2 outw = rel / max(dc, 0.001);
// đá: xám đen, vệt chảy dọc sườn (sọc theo góc, lượn), gờ sáng rãnh tối, sát miệng ngả nâu tro
float streak = 0.5 + 0.5 * sin(ang * 97.0 + 5.0 * nz(rel * 0.02) + dc * 0.015);
streak = mix(streak, 0.5 + 0.5 * sin(ang * 231.0 + 3.0 * nz(rel * 0.05)), 0.4);
float grain = nz(vTP.xz * 0.9) * 0.6 + nz(vTP.xz * 3.1) * 0.4;
vec3 rock = vec3(0.042, 0.041, 0.041) * (0.75 + 0.35 * streak) * (0.8 + 0.4 * grain);
rock *= 0.7 + 0.55 * clamp(vRidge * 0.5 + 0.5, 0.0, 1.0);
rock = mix(rock, vec3(0.1, 0.075, 0.06), smoothstep(ctr.y * 2.4, ctr.y * 1.1, dc) * 0.5);
// dung nham: vảy đá nguội trôi xuôi dòng (ra ngoài), khe giữa vảy sáng; mép dòng nguội đen còn khe mảnh
vec2 fp = vFP - outw * time * 0.9 * step(0.3, hot) * step(ctr.y * 0.95, dc) + vec2(time * 0.25, time * 0.17) * step(0.97, hot);
vec2 wp = fp + vec2(nz(fp * 0.15), nz(fp * 0.15 + 7.0)) * 2.0;
float cellSz = mix(2.6, 1.8, hot);
vec2 v1 = vor(wp / cellSz);
float far1 = smoothstep(0.25, 0.7, length(fwidth(wp)) / cellSz);
float molten = smoothstep(0.55, 0.95, hot);                                   // lõi dòng: lỏng nhiều, vảy ít
float crackW = mix(0.05, 0.3, smoothstep(0.12, 0.5, hot)) + 0.35 * molten;
float lava = (1.0 - smoothstep(crackW * 0.5, crackW, v1.x)) * smoothstep(0.1, 0.25, hot);
lava = mix(lava, clamp(crackW, 0.0, 1.0) * smoothstep(0.1, 0.25, hot), far1);
float flick = 0.82 + 0.18 * sin(time * 1.5 + v1.y * 31.0) * sin(time * 0.8 + vTP.x * 0.05);
float core = clamp((1.0 - v1.x / max(crackW, 0.001)) * 0.6 + molten * 0.5, 0.0, 1.0);
vec3 lavaCol = mix(vec3(0.65, 0.03, 0.0), vec3(1.0, 0.3, 0.01), core);
lavaCol = mix(lavaCol, vec3(1.0, 0.55, 0.1), molten * core * core * 0.35);
vec3 crust = vec3(0.03, 0.025, 0.024) * (0.7 + 0.6 * v1.y);
vec3 baseCol = mix(rock, crust, smoothstep(0.08, 0.3, hot));
vec3 lavaGlow = lavaCol * lava * (0.55 + 0.6 * hot) * flick + vec3(0.5, 0.08, 0.0) * smoothstep(0.03, 0.45, hot) * 0.18;   // ửng đỏ quanh dòng
diffuseColor.rgb = mix(baseCol, lavaCol * 0.2, lava);
diffuseColor.a = vCover;`)
        .replace("#include <emissivemap_fragment>", "#include <emissivemap_fragment>\ntotalEmissiveRadiance += lavaGlow;");
    };
    mat.customProgramCacheKey = () => "volcano-rock2";
    const mesh = new THREE.Mesh(geo, mat);
    mesh.renderOrder = 2; mesh.receiveShadow = true; mesh.castShadow = false; mesh.name = "volcano-lava";
    g.add(mesh);
    // ---- khói + tàn lửa ----
    lakeY = surfaceAt(X, Z);
    const flowPts = [];
    for (const [f, o] of strands) for (let d = crater; d < FLOW_END - 20; d += 5) { const a = flowAng(f, d) + o * SS(d, R * 0.3, R * 0.65), x = X + Math.cos(a) * d, z = Z + Math.sin(a) * d; if (heat(x, z) > 0.4) flowPts.push([x, surfaceAt(x, z), z]); }
    emb = createEmbers({ count: embers, rise: [4, 12], life: [2, 5.5], size: [0.35, 0.8], swirl: 2.2,
      spawn: (v) => {
        if (!flowPts.length || Math.random() < 0.65) { const a = Math.random() * 6.28, r = Math.sqrt(Math.random()) * crater * 0.6; v.set(X + Math.cos(a) * r, lakeY + 1, Z + Math.sin(a) * r); }
        else { const p = flowPts[Math.floor(Math.random() * flowPts.length)]; v.set(p[0] + (Math.random() - 0.5) * 6, p[1] + 0.5, p[2] + (Math.random() - 0.5) * 6); }
      } });
    smoke = createSmoke({ count: smokeN, rise: [8, 14], life: [16, 26], size: [16, 110], wind: [3, 1.2], color: 0x8a837e, opacity: 0.5,
      spawn: (v) => { const a = Math.random() * 6.28, r = Math.random() * crater * 0.5; v.set(X + Math.cos(a) * r, lakeY + 4, Z + Math.sin(a) * r); } });
    g.add(emb.points, smoke.points);
    if (camera) for (const p of [emb.points, smoke.points]) p.onBeforeRender = (r) => { p.material.uniforms.scale.value = r.domElement.height * 0.5 / Math.tan(THREE.MathUtils.degToRad(camera.fov) / 2); };
    return g;
  }
  function update(dt) {
    t += dt;
    if (mat?.userData.shader) mat.userData.shader.uniforms.time.value = t;
    emb?.update(dt); smoke?.update(dt);
  }
  return { height, heat, cover, solid, surfaceAt, ground: (h) => { HA = h; }, build, update, rim: { x: X, z: Z, r: crater }, get lakeY() { return lakeY; }, R, H };
}
