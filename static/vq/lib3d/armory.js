// KHO VŨ KHÍ TƯỚNG - mua ở chợ (thợ rèn - market.js) cho tướng cầm (2026-11-25, người dùng tải 5 thanh kiếm Sketchfab CC-BY, CREDITS.md). (weapons.js là vũ khí lính, khác file)
//   Mô hình: static/models/vukhi/<id>.glb theo khung kiếm chung (tools/vukhi_glb.py): gốc = chắn tay, lưỡi +Y, mũi y = 1
//   ARMS[id]  -> tên, giá, điểm mạnh / yếu, chỉ số (mods), hiệu ứng khi trúng (fx), màu vầng sáng lưỡi (color)
//   await equipWeapon(A, kind, id | null)   gắn vào tay tướng (A = hero_arissa / hero_jenifer / hero_oni), null = về vũ khí gốc
//   createWeaponFx({ THREE, combat, fx, DF, heroOf, units })   móc trúng đòn: làm chậm, choáng, đẩy lùi, phá giáp... theo vũ khí tướng đang cầm
//   Chỉ số (rpg.js apply đọc mods): dmg nhân sát thương · spd nhân tốc đòn thường · hp nhân máu · crit cộng chí mạng · ls cộng hút máu · taken nhân sát thương phải chịu
import { THREE } from "../../lib3d/core.js";
import { GLTFLoader } from "three/addons/loaders/GLTFLoader.js";

export const ARMS = {
  ice: {
    vi: "Băng Tinh Kiếm", icon: "❄️", price: 600, minL: 0, len: 0.92, color: 0x8fe0ff,
    good: "Làm chậm địch 35 % · 20 % đóng băng 1,2 giây", bad: "Sát thương −10 %",
    mods: { dmg: 0.9 }, fx: [{ kind: "slow", k: 0.35, t: 2 }, { kind: "freeze", p: 0.2, t: 1.2 }],
  },
  dwarven: {
    vi: "Thiết Sơn Kiếm", icon: "⛰️", price: 800, minL: 2, len: 0.95, color: 0xffb060,
    good: "Sát thương +35 % · đẩy lùi · 18 % choáng", bad: "Tốc chém −20 %",
    mods: { dmg: 1.35, spd: 0.8 }, fx: [{ kind: "knock", d: 1.6 }, { kind: "stun", p: 0.18, t: 0.9 }],
  },
  katana: {
    vi: "Phong Ảnh Đao", icon: "🌪️", price: 700, minL: 1, len: 0.9, color: 0xeef4ff,
    good: "Tốc chém +25 % · chí mạng +20 % · 25 % rạch chảy máu", bad: "Máu −10 %",
    mods: { spd: 1.25, crit: 0.2, hp: 0.9 }, fx: [{ kind: "bleed", p: 0.25 }],
  },
  k28: {
    vi: "Lạc Long Kiếm", icon: "⚡", price: 900, minL: 3, len: 0.92, color: 0xb48cff,
    good: "Hút máu 6 % · 30 % sét lan 2 địch", bad: "Chịu sát thương +10 %",
    mods: { ls: 0.06, taken: 1.1 }, fx: [{ kind: "chain", p: 0.3 }],
  },
  khopesh: {
    vi: "Sa Hoàng Đao", icon: "🔥", price: 650, minL: 1, len: 0.78, color: 0xffa040,
    good: "Phá giáp: địch chịu +20 % sát thương 4 giây · 35 % thiêu đốt", bad: "Tốc chém −10 %",
    mods: { spd: 0.9 }, fx: [{ kind: "sunder", k: 0.2, t: 4 }, { kind: "burn", p: 0.35 }],
  },
};
export const weaponMods = (id) => ({ dmg: 1, spd: 1, hp: 1, crit: 0, ls: 0, taken: 1, ...(ARMS[id]?.mods ?? {}) });

