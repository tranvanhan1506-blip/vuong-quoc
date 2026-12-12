// Bờ biển gần (biển ở phía +x so với đường bờ shoreX(z)): bãi cát phủ riêng (ảnh cát tự vẽ: hạt mịn, gợn sóng cát, vụn vỏ sò;
// cát ướt sẫm sát mép nước) + nước nông shader riêng: sát bờ trong vắt thấy cát đáy, vân sáng lăn tăn (caustics) dưới đáy,
// xanh ngọc -> xanh đậm ra khơi, lóa nắng trên sóng, sóng xô lên cát rồi rút (mép bọt ren), các lớp sóng bạc đầu chạy vào bờ.
//   import { createShoreline } from "./lib3d/shoreline.js";
//   const sh = createShoreline({ shoreX: (z) => 1350, level: -1.5, heightAt, bay: 215, sand: [1150, 1420] });   // bay: bờ dài từ -bay .. bay (z); bay + 5 chia hết farStep
//   scene.add(sh.group); mỗi khung hình: sh.update(t, sunDir)   ·   sh.isSea(x, z) -> nước (chặn đường đi)
// Nước: lưới mịn (2 m) quanh mép nước trong vịnh + lưới thưa (20 m) ra tới chân trời (chừa lỗ chỗ lưới mịn).
import { THREE } from "../../lib3d/core.js";

let sandTex = null;
function sandTexture() {                                   // 512 px ~ 10 m cát: hạt mịn + gợn sóng cát uốn lượn + vụn vỏ sò
  if (sandTex) return sandTex;
  const S = 512, c = document.createElement("canvas"); c.width = c.height = S;
  const g = c.getContext("2d"), im = g.createImageData(S, S);
  let seed = 3; const R = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
  const val = new Float32Array(64 * 64).map(() => R());    // nhiễu giá trị tuần hoàn 64 x 64
  const vn = (x, y) => { const xi = Math.floor(x), yi = Math.floor(y), fx = x - xi, fy = y - yi, sx = fx * fx * (3 - 2 * fx), sy = fy * fy * (3 - 2 * fy);
    const v = (i, k) => val[((k & 63) * 64) + (i & 63)];
    return (v(xi, yi) * (1 - sx) + v(xi + 1, yi) * sx) * (1 - sy) + (v(xi, yi + 1) * (1 - sx) + v(xi + 1, yi + 1) * sx) * sy; };
  for (let y = 0; y < S; y++) for (let x = 0; x < S; x++) {
    const u = (x / S) * 64, v = (y / S) * 64;
    const warp = vn(u * 0.15, v * 0.15) * 3 + vn(u * 0.4 + 9, v * 0.4) * 0.8;
    const rip = Math.sin((u * 0.55 + v * 0.2 + warp) * 2.0);                 // gợn sóng cát (thưa, nhạt)
    const grain = R() * 0.5 + vn(u * 4, v * 4) * 0.5;
    let l = 0.9 + 0.028 * rip + 0.11 * (grain - 0.5) + 0.06 * (vn(u * 0.5 + 3, v * 0.5) - 0.5);
    let r = 222 * l, gg = 200 * l, b = 160 * l;
    if (R() < 0.004) { const k = 0.85 + R() * 0.3; r = 240 * k; gg = 232 * k; b = 214 * k; }   // vụn vỏ sò trắng
    else if (R() < 0.006) { r *= 0.62; gg *= 0.6; b *= 0.58; }                                   // hạt sẫm
    im.data.set([r, gg, b, 255], (y * S + x) * 4);
  }
  g.putImageData(im, 0, 0);
  sandTex = new THREE.CanvasTexture(c);
  sandTex.wrapS = sandTex.wrapT = THREE.RepeatWrapping; sandTex.colorSpace = THREE.SRGBColorSpace; sandTex.anisotropy = 4;
  return sandTex;
}

