// CHIÊU RIÊNG TỪNG LOÀI QUÁI (2026-11-20, đêm tự làm - người dùng: "xây dựng 1 hệ thống skill riêng biệt cho từng quái vật phù hợp với đặc điểm, môi trường... chau chuốt thẩm mỹ").
// Mọi chiêu đều có VÙNG BÁO TRƯỚC uốn theo đất (lib3d/telegraph.js) -> người chơi thấy, nhảy né (Shift) kịp; hiệu ứng: khói mềm (smokepuffs), chớp / tia lửa / bụi / đá văng (skillpolish).
//   const MS = createMonsterSkills({ units, combat, heightAt, owner: "enemy", camera, make });   (lairs.js tự tạo khi có camera)
//   MS.cast(u, s) -> true nếu tung được (lairs.js gọi khi quái đang đánh, s.t <= 0) · MS.handles(type) · MS.update(dt)
//   kitFor(kind, role) -> danh sách chiêu của loài (role "normal": chỉ chiêu nhẹ, hồi lâu hơn; tinh anh / trùm: đủ bộ)
//   make(u, kind, x, z, opt) -> quân mới (trứng nở, gọi đàn) - do lairs.js đưa vào
// Chiêu (s.k = hệ số x sát thương đòn thường của loài; combat.hit tự nhân theo cấp / cảnh giới của quái):
//   pounce chồm / nhảy vồ (vòng nhỏ chỗ mục tiêu, bay vòng cung) · leap nhảy đập (vòng to, choáng) · spin vả xoáy / quất đuôi / xoay rìu (vòng quanh mình, đẩy lùi)
//   throw ném (xương, đá, lao, rìu, axit -> vũng axit, hạt gai) theo vòng cung, vòng báo chỗ rơi · cleave bổ rìu (vệt trước mặt, choáng)
//   charge lao húc (vệt báo, lao thẳng, ai trên đường bị hất) · wave sóng nước (vệt, đẩy xa) · breath phun lửa (hình quạt) · line rễ gai (vệt dài, trói chân)
//   slam đập đất (vòng, choáng) · call gào gọi bầy (quái trại gần kéo tới) · rally / roar hô quân (cả trại tăng sức) · warcry gầm tăng giáp (giảm sát thương nhận)
//   block khiên đỡ · stealth tàng hình trong sương, VÒNG ra sau lưng mục tiêu rồi đánh lén (2026-11-28: hiện hình trước 0,6 s - tiếng báo + chữ "⚠ Sau lưng!" + vòng tím, né / chạy kịp)
//   bound PHÓNG XA (2026-11-28): mục tiêu ở xa 10-24 m (chạy trốn / đánh xa) -> nhảy vọt cao bổ xuống chỗ mục tiêu, vòng báo to, đáp đất sóng chấn 2 lớp + đá văng
//   cloud mây độc quanh mình · eggs đẻ trứng (nở quái con)
//   bị động: explode nổ xác lửa khi chết · revive sống lại 1 lần · dodge nhảy né sang bên khi trúng đòn (bất tử chốc lát)
import { THREE } from "../../lib3d/core.js";
import { createTelegraphs } from "../../lib3d/telegraph.js";
import { createSmokePuffs } from "../../lib3d/smokepuffs.js";
import { createGroundSpikes } from "../../lib3d/groundspikes.js";
import { createSkillPolish } from "./skillpolish.js";

const INF = Infinity;
// ---------- bộ chiêu từng loài (môi trường: làng cháy, sương mù vùng chết, bãi biển, rừng sồi, ải bắc, hồ núi, cảng heo) ----------
export const KITS = {
  zombiegirl: [{ type: "pounce", vi: "Chồm cắn", k: 1.6, cd: 7, min: 2.5, max: 9, r: 1.6 },
    { type: "stealth", vi: "Bò trong khói", k: 1.8, cd: 16 },
    { type: "call", vi: "Gào gọi bầy", cd: 22, r: 55, elite: true },
    { type: "explode", vi: "Nổ xác lửa", k: 2.2, r: 2.8, cd: INF }],
  skeleton: [{ type: "throw", vi: "Ném xương", proj: "bone", k: 1.1, cd: 5, min: 4, max: 16, r: 1.3 },
    { type: "stealth", vi: "Ẩn trong sương", k: 2.2, cd: 15 },
    { type: "hop", vi: "Nhảy lùi", near: 3.5, dist: 7, cd: 9 },
    { type: "revive", vi: "Sống lại", pct: 0.4, cd: INF },
    { type: "dodge", cd: INF }],
  alien: [{ type: "throw", vi: "Phun axit", proj: "acid", k: 0.9, cd: 7, min: 3, max: 15, r: 2.3, pool: { dur: 5, k: 0.22, slow: 0.6 } },
    { type: "pounce", vi: "Nhảy vồ", k: 1.5, cd: 8, min: 4, max: 11, r: 1.8 },
    { type: "hop", vi: "Bật lùi", near: 3.5, dist: 8, cd: 8 },
    { type: "spin", vi: "Quất đuôi", k: 1.3, cd: 9, r: 3, push: 3, elite: true },
    { type: "dodge", cd: INF }],
  mutant: [{ type: "charge", vi: "Húc", k: 2, cd: 10, min: 5, max: 16 },
    { type: "throw", vi: "Ném đá", proj: "rock", k: 1.7, cd: 8, min: 5, max: 17, r: 2.3 },
    { type: "leap", vi: "Nhảy dậm", k: 1.8, cd: 13, min: 5, max: 13, r: 3.2, stun: 0.6 },
    { type: "bound", vi: "Nhảy vọt", k: 2, cd: 17, min: 11, max: 22, r: 3.6, stun: 0.8, elite: true },
    { type: "wave", vi: "Gầm sóng nước", k: 1.5, cd: 12, len: 13, w: 3.2, push: 4.5, elite: true }],
  warrok: [{ type: "spin", vi: "Vả xoáy", k: 1.4, cd: 8, r: 3, push: 2.5 },
    { type: "leap", vi: "Nhảy đập", k: 2, cd: 11, min: 4, max: 12, r: 3.3, stun: 0.9 },
    { type: "bound", vi: "Phóng xa", k: 2.2, cd: 16, min: 10, max: 22, r: 3.8, stun: 0.9, elite: true },
    { type: "call", vi: "Hú gọi đàn", cd: 24, r: 55, elite: true }],
  maw: [{ type: "cleave", vi: "Bổ rìu", k: 2.2, cd: 7, len: 6.5, w: 2.6, stun: 0.8 },
    { type: "throw", vi: "Ném lao", proj: "spear", k: 1.6, cd: 9, min: 6, max: 19, r: 1.2 },
    { type: "charge", vi: "Lao khiên", k: 1.7, cd: 11, min: 5, max: 15 },
    { type: "block", vi: "Khiên đỡ", cd: 14, dur: 3, k: 0.3, elite: true },
    { type: "warcry", vi: "Gầm tăng giáp", cd: 22, dur: 6, k: 0.6, r: 20, elite: true }],
  pig_warrior: [{ type: "charge", vi: "Húc lao tới", k: 1.6, cd: 9, min: 5, max: 15 },
    { type: "pounce", vi: "Nhảy bổ rìu", k: 1.7, cd: 10, min: 4, max: 11, r: 2 },
    { type: "throw", vi: "Ném rìu", proj: "axe", k: 1.4, cd: 8, min: 4, max: 14, r: 1.2 },
    { type: "spin", vi: "Xoay rìu", k: 1.3, cd: 10, r: 2.6, push: 2 },
    { type: "bound", vi: "Bổ nhào từ xa", k: 1.9, cd: 18, min: 10, max: 20, r: 3, stun: 0.6, elite: true }],
  pig_villager: [{ type: "throw", vi: "Ném giáo", proj: "spear", k: 1.1, cd: 7, min: 4, max: 14, r: 1.2 },
    { type: "hop", vi: "Nhảy lùi", near: 3.5, dist: 7, cd: 9 }],
  pig_chief: [{ type: "rally", vi: "Hô quân", cd: 18, r: 24, buff: 1.4, dur: 8 },
    { type: "slam", vi: "Đập đất", k: 2, cd: 11, r: 5, stun: 1 },
    { type: "leap", vi: "Nhảy giáng", k: 2.1, cd: 12, min: 5, max: 14, r: 3.6, stun: 0.8 },
    { type: "bound", vi: "Giáng thiên", k: 2.4, cd: 16, min: 10, max: 24, r: 4.2, stun: 1 },
    { type: "throw", vi: "Ném rìu", proj: "axe", k: 1.5, cd: 9, min: 4, max: 15, r: 1.3 }],
  dragonbaby: [{ type: "breath", vi: "Phun lửa", k: 1.3, cd: 7, len: 7, ang: 0.95 }],
  // thú hoang (kingdomwild.js, phe "wild": chỉ đánh lại khi bị đánh)
  bear: [{ type: "cleave", vi: "Đứng dậy vả", k: 1.8, cd: 7, len: 3.6, w: 2.6, stun: 0.6 }, { type: "warcry", vi: "Gầm", cd: 16, dur: 5, k: 0.7, r: 12 }],
  elephant: [{ type: "charge", vi: "Húc", k: 1.8, cd: 10, min: 5, max: 16 }, { type: "slam", vi: "Giẫm rung đất", k: 1.6, cd: 11, r: 5.5, stun: 1 }],
  elk: [{ type: "charge", vi: "Húc sừng", k: 1, dmg: 14, cd: 9, min: 4, max: 13 }],
  treeman: [{ type: "line", vi: "Địa Mạch Triền", k: 1.6, cd: 9, len: 18, w: 2.4, root: 1.6 },
    { type: "throw", vi: "Mộc Lôi Tử", proj: "seed", n: 3, k: 1.1, cd: 8, min: 4, max: 18, r: 2.3, spread: 3.2 },
    { type: "slam", vi: "Chấn Địa", k: 2, cd: 12, r: 6.5, stun: 1.2, elite: true }],
};
const BOSS_EXTRA = {
  alien: [{ type: "eggs", vi: "Đẻ trứng", n: 3, kind: "alien", cd: 20 }, { type: "cloud", vi: "Sương độc", r: 6.5, k: 0.3, dur: 6, cd: 16 }],
  mutant: [{ type: "leap", vi: "Dậm sóng", k: 2.2, cd: 12, min: 4, max: 13, r: 3.8, stun: 0.9 }],
  zombiegirl: [{ type: "cloud", vi: "Khói xác", r: 5, k: 0.25, dur: 5, cd: 18 }],
};
const PASSIVE = new Set(["explode", "revive", "dodge"]);
export function kitFor(kind, role = "normal") {
  const k = KITS[kind] ?? KITS["pig_" + kind] ?? [], big = role !== "normal";
  const list = k.filter((s) => big || !s.elite).map((s) => ({ ...s, cd: s.cd === INF ? INF : s.cd * (big ? 1 : 1.4) }));
  if (role === "boss" || role === "final") for (const s of BOSS_EXTRA[kind] ?? []) list.push({ ...s });
  return list;
}

