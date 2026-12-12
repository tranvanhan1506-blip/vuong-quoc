// 4 bộ tộc cho map chiến thuật: mỗi tộc quân riêng, đồ mặc riêng, màu cờ / mái nhà riêng, điểm mạnh riêng, 4 anh hùng riêng (heroes.js).
//   TRIBES.kingdom ⚔️ Vương quốc · beast 🐺 Bộ lạc Thú · forest 🌲 Rừng xanh · desert 🏜️ Sa mạc
//   tribe.units     -> các quân sinh được (production.js) · tribe.buildMenu -> các nhà xây được (build.js)
//   tribe.names / icons -> tên, biểu tượng nhà theo tộc (vd chuồng ngựa của Sa mạc = "Chuồng lạc đà")
//   tribe.dress(obj)    -> đổi màu mái, tường, cờ của nhà theo tộc (nhà dựng sẵn trong village.js / fort.js)
//   tribe.models        -> hình nhà riêng của tộc { key: (cấp, seed, dài) -> Object3D } thay cho hình chung (Vương quốc: kiến trúc cổ trang kientruc.js)
//   tribe.apply(u, key) -> điểm mạnh của tộc khi sinh quân (thú khoẻ hơn, bắn xa hơn, đi nhanh hơn...)
//   tribe.cost(key, cost) -> giá quân theo tộc · tribe.farmer -> loại nông dân · tribe.heroes -> 4 anh hùng
//   tribe.rate(res) -> khai thác nhanh gấp mấy · tribe.grow -> ruộng linh thảo mọc nhanh gấp mấy · tribe.smith -> lò rèn mạnh gấp mấy
import { THREE } from "../../lib3d/core.js";
import { OUTFITS } from "../../lib3d/characters.js";
import { UNIT_TYPES, PERSON, MOUNT, BEAST } from "./production.js";
import { ATTACKS } from "./combat.js";
import { KINGDOM } from "../../lib3d/kientruc.js";