const WATER_VS = `
attribute float aDepth; attribute float aD;
varying float vDepth; varying float vD; varying vec3 vW;
#include <fog_pars_vertex>
void main() {
  vDepth = aDepth; vD = aD;
  vec4 w = modelMatrix * vec4(position, 1.0); vW = w.xyz;
  vec4 mvPosition = viewMatrix * w; gl_Position = projectionMatrix * mvPosition;
  #include <fog_vertex>
}`;
const WATER_FS = `
uniform float uTime, uBright; uniform vec3 uSun, uShallow, uMid, uDeep, uSky;
varying float vDepth; varying float vD; varying vec3 vW;
#include <fog_pars_fragment>
float hash(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
float vnoise(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f);
  return mix(mix(hash(i), hash(i + vec2(1, 0)), f.x), mix(hash(i + vec2(0, 1)), hash(i + vec2(1, 1)), f.x), f.y); }
float fbm(vec2 p) { float s = 0.0, a = 0.5; for (int i = 0; i < 4; i++) { s += a * vnoise(p); p *= 2.03; a *= 0.5; } return s; }
float caustic(vec2 uv, float t) {                         // vân sáng đáy nước (lặp lại khít mỗi ô)
  vec2 p = mod(uv * 6.2831, 6.2831) - 250.0, i = p; float c = 1.0;
  for (int n = 0; n < 4; n++) { float tt = t * (1.0 - 3.5 / float(n + 1));
    i = p + vec2(cos(tt - i.x) + sin(tt + i.y), sin(tt - i.y) + cos(tt + i.x));
    c += 1.0 / length(vec2(p.x / (sin(i.x + tt) / 0.005), p.y / (cos(i.y + tt) / 0.005))); }
  c = 1.17 - pow(c / 4.0, 1.4); return clamp(pow(abs(c), 8.0), 0.0, 1.0);
}
vec2 waveGrad(vec2 p, float t) {
  vec2 g = vec2(0.0), d1 = normalize(vec2(-1.0, 0.3)), d2 = normalize(vec2(-0.7, -1.0)), d3 = normalize(vec2(0.4, 0.9));
  g += d1 * 0.2 * 0.5 * cos(dot(d1, p) * 0.2 + t * 1.2);
  g += d2 * 0.45 * 0.12 * cos(dot(d2, p) * 0.45 + t * 1.9);
  g += d3 * 1.1 * 0.04 * cos(dot(d3, p) * 1.1 + t * 2.8);
  return g;
}
void main() {
  float d = vD, depth = max(vDepth, 0.0);
  // sóng xô: mép nước tiến lên cát rồi rút (mỗi đoạn bờ lệch nhịp)
  bool nearShore = d < 34.0;                              // xa bờ: bỏ sóng xô / bọt / vân đáy (đỡ nặng card đồ hoạ)
  float front = 99.0;
  if (nearShore) {
    float ph = uTime * 0.55 + vW.z * 0.012 + fbm(vW.xz * 0.04) * 2.5;
    float sw = -1.0 - 5.5 * (0.5 + 0.5 * sin(ph));
    front = d - sw;
    if (front < 0.0) discard;
  }
  float k1 = smoothstep(0.0, 2.2, depth), k2 = smoothstep(2.5, 11.0, depth);
  vec3 col = mix(uShallow, uMid, k1); col = mix(col, uDeep, k2);
  float alpha = mix(0.12, 0.72, k1); alpha = mix(alpha, 1.0, smoothstep(2.5, 8.0, depth));
  if (depth < 3.5) {
    float cs = caustic(vW.xz / 8.0, uTime * 0.45) * (1.0 - smoothstep(0.4, 3.5, depth));
    col += vec3(0.85, 1.0, 1.0) * cs * 0.6; alpha += cs * 0.18;
  }
  vec2 g = waveGrad(vW.xz, uTime) * smoothstep(0.2, 2.0, depth);
  vec3 n = normalize(vec3(-g.x, 1.0, -g.y)), V = normalize(cameraPosition - vW);
  float fres = pow(1.0 - max(dot(n, V), 0.0), 3.0);
  col = mix(col, uSky, fres * 0.45 * k1);
  float spec = pow(max(dot(n, normalize(uSun + V)), 0.0), 140.0) * 1.4;
  col += spec; alpha = max(alpha, min(1.0, spec));
  // bọt: ren ở mép sóng xô + lớp sóng bạc đầu chạy vào bờ
  if (nearShore) {
    float lace = fbm(vW.xz * 0.9 + vec2(uTime * 0.25, uTime * 0.05));
    float edge = 1.0 - smoothstep(0.0, 2.2 + lace * 2.2, front);
    float foamA = edge * smoothstep(0.3, 0.55, lace + edge * 0.45);
    float bp = fract(d / 8.0 + uTime * 0.085 + fbm(vW.xz * 0.025) * 0.7);
    float br = smoothstep(0.0, 0.05, bp) * (1.0 - smoothstep(0.07, 0.28, bp)) * (1.0 - smoothstep(8.0, 30.0, d)) * smoothstep(1.0, 4.0, d);
    float foamB = br > 0.001 ? br * smoothstep(0.45, 0.68, fbm(vW.xz * 0.6 - vec2(uTime * 0.2, 0.0))) : 0.0;
    float foam = clamp(foamA + foamB * 0.85, 0.0, 1.0);
    col = mix(col, vec3(1.0), foam); alpha = max(alpha, foam * 0.92);
  }
  gl_FragColor = vec4(col * uBright, clamp(alpha, 0.0, 1.0));
  #include <fog_fragment>
}`;