// ---------- mô hình ----------
const cache = new Map();
let glowTexC = null;
function glowTex() {                                                   // dải sáng mờ 2 mép (vầng sáng lưỡi)
  if (glowTexC) return glowTexC;
  const c = document.createElement("canvas"); c.width = 32; c.height = 64; const g = c.getContext("2d");
  const h = g.createLinearGradient(0, 0, 32, 0); h.addColorStop(0, "rgba(255,255,255,0)"); h.addColorStop(0.5, "rgba(255,255,255,1)"); h.addColorStop(1, "rgba(255,255,255,0)");
  g.fillStyle = h; g.fillRect(0, 0, 32, 64);
  g.globalCompositeOperation = "destination-in";
  const v = g.createLinearGradient(0, 0, 0, 64); v.addColorStop(0, "rgba(0,0,0,0)"); v.addColorStop(0.15, "rgba(0,0,0,1)"); v.addColorStop(0.85, "rgba(0,0,0,1)"); v.addColorStop(1, "rgba(0,0,0,0)");
  g.fillStyle = v; g.fillRect(0, 0, 32, 64);
  return (glowTexC = new THREE.CanvasTexture(c));
}
function loadModel(id) {
  if (!cache.has(id)) cache.set(id, new GLTFLoader().loadAsync(`static/models/vukhi/${id}.glb`).then((g) => {
    const W = ARMS[id];
    g.scene.traverse((o) => {
      if (!o.isMesh) return;
      o.castShadow = true; o.frustumCulled = false;
      const m = (o.material = o.material.clone());
      // kim loại bóng loáng (metalness 1, roughness 0) không có ảnh môi trường -> đen thui: hạ kim loại, thêm ánh màu nguyên tố
      if (m.metalness > 0.5) { m.metalness = 0.55; m.roughness = Math.max(m.roughness ?? 0, 0.32); }
      if (m.emissive) { m.emissive.set(W.color); m.emissiveIntensity = 0.05; }
      m.needsUpdate = true;
    });
    return g.scene;
  }));
  return cache.get(id).then((s) => s.clone(true));
}
function makeAura(color) {                                             // 2 tấm chéo dọc lưỡi, cộng sáng, nhịp thở
  const g = new THREE.Group(), mat = new THREE.MeshBasicMaterial({ map: glowTex(), color, transparent: true, opacity: 0.4, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide });
  for (const r of [0, Math.PI / 2]) { const p = new THREE.Mesh(new THREE.PlaneGeometry(0.16, 1.0), mat); p.position.y = 0.52; p.rotation.y = r; p.renderOrder = 4; p.frustumCulled = false; g.add(p); }
  g.userData.mat = mat; return g;
}

// gắn vào tay: Arissa / Jenifer = nút kiếm A.blade (khung mét, mũi gốc 0,84) · Quỷ Cơ = xương oni_blade (mũi ở daoTip.y)
export async function equipWeapon(A, kind, id) {
  if (!A) return false;
  const host = kind === "oni" ? A.bladeBone : A.blade;
  if (!host) return false;
  const tok = (A._wpnTok = (A._wpnTok ?? 0) + 1);
  const model = id && ARMS[id] ? await loadModel(id).catch((e) => { console.warn("Vũ khí: không nạp được", id, e); return null; }) : null;
  if (tok !== A._wpnTok) return false;                                // đổi tiếp trong lúc đang nạp: bỏ lượt cũ
  if (A._wpn) { A._wpn.removeFromParent(); A._wpn = null; }
  const on = !!model;
  if (kind === "oni") A.setCustomWeapon?.(on);
  else host.traverse((o) => { if (!o.isMesh || o.userData.wpn) return; o.userData.v0 ??= o.visible; o.visible = on ? false : o.userData.v0; });
  if (!on) return true;
  const W = ARMS[id], holder = new THREE.Group(); holder.name = "vk_" + id;
  holder.add(model);
  const aura = makeAura(W.color); holder.add(aura);
  holder.traverse((o) => { o.userData.wpn = true; });
  // đổi mét -> đơn vị khung gắn: xương oni_blade tỉ lệ ~0,01 (cm), nút kiếm Arissa ~1 -> đo tỉ lệ thật so với người
  const v = new THREE.Vector3(); A.model?.updateWorldMatrix(true, true);
  const sHost = host.getWorldScale(v).x || 1, sModel = A.model ? A.model.getWorldScale(v).x || 1 : 1;
  const k = W.len * sModel / sHost;
  holder.scale.setScalar(k);
  holder.position.y = 0.02 * k;
  holder.userData.aura = aura;
  host.add(holder); A._wpn = holder;
  return true;
}
export function tickWeapon(A, t) {                                     // vầng sáng thở theo nhịp
  const a = A?._wpn?.userData.aura; if (!a) return;
  a.userData.mat.opacity = 0.28 + 0.16 * Math.sin(t * 3.1) + 0.06 * Math.sin(t * 7.3);
}

