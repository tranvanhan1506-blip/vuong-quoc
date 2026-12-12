// Thư viện "không khí" cho cảnh: chỉnh màu kiểu phim, tối 4 góc, mưa, dải sương trôi. Viết để máy yếu vẫn chạy:
//   - chỉnh màu gắn vào bước tone mapping của mọi vật liệu (không thêm lượt vẽ toàn màn hình)
//   - tối 4 góc bằng lớp CSS phủ trên canvas (card đồ hoạ không tốn gì)
//   - mưa: hạt rơi tính hoàn toàn trên card đồ hoạ (máy không cập nhật từng hạt mỗi khung hình)
//   import { colorGrade, vignette, createRain, createMistBanks } from "./lib3d/mood.js";
//   colorGrade(renderer, { shadow: 0x2f4a5a, light: 0xdfe8e0, tint: 0.35, saturation: 0.8, contrast: 1.08 })   // gọi TRƯỚC khung hình đầu tiên
//   vignette(container, { strength: 0.55 })
//   const rain = createRain(scene, { count: 6000 });       mỗi khung hình: rain.update(t, camera)
//   const mist = createMistBanks(scene, { spots: [[x, y, z], ...] });   mỗi khung hình: mist.update(t)
import { THREE } from "../../lib3d/core.js";

const vec3 = (c) => { const k = c.isColor ? c : new THREE.Color(c); return `vec3(${k.r.toFixed(4)}, ${k.g.toFixed(4)}, ${k.b.toFixed(4)})`; };

// ---------- Chỉnh màu: ACES như cũ, rồi giảm bão hoà, chỗ tối ngả sắc `shadow`, chỗ sáng ngả sắc `light`, tăng tương phản ----------
// Chỉ lấy SẮC của màu (không làm tối / sáng thêm); tint: mức ngả 0..1. Áp cho mọi vật liệu biên dịch sau lời gọi này.
export function colorGrade(renderer, { shadow = 0x2f4a5a, light = 0xdfe8e0, tint = 0.35, saturation = 0.8, contrast = 1.08 } = {}) {
  const hue = (c) => { const k = new THREE.Color(c), l = 0.2126 * k.r + 0.7152 * k.g + 0.0722 * k.b; return vec3(k.multiplyScalar(1 / Math.max(l, 1e-3))); };
  THREE.ShaderChunk.tonemapping_pars_fragment = THREE.ShaderChunk.tonemapping_pars_fragment.replace(
    "vec3 CustomToneMapping( vec3 color ) { return color; }",
    `vec3 CustomToneMapping( vec3 color ) {
  color = ACESFilmicToneMapping( color );
  float l = dot( color, vec3( 0.2126, 0.7152, 0.0722 ) );
  color = mix( vec3( l ), color, ${saturation.toFixed(3)} );
  vec3 sh = mix( vec3( 1.0 ), ${hue(shadow)}, ${tint.toFixed(3)} ), hi = mix( vec3( 1.0 ), ${hue(light)}, ${(tint * 0.5).toFixed(3)} );
  color *= mix( sh, hi, smoothstep( 0.05, 0.5, l ) );
  color = 0.18 * pow( max( color, 0.0 ) / 0.18, vec3( ${contrast.toFixed(3)} ) );   // tương phản quanh xám giữa (màu tuyến tính)
  return clamp( color, 0.0, 1.0 );
}`);
  renderer.toneMapping = THREE.CustomToneMapping;
}

// ---------- Tối 4 góc (lớp CSS, không tốn card đồ hoạ) ----------
export function vignette(container, { strength = 0.55, color = "0,0,0" } = {}) {
  const el = document.createElement("div");
  el.style.cssText = `position:absolute;inset:0;pointer-events:none;z-index:1;background:radial-gradient(ellipse at center, rgba(${color},0) 55%, rgba(${color},${strength}) 100%)`;
  if (getComputedStyle(container).position === "static") container.style.position = "relative";
  container.appendChild(el);
  return el;
}