// Nước trong kiểu ven biển cho suối / hồ (dùng shader nước biển, bỏ sóng xô): mép nông xanh ngọc, giữa xanh lam, vân sáng đáy, lấp lánh nắng.
//   lưới cần thuộc tính aDepth (độ sâu m tại đỉnh) + aD (đặt 99: không phải mép sóng) - vd createTerrain({ riverShape: { material: clearWater() } })
//   tự chạy theo thời gian (không cần gọi update)
//   waves: 0..1 độ gợn sóng (suối: 0,3 - vệt nắng nhỏ, mịn; biển: 1)
//   depthK: nhân độ sâu (suối nông 1 m mà muốn giữa dòng đậm như nước sâu: 5) - mép nước vẫn trong
export function clearWater({ colors = { shallow: 0x8fe0d2, mid: 0x1f9ea6, deep: 0x0b5f80, sky: 0xd6ecf2 }, bright = 0.92, sun = [0.4, 0.8, 0.3], depthK = 1, waves = 1 } = {}) {
  const uniforms = THREE.UniformsUtils.merge([THREE.UniformsLib.fog, {
    uTime: { value: 0 }, uBright: { value: bright }, uSun: { value: new THREE.Vector3(...sun).normalize() },
    uShallow: { value: new THREE.Color(colors.shallow) }, uMid: { value: new THREE.Color(colors.mid) }, uDeep: { value: new THREE.Color(colors.deep) }, uSky: { value: new THREE.Color(colors.sky) },
  }]);
  uniforms.uDepthK = { value: depthK }; uniforms.uWaves = { value: waves };
  const fs = WATER_FS.replace("uniform float uTime, uBright;", "uniform float uTime, uBright, uDepthK, uWaves;").replace("depth = max(vDepth, 0.0);", "depth = max(vDepth, 0.0) * uDepthK;")
    .replace("vec2 g = waveGrad(vW.xz, uTime)", "vec2 g = (waveGrad(vW.xz * 3.0, uTime * 1.6) * 0.5 + waveGrad(vW.xz * 7.0 + 31.0, uTime * 2.3) * 0.5) * uWaves")   // sóng nhỏ, gợn mịn (vệt nắng nhỏ li ti)
    .replace("float spec = pow(max(dot(n, normalize(uSun + V)), 0.0), 140.0) * 1.4;", "float spec = pow(max(dot(n, normalize(uSun + V)), 0.0), mix(400.0, 140.0, uWaves)) * mix(0.8, 1.4, uWaves);");
  if (!fs.includes("uWaves;") || !fs.includes("* uWaves") || !fs.includes("mix(400.0")) throw new Error("clearWater: shader nước đã đổi, sửa lại chỗ thay");
  const mat = new THREE.ShaderMaterial({ uniforms, vertexShader: WATER_VS, fragmentShader: fs, transparent: true, depthWrite: false, fog: true });
  mat.onBeforeRender = () => { uniforms.uTime.value = performance.now() / 1000; };
  return mat;
}

