// TƯỚNG QUỶ CƠ (Cyborg Oni - static/models/oni/, tools/oni_glb.py): động tác Arissa đã chép sang xương Oni trong Blender (cùng tên clip),
// cánh gập / bung đã nướng sẵn trong từng clip. 2026-11-21: BÌNH THƯỜNG cầm kiếm đỏ + đao khopesh đeo lưng; đang đánh (chém / chiêu) cầm đao
// (ẩn kiếm đỏ + đao lưng), thôi đánh ONI_SHEATH giây thì đổi lại - ẩn bằng lớp vẽ 31 (bản gần / xa tự bật visible nên không dùng visible).
// Dùng lại nguyên bộ máy hero_arissa.js (combo, nhát chém tìm theo mũi đao, đòn trúng theo lưỡi): gắn 1 khung "huyet_nguyet_kiem" giả vào xương oni_blade,
//   giãn trục y để mũi khung (0, 0,84, 0) trùng mũi đao thật (0, 1,38, 0).
//   const O = await loadOni({ root, targets, onHit, mist });   O giống A của hero_arissa (setBase, attack, comboPress, update, speed, state...)
//   O.peaks[clip] -> [{ t, v }] lúc mũi đao nhanh nhất từng nhát (khung model) - chiêu bắn trăng / bướm / chớp (skills_oni.js)
//   O.spikeAt[clip] -> giây mũi đao chạm đất (Giáng Thế, Gai Trận) · O.bladeBone · O.daoTip · O.hips · O.lods / O.updateLod(camPos)
import { THREE } from "../../lib3d/core.js";
import { GLTFLoader } from "three/addons/loaders/GLTFLoader.js";
import { createArissa, extraClips } from "./hero_arissa.js";
import { addSkinLods } from "./skinlod.js";

const D = "static/models/oni/";
export const ONI_COMBO = ["Chem", "Chem2", "ChemNgang"];
export const ONI_SHEATH = 6;                                  // giây thôi đánh -> cất đao lên lưng, cầm lại kiếm đỏ
export const DAO_TIP = new THREE.Vector3(0, 1.38, 0);
const PEAK_CLIPS = ["Chem2", "QuyDien", "VanDiep", "NguyetThuc", "LaoChem", "NhayChem"];

const BLADE_TINT = new THREE.Color(0xe4eaf4), BLADE_GLOW = new THREE.Color(0x7fb0ff);
function recolorBlades(model) {
  const done = new Map();
  const tint = (m0, { lift, glow }) => {
    const m = m0.clone(); m.name = m0.name + "_trang";
    m.color.set(0xffffff); m.metalness = Math.min(m.metalness ?? 1, 0.5); m.roughness = Math.max(0.3, Math.min(m.roughness ?? 0.5, 0.42));
    if (!m.emissiveMap) { m.emissive = BLADE_GLOW.clone(); m.emissiveIntensity = glow; }
    m.onBeforeCompile = (sh) => {
      sh.uniforms.uTint = { value: BLADE_TINT }; sh.uniforms.uGlow = { value: BLADE_GLOW }; sh.uniforms.uLift = { value: lift };
      sh.fragmentShader = "uniform vec3 uTint; uniform vec3 uGlow; uniform float uLift;\n" + sh.fragmentShader
        .replace("#include <map_fragment>", "#include <map_fragment>\n  { float l = dot(diffuseColor.rgb, vec3(0.299, 0.587, 0.114)); diffuseColor.rgb = uTint * clamp(0.4 + pow(l, 0.8) * uLift, 0.0, 1.0); }")
        .replace("#include <emissivemap_fragment>", "#include <emissivemap_fragment>\n  { float e = max(totalEmissiveRadiance.r, max(totalEmissiveRadiance.g, totalEmissiveRadiance.b)); totalEmissiveRadiance = uGlow * e * 1.6; }");
    };
    m.customProgramCacheKey = () => "oni-blade-trang-" + lift;
    m.needsUpdate = true; return m;
  };
  model.traverse((o) => {
    if (!o.isMesh || !/^oni_(kiem_do|khopesh)/.test(o.name)) return;
    const key = o.material.uuid;
    if (!done.has(key)) done.set(key, tint(o.material, /kiem_do/.test(o.name) ? { lift: 0.9, glow: 0 } : { lift: 1.1, glow: 0.04 }));
    o.material = done.get(key);
  });
}

