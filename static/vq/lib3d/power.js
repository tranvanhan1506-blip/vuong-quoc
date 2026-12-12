// BẢNG SỨC MẠNH CHUNG theo cảnh giới (Luyện Khí -> Hóa Thần) cho tướng, lính, quái, trùm - kế hoạch docs/ke_hoach_can_bang_vuong_quoc.md
//   Lực chiến = máu x sát thương mỗi giây (DPS). Bậc L = 0..20 (cultivation.js: stageName / realmOf)
//   import { M, heroStats, monsterStats, skillsFor, xpNeed, xpKill, ROLES, realmTag } from "./lib3d/power.js";
//   M(L)                      -> hệ số máu + sát thương (lực chiến x M²): LK1 1 ... Hóa Thần hậu kỳ 20
//   heroStats(L, baseHp)      -> { hp, dmgMul, speed, cd } của tướng
//   monsterStats(role, L, S)  -> { hp, dmgMul, scale } quái theo vai trò (normal | elite | boss | final) so với tướng cùng bậc
//   skillsFor(role, L, dmg)   -> chiêu theo cảnh giới: cảnh giới càng cao càng nhiều chiêu, chiêu càng mạnh (không có trùm Hóa Thần chỉ đánh tay)
//   xpNeed(L) / xpKill(monL, role, heroL) -> tu vi cần để lên bậc / tu vi khi hạ 1 con (quái thấp hơn mình 1 cảnh giới: 25 %, 2 cảnh giới: 0)
// (bảng cảnh giới giống cultivation.js - chép lại để file này không phụ thuộc three.js: trang đánh thử / node chạy được)
export const REALMS = [
  { key: "lk", vi: "Luyện Khí", from: 0, n: 9, color: "#b7e4c7" },
  { key: "tc", vi: "Trúc Cơ", from: 9, n: 3, color: "#90e0ef" },
  { key: "kd", vi: "Kết Đan", from: 12, n: 3, color: "#ffd166" },
  { key: "na", vi: "Nguyên Anh", from: 15, n: 3, color: "#f4a261" },
  { key: "ht", vi: "Hóa Thần", from: 18, n: 3, color: "#e0aaff" },
  // 12/12: 3 cảnh giới sau Hóa Thần giống Huyết Nguyệt (bậc 21..29)
  { key: "lh", vi: "Luyện Hư", from: 21, n: 3, color: "#7ee8fa", sh: "LH" },
  { key: "hop", vi: "Hợp Thể", from: 24, n: 3, color: "#9dffb0", sh: "Hợp" },
  { key: "dt", vi: "Đại Thừa", from: 27, n: 3, color: "#ffe27a", sh: "ĐT" },
];
export const MAX_STAGE = 29;
export const realmOf = (s) => { for (let i = REALMS.length - 1; i >= 0; i--) if (s >= REALMS[i].from) return i; return 0; };
export function stageName(s, short = false) {
  const r = realmOf(s), R = REALMS[r], k = s - R.from;
  if (r === 0) return short ? `LK ${k + 1}` : `Luyện Khí tầng ${k + 1}`;
  return short ? `${R.sh ?? R.vi.split(" ").map((w) => w[0]).join("")} ${["sơ", "trung", "hậu"][k]}` : `${R.vi} ${["sơ kỳ", "trung kỳ", "hậu kỳ"][k]}`;
}

const MT = [1, 1.07, 1.145, 1.225, 1.311, 1.403, 1.501, 1.606, 1.718, 2.75, 3.0, 3.3, 5.0, 5.5, 6.1, 9, 10, 11, 15, 17, 20, 27, 30, 34, 45, 50, 56, 74, 82, 92];
export const M = (L) => MT[Math.max(0, Math.min(MAX_STAGE, Math.round(L)))];
export const SPEED = [1, 1.1, 1.2, 1.3, 1.45, 1.52, 1.6, 1.68], CDMUL = [1, 0.95, 0.9, 0.85, 0.8, 0.77, 0.74, 0.71];
export const HERO_HP = 900, HERO_DPS = 60;          // tướng Luyện Khí 1 (đo từ hero_unit.js)

