// THÁC NƯỚC: dải nước chảy bám theo mặt đất từ điểm trên xuống điểm dưới (chỗ dốc thành thác trắng xoá, chỗ thoải là dòng xanh trong),
// bọt trắng loang ở chân thác, bụi nước bốc lên trôi theo gió.
//   import { createWaterfall } from "./lib3d/waterfall.js";
//   const wf = createWaterfall({ from: [x, y, z], to: [x, y, z], heightAt, width: [7, 12] });   // from: mép nước trên (y = mực nước), to: mặt vũng dưới
//   scene.add(wf.group); mỗi khung: wf.update(dt, camera.position)
// 3 mức theo khoảng cách: gần (< near) đủ cả bụi nước · giữa (< far) dải nước + bọt · xa: chỉ dải nước
//   const ff = createFreeFall({ lip: [x, y, z], dir: [ux, uz], bottom: y vũng, strands: [{ off, w }], speed: 3.5 });   // thác rơi tự do (cách vách, có khoảng trống phía sau)
//   scene.add(ff.group); ff.update(dt, camera.position) · ff.landing -> [[x, y, z], ...] chỗ từng luồng chạm nước
import { THREE } from "../../lib3d/core.js";

const VS = `
attribute float aSteep, aEnd; varying float vSteep, vEnd; varying vec2 vUv;
#include <fog_pars_vertex>
void main() { vSteep = aSteep; vEnd = aEnd; vUv = uv; vec4 mvPosition = modelViewMatrix * vec4(position, 1.0); gl_Position = projectionMatrix * mvPosition;
  #include <fog_vertex>
}`;
const NOISE = `
float hash(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
float vnoise(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f);
  return mix(mix(hash(i), hash(i + vec2(1, 0)), f.x), mix(hash(i + vec2(0, 1)), hash(i + vec2(1, 1)), f.x), f.y); }
float fbm(vec2 p) { float s = 0.0, a = 0.5; for (int i = 0; i < 4; i++) { s += a * vnoise(p); p *= 2.03; a *= 0.5; } return s; }`;
// dải nước: vUv.x = ngang (0..1), vUv.y = quãng đường dọc dòng (m); chỗ dốc chảy nhanh + trắng bọt, vệt nước kéo dài theo dòng
const FS = `
uniform float uTime, uPhase; uniform vec3 uDeep, uShallow; varying float vSteep, vEnd; varying vec2 vUv;
#include <fog_pars_fragment>
${NOISE}
void main() {
  float sp = mix(1.2, 7.0, vSteep);
  vec2 q = vec2(vUv.x * 7.0 + uPhase, vUv.y * 0.35 - uTime * sp * 0.35);
  float streak = fbm(q * vec2(1.0, 0.25)), foam = fbm(q * 2.3 + 7.0);
  float lines = smoothstep(0.5, 0.78, fbm(vec2(vUv.x * 22.0 + uPhase * 3.0, vUv.y * 0.06 - uTime * sp * 0.09)));   // vệt nước dọc dòng
  float dark = smoothstep(0.55, 0.3, fbm(vec2(vUv.x * 9.0 + 3.0, vUv.y * 0.05 - uTime * sp * 0.07)));   // dải nước mỏng lộ màu xanh
  float edge = smoothstep(0.0, 0.16 + 0.1 * foam, vUv.x) * (1.0 - smoothstep(0.84 - 0.1 * foam, 1.0, vUv.x));
  vec3 col = mix(uDeep, uShallow, streak);
  float white = clamp(vSteep * (0.72 + 0.4 * lines + 0.3 * foam) * (1.0 - 0.3 * dark) + smoothstep(0.66, 0.82, foam) * 0.3, 0.0, 1.0);
  col *= mix(1.0, 0.82, dark * vSteep);
  col = mix(col, vec3(0.96, 0.98, 1.0), white);
  float a = edge * mix(0.78, 0.95, white) * (0.85 + 0.15 * streak) * smoothstep(0.0, 1.0, vEnd * (0.7 + 0.6 * foam));   // vEnd: đầu / cuối luồng tan dần, mép rách
  if (a < 0.02) discard;
  gl_FragColor = vec4(col, a);
  #include <fog_fragment>
}`;
// bọt chân thác: đĩa bọt loang, chảy toả ra
const FOAM_FS = `
uniform float uTime; varying vec2 vUv; varying float vSteep, vEnd;
#include <fog_pars_fragment>
${NOISE}
void main() {
  vec2 c = vUv - 0.5; float r = length(c) * 2.0, ang = atan(c.y, c.x);
  float n = fbm(vec2(ang * 3.0, r * 4.0 - uTime * 0.8)) * 0.6 + fbm(vUv * 9.0 + uTime * 0.3) * 0.4;
  float a = (1.0 - smoothstep(0.35, 1.0, r + 0.25 * n)) * smoothstep(0.35, 0.6, n + 0.25 * (1.0 - r));
  if (a < 0.02) discard;
  gl_FragColor = vec4(vec3(0.95, 0.97, 1.0), a * 0.9);
  #include <fog_fragment>
}`;

