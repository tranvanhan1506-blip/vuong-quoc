// DANH SÁCH THÚ CƯỠI chọn lúc bắt đầu ván (gamepick.js) -> def cho flymount.js
//   import { MOUNTS, mountDef, babyGrowth } from "./lib3d/mounts.js";
//   const def = mountDef("demon");   // { id, name, icon, size(), make(), speed(), fire(), pet, canRide(), note() ... }
//   babyGrowth({ party, units, mount, notify })  -> rồng con lên cấp khi tướng hạ địch gần đó (lưu localStorage "baby-xp" theo ván)
import { loadPhoenix } from "./phoenix.js";
import { loadBeast } from "../../lib3d/beast_glb.js";

export const MOUNTS = {
  blue: { name: "Lam Long", icon: "🐉", color: "#5aa0ff", desc: "Rồng xanh dang cánh rộng, bay vững, cầu lửa mạnh. Cưỡi được ngay." },
  demon: { name: "Hắc Viêm Ma Long", icon: "🐲", color: "#e0503a", desc: "Ma long đỏ sẫm, bay nhanh nhất, lửa mạnh nhất. Cưỡi được ngay." },
  phoenix: { name: "Phượng Hoàng Lửa", icon: "🔥", color: "#ffb030", desc: "Chim lửa nhẹ nhàng, lượn đẹp, hồi lửa nhanh. Cưỡi được ngay." },
  baby: { name: "Rồng Con", icon: "🥚", color: "#ff9a3c", desc: "Lúc đầu nhỏ xíu, chỉ đi theo phun lửa. Đánh địch để lớn: cấp 3 cưỡi được, cấp 5 mạnh hơn mọi rồng." },
};

// ---------- rồng con: 5 cấp ----------
export const BABY = {
  xp: [0, 120, 400, 1000, 2200],                      // kinh nghiệm cần cho cấp 1..5
  size: [1.1, 1.8, 3.8, 6.5, 11],                     // dài (m)
  speed: [6, 7, 8.5, 10.5, 14],
  dmg: [12, 25, 55, 100, 160], cd: [2.2, 2.0, 1.8, 1.6, 1.4], radius: [1.4, 2, 2.8, 3.8, 4.8],
  ride: 3,                                            // cấp cưỡi được
};
const XP_KEY = "baby-xp";
export const babyXp = () => { try { return +(localStorage.getItem(XP_KEY) || 0); } catch { return 0; } };
const setBabyXp = (n) => { try { localStorage.setItem(XP_KEY, String(Math.round(n))); } catch { /* bỏ qua */ } };
export const babyLevel = (xp = babyXp()) => { let l = 1; BABY.xp.forEach((n, i) => { if (xp >= n) l = i + 1; }); return l; };

export function mountDef(id) {
  const base = { id, ...MOUNTS[id] };
  if (id === "phoenix") return { ...base, size: () => 10, seatZ: 0.07, speed: () => 11, maxH: 70,
    make: async () => (await loadPhoenix()).create({ span: 10 }), fire: () => ({ dmg: 90, cd: 1.3, radius: 3.5, size: 0.8 }) };
  if (id === "blue") return { ...base, size: () => 13, seatZ: 0.30, speed: () => 12, maxH: 75,
    make: async () => (await loadBeast("blue")).create({ length: 13 }), fire: () => ({ dmg: 115, cd: 1.7, radius: 4, size: 1 }) };
  if (id === "demon") return { ...base, size: () => 15, seatZ: 0.25, speed: () => 13.5, maxH: 80,
    make: async () => (await loadBeast("demon")).create({ length: 15 }), fire: () => ({ dmg: 135, cd: 1.9, radius: 4.6, size: 1.15 }) };
  if (id === "baby") {
    const L = () => babyLevel() - 1;
    return { ...base, pet: true, seatZ: 0.05, maxH: 70,
      size: () => BABY.size[L()], speed: () => BABY.speed[L()],
      make: async () => (await loadBeast("baby")).create({ length: BABY.size[L()] }),
      fire: () => ({ dmg: BABY.dmg[L()], cd: BABY.cd[L()], radius: BABY.radius[L()], size: 0.35 + L() * 0.2 }),
      canRide: () => babyLevel() >= BABY.ride,
      note: () => `Rồng con mới cấp ${babyLevel()} - cấp ${BABY.ride} mới cưỡi được (kinh nghiệm ${babyXp()} / ${BABY.xp[BABY.ride - 1]}). Đánh địch để nó lớn!` };
  }
  throw new Error("không có thú cưỡi " + id);
}

// rồng con lớn dần: tướng (hoặc rồng con) hạ địch trong 40 m quanh tướng -> cộng kinh nghiệm = máu tối đa / 12
export function babyGrowth({ party, units, mount, notify = () => {}, stage }) {
  const seen = new WeakSet();
  let acc = 0;
  const api = { get level() { return babyLevel(); }, get xp() { return babyXp(); }, add };
  function add(n) {
    const l0 = babyLevel(); setBabyXp(babyXp() + n); const l1 = babyLevel();
    if (l1 > l0) {
      mount.ph?.setLength?.(BABY.size[l1 - 1]); mount.resize();
      notify(`🥚 Rồng con lên CẤP ${l1}! ${l1 >= BABY.ride ? (l1 === BABY.ride ? "Giờ đã cưỡi được (G)!" : "To và khoẻ hơn!") : `Cấp ${BABY.ride} mới cưỡi được.`}`);
    }
  }
  stage.onFrame((dt) => {
    if ((acc += dt) < 0.5) return; acc = 0;
    const H = party.cur; if (!H) return;
    const hp = H.root.position;
    for (const o of units.list) {
      if (!o.dead || seen.has(o)) continue;
      seen.add(o);
      if (!(o.owner === "enemy" || o.owner === "boss")) continue;
      if (Math.hypot(o.root.position.x - hp.x, o.root.position.z - hp.z) > 40) continue;
      add(Math.max(4, (o.maxHp ?? 100) / 12));
    }
  });
  // địch đã chết sẵn lúc nạp: không tính
  for (const o of units.list) if (o.dead) seen.add(o);
  return api;
}