// LINH LỰC (mana) tướng: tối đa 100 ở bậc 1, +15 mỗi bậc (L 20 = 385) · hồi mỗi giây 2,5 + 0,25 / bậc (ngoài giao tranh x2,5 - hero_unit.js)
//   chiêu tốn cố định (hero_unit.js MANA_COST) -> bậc càng cao tung được càng nhiều chiêu liền
export const manaMax = (L) => 100 + 15 * (Math.max(1, L) - 1);
export const manaRegen = (L) => 2.5 + 0.25 * (Math.max(1, L) - 1);
export function heroStats(L, baseHp = HERO_HP) {
  const r = realmOf(L);
  return { hp: Math.round(baseHp * M(L)), dmgMul: M(L), speed: SPEED[r], cd: CDMUL[r], mp: manaMax(L), mpRegen: manaRegen(L) };
}

// vai trò quái so với tướng CÙNG BẬC: hp / dps = tỉ lệ máu / DPS của tướng · xp = hệ số tu vi khi hạ · scale = độ to
// 2026-11-24: có thuốc hồi máu / linh lực (Dược Phường) -> quái mạnh hơn ~1,35-1,45 lần lực chiến (máu x lực đánh):
//   1 trại 5 quái thường (đánh tay) tướng mất ~99 % máu (cũ ~75 %) -> cần chiêu + ~1 bình thuốc mỗi trại
//   bản cũ: normal 0,2 / 0,25 · elite 0,6 / 0,45 · boss 2,0 / 0,5 · final 3,0 / 0,25
export const ROLES = {
  normal: { vi: "Quái", hp: 0.22, dps: 0.3, xp: 1, scale: 1 },         // 1 mình dọn trại 4-6 con vẫn được, nhưng mất máu, cần uống thuốc
  elite: { vi: "Tinh anh", hp: 0.7, dps: 0.55, xp: 3, scale: 1.25 },
  boss: { vi: "Trùm trại", hp: 2.3, dps: 0.6, xp: 12, scale: 1.5 },      // mạnh hơn tướng cùng bậc: cần lính, thuốc hoặc hơn 1-2 bậc
  final: { vi: "Trùm cuối", hp: 3.4, dps: 0.3, xp: 60, scale: 2.4 },    // ở L 20: ~61.000 máu, ~360 DPS + hộ vệ, đồng bọn gọi ra
};
// S: chỉ số gốc của loài { hp, atk: { dmg, cd } } -> nhân để ra đúng máu / DPS theo bảng (giữ khác biệt giữa các loài ±25 %)
// skills: chiêu của con này (skillsFor) -> DPS của chiêu tính CHUNG vào DPS theo bảng (đòn tay yếu bớt cho đủ chỗ chiêu)
export const HIT_RATE = 0.6;                         // chiêu trúng trung bình 60 %
export const skillRawDps = (skills = []) => skills.reduce((s, k) => s + (k.dmg ? (k.dmg * (k.n ?? 1) * HIT_RATE) / k.cd : 0), 0);
export function monsterStats(role, L, S, skills = [], ref = { hp: 220, dps: 10 }) {
  const R = ROLES[role] ?? ROLES.normal, m = M(L);
  const dps0 = S.atk ? S.atk.dmg / Math.max(0.3, S.atk.cd) : ref.dps;
  const vary = (v, r) => Math.min(1.25, Math.max(0.8, Math.sqrt(v / r)));   // loài to khoẻ hơn chút, không lệch quá
  const fin = role === "final";                       // trùm cuối: đúng bảng, không lệch theo loài
  const hp = HERO_HP * m * R.hp * (fin ? 1 : vary(S.hp, ref.hp));
  const dps = HERO_DPS * m * R.dps * (fin ? 1 : vary(dps0, ref.dps));
  return { hp: Math.round(hp), dmgMul: dps / (dps0 + skillRawDps(skills)), scale: R.scale, dps };
}
// lính mình theo bậc: như quái thường cùng bậc
export const SOLDIER_TIERS = [
  { vi: "Tân binh", L: 2, need: 0, cost: { gold: 0 } },
  { vi: "Tinh binh", L: 9, need: 9, cost: { gold: 40, spirit: 2 } },
  { vi: "Thiết vệ", L: 12, need: 12, cost: { gold: 90, spirit: 6 } },
  { vi: "Ngự lâm", L: 15, need: 15, cost: { gold: 180, spirit: 15 } },
  { vi: "Thần vệ", L: 18, need: 18, cost: { gold: 350, spirit: 35 } },
];
export function soldierStats(tier, base = { hp: 60, dps: 14 }) {
  const L = SOLDIER_TIERS[tier]?.L ?? 2, m = M(L);
  return { hpMul: (HERO_HP * m * 0.25) / 60, dmgMul: (HERO_DPS * m * 0.33) / base.dps };
}