// ---------- Đồ mặc của các tộc (gear.js) ----------
Object.assign(OUTFITS, {
  // Bộ lạc Thú: da thú nâu đỏ, lông, xương
  hunter: { shirt: 0x7f4f24, pants: 0x3e2723, rolled: true, gear: [["tunic", { color: 0x8c4a2f, trim: 0xe9d8a6, len: 0.16 }], ["helmet", { kind: "hood", color: 0x6f4e37 }], ["quiver", {}], ["belt", { y: 0.04, pouch: true }]] },
  tribal: { shirt: 0x8c4a2f, pants: 0x3e2723, long: true, boots: true, spread: 0.16,
    gear: [["tunic", { color: 0x9c2c13, trim: 0xe9d8a6, len: 0.22 }], ["cuirass", { style: "leather", color: 0x5c3a21 }], ["cape", { color: 0x6f4e37, trim: 0xe9d8a6, len: 0.4 }], ["bracers", {}], ["belt", { y: 0.02, over: true, pouch: true }]] },
  thrower: { shirt: 0x8c4a2f, pants: 0x4e342e, long: true, boots: true, spread: 0.13,
    gear: [["tunic", { color: 0xb5651d, trim: 0xe9d8a6, len: 0.18 }], ["helmet", { kind: "hood", color: 0x7f4f24 }], ["quiver", { over: 0.02 }], ["bracers", { only: 0 }]] },
  // Rừng xanh: xanh lá, mũ trùm, áo choàng dài
  woodsman: { shirt: 0x588157, pants: 0x3a5a40, rolled: true, hat: "conical", hatColor: 0xa3b18a, gear: [["scarf", { color: 0x344e41, accent: 0xa3b18a }], ["basket", {}]] },
  blade: { shirt: 0x2d6a4f, pants: 0x1b4332, long: true, boots: true, spread: 0.15,
    gear: [["tunic", { color: 0x2d6a4f, trim: 0xd8f3dc, len: 0.26 }], ["cuirass", { style: "leather", color: 0x40513b, trim: 0xd8f3dc }], ["helmet", { kind: "hood", color: 0x1b4332 }], ["cape", { color: 0x40916c, trim: 0xd8f3dc, len: 0.5 }], ["belt", { y: 0.02, over: true, scabbard: true }]] },
  elf: { shirt: 0x2d6a4f, pants: 0x3e2723, long: true, boots: true, spread: 0.12,
    gear: [["tunic", { color: 0x40916c, trim: 0xd8f3dc, len: 0.22 }], ["helmet", { kind: "hood", color: 0x1b4332 }], ["quiver", { over: 0.02 }], ["cape", { color: 0x2d6a4f, trim: 0xd8f3dc, len: 0.55 }], ["tallBoots", { color: 0x3e2723 }]] },
  mage: { shirt: 0x74c69d, pants: 0x2d6a4f, long: true, spread: 0.1,
    gear: [["tunic", { color: 0x95d5b2, trim: 0x1b4332, len: 0.5 }], ["helmet", { kind: "hood", color: 0x2d6a4f }], ["cape", { color: 0x1b4332, trim: 0xd8f3dc, len: 0.66 }], ["belt", { y: 0.06, over: true, pouch: true }]] },
  deerRider: { shirt: 0x2d6a4f, pants: 0x1b4332, long: true, boots: true, gear: [["cuirass", { style: "leather", color: 0x40513b }], ["helmet", { kind: "hood", color: 0x1b4332 }], ["quiver", {}], ["cape", { color: 0x40916c, len: 0.4 }]] },
  // Sa mạc: vải cát, khăn quấn đầu (mũ trùm màu kem), giáp vảy
  nomad: { shirt: 0xe9c46a, pants: 0xa47148, rolled: true, hat: "conical", hatColor: 0xfefae0, gear: [["scarf", { color: 0xe76f51, accent: 0xfefae0 }], ["basket", {}]] },
  dune: { shirt: 0xe9c46a, pants: 0x8d6e4a, long: true, boots: true, spread: 0.14,
    gear: [["tunic", { color: 0xe9c46a, trim: 0xe76f51, len: 0.24 }], ["cuirass", { style: "leather", color: 0xa47148 }], ["helmet", { kind: "hood", color: 0xfefae0 }], ["belt", { y: 0.02, over: true, pouch: true, color: 0xe76f51 }]] },
  scimitar: { shirt: 0xd4a373, pants: 0x6b4226, long: true, boots: true, spread: 0.18,
    gear: [["tunic", { color: 0xd4a373, trim: 0xe76f51, len: 0.26 }], ["cuirass", { style: "lamellar", color: 0xb08968 }], ["pauldrons", { color: 0xb08968 }], ["helmet", { kind: "nasal", color: 0xc9b37e }], ["cape", { color: 0xe76f51, len: 0.5 }]] },
  musket: { shirt: 0xf4a261, pants: 0x6b4226, long: true, boots: true, collar: true,
    gear: [["tunic", { color: 0xf4a261, trim: 0x6b4226, len: 0.2 }], ["helmet", { kind: "hood", color: 0xfefae0 }], ["belt", { y: 0.1, pouch: true }], ["tallBoots", { color: 0x4e342e }]] },
  camelRider: { shirt: 0xe9c46a, pants: 0x6b4226, long: true, boots: true, gear: [["cuirass", { style: "lamellar", color: 0xb08968 }], ["helmet", { kind: "hood", color: 0xfefae0 }], ["cape", { color: 0xe76f51, len: 0.45 }]] },
  // anh hùng các tộc
  heroBear: { shirt: 0x6f1d1b, pants: 0x3e2723, long: true, boots: true, spread: 0.22,
    gear: [["tunic", { color: 0x6f1d1b, trim: 0xe9d8a6, len: 0.26 }], ["cuirass", { style: "leather", color: 0x432818 }], ["pauldrons", { color: 0x99582a, trim: 0xe9d8a6 }], ["helmet", { kind: "hood", color: 0x432818 }], ["cape", { color: 0x582f0e, trim: 0xe9d8a6, len: 0.62 }], ["tallBoots", {}]] },
  heroFalcon: { shirt: 0xbc6c25, pants: 0x3e2723, long: true, boots: true, spread: 0.13,
    gear: [["tunic", { color: 0xbc6c25, trim: 0xfefae0, len: 0.2 }], ["helmet", { kind: "hood", color: 0x7f4f24 }], ["quiver", { over: 0.02 }], ["cape", { color: 0xdda15e, len: 0.55 }], ["tallBoots", {}]] },
  heroShaman: { shirt: 0x99582a, pants: 0x582f0e, long: true, spread: 0.1,
    gear: [["tunic", { color: 0x99582a, trim: 0xffd166, len: 0.5 }], ["helmet", { kind: "hood", color: 0x582f0e }], ["cape", { color: 0x6f1d1b, trim: 0xffd166, len: 0.66 }], ["belt", { y: 0.06, over: true, pouch: true }]] },
  heroChief: { shirt: 0x9c2c13, pants: 0x3e2723, long: true, boots: true, spread: 0.2,
    gear: [["cuirass", { style: "lamellar", color: 0x99582a }], ["pauldrons", { color: 0xe9d8a6 }], ["helmet", { kind: "crest", plume: 0xd00000 }], ["cape", { color: 0x9c2c13, len: 0.5 }], ["tallBoots", {}]] },
  heroWarden: { shirt: 0x344e41, pants: 0x3a5a40, long: true, boots: true, spread: 0.22,
    gear: [["tunic", { color: 0x344e41, trim: 0xb7e4c7, len: 0.28 }], ["cuirass", { style: "plate", color: 0x6c584c, trim: 0xb7e4c7 }], ["pauldrons", { color: 0x6c584c, trim: 0xb7e4c7 }], ["greaves", { color: 0x6c584c }], ["helmet", { kind: "knight", color: 0x6c584c, plume: 0x95d5b2 }], ["cape", { color: 0x2d6a4f, trim: 0xb7e4c7, len: 0.62 }]] },
  heroWind: { shirt: 0x95d5b2, pants: 0x2d6a4f, long: true, boots: true, spread: 0.12,
    gear: [["tunic", { color: 0xd8f3dc, trim: 0x2d6a4f, len: 0.22 }], ["helmet", { kind: "hood", color: 0x95d5b2 }], ["quiver", { over: 0.02 }], ["cape", { color: 0xb7e4c7, trim: 0x2d6a4f, len: 0.6 }], ["tallBoots", { color: 0x3e2723 }]] },
  heroSpring: { shirt: 0xcaf0f8, pants: 0x90e0ef, long: true, spread: 0.1,
    gear: [["tunic", { color: 0xf1faee, trim: 0x48cae4, len: 0.5 }], ["helmet", { kind: "hood", color: 0xcaf0f8 }], ["cape", { color: 0x48cae4, trim: 0xf1faee, len: 0.68 }]] },
  heroSword: { shirt: 0xf8f9fa, pants: 0x495057, long: true, boots: true, spread: 0.12,
    gear: [["tunic", { color: 0xf8f9fa, trim: 0x4cc9f0, len: 0.46 }], ["cape", { color: 0x4cc9f0, trim: 0xf8f9fa, len: 0.6 }], ["belt", { y: 0.04, over: true, scabbard: true, color: 0x2b2d42 }]] },
  heroGladiator: { shirt: 0xbc4749, pants: 0x6b4226, long: true, boots: true, spread: 0.22,
    gear: [["tunic", { color: 0xbc4749, trim: 0xffd166, len: 0.24 }], ["cuirass", { style: "plate", color: 0xc9a227 }], ["pauldrons", { color: 0xc9a227 }], ["bracers", { style: "plate", color: 0xc9a227 }], ["greaves", { color: 0xc9a227 }], ["helmet", { kind: "knight", color: 0xc9a227, plume: 0xbc4749 }], ["cape", { color: 0xbc4749, len: 0.55 }]] },
  heroGunner: { shirt: 0xf4a261, pants: 0x6b4226, long: true, boots: true, collar: true,
    gear: [["tunic", { color: 0xe76f51, trim: 0xffd166, len: 0.22 }], ["cuirass", { style: "leather", color: 0x6b4226 }], ["helmet", { kind: "hood", color: 0xfefae0 }], ["cape", { color: 0xf4a261, len: 0.5 }], ["tallBoots", {}]] },
  heroSeer: { shirt: 0x7b2cbf, pants: 0x3c096c, long: true, spread: 0.1,
    gear: [["tunic", { color: 0xe9c46a, trim: 0x7b2cbf, len: 0.5 }], ["helmet", { kind: "hood", color: 0x7b2cbf }], ["cape", { color: 0x3c096c, trim: 0xe9c46a, len: 0.68 }], ["belt", { y: 0.06, over: true, pouch: true }]] },
  heroCamel: { shirt: 0xe9c46a, pants: 0x6b4226, long: true, boots: true, spread: 0.2,
    gear: [["cuirass", { style: "lamellar", color: 0xc9a227 }], ["pauldrons", { color: 0xc9a227 }], ["helmet", { kind: "crest", color: 0xc9a227, plume: 0xe76f51 }], ["cape", { color: 0xe76f51, len: 0.55 }], ["tallBoots", {}]] },
});