export function createShoreline({ shoreX, level = -1.5, heightAt, bay = 215, sand = [1150, 1560], near = [1296, 1456], far = 3200, farStep = 20, step = 2, sandStep = 2.5,
  colors = { shallow: 0x9fe8de, mid: 0x2bb3b6, deep: 0x0d5b84, sky: 0xd6ecf2 }, bright = 0.92 } = {}) {
  const group = new THREE.Group();
  const sm = THREE.MathUtils.smoothstep;
  // ---------- cát phủ riêng: lưới bám mặt đất (cả đáy nước nông), mép mờ dần lẫn vào đất ----------
  {
    const [x0, x1] = sand, nx = Math.ceil((x1 - x0) / sandStep), nz = Math.ceil((2 * bay) / sandStep), pos = [], col = [], uv = [], idx = [];
    for (let k = 0; k <= nz; k++) for (let i = 0; i <= nx; i++) {
      const x = x0 + ((x1 - x0) * i) / nx, z = -bay + (2 * bay * k) / nz, d = x - shoreX(z);
      pos.push(x, heightAt(x, z) + 0.04, z); uv.push(x / 10, z / 10);
      const wet = sm(d, -16, -3), sub = sm(d, 0, 6);                       // cát ướt sát mép, dưới nước sẫm hơn
      const l = 1 - 0.42 * wet - 0.12 * sub;
      const a = sm(x, x0, x0 + 60) * (1 - sm(Math.abs(z), bay - 30, bay)) * (1 - sm(x, x1 - 60, x1));   // mép lẫn vào đất / chân mũi đá
      col.push(l * (1 - 0.05 * wet), l, l * (1 + 0.03 * wet), a);
    }
    for (let k = 0; k < nz; k++) for (let i = 0; i < nx; i++) { const a = k * (nx + 1) + i, b = a + nx + 1; idx.push(a, b, a + 1, a + 1, b, b + 1); }
    const g = new THREE.BufferGeometry();
    g.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3));
    g.setAttribute("color", new THREE.Float32BufferAttribute(col, 4));
    g.setAttribute("uv", new THREE.Float32BufferAttribute(uv, 2));
    g.setIndex(idx); g.computeVertexNormals();
    const m = new THREE.Mesh(g, new THREE.MeshStandardMaterial({ map: sandTexture(), vertexColors: true, transparent: true, roughness: 0.92,
      polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 }));
    m.name = "sand"; m.renderOrder = 2; m.receiveShadow = true; m.userData.noCast = true;
    group.add(m);
  }
  // ---------- nước ----------
  const uniforms = THREE.UniformsUtils.merge([THREE.UniformsLib.fog, {
    uTime: { value: 0 }, uBright: { value: bright }, uSun: { value: new THREE.Vector3(0.4, 0.8, 0.3).normalize() },
    uShallow: { value: new THREE.Color(colors.shallow) }, uMid: { value: new THREE.Color(colors.mid) }, uDeep: { value: new THREE.Color(colors.deep) }, uSky: { value: new THREE.Color(colors.sky) },
  }]);
  const mat = new THREE.ShaderMaterial({ uniforms, vertexShader: WATER_VS, fragmentShader: WATER_FS, transparent: true, depthWrite: false, fog: true });
  const vert = (pos, dep, dd, x, z, lift) => {                  // lift: sát bờ nước bám mặt cát (sóng xô lên cát)
    const h = heightAt(x, z), d = x - shoreX(z);
    pos.push(x, lift && d < 0.5 ? Math.max(level, h + 0.03) : level, z);
    dep.push(Math.max(0.03, level - h)); dd.push(d);
  };
  const mesh = (pos, dep, dd, idx, name) => {
    const g = new THREE.BufferGeometry();
    g.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3));
    g.setAttribute("aDepth", new THREE.Float32BufferAttribute(dep, 1));
    g.setAttribute("aD", new THREE.Float32BufferAttribute(dd, 1));
    g.setIndex(idx); g.computeBoundingSphere();
    const m = new THREE.Mesh(g, mat); m.name = name; m.renderOrder = 3; m.userData.noCast = true;
    group.add(m);
  };
  {                                                              // lưới mịn quanh mép nước trong vịnh
    const [x0, x1] = near, nx = Math.round((x1 - x0) / step), nz = Math.round((2 * (bay + 5)) / step), pos = [], dep = [], dd = [], idx = [];
    for (let k = 0; k <= nz; k++) for (let i = 0; i <= nx; i++) vert(pos, dep, dd, x0 + (i * (x1 - x0)) / nx, -(bay + 5) + (k * 2 * (bay + 5)) / nz, true);
    for (let k = 0; k < nz; k++) for (let i = 0; i < nx; i++) { const a = k * (nx + 1) + i, b = a + nx + 1; idx.push(a, b, a + 1, a + 1, b, b + 1); }
    mesh(pos, dep, dd, idx, "shore-water");
  }
  {                                                              // lưới thưa ra khơi, chừa lỗ lưới mịn
    const X0 = 1236, nx = Math.round(far / farStep), nz = Math.round((2 * far) / farStep), pos = [], dep = [], dd = [], idx = [];
    for (let k = 0; k <= nz; k++) for (let i = 0; i <= nx; i++) vert(pos, dep, dd, X0 + i * farStep, -far + k * farStep, false);
    for (let k = 0; k < nz; k++) for (let i = 0; i < nx; i++) {
      const cx = X0 + (i + 0.5) * farStep, cz = -far + (k + 0.5) * farStep;
      if (cx > near[0] && cx < near[1] && Math.abs(cz) < bay + 5) continue;
      const a = k * (nx + 1) + i, b = a + nx + 1; idx.push(a, b, a + 1, a + 1, b, b + 1);
    }
    mesh(pos, dep, dd, idx, "sea");
  }
  return {
    group, level,
    isSea: (x, z) => x > shoreX(z),
    update(t, sunDir) { uniforms.uTime.value = t; if (sunDir) uniforms.uSun.value.copy(sunDir).normalize(); },
  };
}
