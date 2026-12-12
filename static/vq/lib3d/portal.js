// Cổng dịch chuyển giữa các map (mỗi vùng là 1 trang riêng -> map nào cũng nạp nhanh, không phải nới 1 map khổng lồ).
//   import { portalGlow, watchPortal, askTravel, sendParty, takeParty } from "./lib3d/portal.js";
//   const glow = portalGlow({ w: 16, h: 10 }); glow.position.set(x, y, z); scene.add(glow);   // mặt cổng xoáy sáng, mỗi khung: glow.userData.update(t)
//   const zone = watchPortal({ x, z, r: 14, units: army, onEnter: (list) => ... });            // quân mình đứng yên trong cổng -> onEnter(list) 1 lần; ra hết thì hỏi lại được
//   if (await askTravel({ title: "Sang Hẻm Nanh Heo?", text: "..." })) sendParty("hem-nanh-heo.html", { from: "kingdom", to: "pigland", units: list });
//   if (whereNow() === "pigland") location.replace("hem-nanh-heo.html");   // mở lại game: về đúng map đang ở
//   const party = takeParty("pigland");   // trang đích: { from, units: [{ ukey, hp }], extra } hoặc null (đọc 1 lần rồi xoá)
// Toán quân mang qua bằng sessionStorage (cùng tab, không cần máy chủ - chạy được khi đóng gói thành app).
import { THREE } from "../../lib3d/core.js";

const KEY = "portal-party", WHERE = "realm-where";
// Đang ở map nào (lưu lâu dài trong máy): mở lại game thì về đúng map đó. sendParty tự ghi nơi đến
export const whereNow = () => localStorage.getItem(WHERE) || "kingdom";
export const setWhere = (w) => localStorage.setItem(WHERE, w);

// Mặt cổng: tấm phẳng xoáy ánh sáng (vẽ cộng sáng, không ghi chiều sâu) + vành sáng mép; 1 lệnh vẽ
export function portalGlow({ w = 16, h = 10, color = 0x7fe8ff, deep = 0x3b2a9a, arch = true } = {}) {
  const mat = new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending, fog: false,
    uniforms: { t: { value: 0 }, c1: { value: new THREE.Color(color) }, c2: { value: new THREE.Color(deep) }, asp: { value: w / h }, arch: { value: arch ? 1 : 0 }, open: { value: 1 } },
    vertexShader: "varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }",
    fragmentShader: `
      uniform float t, asp, arch, open; uniform vec3 c1, c2; varying vec2 vUv;
      float h(vec2 p){ return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
      float n(vec2 p){ vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f);
        return mix(mix(h(i), h(i + vec2(1, 0)), f.x), mix(h(i + vec2(0, 1)), h(i + vec2(1, 1)), f.x), f.y); }
      void main(){
        vec2 p = (vUv - vec2(0.5, 0.45)) * vec2(asp, 1.0);
        // khung: hình chữ nhật, đỉnh bo vòm (arch) -> sd < 0 trong cổng
        vec2 q = abs(vUv - 0.5) * 2.0;
        float sd = max(q.x, q.y);
        if (arch > 0.5 && vUv.y > 0.6) sd = max(q.x, length(vec2(q.x, (vUv.y - 0.6) / 0.4)));
        float edge = 1.0 - smoothstep(0.86, 1.0, sd);
        if (edge <= 0.0) discard;
        float r = length(p), a = atan(p.y, p.x);
        float sw = a + 2.2 / (r + 0.35) - t * 0.9;                       // xoáy vào tâm
        float v = n(vec2(sw * 2.0, r * 5.0 - t * 1.4)) * 0.6 + n(vec2(sw * 5.0 + 3.0, r * 11.0 - t * 2.3)) * 0.4;
        vec3 col = mix(c2, c1, smoothstep(0.25, 0.85, v));
        float core = exp(-r * r * 6.0);                                  // lõi sáng giữa cổng
        float rim = smoothstep(0.72, 0.95, sd) * edge;                   // vành sáng sát khung
        col += c1 * (core * 0.9 + rim * 1.4);
        gl_FragColor = vec4(col * open, (0.55 + 0.45 * v) * edge * open);
      }`,
  });
  const m = new THREE.Mesh(new THREE.PlaneGeometry(w, h), mat);
  m.position.y = h / 2;
  m.renderOrder = 5;
  const g = new THREE.Group();
  g.add(m);
  // đốm sáng bay lên trước cổng (1 lệnh vẽ)
  const N = 60, pos = new Float32Array(N * 3), seed = Array.from({ length: N }, () => [Math.random(), Math.random(), Math.random()]);
  const dots = new THREE.Points(new THREE.BufferGeometry().setAttribute("position", new THREE.BufferAttribute(pos, 3)),
    new THREE.PointsMaterial({ color, size: 0.35, transparent: true, opacity: 0.8, depthWrite: false, blending: THREE.AdditiveBlending, fog: false }));
  dots.frustumCulled = false;
  g.add(dots);
  g.userData.update = (t) => {
    mat.uniforms.t.value = t;
    for (let i = 0; i < N; i++) {
      const [a, b, c] = seed[i], k = (t * (0.08 + c * 0.1) + a) % 1;
      pos[i * 3] = (b - 0.5) * w * 0.9; pos[i * 3 + 1] = k * h * 1.05; pos[i * 3 + 2] = (c - 0.5) * 3 + Math.sin(t + i) * 0.3;
    }
    dots.geometry.attributes.position.needsUpdate = true;
  };
  g.userData.setOpen = (k) => { mat.uniforms.open.value = k; dots.material.opacity = 0.8 * k; };
  return g;
}

