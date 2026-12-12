// KHUNG NHIỆM VỤ + BẢN ĐỒ LỚN + VÀNG cho các map phụ (Hẻm Nanh Heo, Tử Vân Cốc) ở bản điện thoại (touch.js đọc party.ui)
//   import { attachMapUi } from "./lib3d/mapui.js";
//   attachMapUi({ party, rpg, lairs, stage, units, fow, heightAt, size, title, main: { icon, text, done }, gate: { x, z, name }, marks, labels, palette })
//   - party.ui = { map(), quests(), gold() } giống Vương quốc (game.js) · chỉ gắn ở bản điện thoại (mobileRpg) - bản PC giữ nguyên
//   - nhiệm vụ: [chính] dẹp trại của map (còn bao nhiêu, gần nhất) · truy nã của map (rpg.bounty) · cổng về Vương quốc
//   - vàng: map phụ không có kho làng -> vàng nhận được nằm trong túi (rpg.state.pend.gold), về làng mới nhập kho
import { THREE } from "../../lib3d/core.js";
import { createBigMap } from "./bigmap.js";
import { mobileRpg } from "./mobilemode.js";
import { createHeroMap } from "./heromap.js";
import { REALMS, realmOf } from "./power.js";

export function attachMapUi({ party, rpg = null, lairs = null, stage, units, fow = null, heightAt, size, title = "🗺 Bản đồ", main = {}, gate = null,
  marks = [], labels = [], nav = null, palette = { low: [74, 110, 60], mid: [120, 104, 70], high: [150, 146, 140], water: null } } = {}) {
  if (!party || !mobileRpg()) return null;
  const v = new THREE.Vector3();
  const heroAt = () => (party.cur ? party.cur.root.getWorldPosition(v) : stage.controls?.target ?? v);
  const camps = () => (lairs?.camps ?? []).filter((c) => !c.ev);       // trại tạm của sự kiện (mapevents.js) không hiện
  const nearest = (list) => { const p = heroAt(); let b = null, bd = Infinity; for (const c of list) { const d = Math.hypot(c.x - p.x, c.z - p.z); if (d < bd) { bd = d; b = c; } } return b; };
  // màu đất theo độ cao (map phụ không có bảng màu riêng cho bản đồ): thấp xanh / giữa nâu / cao xám đá
  let hMin = Infinity, hMax = -Infinity;
  for (let i = 0; i < 400; i++) { const h = heightAt((Math.random() - 0.5) * size, (Math.random() - 0.5) * size); hMin = Math.min(hMin, h); hMax = Math.max(hMax, h); }
  const mix = (a, b, t) => a.map((x, i) => x + (b[i] - x) * t);
  const colorAt = (x, z, h) => {
    const t = (h - hMin) / Math.max(1, hMax - hMin);
    return t < 0.45 ? mix(palette.low, palette.mid, t / 0.45) : mix(palette.mid, palette.high, Math.min(1, (t - 0.45) / 0.4));
  };
  const big = createBigMap({
    size, stage, units, fow, heightAt, colorAt, title,
    marks: [
      ...(gate ? [{ x: gate.x, z: gate.z, r: 9, color: "#d0a040", icon: "⛩", name: gate.name ?? "Cổng về Vương quốc", hidden: false }] : []),
      ...camps().map((c) => ({ x: c.x, z: c.z, get r() { return c.cleared ? 0 : 7; }, color: "#a02828", icon: "⚔", name: c.name })),
      ...marks,
    ],
    labels,
  });
  function quests() {
    const out = [], C = camps().filter((c) => c.realm != null || c.name), left = C.filter((c) => !c.cleared), nx = nearest(left);
    if (C.length) out.push({ main: true, hot: true, icon: main.icon ?? "⚔", done: !left.length,
      text: main.text ?? "Dẹp các trại quái",
      sub: left.length ? `Còn ${left.length} / ${C.length} trại${nx ? ` · gần nhất: ${nx.name}${nx.realm != null ? ` (bậc ${nx.realm + 1})` : ""}` : ""}` : (main.done ?? "Đã dẹp sạch!"),
      at: nx ? [nx.x, nx.z] : null });
    const B = rpg?.bounty;
    for (const b of B?.list ?? []) {
      const tg = b.kind === "camp" ? { x: b.at[0], z: b.at[1] } : nearest(left.filter((c) => c.members?.some((m) => m[0] === b.mkind)));
      out.push({ icon: b.kind === "camp" ? "🏴" : "🎯", done: b.done, text: b.kind === "kill" ? `Truy nã: hạ ${b.need} ${b.vi} (${b.have}/${b.need})` : `Truy nã: dẹp ${b.camp}`,
        sub: `Thưởng ${b.xp} tu vi · ${b.gold} 💰`, at: tg ? [tg.x, tg.z] : null });
    }
    if (gate) out.push({ icon: "⛩", text: gate.name ?? "Cổng về Vương quốc", sub: "Về làng: nhập kho vàng / đồ nhặt được, mua thuốc ở chợ", at: [gate.x, gate.z] });
    return out;
  }
  // 12/12: 🧭 Tìm (touch.js) - cổng, chỗ đặc biệt của map, trại gần nhất
  function places() {
    const L = [], left = camps().filter((c) => !c.cleared), nx = nearest(left);
    if (gate) L.push({ icon: "⛩", name: gate.name ?? "Cổng về Vương quốc", sub: "về làng mua thuốc, nhập kho", x: gate.x, z: gate.z, g: "Đường về" });
    if (nx) L.push({ icon: "⚔️", name: "Trại gần nhất: " + nx.name, sub: nx.realm != null ? `bậc ${nx.realm + 1} · còn ${left.length} trại` : `còn ${left.length} trại`, x: nx.x, z: nx.z, g: "Trại quái" });
    for (const m of marks) if (m.name) L.push({ icon: m.icon ?? "📍", name: m.name, sub: m.sub ?? "", x: m.x, z: m.z, g: "Chỗ đặc biệt" });
    return L;
  }
  // 12/12: bản đồ nhỏ góc nhập vai (heromap.js) giống Vương quốc
  const campMarks = camps().map((c) => ({ x: c.x, z: c.z, hidden: true, get r() { return c.cleared ? 0 : 6; }, color: REALMS[realmOf(c.realm ?? 0)]?.color ?? "#a02828", label: "⚔" }));
  createHeroMap({ stage, party, size, colorAt: (x, z) => colorAt(x, z, heightAt(x, z)), buildings: () => [], marks: () => [...campMarks, ...marks.map((m) => ({ x: m.x, z: m.z, r: 6, color: m.color ?? "#d0a040", label: m.icon ?? "", hidden: true }))],
    units, fow, onOpen: () => big.toggle(), solidAt: nav ? (x, z) => nav.isBlocked(x, z) && Math.abs(heightAt(x + 2, z) - heightAt(x - 2, z)) + Math.abs(heightAt(x, z + 2) - heightAt(x, z - 2)) < 2 : null });
  party.ui = { ...(party.ui ?? {}), map: () => big.toggle(), quests, places, gold: () => rpg?.state?.pend?.gold ?? 0 };
  return { big, quests };
}