export async function loadOni({ root = new THREE.Group(), targets = [], onHit = null, mist = null, lods = true } = {}) {
  const [g, more] = await Promise.all([new GLTFLoader().loadAsync(D + "oni_lod0.glb"), extraClips(D + "oni_them.glb")]);   // + né / nhảy / lộn nhào (tools/dong_tac_them.py)
  g.animations.push(...more);
  const model = g.scene;
  const bladeBone = model.getObjectByName("oni_blade") ?? model.getObjectByName("mixamorigRightHand");
  const hips = model.getObjectByName("mixamorigHips");
  // cầm đao (đánh) / cầm kiếm đỏ + đao lưng (thường): lớp vẽ 31 = ẩn; gọi lại sau khi bản xa nạp xong (lưới *_far cùng tên đầu)
  // 2026-11-25 người dùng: "vũ khí hiện tại của quỷ cơ khá tối, màu sắc chưa hài hoà" -> kiếm đỏ + đao đồng sơn lại BẠC XANH TRĂNG (hợp viền #8fb4ff):
  // khử màu ảnh gốc, nhuộm bạc lạnh sáng hơn, phần phát sáng đổi sang xanh nhạt. Kiếm đỏ dùng chung vật liệu bánh răng -> tách bản riêng.
  recolorBlades(model);
  // custom: đang cầm vũ khí mua ở chợ (armory.js) -> ẩn đao tay + kiếm đỏ, đao lưng luôn đeo
  let fight = null, custom = false;
  const showDao = (on) => { fight = on; model.traverse((o) => { if (!o.isMesh) return;
    const hand = /^oni_khopesh_tay/.test(o.name), red = /^oni_kiem_do/.test(o.name), back = !hand && /^oni_khopesh/.test(o.name);
    if (hand) o.layers.set(on && !custom ? 0 : 31);
    else if (red) o.layers.set(on || custom ? 31 : 0);
    else if (back) o.layers.set(on && !custom ? 31 : 0); }); };
  showDao(false);
  // khung kiếm giả cho bộ máy Arissa
  const fake = new THREE.Object3D(); fake.name = "huyet_nguyet_kiem_oni"; fake.scale.set(1, DAO_TIP.y / 0.84, 1); bladeBone.add(fake);
  // ---- đo trước: đỉnh tốc độ mũi đao từng nhát (bắn trăng / bướm) + lúc mũi đao chạm đất (gai) ----
  const mx = new THREE.AnimationMixer(model), peaks = {}, spikeAt = {}, _t = new THREE.Vector3();
  const tipAt = () => { model.updateMatrixWorld(true); return bladeBone.localToWorld(_t.copy(DAO_TIP)).clone(); };
  for (const name of PEAK_CLIPS) {
    const c = g.animations.find((c) => c.name === name); if (!c) continue;
    const a = mx.clipAction(c); a.reset().play(); const list = []; let prev = null, cur = null;
    for (let t = 0; t <= c.duration + 1e-6; t += 1 / 30) {
      mx.setTime(t); const tip = tipAt(), sp = prev ? tip.distanceTo(prev) * 30 : 0, v = prev ? tip.clone().sub(prev) : new THREE.Vector3(); prev = tip;
      if (cur && sp < Math.max(5, cur.peak * 0.35)) cur = null;
      if (sp > 5) { if (cur) { cur.t1 = t; if (sp > cur.peak) { cur.peak = sp; cur.tp = t; cur.v = v; } } else list.push((cur = { t0: t, t1: t, peak: sp, tp: t, v })); }
    }
    // hướng vung đổi sang khung model (bỏ quay của root lúc đo = 0)
    peaks[name] = list.filter((s) => s.t1 - s.t0 >= 0.05 && s.peak >= 6).map((s, n) => ({ t: s.tp, v: s.v.normalize(), n }));
    a.stop(); mx.stopAllAction();
  }
  for (const [name, t0, t1] of [["GiangThe", 1.3, 2.2], ["GaiTran", 0.6, 1.6]]) {
    const c = g.animations.find((c) => c.name === name); if (!c) continue;
    const a = mx.clipAction(c); a.reset().play(); let best = null;
    for (let t = t0; t <= t1; t += 1 / 60) { mx.setTime(t); const y = tipAt().y; if (!best || y < best.y - 0.005) best = { t, y }; else if (y > best.y + 0.05) break; }
    if (best) spikeAt[name] = best.t; a.stop(); mx.stopAllAction();
  }
  mx.uncacheRoot(model);
  model.traverse((o) => { if (o.isSkinnedMesh) o.skeleton.pose(); });
  const H = createArissa(g, { root, targets, onHit, mist, combo: ONI_COMBO });
  H.autoSheath = false; H.setArmed(true);
  let fightT = 0;
  const upd = H.update;
  H.update = (dt, ...r) => {
    if (H.state && H.state.kind !== "move") fightT = ONI_SHEATH; else fightT -= dt;   // né / nhảy (move): không đổi vũ khí              // đang chém / chiêu: cầm đao
    if ((fightT > 0) !== fight) showDao(fightT > 0);
    return upd(dt, ...r);
  };
  const _p = new THREE.Vector3();
  const O = Object.assign(H, { peaks, spikeAt, bladeBone, daoTip: DAO_TIP, hips, lods: null, setCustomWeapon(on) { custom = !!on; showDao(fight); },
    updateLod(camPos, near = 25, far = 70) { O.lods?.update(camPos, root.getWorldPosition(_p), [near, far]); } });
  if (lods) addSkinLods(model, [D + "oni_lod1.glb", D + "oni_lod2.glb"]).then((L) => { O.lods = L; showDao(fight); }).catch((e) => console.warn("Quỷ Cơ: không có bản xa", e));
  return O;
}