// ---------- Mưa: vệt nước rơi trong hộp quanh camera, gió làm nghiêng ----------
// Hạt cố định trong không gian thật (camera đi qua thì thấy mưa lùi lại, không "dính" theo camera).
export function createRain(scene, { count = 6000, box = [110, 50, 110], speed = 26, length = 1.1, wind = [2.5, 1], color = 0xb8c8d4, opacity = 0.35 } = {}) {
  const pos = new Float32Array(count * 6), end = new Float32Array(count * 2);
  for (let i = 0; i < count; i++) {
    const x = Math.random() * box[0], y = Math.random() * box[1], z = Math.random() * box[2];
    pos.set([x, y, z, x, y, z], i * 6);
    end[i * 2] = 0; end[i * 2 + 1] = 1;
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute("position", new THREE.BufferAttribute(pos, 3));
  geo.setAttribute("end", new THREE.BufferAttribute(end, 1));
  const u = {
    uTime: { value: 0 }, uCenter: { value: new THREE.Vector3() }, uBox: { value: new THREE.Vector3(...box) },
    uSpeed: { value: speed }, uLen: { value: length }, uWind: { value: new THREE.Vector2(...wind) },
    uColor: { value: new THREE.Color(color) }, uOpacity: { value: opacity },
  };
  const mat = new THREE.ShaderMaterial({
    uniforms: u, transparent: true, depthWrite: false,
    vertexShader: `
      uniform float uTime, uSpeed, uLen; uniform vec3 uCenter, uBox; uniform vec2 uWind;
      attribute float end; varying float vA;
      void main() {
        float fall = uTime * uSpeed;
        vec3 p = position;
        p.y = mod(p.y - fall, uBox.y);
        p.xz += uWind * (uBox.y - p.y) / uSpeed;                                    // gió: hạt trôi ngang khi rơi
        vec3 lo = uCenter - uBox * vec3(0.5, 0.35, 0.5);
        p = lo + mod(p - lo, uBox);                                                 // quấn quanh điểm nhìn
        vec3 dir = normalize(vec3(uWind.x, -uSpeed, uWind.y));
        p += dir * uLen * end;
        vA = 1.0 - end * 0.7;
        vec4 mv = modelViewMatrix * vec4(p, 1.0);
        vA *= smoothstep(90.0, 20.0, -mv.z);                                        // xa thì mờ dần
        gl_Position = projectionMatrix * mv;
      }`,
    fragmentShader: `
      uniform vec3 uColor; uniform float uOpacity; varying float vA;
      void main() { gl_FragColor = vec4(uColor, uOpacity * vA); }`,
  });
  const lines = new THREE.LineSegments(geo, mat);
  lines.frustumCulled = false;
  lines.name = "rain";
  scene.add(lines);
  return {
    lines, uniforms: u,
    update(t, camera, target = null) { u.uTime.value = t; u.uCenter.value.copy(target || camera.position); },
  };
}

// ---------- Dải sương thấp trôi chậm (tấm mờ lớn quay về camera), mỗi chỗ trong `spots` một dải ----------
let puffTex = null;
function puff() {
  if (puffTex) return puffTex;
  const c = document.createElement("canvas"); c.width = c.height = 128;
  const g = c.getContext("2d"), gr = g.createRadialGradient(64, 64, 4, 64, 64, 62);
  gr.addColorStop(0, "rgba(255,255,255,0.85)"); gr.addColorStop(0.5, "rgba(255,255,255,0.35)"); gr.addColorStop(1, "rgba(255,255,255,0)");
  g.fillStyle = gr; g.fillRect(0, 0, 128, 128);
  return (puffTex = new THREE.CanvasTexture(c));
}
export function createMistBanks(scene, { spots = [], color = 0xaebcc4, opacity = 0.22, size = [60, 14], drift = 3 } = {}) {
  const items = spots.map(([x, y, z], i) => {
    const m = new THREE.Sprite(new THREE.SpriteMaterial({ map: puff(), color, transparent: true, opacity, depthWrite: false }));
    const w = size[0] * (0.7 + Math.random() * 0.6);
    m.scale.set(w, size[1] * (0.7 + Math.random() * 0.6), 1);
    m.position.set(x, y, z);
    m.name = "mist";
    scene.add(m);
    return { m, x, z, ph: i * 1.7 };
  });
  return {
    items,
    update(t) { items.forEach((s) => { s.m.position.x = s.x + Math.sin(t * 0.05 + s.ph) * drift * 4; s.m.position.z = s.z + Math.cos(t * 0.04 + s.ph) * drift; }); },
  };
}