// ---------- hình chung ----------
const G = {};
function geo() {
  if (G.bone) return G;
  G.bone = new THREE.CylinderGeometry(0.05, 0.07, 0.75, 6).rotateZ(Math.PI / 2);
  G.rock = new THREE.DodecahedronGeometry(0.45, 0);
  G.spear = new THREE.CylinderGeometry(0.035, 0.035, 2.2, 5).rotateX(Math.PI / 2);
  G.tip = new THREE.ConeGeometry(0.09, 0.35, 5).rotateX(Math.PI / 2).translate(0, 0, 1.25);
  G.axe = new THREE.BoxGeometry(0.08, 0.7, 0.08);
  G.head = new THREE.BoxGeometry(0.06, 0.28, 0.4).translate(0, 0.3, 0.12);
  G.ball = new THREE.SphereGeometry(0.32, 12, 8);
  G.seed = new THREE.IcosahedronGeometry(0.42, 0);
  G.egg = new THREE.SphereGeometry(0.42, 14, 10).scale(1, 1.35, 1);
  G.ring = new THREE.RingGeometry(0.9, 1, 48).rotateX(-Math.PI / 2);
  const M = (c, o = {}) => new THREE.MeshStandardMaterial({ color: c, roughness: 0.8, ...o });
  G.m = { bone: M(0xe8dfc8), rock: M(0x6a6058, { flatShading: true }), wood: M(0x5a3a1c), iron: M(0x9aa0a8, { metalness: 0.7, roughness: 0.35 }),
    acid: new THREE.MeshBasicMaterial({ color: 0x9cff2a }), seed: M(0x3a2814, { emissive: 0x4a8a18, emissiveIntensity: 0.6, flatShading: true }),
    egg: M(0x4a2a5a, { emissive: 0x9a40ff, emissiveIntensity: 0.35, roughness: 0.4 }) };
  return G;
}
function projMesh(kind) {
  const g = geo(), o = new THREE.Group();
  if (kind === "bone") o.add(new THREE.Mesh(g.bone, g.m.bone));
  else if (kind === "rock") o.add(new THREE.Mesh(g.rock, g.m.rock));
  else if (kind === "spear") o.add(new THREE.Mesh(g.spear, g.m.wood), new THREE.Mesh(g.tip, g.m.iron));
  else if (kind === "axe") o.add(new THREE.Mesh(g.axe, g.m.wood), new THREE.Mesh(g.head, g.m.iron));
  else if (kind === "acid") o.add(new THREE.Mesh(g.ball, g.m.acid));
  else o.add(new THREE.Mesh(g.seed, g.m.seed));
  o.traverse((m) => { if (m.isMesh) m.castShadow = true; });
  return o;
}
// vũng (axit / mây độc / vết cháy): tấm tròn uốn theo đất, shader bọt sủi
const POOL_FS = `uniform float uT, uA; uniform vec3 uC; varying vec2 vU;
float h(vec2 p){ return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
float n(vec2 p){ vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f); return mix(mix(h(i), h(i + vec2(1, 0)), f.x), mix(h(i + vec2(0, 1)), h(i + vec2(1, 1)), f.x), f.y); }
void main(){
  float r = length(vU); float e = n(vU * 3.0 + uT * 0.15) * 0.25; if (r > 0.82 + e) discard;
  float bub = smoothstep(0.62, 0.7, n(vU * 9.0 + vec2(uT * 0.6, -uT * 0.4)));
  float rim = smoothstep(0.55 + e, 0.82 + e, r);
  vec3 c = uC * (0.55 + 0.6 * n(vU * 5.0 - uT * 0.3)) + bub * uC * 0.9 + rim * uC * 0.4;
  gl_FragColor = vec4(c, (0.62 - rim * 0.25 + bub * 0.25) * uA); }`;