// ---------- Tu vi ----------
export const xpNeed = (L) => Math.round(60 * 1.3 ** L);
export function xpKill(monL, role = "normal", heroL = 0) {
  const gap = realmOf(heroL) - realmOf(monL);
  const k = gap >= 2 ? 0 : gap === 1 ? 0.25 : 1;
  return Math.round(10 * M(monL) * (ROLES[role]?.xp ?? 1) * k * (monL > heroL ? 1 + 0.1 * Math.min(6, monL - heroL) : 1));
}
// bình cảnh: bậc cuối mỗi cảnh giới -> cần đan (+ độ kiếp từ Kết Đan lên Nguyên Anh, Nguyên Anh lên Hóa Thần)
export const GATES = {
  8: { pill: "truco", to: 9, base: 0.6, trib: false },
  11: { pill: "kimdan", to: 12, base: 0.6, trib: false },
  14: { pill: "nguyenanh", to: 15, base: 0.25, trib: true, drop: 12 },   // hỏng: về Kết Đan sơ kỳ
  17: { pill: "hoathan", to: 18, base: 0.15, trib: true, drop: 15 },     // hỏng: về Nguyên Anh sơ kỳ
  20: { pill: "luyenhu", to: 21, base: 0.15, trib: true, drop: 18 },     // 12/12: hỏng về Hóa Thần sơ kỳ
  23: { pill: "hopthe", to: 24, base: 0.12, trib: true, drop: 21 },
  26: { pill: "daithua", to: 27, base: 0.1, trib: true, drop: 24 },
};
// tỉ lệ đột phá: { chance, parts: [[tên, %]] } · luck: may mắn ngẫu nhiên đã gieo trước (-0.05..+0.10)
export function breakChance(L, grade = 0, { protect = 0, fails = 0, luck = 0 } = {}) {
  const G = GATES[L]; if (!G) return null;
  if (!G.trib) { const c = Math.min(0.8, G.base + grade * 0.0667); return { chance: c, parts: [["Nền", G.base], ["Phẩm đan", c - G.base]] }; }
  const parts = [["Nền", G.base], ["Phẩm đan", grade * 0.1], ["Hộ kiếp", protect], ["Thất bại trước", Math.min(0.15, fails * 0.05)], ["May mắn", luck]];
  return { chance: Math.min(0.9, Math.max(0.02, parts.reduce((s, p) => s + p[1], 0))), parts };
}