let mistTex = null;
function mistTexture() {
  if (mistTex) return mistTex;
  const c = Object.assign(document.createElement("canvas"), { width: 64, height: 64 }), g = c.getContext("2d"), q = g.createRadialGradient(32, 32, 2, 32, 32, 31);
  q.addColorStop(0, "rgba(255,255,255,0.75)"); q.addColorStop(0.5, "rgba(255,255,255,0.3)"); q.addColorStop(1, "rgba(255,255,255,0)");
  g.fillStyle = q; g.fillRect(0, 0, 64, 64);
  return (mistTex = new THREE.CanvasTexture(c));
}
const shaderMat = (fs, uniforms) => new THREE.ShaderMaterial({
  uniforms: THREE.UniformsUtils.merge([THREE.UniformsLib.fog, uniforms]), vertexShader: VS, fragmentShader: fs,
  transparent: true, depthWrite: false, side: THREE.DoubleSide, fog: true,
  polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2,
});

export function createWaterfall({ from, to, heightAt, width = [7, 11], lift = 0.35, step = 1, near = 220, far = 700,
  colors = { deep: 0x1f8f9a, shallow: 0x7fd3c6 }, mist = 14, foamR = null } = {}) {
  const group = new THREE.Group();
  const [ax, ay, az] = from, [bx, by, bz] = to, L = Math.hypot(bx - ax, bz - az), ux = (bx - ax) / L, uz = (bz - az) / L, nx = -uz, nz = ux;
  // mặt nước bám đất: không cao hơn mực trên, không thấp hơn mặt vũng dưới; dốc -> aSteep
  const n = Math.max(2, Math.ceil(L / step)), P = [], UV = [], ST = [], I = [], Y = [];
  for (let i = 0; i <= n; i++) {
    const t = i / n, x = ax + (bx - ax) * t, z = az + (bz - az) * t;
    Y.push(Math.min(ay, Math.max(by, heightAt(x, z) + lift)));
  }
  for (let i = 1; i <= n; i++) Y[i] = Math.min(Y[i], Y[i - 1]);                       // nước chỉ chảy xuống
  let s = 0;
  for (let i = 0; i <= n; i++) {
    const t = i / n, x = ax + (bx - ax) * t, z = az + (bz - az) * t;
    if (i) s += Math.hypot(L / n, Y[i] - Y[i - 1]);
    const dy = (Y[Math.max(0, i - 1)] - Y[Math.min(n, i + 1)]) / (2 * L / n), steep = THREE.MathUtils.smoothstep(dy, 0.25, 1.1);
    const w = (width[0] + (width[1] - width[0]) * t) / 2 * (1 + 0.25 * steep);            // chỗ dốc nước toả rộng
    for (const k of [-1, 1]) { const px = x + nx * w * k, pz = z + nz * w * k; P.push(px, Math.max(Y[i], Math.min(Y[i] + 0.6, heightAt(px, pz) + lift * 0.5)), pz); UV.push((k + 1) / 2, s); ST.push(steep); }
    if (i) { const k = i * 2; I.push(k - 2, k - 1, k, k - 1, k + 1, k); }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute("position", new THREE.Float32BufferAttribute(P, 3)); g.setAttribute("uv", new THREE.Float32BufferAttribute(UV, 2)); g.setAttribute("aSteep", new THREE.Float32BufferAttribute(ST, 1));
  g.setAttribute("aEnd", new THREE.Float32BufferAttribute(ST.map(() => 1), 1));
  g.setIndex(I); g.computeBoundingSphere();
  const mat = shaderMat(FS, { uTime: { value: 0 }, uDeep: { value: new THREE.Color(colors.deep) }, uShallow: { value: new THREE.Color(colors.shallow) } });
  const ribbon = new THREE.Mesh(g, mat); ribbon.renderOrder = 4; ribbon.userData.noCast = true;
  group.add(ribbon);
  // bọt chân thác: chỗ cuối đoạn dốc nhất
  let foot = n;
  for (let i = n; i > 0; i--) if (ST[i * 2] > 0.5) { foot = Math.min(n, i + 2); break; }
  const ft = foot / n, fx = ax + (bx - ax) * ft, fz = az + (bz - az) * ft, fy = Y[foot];
  const fr = foamR ?? width[1] * 1.1;
  const fg = new THREE.PlaneGeometry(fr * 2, fr * 2).rotateX(-Math.PI / 2);
  fg.setAttribute("aSteep", new THREE.Float32BufferAttribute([0, 0, 0, 0], 1)); fg.setAttribute("aEnd", new THREE.Float32BufferAttribute([1, 1, 1, 1], 1));
  const foamMat = shaderMat(FOAM_FS, { uTime: { value: 0 } });
  const foam = new THREE.Mesh(fg, foamMat); foam.position.set(fx + ux * fr * 0.3, fy + 0.06, fz + uz * fr * 0.3); foam.renderOrder = 5; foam.userData.noCast = true;
  group.add(foam);
  // bụi nước: tấm mờ bốc lên từ chân thác, trôi + tan dần rồi sinh lại
  const puffs = [];
  const pm = new THREE.SpriteMaterial({ map: mistTexture(), color: 0xf2f6f8, transparent: true, depthWrite: false, fog: true, opacity: 0 });
  for (let i = 0; i < mist; i++) {
    const sp = new THREE.Sprite(pm.clone()); sp.userData.noCast = true; sp.renderOrder = 6;
    puffs.push({ sp, t: Math.random() * 3, life: 2.5 + Math.random() * 2 });
    group.add(sp);
  }
  const spawn = (p) => {
    const a = Math.random() * Math.PI * 2, r = Math.random() * fr * 0.6;
    p.x = fx + Math.cos(a) * r; p.z = fz + Math.sin(a) * r; p.y = fy + 0.5; p.vy = 1.2 + Math.random() * 1.5; p.vx = (Math.random() - 0.5) * 1.2 + ux * 0.8; p.vz = (Math.random() - 0.5) * 1.2 + uz * 0.8;
    p.s = 1.5 + Math.random() * 2; p.t = 0;
  };
  puffs.forEach(spawn);
  let time = 0;
  const update = (dt, cam) => {
    time += dt; mat.uniforms.uTime.value = time; foamMat.uniforms.uTime.value = time;
    const d = cam ? Math.hypot(cam.x - fx, cam.z - fz) : 0;
    foam.visible = d < far;
    const showMist = d < near;
    for (const p of puffs) {
      p.sp.visible = showMist;
      if (!showMist) continue;
      p.t += dt;
      if (p.t > p.life) spawn(p);
      const k = p.t / p.life;
      p.sp.position.set(p.x + p.vx * p.t, p.y + p.vy * p.t, p.z + p.vz * p.t);
      p.sp.scale.setScalar(p.s * (1 + k * 1.8));
      p.sp.material.opacity = 0.45 * Math.sin(Math.PI * k);
    }
  };
  return { group, update, foot: [fx, fy, fz], length: s };
}

// ---------- Thác rơi tự do: nước bay khỏi mép theo hướng dir rồi rơi cong xuống mặt vũng; mỗi luồng 2 lớp màn (trước / sau lệch vân) cho dày ----------
export function createFreeFall({ lip, dir, bottom, strands = [{ off: 0, w: 8 }], speed = 3.5, near = 220, far = 700, colors = { deep: 0x2a8f9a, shallow: 0x9adbd0 }, mist = 22, seed = 3 } = {}) {
  const group = new THREE.Group(), [lx, ly, lz] = lip, ul = Math.hypot(dir[0], dir[1]), ux = dir[0] / ul, uz = dir[1] / ul, nx = -uz, nz = ux;
  const T = Math.sqrt((2 * Math.max(1, ly - bottom)) / 9.8), STEPS = 30, landing = [], mats = [];
  let R = seed; const rnd = () => (R = (R * 16807) % 2147483647) / 2147483647;
  for (const st of strands) {
    const v = speed * (st.sp ?? 1), sway = (rnd() - 0.5) * 0.8;
    for (const layer of [0, 1]) {
      const P = [], UV = [], ST = [], EN = [], I = [];
      let s = 0, px = 0, py = 0, pz = 0;
      for (let i = 0; i <= STEPS; i++) {
        const k = i / STEPS, t = k * T, fwd = v * t - layer * 0.6 * k, cx = lx + ux * fwd + nx * (st.off + sway * k * k), cz = lz + uz * fwd + nz * (st.off + sway * k * k), cy = ly - 4.9 * t * t;
        if (i) s += Math.hypot(cx - px, cy - py, cz - pz);
        px = cx; py = cy; pz = cz;
        const w = st.w * (1 + 0.45 * k) * (layer ? 0.8 : 1) / 2;                                       // toả rộng dần khi rơi
        for (const e of [-1, 1]) { P.push(cx + nx * w * e, cy, cz + nz * w * e); UV.push((e + 1) / 2, s); ST.push(THREE.MathUtils.smoothstep(k, 0.0, 0.12)); EN.push(Math.min(THREE.MathUtils.smoothstep(k, 0, 0.07), 1 - THREE.MathUtils.smoothstep(k, 0.9, 1)) * 1.6); }
        if (i) { const q = i * 2; I.push(q - 2, q - 1, q, q - 1, q + 1, q); }
      }
      const g = new THREE.BufferGeometry();
      g.setAttribute("position", new THREE.Float32BufferAttribute(P, 3)); g.setAttribute("uv", new THREE.Float32BufferAttribute(UV, 2)); g.setAttribute("aSteep", new THREE.Float32BufferAttribute(ST, 1)); g.setAttribute("aEnd", new THREE.Float32BufferAttribute(EN, 1));
      g.setIndex(I); g.computeBoundingSphere();
      const mat = shaderMat(FS, { uTime: { value: 0 }, uPhase: { value: layer * 3.7 + rnd() * 5 }, uDeep: { value: new THREE.Color(colors.deep) }, uShallow: { value: new THREE.Color(colors.shallow) } });
      mats.push(mat);
      const m = new THREE.Mesh(g, mat); m.renderOrder = 4 - layer; m.userData.noCast = true;
      group.add(m);
      if (!layer) landing.push([px, bottom, pz, st.w * 1.7]);
    }
  }
  // bọt + sóng loang ở chỗ mỗi luồng chạm nước
  const foamMat = shaderMat(FOAM_FS, { uTime: { value: 0 } }), foams = [];
  for (const [x, y, z, w] of landing) {
    const r = Math.max(4, w * 1.1), fg = new THREE.PlaneGeometry(r * 2, r * 2).rotateX(-Math.PI / 2);
    fg.setAttribute("aSteep", new THREE.Float32BufferAttribute([0, 0, 0, 0], 1)); fg.setAttribute("aEnd", new THREE.Float32BufferAttribute([1, 1, 1, 1], 1));
    const f = new THREE.Mesh(fg, foamMat); f.position.set(x, y + 0.06, z); f.renderOrder = 5; f.userData.noCast = true;
    group.add(f); foams.push(f);
  }
  // bụi nước: bốc lên từ chỗ nước chạm, cao dần tới 1/3 thác, trôi ra xa vách
  const puffs = [], pm = new THREE.SpriteMaterial({ map: mistTexture(), color: 0xf2f6f8, transparent: true, depthWrite: false, fog: true, opacity: 0 });
  const H = ly - bottom;
  const spawn = (p) => {
    const [x, y, z, w] = landing[Math.floor(rnd() * landing.length)], a = rnd() * Math.PI * 2, r = rnd() * w * 0.6;
    p.x = x + Math.cos(a) * r; p.z = z + Math.sin(a) * r; p.y = y + 0.5;
    p.vy = 1.5 + rnd() * H * 0.08; p.vx = (rnd() - 0.5) * 1.5 + ux * 1.2; p.vz = (rnd() - 0.5) * 1.5 + uz * 1.2;
    p.s = 2 + rnd() * 3; p.t = 0; p.life = 2.5 + rnd() * 2.5;
  };
  for (let i = 0; i < mist; i++) { const sp = new THREE.Sprite(pm.clone()); sp.userData.noCast = true; sp.renderOrder = 6; const p = { sp }; spawn(p); p.t = rnd() * p.life; puffs.push(p); group.add(sp); }
  let time = 0;
  const cx = landing.reduce((a, l) => a + l[0], 0) / landing.length, cz = landing.reduce((a, l) => a + l[2], 0) / landing.length;
  const update = (dt, cam) => {
    time += dt;
    for (const m of mats) m.uniforms.uTime.value = time;
    foamMat.uniforms.uTime.value = time;
    const d = cam ? Math.hypot(cam.x - cx, cam.z - cz) : 0;
    for (const f of foams) f.visible = d < far;
    const show = d < near;
    for (const p of puffs) {
      p.sp.visible = show;
      if (!show) continue;
      p.t += dt;
      if (p.t > p.life) spawn(p);
      const k = p.t / p.life;
      p.sp.position.set(p.x + p.vx * p.t, p.y + p.vy * p.t, p.z + p.vz * p.t);
      p.sp.scale.setScalar(p.s * (1 + k * 2));
      p.sp.material.opacity = 0.5 * Math.sin(Math.PI * k);
    }
  };
  return { group, update, landing, height: H, time: T };
}