// Vùng cổng: quân mình (người, còn sống) vào trong bán kính r và dừng lại (hết đường đi) -> onEnter(danh sách quân trong cổng) 1 lần.
// Hỏi xong mà ở lại: chờ quân ra khỏi cổng hết mới hỏi lại (không hỏi liên tục).
export function watchPortal({ x, z, r = 14, units, owner = "player", wait = 0.6, onEnter }) {
  let armed = true, still = 0, busy = false;
  const inside = () => units.list.filter((u) => u.owner === owner && !u.dead && u.kind !== "building" && !u.inside && Math.hypot(u.root.position.x - x, u.root.position.z - z) < r);
  return {
    x, z, r, inside,
    update(dt) {
      if (busy) return;
      const list = inside();
      if (!list.length) { armed = true; still = 0; return; }
      if (!armed) return;
      still = list.every((u) => !u.path?.length) ? still + dt : 0;
      if (still < wait) return;
      armed = false; still = 0; busy = true;
      Promise.resolve(onEnter(list)).finally(() => { busy = false; });
    },
  };
}

// Hộp hỏi giữa màn hình (nằm trên mọi lớp phủ khác) -> Promise<true: đi | false: ở lại>; phím Enter = đi, Esc = ở lại
export function askTravel({ title = "Đi qua cổng?", text = "", go = "Đi", stay = "Ở lại" } = {}) {
  return new Promise((done) => {
    const box = document.createElement("div");
    box.style.cssText = "position:fixed;inset:0;z-index:300;display:grid;place-items:center;background:rgba(10,14,24,.45);font:16px Segoe UI, sans-serif";
    box.innerHTML = `<div style="background:#1d2433;color:#eef;border:2px solid #7fe8ff;border-radius:12px;padding:20px 26px;max-width:420px;text-align:center;box-shadow:0 0 30px #3b2a9a">
      <div style="font-size:21px;font-weight:600;margin-bottom:8px">🌀 ${title}</div><div style="opacity:.85;margin-bottom:16px;line-height:1.45">${text}</div>
      <button data-k="1" style="font:inherit;padding:8px 22px;margin:0 6px;border-radius:8px;border:0;background:#2fa8c8;color:#fff;cursor:pointer">${go}</button>
      <button data-k="0" style="font:inherit;padding:8px 22px;margin:0 6px;border-radius:8px;border:1px solid #889;background:#2a3142;color:#dde;cursor:pointer">${stay}</button></div>`;
    const end = (v) => { box.remove(); window.removeEventListener("keydown", key, true); done(v); };
    const key = (e) => { if (e.key === "Enter" || e.key === "Escape") { e.preventDefault(); e.stopImmediatePropagation(); end(e.key === "Enter"); } };
    box.addEventListener("pointerdown", (e) => e.stopPropagation());
    box.addEventListener("click", (e) => { const k = e.target.dataset?.k; if (k != null) end(k === "1"); });
    window.addEventListener("keydown", key, true);
    document.body.appendChild(box);
  });
}

// Màn chờ khi chuyển map
export function travelScreen(text = "Đang qua cổng…") {
  const s = document.createElement("div");
  s.style.cssText = "position:fixed;inset:0;z-index:400;display:grid;place-items:center;background:radial-gradient(#3b2a9a,#0b0e18);color:#cfefff;font:22px Segoe UI, sans-serif";
  s.textContent = "🌀 " + text;
  document.body.appendChild(s);
  return s;
}

// Mang toán quân sang trang khác: units = danh sách quân (lấy ukey + máu), extra = dữ liệu thêm tuỳ map
export function sendParty(url, { from, to, units = [], extra = null, text } = {}) {
  const data = { from, to, at: Date.now(), extra, units: units.filter((u) => u.ukey).map((u) => ({ ukey: u.ukey, hp: u.hp })) };
  sessionStorage.setItem(KEY, JSON.stringify(data));
  if (to) setWhere(to);
  travelScreen(text);
  setTimeout(() => { if (window.VQ_OFFLINE) location.replace(url); else location.href = url; }, 60);   // APK: không chất lịch sử (Back = tạm dừng)                      // vẽ màn chờ trước khi trang cũ đóng
}

// Trang đích đọc toán quân vừa tới (đúng nơi đến, trong 10 phút) rồi xoá
export function takeParty(to) {
  let d = null;
  try { d = JSON.parse(sessionStorage.getItem(KEY)); } catch { /* hỏng thì bỏ */ }
  if (!d || d.to !== to || Date.now() - d.at > 600000) return null;
  sessionStorage.removeItem(KEY);
  return d;
}