// ---------- Quân riêng của các tộc ----------
const BEAR_ATK = ATTACKS.bear;
Object.assign(UNIT_TYPES, {
  // Bộ lạc Thú
  hunter:     { vi: "Thợ săn", icon: "🏹", from: "hall", cost: { food: 50 }, time: 12, req: 1, tip: "Làm việc như nông dân, săn giỏi" },
  tribal:     { vi: "Chiến binh bộ lạc", icon: "🪓", from: "barracks", cost: { food: 55, wood: 20 }, time: 15, req: 1, tip: "Giáo dài, máu trâu, khắc thú húc" },
  thrower:    { vi: "Thợ săn cung", icon: "🎯", from: "range", cost: { food: 40, wood: 35 }, time: 15, req: 2, tip: "Bắn xa 20 m" },
  warbear:    { vi: "Gấu chiến", icon: "🐻", from: "pen", cost: { food: 140, gold: 20 }, time: 20, req: 2, tip: "Tát móng vuốt, máu dày" },
  warelephant:{ vi: "Voi chiến", icon: "🐘", from: "pen", cost: { food: 240, gold: 80 }, time: 30, req: 4, pop: 2, tip: "To hơn voi thường, giậm nát cả đám" },
  // Rừng xanh
  woodsman:   { vi: "Tiều phu rừng", icon: "🧑‍🌾", from: "hall", cost: { food: 50 }, time: 12, req: 1, tip: "Làm việc như nông dân, chặt gỗ nhanh" },
  blade:      { vi: "Kiếm khách rừng", icon: "🗡️", from: "barracks", cost: { food: 55, wood: 30 }, time: 16, req: 1, tip: "Kiếm nhanh, nhẹ người" },
  elf:        { vi: "Cung thủ rừng", icon: "🏹", from: "range", cost: { food: 35, wood: 50 }, time: 15, req: 1, tip: "Bắn xa 26 m - xa nhất các tộc" },
  mage:       { vi: "Pháp sư gậy", icon: "🪄", from: "range", cost: { food: 60, gold: 60 }, time: 20, req: 3, tip: "Bắn cầu phép, trúng quân bay" },
  deerRider:  { vi: "Kỵ nai", icon: "🦌", from: "stable", cost: { food: 80, wood: 40, gold: 30 }, time: 22, req: 3, tip: "Cưỡi nai vừa chạy vừa bắn cung" },
  // Sa mạc
  nomad:      { vi: "Dân du mục", icon: "🧕", from: "hall", cost: { food: 50 }, time: 12, req: 1, tip: "Làm việc như nông dân, đào vàng nhanh" },
  dune:       { vi: "Lính giáo sa mạc", icon: "🔱", from: "barracks", cost: { food: 45, wood: 25 }, time: 14, req: 1, tip: "Khắc kỵ binh, thú húc" },
  scimitar:   { vi: "Đao khách", icon: "⚔️", from: "barracks", cost: { food: 60, gold: 30 }, time: 18, req: 2, tip: "Giáp vảy, đao cong" },
  musket:     { vi: "Xạ thủ hoả mai", icon: "🔫", from: "range", cost: { food: 50, gold: 50 }, time: 18, req: 2, tip: "Bắn xa 28 m, đạn rất đau" },
  camelRider: { vi: "Kỵ lạc đà", icon: "🐫", from: "stable", cost: { food: 90, gold: 40 }, time: 22, req: 3, tip: "Máu trâu, xung phong" },
  warostrich: { vi: "Đà điểu chiến", icon: "🐦", from: "pen", cost: { food: 50 }, time: 10, req: 2, tip: "Chạy rất nhanh, đá hậu" },
});
Object.assign(PERSON, {
  hunter:   { outfit: "hunter", weapon: "bow", hp: 55, role: "farmer" },
  tribal:   { outfit: "tribal", weapon: "spear", hp: 110, bonus: { charge: 2.5, mounted: 2 } },
  thrower:  { outfit: "thrower", weapon: "bow", hp: 60, range: 20 },
  woodsman: { outfit: "woodsman", weapon: "bow", hp: 50, role: "farmer" },
  blade:    { outfit: "blade", weapon: "sword", hp: 100, cd: 0.7 },
  elf:      { outfit: "elf", weapon: "bow", hp: 55, range: 26, dmg: 11 },
  mage:     { outfit: "mage", weapon: "staff", hp: 60, dmg: 12, bonus: { air: 1.6 } },
  nomad:    { outfit: "nomad", weapon: "bow", hp: 50, role: "farmer" },
  dune:     { outfit: "dune", weapon: "spear", hp: 90, bonus: { charge: 2.5, mounted: 2.5 } },
  scimitar: { outfit: "scimitar", weapon: "sword", hp: 125, armor: 0.78, wvi: "Đao cong" },
  musket:   { outfit: "musket", weapon: "rifle", hp: 65, dmg: 26, range: 28, wvi: "Súng hoả mai" },
});
Object.assign(MOUNT, {
  deerRider:  { animal: "deer", outfit: "deerRider", weapon: "bow", hp: 110, speed: 8.5, armor: 0.95, seat: 0.66,
                atk: { style: "shoot", vi: "Bắn cung trên lưng nai", icon: "🏹", range: 20, dmg: 9, cd: 1.5, shot: "arrow", speed: 15 } },
  camelRider: { animal: "camel", outfit: "camelRider", weapon: "spear", hp: 190, speed: 7.5, armor: 0.8, seat: 0.7,
                atk: { style: "charge", vi: "Xung phong", icon: "🐫", range: 1.8, dmg: 15, cd: 1.3, charge: { min: 6, max: 26, dmg: 30, push: 3 } } },
});
Object.assign(BEAST, {
  warbear:     { animal: "bear", hp: 260, atk: { ...BEAR_ATK, dmg: 24 } },
  warelephant: { animal: "elephant", hp: 900, scale: 1.12, atk: { ...ATTACKS.elephant, dmg: 38, splash: { r: 6, dmg: 18 } } },
  warostrich:  { animal: "ostrich", hp: 90, atk: { style: "kick", vi: "Đá hậu", range: 1.4, dmg: 11, cd: 1.0 } },
});

