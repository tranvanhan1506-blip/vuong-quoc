// Thư viện mây mù núi: cụm mây bông quấn quanh đỉnh + dải mây nằm vắt ngang sườn, càng lên cao càng dày (kiểu biển mây Fansipan).
//   const fog = createMountainFog({ massif: M, heightAt: land.heightAt, seed: 3 });  scene.add(fog.group);
//   mỗi khung hình: fog.update(dt, camera)
//   avoid(x, z) -> true: không đặt dải mây / biển mây ở đó (đèo, hồ, thác: để còn nhìn thấy)
//   fog.setLight(độ sáng 0..1, màu sương xa THREE.Color tuỳ chọn) -> ban đêm / trời u ám mây tối theo
// Cả đàn mây = 1 lệnh vẽ (tấm luôn quay mặt về máy quay, vẽ trên card đồ hoạ); ảnh mây vẽ sẵn 1 lần (4 dáng khác nhau).
// Máy quay lại gần thì mây mờ đi (không thấy tấm phẳng), mây trôi chậm theo gió và "thở" (dày / mỏng dần).
// Tấm mây được đẩy về phía máy quay một chút -> không bị sườn núi cắt thành mép cứng.
import { THREE } from "../../lib3d/core.js";

function rng(seed) { let s = seed >>> 0 || 1; return () => ((s = (s * 1664525 + 1013904223) >>> 0) / 4294967296); }

// ảnh mây: 2 x 2 dáng, mỗi dáng là chùm bông tròn mềm dồn về giữa, đáy phẳng hơn đỉnh
let TEX = null;
function cloudTexture() {
  if (TEX) return TEX;
  const S = 512, C = S / 2, c = document.createElement("canvas"); c.width = c.height = S;
  const g = c.getContext("2d"), r = rng(77);
  for (let cell = 0; cell < 4; cell++) {
    const ox = (cell % 2) * C, oy = Math.floor(cell / 2) * C;
    g.save(); g.beginPath(); g.rect(ox, oy, C, C); g.clip();
    for (let i = 0; i < 46; i++) {
      const a = r() * Math.PI * 2, d = Math.sqrt(r()) * 0.3;
      const x = ox + C * (0.5 + Math.cos(a) * d * 1.25), y = oy + C * (0.56 + Math.sin(a) * d * 0.7 - r() * 0.08);
      const rad = C * (0.07 + r() * 0.13) * (1 - d * 1.2);
      const gr = g.createRadialGradient(x, y, 0, x, y, rad);
      const al = 0.16 + r() * 0.14;
      gr.addColorStop(0, `rgba(255,255,255,${al})`); gr.addColorStop(0.6, `rgba(255,255,255,${al * 0.55})`); gr.addColorStop(1, "rgba(255,255,255,0)");
      g.fillStyle = gr; g.fillRect(x - rad, y - rad, rad * 2, rad * 2);
    }
    g.restore();
  }
  TEX = new THREE.CanvasTexture(c); TEX.colorSpace = THREE.SRGBColorSpace;
  return TEX;
}

const VS = `
attribute vec3 aPos; attribute vec3 aSize; attribute vec4 aMisc;   // aSize: rộng, cao, đẩy về máy quay; aMisc: độ đậm, pha, ô ảnh, gió
uniform float uTime; uniform vec2 uWind;
varying vec2 vUv; varying float vA; varying float vY;
#include <fog_pars_vertex>
void main() {
  float ph = aMisc.y;
  vec3 c = aPos + vec3(uWind.x, 0.0, uWind.y) * sin(uTime * 0.02 + ph) * aMisc.w;   // trôi qua lại theo gió
  vec4 mvPosition = viewMatrix * vec4(c, 1.0);
  float dist = -mvPosition.z;
  mvPosition.xyz += normalize(-mvPosition.xyz) * min(aSize.z, dist * 0.5);           // đẩy về máy quay -> sườn núi không cắt mép cứng
  float breathe = 1.0 + 0.06 * sin(uTime * 0.05 + ph * 3.0);
  mvPosition.xy += position.xy * aSize.xy * breathe;
  float cell = aMisc.z;
  vUv = (uv + vec2(mod(cell, 2.0), floor(cell / 2.0))) * 0.5;
  vY = uv.y;
  vA = aMisc.x * smoothstep(aSize.x * 0.25, aSize.x * 0.9, dist)                     // lại gần: mờ đi
       * (0.8 + 0.2 * sin(uTime * 0.03 + ph * 5.0));
  gl_Position = projectionMatrix * mvPosition;
  #include <fog_vertex>
}`;
const FS = `
uniform sampler2D uMap; uniform vec3 uLit; uniform vec3 uShade;
varying vec2 vUv; varying float vA; varying float vY;
#include <fog_pars_fragment>
void main() {
  float a = min(1.0, texture2D(uMap, vUv).a * 2.0) * vA;
  if (a < 0.004) discard;
  vec3 col = mix(uShade, uLit, smoothstep(0.15, 0.85, vY));   // đáy mây xám xanh, đỉnh trắng nắng
  gl_FragColor = vec4(col, a);
  #include <fog_fragment>
}`;