// tường sóng nước: tấm đứng cong, thân xanh trong, đỉnh bọt trắng rách, mép 2 bên tan
const WAVE_FS = `uniform float uT, uA; varying vec2 vU;
float h(vec2 p){ return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
float n(vec2 p){ vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f); return mix(mix(h(i), h(i + vec2(1, 0)), f.x), mix(h(i + vec2(0, 1)), h(i + vec2(1, 1)), f.x), f.y); }
void main(){
  float y = vU.y * 0.5 + 0.5, x = vU.x; float top = 0.82 + 0.12 * n(vec2(x * 4.0, uT * 3.0)) - 0.25 * x * x;
  if (y > top) discard;
  float foam = smoothstep(top - 0.22, top - 0.02, y) * (0.6 + 0.4 * n(vec2(x * 14.0, y * 10.0 - uT * 6.0)));
  float streak = n(vec2(x * 9.0, y * 3.0 - uT * 4.0));
  vec3 c = mix(vec3(0.08, 0.32, 0.5), vec3(0.35, 0.7, 0.85), y) + streak * 0.12; c = mix(c, vec3(0.95, 0.98, 1.0), foam);
  float a = (0.55 + foam * 0.4) * (1.0 - smoothstep(0.75, 1.0, abs(x))) * uA;
  gl_FragColor = vec4(c, a); }`;
const POOL_VS = `varying vec2 vU; void main(){ vU = uv * 2.0 - 1.0; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`;