// ---------- Đổi màu nhà theo tộc ----------
const THATCH = 0xc9a85a, THATCH_D = 0xa88a45, MUD = 0xc7a77a, BLUE = 0x2a6fdb, WOOD = 0x7a5634;
function dresser(map) {
  const cache = new Map();
  const sub = (m) => {
    if (!m || !m.color) return m;
    const to = map[m.color.getHex()];
    if (to == null) return m;
    if (!cache.has(m)) { const c = m.clone(); c.color.setHex(to); cache.set(m, c); }
    return cache.get(m);
  };
  return (obj) => obj.traverse((o) => { if (o.isMesh) o.material = Array.isArray(o.material) ? o.material.map(sub) : sub(o.material); });
}

const COMMON = ["house", "field", "store", "shop", "barracks", "range", "smithy", "tower", "wall", "gate", "herbfield", "alchemy", "forge"];
const mul = (cost, k) => Object.fromEntries(Object.entries(cost).map(([r, n]) => [r, Math.round(n * k)]));
export const TRIBES = {
  kingdom: {
    key: "kingdom", vi: "Vương quốc", icon: "⚔️", color: 0x2a6fdb, css: "#2a6fdb",
    desc: "Lính áo xanh, kỵ binh ngựa, nhà chính cấp 5 có xe. Lò rèn mạnh hơn (+30% hiệu quả).",
    farmer: "farmer", farmerF: "farmer_f", soldiers: ["spearman", "pikeman", "swordsman", "archer", "ranger", "cavalry"],
    units: ["farmer", "farmer_f", "spearman", "pikeman", "swordsman", "archer", "ranger", "cavalry", "wolf", "lion", "rhino", "elephant", "jeep", "truck", "bus"],
    buildMenu: [...COMMON, "pen", "stable", "garage"], names: {}, icons: {},
    heroes: ["knight", "marksman", "healer", "rider"], smith: 1.3,
    dress: dresser({}), models: KINGDOM,
  },
  beast: {
    key: "beast", vi: "Bộ lạc Thú", icon: "🐺", color: 0xd9480f, css: "#d9480f",
    desc: "Thuần thú làm quân: sói, sư tử, gấu chiến, tê giác, voi chiến. Thú khoẻ hơn 25%, rẻ hơn 20% thịt.",
    farmer: "hunter", soldiers: ["tribal", "thrower", "wolf", "warbear", "lion", "rhino", "warelephant"],
    units: ["hunter", "tribal", "thrower", "wolf", "lion", "warbear", "rhino", "warelephant"],
    buildMenu: [...COMMON, "pen"], names: { barracks: "Lều chiến binh", range: "Bãi tập cung", pen: "Chuồng thú lớn", house: "Lều da" }, icons: { house: "⛺" },
    heroes: ["bearwarrior", "falconer", "shaman", "chief"],
    cost: (key, c) => (UNIT_TYPES[key]?.from === "pen" ? mul(c, 0.8) : c),
    apply: (u) => { if (u.kind === "animal" && u.role === "beast") { u.maxHp = u.hp = Math.round(u.maxHp * 1.25); u.dmgMul = (u.dmgMul ?? 1) * 1.15; } },
    dress: dresser({ [THATCH]: 0x6b4a32, [THATCH_D]: 0x4a3222, [MUD]: 0x9c6644, [BLUE]: 0xd9480f }),
  },
  forest: {
    key: "forest", vi: "Rừng xanh", icon: "🌲", color: 0x2b9348, css: "#2b9348",
    desc: "Cung thủ bắn xa nhất, pháp sư gậy phép, kỵ nai. Quân bắn xa +4 m, ruộng linh thảo mọc nhanh gấp rưỡi, chặt gỗ nhanh.",
    farmer: "woodsman", soldiers: ["blade", "elf", "mage", "deerRider", "wolf", "warbear"],
    units: ["woodsman", "blade", "elf", "mage", "deerRider", "wolf", "warbear"],
    buildMenu: [...COMMON, "stable", "pen"], names: { stable: "Chuồng nai", pen: "Hang gấu", barracks: "Sảnh kiếm", range: "Tháp cung", house: "Nhà cây" }, icons: { stable: "🦌", pen: "🐻" },
    heroes: ["warden", "windarcher", "springnun", "swordsage"], grow: 1.5, rates: { wood: 1.3 },
    apply: (u) => { if (u.atkSpec?.style === "shoot") u.atkSpec.range += 4; },
    dress: dresser({ [THATCH]: 0x4a7c3a, [THATCH_D]: 0x2f5a27, [MUD]: 0x8a9a6b, [BLUE]: 0x2b9348, [WOOD]: 0x5c4630 }),
  },
  desert: {
    key: "desert", vi: "Sa mạc", icon: "🏜️", color: 0xe9a400, css: "#e9a400",
    desc: "Kỵ lạc đà, xạ thủ hoả mai, đà điểu chiến. Quân đi nhanh hơn 12%, đào vàng nhanh gấp rưỡi.",
    farmer: "nomad", soldiers: ["dune", "scimitar", "musket", "camelRider", "warostrich", "lion"],
    units: ["nomad", "dune", "scimitar", "musket", "camelRider", "warostrich", "lion"],
    buildMenu: [...COMMON, "stable", "pen"], names: { stable: "Chuồng lạc đà", pen: "Chuồng đà điểu", barracks: "Trại đao", range: "Trường súng", house: "Nhà đất" }, icons: { stable: "🐫", pen: "🐦" },
    heroes: ["gladiator", "gunner", "seer", "cameller"], rates: { gold: 1.5 },
    apply: (u) => { u.speed *= 1.12; },
    dress: dresser({ [THATCH]: 0xe0c48a, [THATCH_D]: 0xc9a66b, [MUD]: 0xe0b77a, [BLUE]: 0xe9a400, [WOOD]: 0x9c7a54 }),
  },
};
for (const T of Object.values(TRIBES)) {
  T.rate = (res) => T.rates?.[res] ?? 1;
  T.grow ??= 1;
}
export const TRIBE_KEYS = Object.keys(TRIBES);
// màu đĩa dưới chân quân tộc máy (làng mình luôn xanh dương)
export const tribeMark = (T) => new THREE.Color(T.color).getHex();
