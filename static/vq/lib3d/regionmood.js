// Không khí theo vùng (biome): màu trời, sương, ánh sáng trời / mặt trời, độ phơi sáng, tối góc đổi theo vùng máy quay đang nhìn;
// giáp ranh thì trộn dần theo trọng số vùng (biomes.js), đổi vùng thì chuyển chậm ~1 s (không giật).
//   import { createRegionMood, MOODS } from "./lib3d/regionmood.js";
//   const mood = createRegionMood(stage, { field, vignette: el });     // el = vignette(...) của mood.js (tạo với strength 1)
//   stage.onFrame((dt) => { mood.update(dt, x, z); ... })                -> đặt hemi, sun, độ phơi sáng, tối góc
//   mood.cur: { sky, haze (THREE.Color), fogNear, fogFar, ... } - giá trị đang dùng, tự chỉnh sương thêm (máy quay nghiêng, rừng thấp...)
// MOODS[kind]: sky màu trời · haze màu sương xa · fog [gần, xa] (m) · hemi [trời, đất, độ sáng] · sun [màu, độ sáng] · exposure · vignette 0..1
//   · env 0..1: độ phản chiếu scene.environment (nhân vào envMapIntensity của vật liệu không có envMap riêng; quét lại cảnh ~1 lần / giây)
import { THREE } from "../../lib3d/core.js";

// cũ: không khí map trước khi có cảnh mẫu (vùng chưa làm cảnh mẫu riêng thì dùng cái này)
const OLD = { sky: 0xb4dcf2, haze: 0xd2dde4, fog: [990, 2200], hemi: [0xffffff, 0x7cb342, 0.6], sun: [0xfff4e0, 2], exposure: 1, vignette: 0.4, env: 1 };
export const MOODS = {
  // Vương quốc = cảnh mẫu cổng núi (canh_mau.js): trời âm u xám xanh, sương dày, ánh trời là chính, mặt trời yếu, không phản chiếu phòng, tối góc đậm
  // (sương thưa hơn cảnh mẫu chút: máy quay RTS ở xa tới 90 m vẫn phải thấy quân)
  kingdom: { sky: 0x66767a, haze: 0xa4aca8, fog: [220, 900],   /* làng + đồng bằng: sương mỏng (2026-11-14) */ hemi: [0xc8d0d4, 0x343c2a, 1.5], sun: [0xf4e2c0, 1.75], exposure: 1.1, vignette: 0.45, env: 0 },   // 2026-11-24: sáng hơn chút (người dùng: cảnh xám tối, tướng chìm)
  // Vùng chết: trời xám chì, sương rất dày (thấy gần), nắng yếu đục, tối góc đậm
  deadland: { sky: 0x575d5a, haze: 0x878d88, fog: [25, 230], hemi: [0xa4aaa6, 0x2a2822, 1.35], sun: [0xd8d2c0, 0.75], exposure: 1.05, vignette: 0.85, env: 0 },
  // Rừng sồi: trời xanh xám, sương xanh lá nhạt vừa phải, nắng ấm lọt tán, tối góc vừa
  oakwood: { sky: 0x6c8274, haze: 0x9db2a0, fog: [60, 380],     /* rừng sồi: sương xanh dày */ hemi: [0xd0dcc8, 0x34442a, 1.55], sun: [0xfae6ba, 1.8], exposure: 1.05, vignette: 0.55, env: 0 },
  // Thung lũng đá phía bắc: trời núi xanh xám trong hơn, nắng lạnh sáng, sương mỏng xa
  highvalley: { sky: 0x7a8a94, haze: 0xaab6bc, fog: [300, 1100],  /* thung lũng đá bắc: trời trong */ hemi: [0xd0d8de, 0x3a3c34, 1.45], sun: [0xf2ecdc, 1.7], exposure: 1, vignette: 0.55, env: 0 },
  // các vùng khác: giữ như cũ, làm cảnh mẫu riêng rồi tính sau
  beast: OLD, forest: OLD, desert: OLD,
};

export function createRegionMood(stage, { field, moods = MOODS, vignette = null, fallback = "kingdom", rate = 2 } = {}) {
  const KEYS = ["sky", "haze", "hemiSky", "hemiGround", "sunColor"], NUMS = ["fogNear", "fogFar", "hemiI", "sunI", "exposure", "vignette", "env"];
  const flat = (m) => ({
    sky: new THREE.Color(m.sky), haze: new THREE.Color(m.haze), hemiSky: new THREE.Color(m.hemi[0]), hemiGround: new THREE.Color(m.hemi[1]),
    sunColor: new THREE.Color(m.sun[0]), fogNear: m.fog[0], fogFar: m.fog[1], hemiI: m.hemi[2], sunI: m.sun[1], exposure: m.exposure, vignette: m.vignette, env: m.env ?? 1,
  });
  const M = {};
  for (const k in moods) M[k] = flat(moods[k]);
  const want = flat(moods[fallback]), cur = flat(moods[fallback]);
  let first = true, envSet = -1, envT = 0;
  // vật liệu có envMap riêng (kim loại lính...) không đụng; giữ độ phản chiếu gốc (vd lá cây 0,35) trong userData.envBase
  function applyEnv(k) {
    envSet = k;
    stage.scene.traverse((o) => {
      if (!o.material) return;
      for (const m of Array.isArray(o.material) ? o.material : [o.material]) {
        if (!("envMapIntensity" in m) || m.envMap) continue;
        m.userData.envBase ??= m.envMapIntensity;
        m.envMapIntensity = m.userData.envBase * k;
      }
    });
  }

  function update(dt, x, z) {
    // trộn theo trọng số vùng tại (x, z)
    KEYS.forEach((k) => want[k].setRGB(0, 0, 0));
    NUMS.forEach((k) => { want[k] = 0; });
    let s = 0;
    for (const { B, w } of field.weights(x, z)) {
      const m = M[B.key] || M[fallback];
      if (w < 0.01) continue;
      s += w;
      KEYS.forEach((k) => { want[k].r += m[k].r * w; want[k].g += m[k].g * w; want[k].b += m[k].b * w; });
      NUMS.forEach((k) => { want[k] += m[k] * w; });
    }
    KEYS.forEach((k) => want[k].multiplyScalar(1 / s));
    NUMS.forEach((k) => { want[k] /= s; });
    // đi tới dần (lần đầu thì đặt luôn)
    const a = first ? 1 : Math.min(1, dt * rate);
    first = false;
    KEYS.forEach((k) => cur[k].lerp(want[k], a));
    NUMS.forEach((k) => { cur[k] += (want[k] - cur[k]) * a; });
    stage.hemi.color.copy(cur.hemiSky); stage.hemi.groundColor.copy(cur.hemiGround); stage.hemi.intensity = cur.hemiI;
    stage.sun.color.copy(cur.sunColor); stage.sun.intensity = cur.sunI;
    stage.renderer.toneMappingExposure = cur.exposure;
    if (vignette) vignette.style.opacity = cur.vignette;
    // quét lại khi độ phản chiếu đổi rõ, hoặc mỗi giây (vật mới sinh ra: quân, nhà) nếu đang khác 1
    envT += dt;
    if (Math.abs(cur.env - envSet) > 0.05 || (envT > 1 && (envSet < 0.99 || Math.abs(cur.env - envSet) > 0.005))) { envT = 0; applyEnv(cur.env); }
  }
  return { cur, update };
}