// ---------- hiệu ứng trúng đòn theo vũ khí ----------
export function createWeaponFx({ combat, fx = null, DF = null, heroOf }) {
  let busy = false;
  const top = (u) => u.root.position.clone().setY((u.ground ?? u.root.position.y) + (u.h ?? 1.6) * 0.6);
  const sunder = new Map();                                           // địch bị phá giáp -> { t, k }
  combat.hooks?.pre.push((t, dmg) => { const s = sunder.get(t); return s && s.t > performance.now() ? { dmg: dmg * (1 + s.k) } : null; });
  combat.hooks?.pre.push((t, dmg) => (t.wpnTaken && t.wpnTaken !== 1 ? { dmg: dmg * t.wpnTaken } : null));   // tướng cầm Lạc Long Kiếm chịu thêm
  combat.hooks?.hit.push((t, dmg, by) => {
    if (busy || !by?.hero || !t || t.dead || t.owner === "player" || t.kind === "building") return;
    const H = heroOf(by), W = H?.wpn && ARMS[H.wpn]; if (!W) return;
    busy = true;
    try {
      const p = top(t), R = Math.random;
      for (const e of W.fx) {
        if (e.p != null && R() >= e.p) continue;
        if (e.kind === "slow") { t.slowT = Math.max(t.slowT ?? 0, e.t); t.slow = Math.min(t.slow ?? 1, 1 - e.k); if (R() < 0.4) fx?.sparks?.(p, W.color, 6, { speed: 2.5, up: 0.3, life: 0.4 }); }
        else if (e.kind === "freeze") { t.stunT = Math.max(t.stunT ?? 0, e.t); fx?.flash?.(p, W.color, 2.4, 0.25); fx?.sparks?.(p, 0xdff6ff, 16, { speed: 4, up: 0.8 }); fx?.sound?.("ice", p, 0.6); combat.popText?.(p.clone().setY(p.y + 1.1), "Đóng băng", "#bfeaff", 0.05); }
        else if (e.kind === "stun") { t.stunT = Math.max(t.stunT ?? 0, e.t); fx?.debris?.(p.clone().setY(t.ground ?? 0), 1.4, 8); combat.popText?.(p.clone().setY(p.y + 1.1), "Choáng", "#ffe070", 0.05); }
        else if (e.kind === "knock") {
          const o = t.root.position, b = by.root.position, dx = o.x - b.x, dz = o.z - b.z, L = Math.hypot(dx, dz) || 1, d = e.d / Math.max(1, (t.r ?? 0.5) * 1.2);
          if (!t.boss) { o.x += dx / L * d; o.z += dz / L * d; }
          fx?.dust?.(p.clone().setY(t.ground ?? 0), 1.6, W.color === 0xffb060 ? 0x8a7a68 : undefined, 8);
        }
        else if (e.kind === "sunder") { sunder.set(t, { t: performance.now() + e.t * 1000, k: e.k }); fx?.sparks?.(p, W.color, 8, { speed: 5 }); }
        else if (DF) DF.onHit(by, H.kind, { fx: { W: [{ kind: e.kind, color: W.color }] }, tier: {}, thuc: 0 }, "W", t, dmg, p);   // chảy máu / thiêu đốt / sét lan (daodiem.js)
      }
      if (R() < 0.5) fx?.sparks?.(p, W.color, 8, { speed: 5, life: 0.35 });
    } finally { busy = false; }
  });
  return { sunder };
}