export function createMountainFog({ massif, heightAt, seed = 3, caps = 10, belts = 40, sea = 28, wind = [1, 0.3], avoid = null } = {}) {
  const r = rng(seed), items = [];
  const top = (x, z) => heightAt(x, z);
  // 1) mũ mây quanh các đỉnh: vòng cụm mây ngang lưng chừng đỉnh, đỉnh cao nhất dày nhất
  const peaks = massif.peaks.slice().sort((a, b) => b[2] - a[2]);
  peaks.forEach(([px, pz], pi) => {
    const pk = top(px, pz), n = Math.max(3, caps - pi * 2);
    for (let i = 0; i < n; i++) {
      const a = (i / n) * Math.PI * 2 + r() * 0.6, d = 50 + r() * 90;
      const x = px + Math.cos(a) * d, z = pz + Math.sin(a) * d;
      const w = 130 + r() * 110;
      const y = Math.max(top(x, z) + w * 0.18, pk * (0.78 + r() * 0.18));
      items.push([x, y, z, w, w * (0.45 + r() * 0.15), w * 0.35, 0.55 + r() * 0.3 - pi * 0.08]);
    }
    items.push([px + (r() - 0.5) * 30, pk + 12 + r() * 15, pz + (r() - 0.5) * 30, 170, 70, 60, 0.5 - pi * 0.1]);   // mây trùm sát đỉnh
  });
  // 2) dải mây nằm ngang sườn: chỗ cao (k 0,4 - 0,85) nhiều mây hơn, mây dẹt và mỏng
  const [x0, x1, z0, z1] = massif.bounds, nCap = items.length;
  for (let t = 0; t < belts * 30 && items.length < nCap + belts; t++) {
    const x = x0 + r() * (x1 - x0), z = z0 + r() * (z1 - z0), k = massif.k(x, z), h = massif.height(x, z);
    if (k < 0.35 || h < 70 || r() > k || avoid?.(x, z)) continue;
    const w = 150 + r() * 140;
    items.push([x, top(x, z) + 14 + r() * 18, z, w, w * (0.28 + r() * 0.1), w * 0.4, (0.25 + 0.4 * k) * (0.7 + r() * 0.4)]);
  }
  // 3) biển mây: tầng mây dày nằm ngang ở ~55 % độ cao đỉnh cao nhất, chỉ ở chỗ sườn núi chạm tầng đó (đỉnh nhô lên trên mây)
  const seaY = top(peaks[0][0], peaks[0][1]) * 0.55, nBelt = items.length;
  for (let t = 0; t < sea * 40 && items.length < nBelt + sea; t++) {
    const x = x0 + r() * (x1 - x0), z = z0 + r() * (z1 - z0), g = top(x, z);
    if (g > seaY - 8 || g < seaY - 70 || massif.height(x, z) < 20 || avoid?.(x, z)) continue;      // không khí ngay trên sườn, dưới tầng mây
    const w = 190 + r() * 150;
    items.push([x, seaY + (r() - 0.5) * 12, z, w, w * (0.3 + r() * 0.08), w * 0.3, 0.55 + r() * 0.3]);
  }
  const N = items.length, aPos = new Float32Array(N * 3), aSize = new Float32Array(N * 3), aMisc = new Float32Array(N * 4);
  items.forEach(([x, y, z, w, h, push, al], i) => {
    aPos.set([x, y, z], i * 3); aSize.set([w, h, push], i * 3);
    aMisc.set([Math.max(0.12, Math.min(0.9, al)), r() * 6.28, Math.floor(r() * 4), 10 + r() * 20], i * 4);
  });
  const base = new THREE.PlaneGeometry(1, 1);
  const geo = new THREE.InstancedBufferGeometry();
  geo.index = base.index; geo.setAttribute("position", base.attributes.position); geo.setAttribute("uv", base.attributes.uv);
  geo.setAttribute("aPos", new THREE.InstancedBufferAttribute(aPos, 3));
  geo.setAttribute("aSize", new THREE.InstancedBufferAttribute(aSize, 3));
  geo.setAttribute("aMisc", new THREE.InstancedBufferAttribute(aMisc, 4));
  geo.instanceCount = N;
  const wl = Math.hypot(wind[0], wind[1]) || 1;
  const mat = new THREE.ShaderMaterial({
    uniforms: THREE.UniformsUtils.merge([THREE.UniformsLib.fog, {
      uMap: { value: null }, uTime: { value: 0 }, uWind: { value: new THREE.Vector2(wind[0] / wl, wind[1] / wl) },
      uLit: { value: new THREE.Color(0xffffff) }, uShade: { value: new THREE.Color(0xb9c6d2) },
    }]),
    vertexShader: VS, fragmentShader: FS, transparent: true, depthWrite: false, fog: true,
  });
  mat.uniforms.uMap.value = cloudTexture();
  const mesh = new THREE.Mesh(geo, mat);
  mesh.frustumCulled = false; mesh.renderOrder = 5;                // vẽ sau nước / thác
  const group = new THREE.Group(); group.add(mesh);
  const LIT = new THREE.Color(0xffffff), SHADE = new THREE.Color(0xb9c6d2);
  let time = 0;
  return {
    group, count: N,
    update(dt) { time += dt; mat.uniforms.uTime.value = time; },
    setLight(bright = 1, haze = null) {
      mat.uniforms.uLit.value.copy(LIT).multiplyScalar(0.35 + 0.65 * bright);
      mat.uniforms.uShade.value.copy(SHADE).multiplyScalar(0.3 + 0.7 * bright);
      if (haze) mat.uniforms.uShade.value.lerp(haze, 0.3);
    },
  };
}