// ---------- Chiêu theo cảnh giới ----------
// loại chiêu (lairs.js thực hiện): slam đập đất · roar gầm tăng sức · heal hồi máu · spit phun xa · summon gọi đồng bọn
//   charge lao tới húc · rain mưa sao băng (vòng đỏ báo trước) · nova sóng chấn động lan ra · shield hộ thể giảm sát thương · frenzy cuồng bạo
// dmg = sát thương 1 đòn tay gốc của loài (chiêu nhân thêm dmgMul của con quái như đòn tay)
export function skillsFor(role, L, dmg = 15, { summon = null, spit = true } = {}) {
  const r = realmOf(L), d = (k) => Math.round(dmg * k), out = [];
  const add = (s) => { if (!out.some((o) => o.type === s.type)) out.push(s); };
  const slam = (k, rr) => ({ type: "slam", cd: 11 - r, r: rr + r * 0.8, dmg: d(k), stun: 0.8 + r * 0.2 });
  if (role === "normal") {
    if (r >= 1) add({ type: "charge", cd: 9, min: 5, max: 14, dmg: d(1.6), push: 2 });
    if (r >= 2) add(slam(1.4, 3));
    if (r >= 3 && spit) add({ type: "spit", cd: 7, range: 14, dmg: d(1.5) });
    if (r >= 4) add({ type: "frenzy", cd: 25, below: 0.5, buff: 1.5, dur: 8 });
    return out;
  }
  if (role === "elite") {
    add(slam(2, 4));
    if (r >= 1) add({ type: "roar", cd: 16, r: 22, buff: 1.4, dur: 8 });
    if (r >= 1) add({ type: "charge", cd: 8, min: 5, max: 16, dmg: d(2), push: 3 });
    if (r >= 2 && spit) add({ type: "spit", cd: 6, range: 16, dmg: d(2) });
    if (r >= 3) add({ type: "rain", cd: 14, n: 4, r: 3.5, dmg: d(2.4), spread: 7 });
    if (r >= 4) { add({ type: "nova", cd: 16, r: 12, dmg: d(3) }); add({ type: "shield", cd: 22, k: 0.5, dur: 5 }); }
    return out;
  }
  // trùm trại / trùm cuối
  const fin = role === "final";
  add(slam(fin ? 3 : 2.4, 5));
  add({ type: "roar", cd: 15, r: 26, buff: fin ? 1.25 : 1.5, dur: 9 });
  if (r >= 1 || fin) add({ type: "heal", cd: 20, pct: fin ? 0.12 : 0.25 });
  if (r >= 1 || fin) add({ type: "charge", cd: 7, min: 5, max: 20, dmg: d(2.5), push: 4 });
  if ((r >= 2 || fin) && summon) add({ type: "summon", cd: fin ? 32 : 26, kind: summon, n: fin ? 3 : 2 + Math.min(2, r) });
  if ((r >= 2 || fin) && spit) add({ type: "spit", cd: 5, range: 18, dmg: d(2.4) });
  if (r >= 2 || fin) add({ type: "rain", cd: 12, n: 3 + r, r: 3.5 + r * 0.3, dmg: d(2.6), spread: 8 + r });
  if (r >= 3 || fin) add({ type: "nova", cd: 14, r: 10 + r * 2, dmg: d(3.2) });
  if (r >= 3 || fin) add({ type: "shield", cd: 24, k: 0.4, dur: 6 });
  if (r >= 4 || fin) add({ type: "frenzy", cd: 40, below: 0.5, buff: 1.6, dur: 12 });
  return out;
}
export const SKILL_VI = { slam: "Đập đất", roar: "Gầm", heal: "Hồi máu", spit: "Phun", summon: "Gọi đồng bọn", charge: "Lao húc", rain: "Mưa sao băng", nova: "Sóng chấn động", shield: "Hộ thể", frenzy: "Cuồng bạo" };

// nhãn cảnh giới so với tướng: xanh = thấp hơn, vàng = ngang, đỏ = cao hơn >= 1 cảnh giới
export function realmTag(L, heroL) {
  const d = realmOf(L) - realmOf(heroL);
  return { text: stageName(L, true), color: d < 0 ? "#7ee08a" : d === 0 ? (L > heroL + 1 ? "#ffb347" : "#ffe066") : "#ff5a5a", danger: d };
}
// lực chiến để hiện cho người chơi
export const power = (hp, dps) => Math.round(hp * dps);
export const fmt = (n) => n >= 1e6 ? (n / 1e6).toFixed(1).replace(".", ",") + " tr" : n >= 1e4 ? Math.round(n / 1e3) + "k" : String(Math.round(n));