export function createMonsterSkills({ units, combat, heightAt, owner = "enemy", camera = null, make = null }) {
  let scene = null, TG = null, FX = null, SM = null, AC = null, FI = null, WA = null, DU = null, GS = null;
  const projs = [], pools = [], timers = [], jumps = [], rings = [], eggs = [], stealthy = [], walls = [];
  const alive = (u) => u && !u.dead && u.hp > 0;
  const foe = (o, u) => alive(o) && o.owner !== (u?.owner ?? owner) && o.owner !== "wild" && o.kind !== "building" && !o.inside;
  const later = (t, f) => timers.push({ t, f });
  function init(sc) {
    if (scene) return; scene = sc;
    TG = createTelegraphs(scene, { max: 48, heightAt });
    FX = camera ? createSkillPolish({ scene, camera, heightAt }) : null;
    SM = createSmokePuffs(scene, { count: 900, core: 0x0c0c10, rim: 0x5a5a66, alpha: 0.55 });
    AC = createSmokePuffs(scene, { count: 700, core: 0x1a3a08, rim: 0xa8ff40, alpha: 0.55, glow: 1, fade: 0.7 });
    FI = createSmokePuffs(scene, { count: 900, core: 0xc82400, rim: 0xffb030, alpha: 0.85, glow: 1.15, fade: 0.55, additive: true, drag: 1.2 });
    WA = createSmokePuffs(scene, { count: 700, core: 0x3a7aaa, rim: 0xf0fbff, alpha: 0.75, glow: 1.1, fade: 0.8, drag: 1.5 });
    DU = createSmokePuffs(scene, { count: 500, core: 0x6a5a48, rim: 0xd8c8a8, alpha: 0.5, glow: 0.9, fade: 0.8 });
    GS = createGroundSpikes(scene, { max: 400, color: 0x2a1c10, glow: 0x6a9a28, onHit: (p, r) => GS.cb?.(p, r) });
    const vp = () => { for (const x of [SM, AC, FI, WA, DU, GS]) x.setViewport?.(innerHeight); }; vp(); addEventListener("resize", vp);
    combat.hooks.kill.push(onKill);
    combat.hooks.hit.push(onHurt);
  }
  const gy = (x, z) => heightAt(x, z);
  const P3 = (x, z, up = 0) => new THREE.Vector3(x, gy(x, z) + up, z);
  const face = (u, x, z) => { const P = u.root.position; u.root.rotation.y = Math.atan2(-(z - P.z), x - P.x); };
  const anim = (u, type, speed) => { const t = u.obj.userData.onSkill?.(type, { speed }); return t > 0.2 ? t : 0.8; };
  const hold = (u, t) => { u.stunT = Math.max(u.stunT ?? 0, t); };   // đang tung chiêu: không tự đi / đánh (units.js, combat.js)
  const dmgOf = (u, s, k = s.k) => (k != null ? (u.atkSpec?.dmg ?? 15) * k : s.dmg ?? u.atkSpec?.dmg ?? 15);   // k: hệ số đòn thường · dmg: số cố định (SK.slam, skillsFor)
  const say = (u, s, color = "#ffb050") => { const P = u.root.position; combat.popText?.(P3(P.x, P.z, (u.h ?? 2) + 0.6), s.vi ?? s.type, color); };
  function hurtAt(u, x, z, r, dmg, { push = 0, stun = 0, slow = 0, root = 0, by = u, filter = null } = {}) {
    let n = 0;
    for (const o of units.list) {
      if (!foe(o, u)) continue;
      const p = o.root.position, d = Math.hypot(p.x - x, p.z - z);
      if (d > r + (o.r ?? 0.4) || (filter && !filter(o))) continue;
      combat.hit(o, dmg, alive(by) ? by : null); n++;
      if (stun) o.stunT = Math.max(o.stunT ?? 0, stun);
      if (slow) { o.slowT = Math.max(o.slowT ?? 0, slow); o.slow = 0.5; }
      if (root) { o.slowT = Math.max(o.slowT ?? 0, root); o.slow = 0.05; }
      if (push && !o.held && !o.hero?.fixed) { const k = push / Math.max(0.4, d); p.x += (p.x - x) * k; p.z += (p.z - z) * k; if (o.ground != null) o.ground = gy(p.x, p.z); }
    }
    return n;
  }
  // vòng sóng loang (gầm, gọi bầy, nổ)
  function shock(x, z, r, color = 0xffd090, dur = 0.55) {
    const m = new THREE.Mesh(geo().ring, new THREE.MeshBasicMaterial({ color, transparent: true, opacity: 0.9, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide }));
    m.position.set(x, gy(x, z) + 0.25, z); m.renderOrder = 4; scene.add(m); rings.push({ m, t: 0, dur, r });
  }
  function puff(sys, p, n, { spread = 0.6, up = 0.8, size = 1, life = 0.9, out = 0.6 } = {}) {
    for (let i = 0; i < n; i++) {
      const a = Math.random() * 6.283, rr = Math.random() * spread;
      sys.emit(new THREE.Vector3(p.x + Math.cos(a) * rr, p.y + Math.random() * 0.4, p.z + Math.sin(a) * rr),
        Math.cos(a) * out * (0.5 + Math.random()), up * (0.5 + Math.random()), Math.sin(a) * out * (0.5 + Math.random()), size * (0.6 + Math.random() * 0.7), life * (0.7 + Math.random() * 0.6));
    }
  }
  function boom(x, z, r, color, sys = SM) {                         // chạm đất: chớp + bụi + đá văng + khói
    const p = P3(x, z, 0.4);
    FX?.flash(p, color, r * 1.6); FX?.dust(p, r); if (r > 2.5) FX?.debris?.(p, r * 0.6, 10);
    puff(sys, p, Math.round(8 + r * 4), { spread: r * 0.6, up: 1.2, size: 0.9 + r * 0.2, out: r * 0.6 });
    FX?.sound("slam", p, Math.min(1.2, 0.4 + r * 0.15));
  }

  // ---------- chiêu ----------
  const C = {
    pounce(u, s, big = false) {
      const tg = u.target, P = u.root.position; if (!alive(tg)) return false;
      const T = tg.root.position, d = Math.hypot(T.x - P.x, T.z - P.z); if (d < s.min || d > s.max) return false;
      const wind = big ? 0.55 : 0.35, fly = Math.max(0.4, d / 16), x = T.x, z = T.z;
      face(u, x, z); TG.circle(x, z, s.r, wind + fly, { color: big ? 0xff3a10 : 0xff7a20 });
      anim(u, big ? "leap" : "pounce", 1.15); hold(u, wind + fly + 0.35); say(u, s);
      later(wind, () => { if (!alive(u)) return; jumps.push({ u, from: P.clone(), x, z, t: 0, dur: fly, h: 1.2 + d * 0.12, s, big });
        puff(DU, P3(P.x, P.z, 0.1), 6, { spread: 0.4, up: 0.6, out: 1 }); FX?.sound("dash", P, 0.6); });
      return true;
    },
    leap(u, s) { return C.pounce(u, s, true); },
    // PHÓNG XA: mục tiêu xa (s.min..s.max) -> lấy đà lâu hơn, bay cao vòng cung, bổ xuống; vòng báo hiện suốt lúc lấy đà + bay (~1,8-2,5 s) -> chạy ra khỏi vòng / né kịp
    bound(u, s) {
      const tg = u.target, P = u.root.position; if (!alive(tg)) return false;
      const T = tg.root.position, d = Math.hypot(T.x - P.x, T.z - P.z); if (d < s.min || d > s.max) return false;
      if (Math.abs(gy(T.x, T.z) - gy(P.x, P.z)) > 6) return false;      // không phóng lên vách / xuống vực
      const wind = 0.7, fly = 0.55 + d / 18, x = T.x, z = T.z;
      face(u, x, z); TG.circle(x, z, s.r, wind + fly, { color: 0xff2a10 });
      anim(u, "leap", 1); hold(u, wind + fly + 0.5); say(u, s, "#ff7a50");
      puff(DU, P3(P.x, P.z, 0.1), 10, { spread: 0.6, up: 0.5, out: 1.2 }); FX?.sound("charge", P, 0.7);
      later(wind, () => { if (!alive(u)) return; jumps.push({ u, from: P.clone(), x, z, t: 0, dur: fly, h: 3 + d * 0.22, s, big: true, bound: true });
        boom(P.x, P.z, 1.4, 0xffb070, DU); FX?.sound("dash", P, 0.9); });
      return true;
    },
    // NHẢY LÙI (2026-11-26 "quái nên có chiêu linh động hơn"): bị áp sát < near m -> bật lùi xa (miễn sát thương lúc bay) rồi chiêu ném hồi ngay để bắn trả
    hop(u, s) {
      const tg = u.target, P = u.root.position; if (!alive(tg)) return false;
      const T = tg.root.position, d = Math.hypot(T.x - P.x, T.z - P.z); if (d > (s.near ?? 3.5)) return false;
      const a = Math.atan2(P.z - T.z, P.x - T.x) + (Math.random() - 0.5) * 0.9, L = s.dist ?? 7, x = P.x + Math.cos(a) * L, z = P.z + Math.sin(a) * L;
      if (Math.abs(gy(x, z) - gy(P.x, P.z)) > 4) return false;           // không nhảy xuống vực / lên vách
      face(u, T.x, T.z); anim(u, "pounce", 1.3); say(u, s, "#c8d8ff"); u.invuln = true;
      jumps.push({ u, from: P.clone(), x, z, t: 0, dur: 0.55, h: 1.4 + L * 0.1, s: null, dodge: true });
      puff(DU, P3(P.x, P.z, 0.1), 8, { spread: 0.4, up: 0.6, out: 1 }); FX?.sound("dash", P, 0.6);
      later(0.6, () => { for (const q of u.skills) if (q.type === "throw") q.t = Math.min(q.t, 0.1); });
      return true;
    },
    spin(u, s) {
      const P = u.root.position; if (!units.list.some((o) => foe(o, u) && o.root.position.distanceTo(P) < s.r + 1.5)) return false;
      const t = 0.6; TG.circle(P.x, P.z, s.r, t, { color: 0xff5a20 }); anim(u, "spin", 1.2); hold(u, t + 0.5); say(u, s);
      later(t, () => { if (!alive(u)) return; const Q = u.root.position;
        hurtAt(u, Q.x, Q.z, s.r, dmgOf(u, s), { push: s.push ?? 2.5 }); shock(Q.x, Q.z, s.r, 0xffe0b0, 0.4);
        for (let i = 0; i < 18; i++) { const a = (i / 18) * 6.283; SM.emit(P3(Q.x + Math.cos(a) * s.r * 0.6, Q.z + Math.sin(a) * s.r * 0.6, 0.6 + Math.random()), -Math.sin(a) * 4, 0.6, Math.cos(a) * 4, 0.8, 0.5); }
        FX?.sound("slash", Q, 0.8); });
      return true;
    },
    throw(u, s) {
      const tg = u.target, P = u.root.position; if (!alive(tg)) return false;
      const T = tg.root.position, d = Math.hypot(T.x - P.x, T.z - P.z); if (d < s.min || d > s.max) return false;
      face(u, T.x, T.z); const wind = Math.min(0.7, anim(u, "throw", 1.2) * 0.4), fly = THREE.MathUtils.clamp(d / 15, 0.55, 1.2);
      hold(u, wind + 0.35); say(u, s, s.proj === "acid" ? "#b8ff50" : "#ffcf80");
      const n = s.n ?? 1, aims = [];
      const vx = (tg.drive?.x ?? 0) * (tg.v ?? 0), vz = (tg.drive?.z ?? 0) * (tg.v ?? 0);   // tướng đang chạy: ném đón đầu một chút
      for (let i = 0; i < n; i++) { const a = Math.random() * 6.283, rr = i === 0 ? 0 : (s.spread ?? 2.5) * (0.5 + Math.random() * 0.5);
        aims.push([T.x + vx * fly * 0.6 + Math.cos(a) * rr, T.z + vz * fly * 0.6 + Math.sin(a) * rr]); }
      aims.forEach(([x, z], i) => {
        TG.circle(x, z, s.r, wind + fly + i * 0.18, { color: s.proj === "acid" ? 0x8cff20 : s.proj === "seed" ? 0x9cff40 : 0xff6a20 });
        later(wind + i * 0.18, () => { if (!alive(u)) return; const Q = u.root.position, from = P3(Q.x, Q.z, (u.h ?? 2) * 0.75), m = projMesh(s.proj ?? "rock");
          m.position.copy(from); scene.add(m); projs.push({ u, s, m, from, to: P3(x, z, 0.2), t: 0, dur: fly, h: 1.5 + d * 0.15, spin: 8 + Math.random() * 6 });
          FX?.sound("slash", Q, 0.5); });
      });
      return true;
    },
    cleave(u, s) {
      const tg = u.target, P = u.root.position; if (!alive(tg) || tg.root.position.distanceTo(P) > s.len + 1) return false;
      const T = tg.root.position, dx = T.x - P.x, dz = T.z - P.z, n = Math.hypot(dx, dz) || 1, t = 0.8;
      face(u, T.x, T.z); TG.line(P.x, P.z, dx, dz, s.len, s.w, t, { color: 0xff3010 }); anim(u, "cleave", 0.9); hold(u, t + 0.4); say(u, s);
      later(t, () => { if (!alive(u)) return;
        for (let k = 1; k <= 4; k++) { const q = (k / 4) * s.len, x = P.x + (dx / n) * q, z = P.z + (dz / n) * q; later(k * 0.04, () => boom(x, z, 1.4, 0xffa060, DU)); }
        hurtAt(u, P.x, P.z, s.len, dmgOf(u, s), { stun: s.stun, filter: (o) => { const px = o.root.position.x - P.x, pz = o.root.position.z - P.z, a = (px * dx + pz * dz) / n; return a > -0.5 && a < s.len && Math.abs(px * dz - pz * dx) / n < s.w / 2 + (o.r ?? 0.4); } });
        FX?.debris?.(P3(P.x + (dx / n) * s.len * 0.6, P.z + (dz / n) * s.len * 0.6, 0.3), 2, 12); });
      return true;
    },
    charge(u, s) {
      const tg = u.target, P = u.root.position; if (!alive(tg)) return false;
      const T = tg.root.position, dx = T.x - P.x, dz = T.z - P.z, d = Math.hypot(dx, dz); if (d < (s.min ?? 5) || d > (s.max ?? 16)) return false;
      const len = Math.min(d + 3, (s.max ?? 16) + 3), t = 0.7, nx = dx / d, nz = dz / d;
      face(u, T.x, T.z); TG.line(P.x, P.z, nx, nz, len, 2.4, t, { color: 0xff6a10 }); anim(u, "roar", 1.3); hold(u, t + len / 18 + 0.3); say(u, s, "#ff9a40");
      later(t, () => { if (!alive(u)) return; anim(u, "charge", 1.2); jumps.push({ u, from: u.root.position.clone(), x: P.x + nx * len, z: P.z + nz * len, t: 0, dur: len / 18, h: 0, s, charge: new Set() }); FX?.sound("dash", P, 0.9); });
      return true;
    },
    wave(u, s) {
      const tg = u.target, P = u.root.position; if (!alive(tg) || tg.root.position.distanceTo(P) > s.len) return false;
      const T = tg.root.position, dx = T.x - P.x, dz = T.z - P.z, n = Math.hypot(dx, dz) || 1, nx = dx / n, nz = dz / n, t = 0.9;
      face(u, T.x, T.z); TG.line(P.x, P.z, nx, nz, s.len, s.w, t, { color: 0x30a0ff }); anim(u, "wave", 1); hold(u, t + 0.6); say(u, s, "#8fd8ff");
      later(t, () => { if (!alive(u)) return; FX?.sound("wind", P, 1.1);
        const U = { uT: { value: 0 }, uA: { value: 1 } }, g = new THREE.PlaneGeometry(s.w * 1.15, 2.6, 8, 4); g.translate(0, 1.3, 0);
        const pa = g.attributes.position; for (let i = 0; i < pa.count; i++) { const yy = pa.getY(i) / 2.6; pa.setZ(i, -0.6 * yy * yy + 0.3 * (pa.getX(i) / s.w) ** 2); }   // cong: đỉnh đổ về trước
        const m = new THREE.Mesh(g, new THREE.ShaderMaterial({ vertexShader: POOL_VS, fragmentShader: WAVE_FS, uniforms: U, transparent: true, depthWrite: false, side: THREE.DoubleSide }));
        m.rotation.y = Math.atan2(nx, nz); m.position.set(P.x, gy(P.x, P.z), P.z); m.renderOrder = 4; scene.add(m);
        walls.push({ m, U, x: P.x, z: P.z, nx, nz, len: s.len, t: 0, dur: 0.75 });
        for (let k = 0; k < 10; k++) later(k * 0.05, () => { const q = (k / 9) * s.len, x = P.x + nx * q, z = P.z + nz * q;
          for (let i = 0; i < 12; i++) { const sd = (Math.random() - 0.5) * s.w; WA.emit(P3(x + nz * sd, z - nx * sd, 0.2 + Math.random() * 0.6), nx * 5, 1.8 + Math.random() * 2, nz * 5, 1 + Math.random() * 0.8, 0.8); } });
        hurtAt(u, P.x, P.z, s.len, dmgOf(u, s), { slow: 1.5, filter: (o) => { const px = o.root.position.x - P.x, pz = o.root.position.z - P.z, a = px * nx + pz * nz; return a > -0.5 && a < s.len && Math.abs(px * nz - pz * nx) < s.w / 2 + 0.4; } });
        for (const o of units.list) if (foe(o, u)) { const p = o.root.position, a = (p.x - P.x) * nx + (p.z - P.z) * nz; if (a > -0.5 && a < s.len && Math.abs((p.x - P.x) * nz - (p.z - P.z) * nx) < s.w / 2 + 0.4 && !o.held) { p.x += nx * (s.push ?? 4); p.z += nz * (s.push ?? 4); if (o.ground != null) o.ground = gy(p.x, p.z); } } });
      return true;
    },
    breath(u, s) {
      const tg = u.target, P = u.root.position; if (!alive(tg) || tg.root.position.distanceTo(P) > s.len + 0.5) return false;
      const T = tg.root.position, dx = T.x - P.x, dz = T.z - P.z, n = Math.hypot(dx, dz) || 1, nx = dx / n, nz = dz / n, t = 0.7;
      face(u, T.x, T.z); TG.cone(P.x, P.z, nx, nz, s.len, s.ang, t, { color: 0xff8a10 }); anim(u, "breath", 1); hold(u, t + 0.9); say(u, s, "#ffa040");
      const inCone = (o) => { const px = o.root.position.x - P.x, pz = o.root.position.z - P.z, d = Math.hypot(px, pz); return d < s.len + 0.4 && (d < 0.8 || (px * nx + pz * nz) / d > Math.cos(s.ang / 2)); };
      later(t, () => { if (!alive(u)) return; FX?.sound("fire", P, 0.9);
        for (let k = 0; k < 16; k++) later(k * 0.05, () => { if (!alive(u)) return; const mouth = P3(P.x + nx * 0.8, P.z + nz * 0.8, (u.h ?? 1.3) * 0.7);
          for (let i = 0; i < 5; i++) { const a = (Math.random() - 0.5) * s.ang, c = Math.cos(a), sn = Math.sin(a), vx = nx * c - nz * sn, vz = nz * c + nx * sn, sp = s.len * (1.3 + Math.random() * 0.5);
            FI.emit(mouth.clone(), vx * sp, 0.6 + Math.random() * 0.8, vz * sp, 0.5 + Math.random() * 0.5, 0.55 + Math.random() * 0.25); }
          if (k % 2) SM.emit(P3(P.x + nx * s.len * (0.6 + Math.random() * 0.4), P.z + nz * s.len * (0.6 + Math.random() * 0.4), 0.8 + Math.random()), 0, 1.2, 0, 1.2, 1.2); });
        for (const k of [0.1, 0.45, 0.8]) later(k, () => { if (alive(u)) hurtAt(u, P.x, P.z, s.len, dmgOf(u, s) / 3, { filter: inCone }); });
        later(0.4, () => FX?.flash(P3(P.x + nx * s.len * 0.6, P.z + nz * s.len * 0.6, 0.6), 0xff7a20, 3)); });
      return true;
    },
    line(u, s) {
      const tg = u.target, P = u.root.position; if (!alive(tg) || tg.root.position.distanceTo(P) > s.len) return false;
      const T = tg.root.position, dx = T.x - P.x, dz = T.z - P.z, n = Math.hypot(dx, dz) || 1, nx = dx / n, nz = dz / n, t = Math.max(0.9, anim(u, "line", 1) * 0.6);
      face(u, T.x, T.z); TG.line(P.x, P.z, nx, nz, s.len, s.w, t, { color: 0x9cff40 }); hold(u, t + 0.4); say(u, s, "#c8ff70");
      later(t, () => { if (!alive(u)) return; const hitSet = new Set();
        GS.cb = (p, r) => hurtAt(u, p.x, p.z, r + 0.3, dmgOf(u, s), { root: s.root ?? 1.5, filter: (o) => !hitSet.has(o) && (hitSet.add(o), true) });
        GS.fire(P3(P.x + nx * 1.2, P.z + nz * 1.2), new THREE.Vector3(nx, 0, nz), { length: s.len }); FX?.sound("slam", P, 0.9); });
      return true;
    },
    slam(u, s) {
      const P = u.root.position; if (!units.list.some((o) => foe(o, u) && o.root.position.distanceTo(P) < s.r + 1)) return false;
      const t = Math.max(0.9, Math.min(1.4, anim(u, "slam", 1) * 0.6));
      TG.circle(P.x, P.z, s.r, t, { color: 0xff4a10 }); hold(u, t + 0.6); say(u, s);
      later(t, () => { if (!alive(u)) return; hurtAt(u, P.x, P.z, s.r, dmgOf(u, s), { stun: s.stun ?? 1 }); boom(P.x, P.z, s.r, 0xffb060, DU); shock(P.x, P.z, s.r, 0xffc080); });
      return true;
    },
    call(u, s) {
      const tg = u.target, P = u.root.position; if (!alive(tg)) return false;
      const t = anim(u, "call", 1); hold(u, Math.min(1.4, t)); say(u, s, "#c080ff"); shock(P.x, P.z, 9, 0xb070ff, 0.8); later(0.25, () => shock(P.x, P.z, 16, 0x8050ff, 0.9));
      FX?.sound("charge", P, 0.8); let n = 0;
      for (const o of units.list) if (alive(o) && o.owner === u.owner && o !== u && !o.target && !o.asleep && o.root.position.distanceTo(P) < s.r && n < 8) { combat.attack([o], tg); n++; o.buff = Math.max(o.buff ?? 1, 1.2); o.buffT = 6; }
      return true;
    },
    rally(u, s) {
      const P = u.root.position; anim(u, "rally", 1); hold(u, 0.9); say(u, s, "#ff8040"); shock(P.x, P.z, s.r * 0.5, 0xff7030, 0.7);
      FI.emit(P3(P.x, P.z, (u.h ?? 2) + 0.3), 0, 2, 0, 1.6, 0.6); FX?.sound("charge", P, 0.9);
      for (const o of units.list) if (alive(o) && o.owner === u.owner && o.root.position.distanceTo(P) < s.r) { o.buff = Math.max(o.buff ?? 1, s.buff ?? 1.4); o.buffT = s.dur ?? 8;
        FX?.sparks?.(P3(o.root.position.x, o.root.position.z, (o.h ?? 2) * 0.6), 0xff6a20, 6, { speed: 2 }); }
      return true;
    },
    warcry(u, s) {
      const P = u.root.position; anim(u, "roar", 1); hold(u, 0.9); say(u, s, "#9be7ff"); shock(P.x, P.z, s.r * 0.6, 0x9be7ff, 0.7);
      for (const o of units.list) if (alive(o) && o.owner === u.owner && o.root.position.distanceTo(P) < s.r) { o.shieldT = Math.max(o.shieldT ?? 0, s.dur); o.shieldK = s.k; }
      FX?.sound("charge", P, 0.8); return true;
    },
    block(u, s) {
      if (u.hp > u.maxHp * 0.8) return false;
      anim(u, "block", 0.8); hold(u, s.dur * 0.6); u.shieldT = s.dur; u.shieldK = s.k; say(u, s, "#9be7ff");
      FX?.flash(P3(u.root.position.x, u.root.position.z, (u.h ?? 2) * 0.6), 0x9be7ff, 2.5); return true;
    },
    stealth(u, s) {
      const tg = u.target; if (!alive(tg) || u.root.position.distanceTo(tg.root.position) < 3) return false;
      say(u, s, "#a0a0b8"); puff(SM, P3(u.root.position.x, u.root.position.z, 0.4), 22, { spread: 0.8, up: 1, size: 1.3, out: 1 });
      u.obj.userData.hideBody?.(true); if (u.bar) u.bar.g.visible = false;
      stealthy.push({ u, s, t: 0, dur: 3.2, v: Math.max(3, u.speed ?? 3) * 1.8 }); FX?.sound("wind", u.root.position, 0.6); return true;
    },
    cloud(u, s) {
      const P = u.root.position; if (!units.list.some((o) => foe(o, u) && o.root.position.distanceTo(P) < s.r + 2)) return false;
      anim(u, "cloud", 1); hold(u, 1); say(u, s, "#b8ff50"); FX?.sound("wind", P, 0.8);
      pool(P.x, P.z, s.r, s.dur, 0x5aa020, (x, z, r) => hurtAt(u, x, z, r, dmgOf(u, s), { slow: 0.6 }), true);
      return true;
    },
    eggs(u, s) {
      if (!make || u.hp > u.maxHp * 0.85 || eggs.filter((e) => e.u === u).length) return false;
      const P = u.root.position; anim(u, "eggs", 1); hold(u, 1.2); say(u, s, "#c080ff");
      for (let i = 0; i < (s.n ?? 3); i++) { const a = (i / (s.n ?? 3)) * 6.283 + Math.random(), x = P.x + Math.cos(a) * 3.5, z = P.z + Math.sin(a) * 3.5;
        const m = new THREE.Mesh(geo().egg, G.m.egg); m.position.set(x, gy(x, z) + 0.5, z); m.castShadow = true; scene.add(m);
        puff(AC, P3(x, z, 0.3), 6, { spread: 0.3 }); eggs.push({ u, s, m, x, z, t: 0, dur: 4.5 }); }
      return true;
    },
  };
  C.roar = C.rally;

  // ---------- vũng: axit / mây độc ----------
  function pool(x, z, r, dur, color, tick, cloud = false) {
    const U = { uT: { value: 0 }, uA: { value: 0 }, uC: { value: new THREE.Color(color) } };
    const g = new THREE.PlaneGeometry(r * 2, r * 2, 10, 10).rotateX(-Math.PI / 2), a = g.attributes.position, cy = gy(x, z);
    for (let i = 0; i < a.count; i++) a.setY(i, gy(x + a.getX(i), z + a.getZ(i)) - cy + 0.08);
    const m = new THREE.Mesh(g, new THREE.ShaderMaterial({ vertexShader: POOL_VS, fragmentShader: POOL_FS, uniforms: U, transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2 }));
    m.position.set(x, cy, z); m.renderOrder = 3; scene.add(m);
    pools.push({ m, U, x, z, r, t: 0, dur, tick, next: 0.3, cloud, sys: AC });
  }
  // ---------- bị động ----------
  function onKill(u) {
    if (!u.skills || !scene) return;
    const ex = u.skills.find((s) => s.type === "explode");
    if (globalThis.MSLOG) console.log("PROBE chết", u.mkind, u.skills.filter((s) => s.type === "explode" || s.type === "revive").map((s) => s.type).join(","));
    if (ex) { const P = u.root.position, x = P.x, z = P.z, dmg = dmgOf(u, ex) * (u.dmgMul ?? 1);
      TG.circle(x, z, ex.r, 0.9, { color: 0xff6a00 }); puff(FI, P3(x, z, 0.8), 10, { spread: 0.4, up: 1.2, size: 0.6 });
      later(0.9, () => { FX?.flash(P3(x, z, 0.9), 0xff8a20, ex.r * 2.2); FX?.sparks?.(P3(x, z, 0.9), 0xffa040, 26, { speed: 7 }); FX?.sound("fire", P3(x, z), 1);
        puff(FI, P3(x, z, 0.5), 26, { spread: ex.r * 0.5, up: 2.2, size: 1.1, out: ex.r }); puff(SM, P3(x, z, 0.8), 14, { spread: ex.r * 0.5, up: 1.6, size: 1.4, out: 1.5, life: 1.6 });
        shock(x, z, ex.r, 0xff9a40, 0.4); hurtAt({ owner: u.owner }, x, z, ex.r, dmg, { push: 1.5, by: null }); });
    }
    const rv = u.skills.find((s) => s.type === "revive" && !s.used);
    if (rv && u.camp && u.camp.units.some((o) => o !== u && alive(o))) {
      rv.used = true;
      later(3.2, () => { if (!u.camp || u.camp.cleared || !u.camp.units.some((o) => o !== u && alive(o)) || !units.list.includes(u)) return;
        const P = u.root.position; combat.revive(u, Math.round(u.maxHp * (rv.pct ?? 0.4))); u.root.rotation.x = 0; u.root.rotation.z = 0; u.obj.userData.onRevive?.();
        if (u.bar) u.bar.g.visible = true; puff(DU, P3(P.x, P.z, 0.2), 18, { spread: 0.7, up: 1.4, size: 0.9, out: 1.2 }); FX?.flash(P3(P.x, P.z, 1), 0x9cc0ff, 2.2);
        combat.popText?.(P3(P.x, P.z, (u.h ?? 2) + 0.6), "Sống lại!", "#b0c8ff"); if (globalThis.MSLOG) console.log("PROBE sống lại", u.mkind); FX?.sound("charge", P, 0.6); });
    }
  }
  function onHurt(t) {
    if (!t.skills || t.dead || t.stunT > 0.06 || (t.dodgeCd ?? 0) > performance.now() || Math.random() > 0.28) return;
    if (!t.skills.some((s) => s.type === "dodge")) return;
    t.dodgeCd = performance.now() + 4000;
    const P = t.root.position, a = t.root.rotation.y + (Math.random() < 0.5 ? 1 : -1) * Math.PI / 2;   // nhảy sang ngang (mặt +x)
    const x = P.x + Math.cos(a) * 3.2, z = P.z - Math.sin(a) * 3.2;
    puff(SM, P3(P.x, P.z, 0.6), 10, { spread: 0.4, up: 0.8, size: 0.9 });
    t.invuln = true; jumps.push({ u: t, from: P.clone(), x, z, t: 0, dur: 0.28, h: 0.6, s: null, dodge: true });
  }

  // ---------- mỗi khung ----------
  const _v = new THREE.Vector3();
  function update(dt) {
    if (!scene) return;
    for (let i = timers.length - 1; i >= 0; i--) { const T = timers[i]; if ((T.t -= dt) <= 0) { timers.splice(i, 1); T.f(); } }
    for (let i = jumps.length - 1; i >= 0; i--) {
      const J = jumps[i], u = J.u; J.t += dt; const k = Math.min(1, J.t / J.dur), P = u.root.position;
      if (!alive(u)) { u.air = 0; u.invuln = false; jumps.splice(i, 1); continue; }
      P.x = J.from.x + (J.x - J.from.x) * k; P.z = J.from.z + (J.z - J.from.z) * k; u.ground = gy(P.x, P.z); u.air = Math.sin(Math.PI * k) * J.h;
      hold(u, 0.05);
      if (J.charge) { if (Math.random() < 0.7) puff(DU, P3(P.x, P.z, 0.1), 2, { spread: 0.3, up: 0.5, out: 0.6 });
        for (const o of units.list) if (foe(o, u) && !J.charge.has(o) && o.root.position.distanceTo(P) < (o.r ?? 0.4) + 1.3) { J.charge.add(o); hurtAt(u, o.root.position.x, o.root.position.z, 0.2, dmgOf(u, J.s), { push: 3.5, stun: 0.5, filter: (q) => q === o }); FX?.hit?.(P3(o.root.position.x, o.root.position.z, 1.2), 0xffa040, true); } }
      if (k >= 1) {
        jumps.splice(i, 1); u.air = 0;
        if (J.dodge) { u.invuln = false; puff(SM, P3(P.x, P.z, 0.5), 6, { spread: 0.3 }); continue; }
        if (J.charge) { boom(P.x, P.z, 1.6, 0xffa060, DU); continue; }
        hurtAt(u, P.x, P.z, J.s.r, dmgOf(u, J.s), { stun: J.s.stun ?? 0.25, push: J.big ? 2 : 0.6 });
        boom(P.x, P.z, J.s.r, J.big ? 0xffb060 : 0xff6040, DU); if (J.big) shock(P.x, P.z, J.s.r, 0xffc080);
        if (J.bound) { const lx = P.x, lz = P.z, r2 = J.s.r * 1.7; later(0.12, () => shock(lx, lz, r2, 0xff9050, 0.8)); FX?.debris?.(P3(lx, lz, 0.4), J.s.r * 0.9, 16); }
        if (!J.big) FX?.sound("blood", P, 0.6);
      }
    }
    for (let i = projs.length - 1; i >= 0; i--) {
      const B = projs[i]; B.t += dt; const k = Math.min(1, B.t / B.dur);
      B.m.position.lerpVectors(B.from, B.to, k); B.m.position.y += Math.sin(Math.PI * k) * B.h;
      if (B.s.proj === "spear") { _v.lerpVectors(B.from, B.to, Math.min(1, k + 0.02)); _v.y += Math.sin(Math.PI * Math.min(1, k + 0.02)) * B.h; B.m.lookAt(_v); }
      else B.m.rotation.set(B.t * B.spin, B.t * B.spin * 0.6, 0);
      const sys = B.s.proj === "acid" ? AC : B.s.proj === "seed" ? AC : B.s.proj === "bone" ? DU : SM;
      if (Math.random() < 0.8) sys.emit(B.m.position.clone(), 0, 0.3, 0, B.s.proj === "acid" ? 0.5 : 0.4, 0.45);
      if (k >= 1) {
        projs.splice(i, 1); B.m.removeFromParent(); const x = B.to.x, z = B.to.z, u = B.u, s = B.s;
        hurtAt(u, x, z, s.r, dmgOf(u, s), { by: u, stun: s.proj === "rock" ? 0.4 : 0, slow: s.proj === "seed" ? 1.2 : 0 });
        if (s.proj === "acid") { pool(x, z, s.r, s.pool?.dur ?? 5, 0x7aff20, (px, pz, r) => hurtAt(u, px, pz, r, dmgOf(u, s, s.pool?.k ?? 0.2), { by: u, slow: s.pool?.slow ?? 0.6 }));
          puff(AC, P3(x, z, 0.3), 14, { spread: 0.6, up: 1.2, size: 0.7, out: 1.4 }); FX?.sound("blood", B.to, 0.6); }
        else if (s.proj === "seed") { FX?.flash(P3(x, z, 0.5), 0x9cff40, 3); FX?.sparks?.(P3(x, z, 0.5), 0x9cff40, 14, { speed: 5 }); boom(x, z, s.r * 0.7, 0x9cff40, AC); }
        else if (s.proj === "rock") boom(x, z, s.r, 0xc0a080, DU);
        else { FX?.sparks?.(P3(x, z, 0.4), s.proj === "bone" ? 0xf0e8d0 : 0xffd080, 10, { speed: 4 }); puff(DU, P3(x, z, 0.2), 6, { spread: 0.4, up: 0.7 }); FX?.sound("hit", B.to, 0.5); }
      }
    }
    for (let i = pools.length - 1; i >= 0; i--) {
      const Q = pools[i]; Q.t += dt; Q.U.uT.value = Q.t;
      Q.U.uA.value = Math.min(1, Q.t * 4) * Math.min(1, (Q.dur - Q.t) / 0.8);
      if (Math.random() < (Q.cloud ? 0.9 : 0.35)) { const a = Math.random() * 6.283, rr = Math.random() * Q.r * 0.85;
        Q.sys.emit(P3(Q.x + Math.cos(a) * rr, Q.z + Math.sin(a) * rr, 0.1), 0, Q.cloud ? 0.5 + Math.random() * 0.4 : 0.35, 0, Q.cloud ? 1.6 + Math.random() : 0.4, Q.cloud ? 2 : 0.8); }
      if ((Q.next -= dt) <= 0) { Q.next = 0.5; Q.tick(Q.x, Q.z, Q.r * 0.85); }
      if (Q.t >= Q.dur) { Q.m.removeFromParent(); Q.m.geometry.dispose(); Q.m.material.dispose(); pools.splice(i, 1); }
    }
    for (let i = rings.length - 1; i >= 0; i--) {
      const R = rings[i]; R.t += dt; const k = Math.min(1, R.t / R.dur);
      R.m.scale.setScalar(Math.max(0.05, R.r * (0.15 + 0.85 * Math.sqrt(k)))); R.m.material.opacity = 0.9 * (1 - k);
      if (k >= 1) { R.m.removeFromParent(); R.m.material.dispose(); rings.splice(i, 1); }
    }
    for (let i = eggs.length - 1; i >= 0; i--) {
      const E = eggs[i]; E.t += dt; const w = Math.sin(E.t * (6 + E.t * 4)) * 0.08 * (E.t / E.dur);
      E.m.rotation.set(w, 0, w * 0.7); E.m.scale.setScalar(1 + 0.12 * Math.sin(E.t * 9) * (E.t / E.dur));
      if (E.t >= E.dur || !alive(E.u)) {
        eggs.splice(i, 1); E.m.removeFromParent();
        if (alive(E.u)) { const m = make(E.u, E.s.kind, E.x, E.z, { summoned: true, scale: 0.7 }); if (m && E.u.target) combat.attack([m], E.u.target); }
        puff(AC, P3(E.x, E.z, 0.4), 16, { spread: 0.4, up: 1.4, size: 0.7, out: 1.6 }); FX?.sound("blood", P3(E.x, E.z), 0.5);
      }
    }
    for (let i = stealthy.length - 1; i >= 0; i--) {
      const S = stealthy[i], u = S.u; S.t += dt;
      const tg = u.target, end = () => { stealthy.splice(i, 1); u.obj.userData.hideBody?.(false); if (u.bar && alive(u)) u.bar.g.visible = true; };
      if (!alive(u) || !alive(tg)) { end(); continue; }
      if (Math.random() < 0.9) puff(SM, P3(u.root.position.x, u.root.position.z, 0.3), 1, { spread: 0.3, up: 0.6, size: 1.1, life: 1.1 });
      // VÒNG RA SAU LƯNG: đi vòng cung quanh mục tiêu tới điểm sau lưng (không lao thẳng qua mặt), bán kính thu dần về 1,4 m
      const T = tg.root.position, P = u.root.position, a = tg.root.rotation.y;
      const bx = tg.hero ? -Math.sin(a) : -Math.cos(a), bz = tg.hero ? -Math.cos(a) : Math.sin(a);   // tướng nhìn +Z, quân thường nhìn +X
      const rear = Math.atan2(bz, bx);
      let r = Math.hypot(P.x - T.x, P.z - T.z), th = Math.atan2(P.z - T.z, P.x - T.x);
      const dTh = Math.atan2(Math.sin(rear - th), Math.cos(rear - th)), w = S.v / Math.max(r, 1.6);
      th += Math.max(-w * dt, Math.min(w * dt, dTh)); r = Math.max(1.4, r - S.v * 0.7 * dt);
      const nx = T.x + Math.cos(th) * r, nz = T.z + Math.sin(th) * r;
      if (Math.abs(gy(nx, nz) - gy(P.x, P.z)) < 1.5) { P.set(nx, gy(nx, nz), nz); u.ground = P.y; }
      face(u, T.x, T.z); hold(u, 0.1);
      if (!((Math.abs(dTh) < 0.35 && r < 1.9) || S.t >= S.dur)) continue;
      // HIỆN HÌNH + BÁO TRƯỚC 0,6 s: vòng tím dưới chân mục tiêu, chữ "⚠ Sau lưng!", tiếng rít -> rồi mới chém (chạy / né khỏi vòng là trượt)
      end();
      const cx = T.x, cz = T.z;
      puff(SM, P3(P.x, P.z, 0.6), 18, { spread: 0.6, up: 1, size: 1.2, out: 1.2 }); anim(u, "stealth", 1.1); hold(u, 0.95);
      TG.circle(cx, cz, 1.5, 0.6, { color: 0xb060ff });
      combat.popText?.(P3(cx, cz, (tg.h ?? 1.8) + 0.9), "⚠ Sau lưng!", "#e0b0ff"); FX?.sound("charge", T, 0.75);
      if (globalThis.MSLOG) console.log("PROBE tàng hình hiện sau lưng", u.mkind, "sau", S.t.toFixed(2), "s");
      later(0.6, () => {
        if (!alive(u)) return;
        const n = hurtAt(u, cx, cz, 1.5, dmgOf(u, S.s), { filter: (q) => q === tg });
        FX?.sound(n ? "slashHeavy" : "dash", P3(cx, cz), n ? 0.7 : 0.4);
        if (n) FX?.hit?.(P3(cx, cz, 1.2), 0xb0b0ff, true); else puff(SM, P3(cx, cz, 0.5), 8, { spread: 0.5, up: 0.6 });
        if (globalThis.MSLOG) console.log("PROBE đánh lén", n ? "TRÚNG" : "trượt (đã né)");
      });
    }
    for (let i = walls.length - 1; i >= 0; i--) {                    // tường sóng chạy dọc vệt rồi đổ sụp
      const W = walls[i]; W.t += dt; const k = Math.min(1, W.t / W.dur), q = W.len * (1 - (1 - k) * (1 - k)), x = W.x + W.nx * q, z = W.z + W.nz * q;
      W.m.position.set(x, gy(x, z) - 0.1, z); W.U.uT.value = W.t; W.U.uA.value = Math.min(1, W.t * 8) * (1 - Math.max(0, (k - 0.7) / 0.3));
      W.m.scale.set(1, 0.6 + 0.6 * Math.sin(Math.PI * Math.min(1, k * 1.3)), 1);
      if (Math.random() < 0.9) WA.emit(P3(x + (Math.random() - 0.5) * 2.4, z + (Math.random() - 0.5) * 2.4, 1.6 + Math.random()), W.nx * 3, 1.5, W.nz * 3, 1.1, 0.7);
      if (k >= 1) { W.m.removeFromParent(); W.m.geometry.dispose(); W.m.material.dispose(); walls.splice(i, 1); }
    }
    TG.update(dt); FX?.update(dt); for (const x of [SM, AC, FI, WA, DU]) x.update(dt); GS.update(dt);
  }
  return {
    cast(u, s) { const f = C[s.type]; if (!f || PASSIVE.has(s.type) || !alive(u) || u.air > 0.05) return false; if (!scene) { if (!u.root.parent) return false; init(u.root.parent); } const ok = f(u, s); if (ok && globalThis.MSLOG) console.log("PROBE chiêu", u.mkind, s.type, s.vi ?? ""); return ok; },
    handles: (type) => !!C[type] || PASSIVE.has(type),
    update, init: (sc) => init(sc), telegraphs: () => TG, kitFor,
  };
}
