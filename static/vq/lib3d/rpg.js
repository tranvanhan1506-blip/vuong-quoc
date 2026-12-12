// TU LUYỆN NHẬP VAI của tướng (Vương quốc, Hẻm Nanh Heo, Tử Vân Cốc dùng chung) - kế hoạch docs/ke_hoach_can_bang_vuong_quoc.md
//   const RPG = createRpg({ party, combat, units, stage, notify, map: "kingdom", lairs: [KM.lairs], bank, build, heightAt, pickups });
//   Lưu theo ván: localStorage "kingdom-rpg" (nằm trong RUN_KEYS -> lưu / mở ván có tên mang theo)
//   - Cảnh giới L 0..20 (power.js): máu, sát thương, tốc chạy, hồi chiêu của tướng theo bảng
//   - Tu vi: hạ quái (theo cảnh giới + vai trò quái), dẹp trại, truy nã; chết mất 10 % tu vi bậc (Hộ Mệnh Phù giữ lại)
//   - Bình cảnh: hết mỗi cảnh giới cần đan; lên Nguyên Anh / Hóa Thần phải ĐỘ KIẾP (cơ duyên + may mắn), hỏng thì HẠ cảnh giới + trọng thương
//   - Túi đồ: đan (có phẩm), vật phẩm cơ duyên, ngọc · Luyện Đan Phòng (lò cấp 1-5) · Luyện Khí Các (vũ khí phẩm + khắc ngọc)
//   - Lính 5 bậc · bảng truy nã · nhật ký · nhãn cảnh giới trên đầu quái · cảnh báo vùng mạnh
//   Phím C (hoặc nút 📖): bảng nhân vật
import { THREE } from "../../lib3d/core.js";
import { weaponMods } from "./armory.js";
import { MONSTERS, BEASTS } from "../../lib3d/monster.js";
import { DAO, STATS, FX_VI, TRACK_MAX, STAT_MAX, DAO_VER, BIG, BIG_DESC, BIG_COLOR, BRANCH_LV, tierOf, costOf, mileOdd, mileEven, daoPoints, daoSpent, daoBlank } from "./daodiem.js";
import { M, heroStats, xpNeed, xpKill, GATES, breakChance, realmOf, stageName, REALMS, realmTag, SOLDIER_TIERS, soldierStats, HERO_DPS, fmt, MAX_STAGE } from "./power.js";

const KEY = "kingdom-rpg";
// ---------- dữ liệu ----------
export const GRADE_VI = ["Hạ phẩm", "Trung phẩm", "Thượng phẩm", "Cực phẩm"];
const GRADE_C = ["#c8c8c8", "#7ee08a", "#6ab8ff", "#e0aaff"];
export const ITEMS = {
  linhchi: { vi: "Thiên Niên Linh Chi", icon: "🍄", where: "Mọc 20 phút / lần sâu trong rừng sồi tây hoặc vùng chết nam (cột sáng xanh, có quái canh)" },
  tuvantinh: { vi: "Tử Vân Tinh Thạch", icon: "🔮", where: "Trùm Người cây ở Tử Vân Cốc (Thụ Linh cổ thụ chắc chắn rơi)" },
  longhuyet: { vi: "Long Huyết Thảo", icon: "🩸", where: "Hạ Lam Long Hoang / Hỏa Long Mẹ (trùm bay Vương quốc, 30 phút hồi sinh)" },
  phuongvu: { vi: "Phượng Hoàng Vũ", icon: "🪶", where: "Thuần / hạ Phượng Hoàng Lửa (Hẻm Nanh Heo); cưỡi phượng hoàng: 20 phút rụng 1 lông" },
  nanhheo: { vi: "Nanh Heo Vương", icon: "🦷", where: "Tù trưởng Nanh Heo (Hẻm Nanh Heo)" },
  hoatinh: { vi: "Hoả Tinh Thạch", icon: "🔥", where: "Nhặt ở chỗ đá lửa rơi khi núi lửa Hẻm Nanh Heo phun (sự kiện ngẫu nhiên)" },
};
// đan: cost = tài nguyên (kho Vương quốc) · items = vật phẩm cơ duyên · lv = cấp lò cần
export const PILLS = {
  tukhi: { vi: "Tụ Khí Đan", icon: "🟢", lv: 1, cost: { herb: 10 }, desc: "+15 % tu vi bậc hiện tại (phẩm cao hơn +5 % mỗi phẩm)" },
  hoixuan: { vi: "Hồi Xuân Đan", icon: "❤️", lv: 1, cost: { herb: 6 }, desc: "Hồi 40 % máu ngay (+10 % mỗi phẩm)" },
  cuonghuyet: { vi: "Cuồng Huyết Đan", icon: "🔥", lv: 2, cost: { herb: 25, gold: 50 }, desc: "+30 % sát thương trong 60 giây" },
  homenh: { vi: "Hộ Mệnh Phù", icon: "🧿", lv: 1, cost: { herb: 20, spirit: 10 }, desc: "Mang theo: chết lần sau không mất tu vi (phù vỡ)" },
  loiho: { vi: "Lôi Hộ Phù", icon: "⚡", lv: 3, cost: { herb: 40, spirit: 60 }, desc: "Độ kiếp: +5 / 8 / 11 / 15 % tỉ lệ theo phẩm" },
  truco: { vi: "Trúc Cơ Đan", icon: "🟡", lv: 1, cost: { herb: 30, spirit: 10 }, desc: "Đột phá Luyện Khí 9 -> Trúc Cơ" },
  kimdan: { vi: "Kết Kim Đan", icon: "🟠", lv: 2, cost: { herb: 60, spirit: 30 }, desc: "Đột phá Trúc Cơ hậu kỳ -> Kết Đan" },
  nguyenanh: { vi: "Nguyên Anh Đan", icon: "🔴", lv: 3, cost: { herb: 120, spirit: 80 }, items: { linhchi: 1, tuvantinh: 1 }, desc: "Độ kiếp Kết Đan hậu kỳ -> Nguyên Anh" },
  hoathan: { vi: "Hóa Thần Đan", icon: "🟣", lv: 4, cost: { herb: 250, spirit: 200 }, items: { longhuyet: 1, phuongvu: 1 }, desc: "Độ kiếp Nguyên Anh hậu kỳ -> Hóa Thần" },
  // 12/12: 3 cảnh giới sau Hóa Thần (lò cấp 5)
  luyenhu: { vi: "Luyện Hư Đan", icon: "🔷", lv: 5, cost: { herb: 400, spirit: 350 }, items: { hoatinh: 2, nanhheo: 1 }, desc: "Độ kiếp Hóa Thần hậu kỳ -> Luyện Hư" },
  hopthe: { vi: "Hợp Thể Đan", icon: "💠", lv: 5, cost: { herb: 600, spirit: 550 }, items: { tuvantinh: 2, longhuyet: 1 }, desc: "Độ kiếp Luyện Hư hậu kỳ -> Hợp Thể" },
  daithua: { vi: "Đại Thừa Đan", icon: "🌟", lv: 5, cost: { herb: 900, spirit: 800 }, items: { phuongvu: 2, linhchi: 2, longhuyet: 1 }, desc: "Độ kiếp Hợp Thể hậu kỳ -> Đại Thừa" },
};
const FURNACE_UP = [null, { stone: 150, gold: 100 }, { stone: 300, gold: 250, spirit: 30 }, { stone: 600, gold: 500, spirit: 90 }, { stone: 1200, gold: 1000, spirit: 220 }];
export const GEMS = {
  fire: { vi: "Hỏa", icon: "🔥", v: [0.04, 0.08, 0.12, 0.16, 0.2], text: (v) => `+${Math.round(v * 100)} % sát thương, đòn đánh thiêu đốt` },
  ice: { vi: "Băng", icon: "❄️", v: [0.1, 0.16, 0.22, 0.28, 0.35], text: (v) => `làm chậm ${Math.round(v * 100)} %` },
  thunder: { vi: "Lôi", icon: "⚡", v: [0.03, 0.06, 0.09, 0.12, 0.15], text: (v) => `chí mạng ${Math.round(v * 100)} % (x2)` },
  blood: { vi: "Huyết", icon: "🩸", v: [0.02, 0.04, 0.06, 0.08, 0.1], text: (v) => `hút máu ${Math.round(v * 100)} %` },
  earth: { vi: "Thổ", icon: "🪨", v: [0.03, 0.06, 0.09, 0.12, 0.15], text: (v) => `giảm ${Math.round(v * 100)} % sát thương nhận` },
};
const WEAPON_DMG = [0, 0.15, 0.35, 0.6];
const WEAPON_UP = [null, { stone: 200, gold: 150, spirit: 20 }, { stone: 500, gold: 400, spirit: 80 }, { stone: 1200, gold: 1000, spirit: 250 }];
const LIGHT = { pills: {}, items: {}, gems: {} };
// tên quái cho truy nã (trại chưa thức thì chưa có con mẫu để đọc tên -> trước đây hiện mã thô "pig_villager")
const MK_VI = { pig_warrior: "Chiến binh heo", pig_villager: "Dân làng heo", pig_chief: "Đầu lĩnh heo", wolf: "Sói", boar: "Lợn rừng", hare: "Thỏ rừng", lion: "Sư tử", leopard: "Báo", rhino: "Tê giác" };
const mkVi = (k) => MK_VI[k] ?? MONSTERS[k]?.vi ?? BEASTS[k]?.vi ?? k;

function fresh() {
  return { v: 1, L: 0, xp: 0, fails: {}, injT: 0, play: 0, buffT: 0, inv: structuredClone(LIGHT), weapon: { grade: 0, sockets: [null] }, furnace: 1, tier: 0,
    pend: {}, log: [], bounty: null, timers: {}, luck: null, born: Date.now() };
}

export function createRpg({ party, combat, units, stage, notify = () => {}, map = "kingdom", lairs = [], bank = null, build = null, heightAt = null, pickups = [] }) {
  let S;
  try { S = JSON.parse(localStorage.getItem(KEY) || "null"); } catch { S = null; }
  if (!S || S.v !== 1) S = fresh();
  S.inv ??= structuredClone(LIGHT); for (const k in LIGHT) S.inv[k] ??= {};
  for (const b of S.bounty?.list ?? []) if (b.kind === "kill" && b.vi === b.mkind) b.vi = mkVi(b.mkind);   // truy nã cũ còn mã thô
  S.arms ??= { own: [], eq: {} };                                      // vũ khí mua ở chợ (armory.js): đã có · tướng nào cầm cái nào
  S.timers ??= {}; S.pend ??= {}; S.log ??= []; S.dao ??= {}; S.daoV ??= 0; S.daoBonus ??= 0;   // Đạo Điểm từng tướng (daodiem.js) · daoBonus: điểm thưởng dẹp trại / truy nã
  if (S.daoVer !== DAO_VER) {                                           // save 5 cấp cũ -> 25 tầng: hoàn hết điểm để cộng lại
    const had = Object.values(S.dao).some((d) => Object.values(d?.t ?? {}).some((n) => n > 0) || Object.values(d?.st ?? {}).some((n) => n > 0));
    S.dao = {}; S.daoVer = DAO_VER; S.daoV++;
    if (had) setTimeout(() => notify(S.daoVer >= 3 ? "☯️ Đạo Điểm rẻ hơn (tầng 1-15 giá 1, 16-25 giá 2) - đã hoàn lại toàn bộ điểm, mở bảng C cộng lại" : "☯️ Đạo Điểm đổi sang 25 tầng - đã hoàn lại toàn bộ điểm, mở bảng C cộng lại"), 2500);
  }
  const save = () => { try { localStorage.setItem(KEY, JSON.stringify(S)); } catch { /* đầy bộ nhớ */ } };
  const R = Math.random;
  const hero = () => party?.cur ?? party?.heroes?.[0] ?? null;
  const log = (text) => { S.log.unshift({ t: Date.now(), text }); S.log.length = Math.min(S.log.length, 80); };
  const big = (text, color = "#ffe9a8") => {                         // chữ to giữa màn hình (đột phá, độ kiếp)
    const d = document.createElement("div");
    d.textContent = text;
    d.style.cssText = `position:fixed;top:28%;left:50%;transform:translate(-50%,-50%);z-index:200;font:800 34px serif;color:${color};text-shadow:0 0 18px #000,0 0 6px ${color};pointer-events:none;transition:opacity 1s;text-align:center`;
    document.body.appendChild(d); setTimeout(() => (d.style.opacity = 0), 2600); setTimeout(() => d.remove(), 3700);
  };
  // tài nguyên: có kho (Vương quốc) thì vào kho, không có thì giữ tạm trong S.pend (về làng thì nhập kho)
  const give = (k, n) => { if (bank) bank.add(k, n); else S.pend[k] = (S.pend[k] ?? 0) + n; };
  if (bank && Object.keys(S.pend).length) { for (const [k, n] of Object.entries(S.pend)) bank.add(k, n); notify(`🎒 Nhập kho đồ mang về: ${Object.entries(S.pend).map(([k, n]) => `${n} ${{ gold: "💰", herb: "🌿", spirit: "💎" }[k] ?? k}`).join(" ")}`); S.pend = {}; }
  const pay = (cost) => {
    if (!cost || !Object.keys(cost).length) return true;
    if (!bank) { notify("Cần về Vương quốc (kho làng) để dùng tài nguyên"); return false; }
    return bank.pay(cost);
  };
  const costTxt = (c) => Object.entries(c || {}).map(([k, n]) => `${n}${{ gold: "💰", herb: "🌿", spirit: "💎", stone: "🪨", wood: "🪵", food: "🍖" }[k] ?? k}`).join(" ");
  const hasBuilding = (k) => !!build?.list?.some((u) => u.bkey === k && !u.site && !u.dead);

  // ---------- chỉ số tướng ----------
  const gemSum = () => { const g = { fire: 0, ice: 0, thunder: 0, blood: 0, earth: 0 }; for (const s of S.weapon.sockets) if (s) { const [t, l] = s.split(":"); g[t] += GEMS[t].v[+l - 1]; } return g; };
  function stats() {
    const st = heroStats(S.L, hero()?.kit?.hp ?? 900), g = gemSum(), inj = S.injT > 0 ? 0.7 : 1;
    const dmg = st.dmgMul * (1 + WEAPON_DMG[S.weapon.grade]) * (1 + g.fire) * (S.buffT > 0 ? 1.3 : 1);
    return { ...st, hp: Math.round(st.hp * inj), dmgMul: dmg, g, dps: HERO_DPS * dmg * (1 + g.thunder) };
  }
  function apply() {
    const st = stats();
    for (const H of party?.heroes ?? []) {
      const U = H.unit; if (!U) continue;
      const base = heroStats(S.L, H.kit.hp);
      const d = H.kind && DAO[H.kind] ? (S.dao[H.kind] ??= daoBlank()) : null, ds = d?.st ?? {};
      base.hp *= 1 + 0.08 * mileEven(ds.luc); base.mp += 20 * mileOdd(ds.thuc); base.mpRegen *= 1 + 0.25 * mileEven(ds.thuc);   // mốc chỉ số gốc
      const wid = S.arms.eq[H.kind] ?? null, wm = weaponMods(wid);
      H.setWeapon?.(wid);
      base.hp *= wm.hp;
      const hp = Math.round(base.hp * (S.injT > 0 ? 0.7 : 1));
      if (U.maxHp !== hp) { const f = U.maxHp ? U.hp / U.maxHp : 1; U.maxHp = hp; if (!U.dead) U.hp = Math.max(1, Math.round(f * hp)); }
      if (H.mpMax !== base.mp) { H.mp = Math.min(base.mp, (H.mp ?? base.mp) + Math.max(0, base.mp - (H.mpMax ?? base.mp))); H.mpMax = base.mp; }   // lên bậc: thêm phần linh lực mới
      H.mpRegen = base.mpRegen;
      if (d && H.setDao && H.daoV !== S.daoV) { H.daoV = S.daoV; H.setDao(d); }
      U.dmgMul = st.dmgMul * (1 + 0.02 * (ds.luc ?? 0)) * wm.dmg; U.wpnTaken = wm.taken; U.speedMul = st.speed * (1 + 0.015 * (ds.than ?? 0) + 0.04 * mileEven(ds.than)); if (H.S) H.S.cdMul = st.cd * (1 - 0.016 * (ds.thuc ?? 0));
      U.armor = (1 - st.g.earth) * (1 - 0.05 * mileOdd(ds.than)); U.crit = st.g.thunder + 0.04 * mileOdd(ds.luc) + wm.crit; U.lifesteal = st.g.blood + wm.ls; U.fireGem = st.g.fire; U.chill = st.g.ice;
      U.realmL = S.L;
    }
  }
  apply();

  // ---------- tu vi ----------
  const gate = () => GATES[S.L] ?? null;
  function gain(n, why = "") {
    if (!(n > 0)) return;
    n = Math.round(n);
    S.xp += n;
    let up = false;
    while (S.xp >= xpNeed(S.L) && S.L < MAX_STAGE) {
      if (gate()) { S.xp = Math.min(S.xp, xpNeed(S.L)); break; }   // bình cảnh: kẹt, cần đan
      S.xp -= xpNeed(S.L); S.L++; up = true;
      log(`Lên ${stageName(S.L)}`);
    }
    if (S.L >= MAX_STAGE) S.xp = Math.min(S.xp, xpNeed(MAX_STAGE));
    const H = hero();
    if (H && !H.dead) combat.popText?.(H.root.position.clone().setY(H.root.position.y + 2.6), `+${n} tu vi${why ? " " + why : ""}`, "#9fe8ff");
    if (up) { apply(); big(`✨ ${stageName(S.L)}`, REALMS[realmOf(S.L)].color); notify(`✨ Đột phá nhỏ: ${stageName(S.L)}`); }
    else if (gate() && S.xp >= xpNeed(S.L) && !S.saidGate) { S.saidGate = true; notify(`⛔ Bình cảnh ${stageName(S.L)} - cần ${PILLS[gate().pill].vi} để đột phá (bảng C)`); }
    save(); drawHud();
  }
  // hạ quái
  const xpHere = (u) => u.realmL ?? (u.boss ? Math.max(0, S.L) : 0);
  combat.hooks?.kill.push((u, by) => {
    if (!by || by.owner !== "player" || u.owner === "player" || u.illusion) return;   // ảo ảnh (mapevents.js) không cho tu vi
    const H = hero(); if (!H) return;
    const near = by.hero || H.root.position.distanceTo(by.root.position) < 50;
    if (!near) return;
    const role = u.role ?? (u.boss ? "boss" : "normal");
    gain(xpKill(xpHere(u), role, S.L) * (by.hero ? 1 : 0.5));
    loot(u, role);
    bountyKill(u);
  });
  function loot(u, role) {
    const r = realmOf(xpHere(u));
    const ch = { normal: 0.04, elite: 0.15, boss: 0.6, final: 1 }[role] ?? 0.04;
    if (R() < ch) { const t = Object.keys(GEMS)[R() * 5 | 0], l = Math.min(5, 1 + Math.floor(r * 0.9 + R() * 1.2) + (role === "final" ? 1 : 0)); addGem(t, l); notify(`💎 Nhặt được ngọc ${GEMS[t].icon} ${GEMS[t].vi} cấp ${l}`); }
    if (u.drop && R() < (u.drop.chance ?? 1)) addItem(u.drop.item, 1, `hạ ${u.name}`);
    if (role !== "normal" && R() < 0.3) { const n = Math.round(5 + r * 6); give("herb", n); }
  }
  const addGem = (t, l, n = 1) => { const k = `${t}:${l}`; S.inv.gems[k] = (S.inv.gems[k] ?? 0) + n; save(); };
  function addItem(id, n = 1, why = "") {
    S.inv.items[id] = (S.inv.items[id] ?? 0) + n;
    const I = ITEMS[id]; log(`Cơ duyên: ${I.icon} ${I.vi}${why ? " (" + why + ")" : ""}`);
    big(`${I.icon} ${I.vi}`, "#9fffb0"); notify(`🌟 CƠ DUYÊN: nhận ${I.icon} ${I.vi}!`); save(); drawPanel();
  }
  const addPill = (id, g, n = 1) => { const k = `${id}:${g}`; S.inv.pills[k] = (S.inv.pills[k] ?? 0) + n; save(); };
  const pillCount = (id) => Object.entries(S.inv.pills).filter(([k, n]) => k.startsWith(id + ":") && n > 0).reduce((s, [, n]) => s + n, 0);
  const bestPill = (id) => { for (let g = 3; g >= 0; g--) if ((S.inv.pills[`${id}:${g}`] ?? 0) > 0) return g; return -1; };
  const takePill = (id, g) => { const k = `${id}:${g}`; if (!(S.inv.pills[k] > 0)) return false; if (--S.inv.pills[k] <= 0) delete S.inv.pills[k]; return true; };
  // dẹp trại
  for (const L of lairs) {
    if (!L) continue;
    L.levelFloor = () => (S.L > 20 ? S.L - 2 : -1);   // 12/12: sau Hóa Thần, trại dựng lại / thức dậy theo cảnh giới tướng (thấp hơn 2 bậc)
    const prev = L.onCleared;
    L.onCleared = (c) => { prev?.(c); if (c.realm != null) { S.daoBonus++; notify("☯️ +1 Đạo Điểm (dẹp trại)"); gain(xpKill(c.realm, "elite", S.L) * 3, "(dẹp trại)"); if (map === "kingdom") { const n = 1 + Math.floor(c.realm / 6); give("spirit", n); notify(`💎 Dẹp trại: +${n} linh thạch cho tướng (đột phá, tẩy Đạo Điểm)`); } } log(`Dẹp ${c.name}`); bountyCamp(c); };
  }
  // chết
  if (party) {
    party.onHeroDie = () => {
      if (S.trib) { tribEnd(false, "ngã xuống giữa thiên kiếp"); return; }
      if (pillCount("homenh") > 0) { for (let g = 0; g < 4; g++) if (takePill("homenh", g)) break; notify("🧿 Hộ Mệnh Phù vỡ - không mất tu vi"); log("Chết, Hộ Mệnh Phù giữ tu vi"); save(); return; }
      const lose = Math.min(S.xp, Math.round(xpNeed(S.L) * 0.1));
      S.xp -= lose; S.saidGate = false;
      notify(`💀 Mất ${lose} tu vi`); log(`Ngã xuống, mất ${lose} tu vi`); save(); drawHud();
    };
  }

  // ---------- đột phá / độ kiếp ----------
  function chanceNow(grade) {
    const G = gate(); if (!G) return null;
    if (G.trib && S.luck == null) { S.luck = Math.round((-0.05 + R() * 0.15) * 100) / 100; save(); }   // may mắn gieo 1 lần cho mỗi lần thử
    const lg = bestPill("loiho");
    return breakChance(S.L, grade, { protect: G.trib && lg >= 0 ? [0.05, 0.08, 0.11, 0.15][lg] : 0, fails: S.fails[S.L] ?? 0, luck: G.trib ? S.luck : 0 });
  }
  function breakthrough() {
    const G = gate(), H = hero();
    if (!G) return notify("Chưa tới bình cảnh");
    if (S.xp < xpNeed(S.L)) return notify("Tu vi chưa đủ");
    if (S.trib) return;
    const g = bestPill(G.pill);
    if (g < 0) return notify(`Cần ${PILLS[G.pill].vi}`);
    if (!H || H.dead) return notify("Tướng đang hồi sinh");
    const C = chanceNow(g);
    takePill(G.pill, g);
    if (G.trib) { const lg = bestPill("loiho"); if (lg >= 0) takePill("loiho", lg); tribStart(C.chance); save(); drawPanel(); return; }
    if (R() < C.chance) { S.L = G.to; S.xp = 0; S.saidGate = false; log(`Đột phá ${stageName(S.L)} (${GRADE_VI[g]})`); big(`🌟 ĐỘT PHÁ ${REALMS[realmOf(S.L)].vi.toUpperCase()}`, REALMS[realmOf(S.L)].color); notify(`🌟 Đột phá thành công: ${stageName(S.L)}`); }
    else { const lose = Math.round(S.xp * 0.3); S.xp -= lose; log(`Đột phá hỏng, mất ${lose} tu vi`); notify(`💢 Đột phá thất bại - mất ${lose} tu vi, thử lại khi đủ`); }
    apply(); save(); drawHud(); drawPanel();
  }
  // THIÊN KIẾP: 30 giây sét, vòng đỏ báo trước 1,1 s - né được thì +0,5 %, trúng thì -2 % và mất máu
  const tribFx = [];
  const BOLT = new THREE.CylinderGeometry(0.25, 0.6, 60, 6, 1, true).translate(0, 30, 0);
  const RING = new THREE.RingGeometry(0.85, 1, 32).rotateX(-Math.PI / 2);
  function tribStart(chance) {
    const H = hero();
    S.trib = { t: 0, chance, next: 2, hits: 0, dodged: 0, to: gate().to, drop: gate().drop, from: S.L };
    notify("⛈️ THIÊN KIẾP bắt đầu - chạy né các vòng đỏ trong 30 giây!"); big("⛈️ THIÊN KIẾP", "#9fd0ff");
    log(`Độ kiếp ${REALMS[realmOf(gate().to)].vi} (tỉ lệ ${Math.round(chance * 100)} %)`);
    if (H && party.cam && !party.cam.active) party.toggle?.();
  }
  function tribStep(dt) {
    const T = S.trib, H = hero(); if (!T || !H) return;
    T.t += dt;
    if ((T.next -= dt) <= 0 && T.t < 30) {
      T.next = Math.max(0.55, 1.1 - T.t * 0.015);
      const p = H.root.getWorldPosition(new THREE.Vector3()), a = R() * Math.PI * 2, rr = R() < 0.5 ? 0 : R() * 3;
      const x = p.x + Math.cos(a) * rr, z = p.z + Math.sin(a) * rr, y = (heightAt?.(x, z) ?? p.y) + 0.1;
      const ring = new THREE.Mesh(RING, new THREE.MeshBasicMaterial({ color: 0xff3030, transparent: true, opacity: 0.85, depthWrite: false }));
      ring.position.set(x, y, z); ring.scale.setScalar(2.8); stage.scene.add(ring);
      tribFx.push({ ring, t: 0, x, y, z });
    }
    for (let i = tribFx.length - 1; i >= 0; i--) {
      const f = tribFx[i]; f.t += dt;
      if (f.ring && f.t >= 1.1) {
        f.ring.removeFromParent(); f.ring.material.dispose(); f.ring = null;
        const b = new THREE.Mesh(BOLT, new THREE.MeshBasicMaterial({ color: 0xcfe8ff, transparent: true, opacity: 0.95, depthWrite: false, blending: THREE.AdditiveBlending }));
        b.position.set(f.x, f.y, f.z); stage.scene.add(b); f.bolt = b; f.bt = 0;
        const hp = H.root.getWorldPosition(new THREE.Vector3());
        if (!H.dead && Math.hypot(hp.x - f.x, hp.z - f.z) < 2.9 && !H.mounted) { T.hits++; T.chance = Math.max(0.01, T.chance - 0.02); combat.hit(H.unit, H.unit.maxHp * 0.07 / Math.max(0.01, H.unit.armor ?? 1)); combat.popText?.(hp.setY(hp.y + 2.5), "⚡ -2 %", "#9fd0ff"); }
        else { T.dodged++; T.chance = Math.min(0.95, T.chance + 0.005); }
        party.cam?.shake?.(0.25);
      }
      if (f.bolt) { f.bt += dt; f.bolt.material.opacity = Math.max(0, 0.95 - f.bt * 4); if (f.bt > 0.25) { f.bolt.removeFromParent(); f.bolt.material.dispose(); tribFx.splice(i, 1); } }
    }
    if (T.t >= 31.5 && !tribFx.length) tribEnd(R() < T.chance);
  }
  function tribEnd(ok, why = "") {
    const T = S.trib; if (!T) return;
    S.trib = null; S.luck = null; S.saidGate = false;
    for (const f of tribFx) { f.ring?.removeFromParent(); f.bolt?.removeFromParent(); } tribFx.length = 0;
    if (ok) {
      S.L = T.to; S.xp = 0; S.fails[T.from] = 0;
      big(`🌟 ĐỘ KIẾP THÀNH CÔNG\n${stageName(S.L)}`, REALMS[realmOf(S.L)].color);
      notify(`🌟 Vượt thiên kiếp! ${stageName(S.L)} (né ${T.dodged} tia, trúng ${T.hits})`); log(`Độ kiếp thành công: ${stageName(S.L)}`);
    } else {
      S.fails[T.from] = (S.fails[T.from] ?? 0) + 1;
      S.L = T.drop; S.xp = 0; S.injT = 300;
      big("💔 ĐỘ KIẾP THẤT BẠI", "#ff7a7a");
      notify(`💔 Độ kiếp thất bại${why ? " (" + why + ")" : ""} - rớt về ${stageName(S.L)}, trọng thương 5 phút. Lần sau +5 % tỉ lệ`); log(`Độ kiếp thất bại${why ? " - " + why : ""}: rớt về ${stageName(S.L)}`);
    }
    apply(); save(); drawHud(); drawPanel();
  }

  // ---------- dùng đan ----------
  function usePill(id, g) {
    const P = PILLS[id], H = hero();
    if (["truco", "kimdan", "nguyenanh", "hoathan", "homenh", "loiho"].includes(id)) return notify(`${P.vi}: ${P.desc}`);
    if (!takePill(id, g)) return;
    if (id === "tukhi") gain(xpNeed(S.L) * (0.15 + g * 0.05), "(Tụ Khí Đan)");
    if (id === "hoixuan" && H) { combat.heal?.(H.unit, H.unit.maxHp * (0.4 + g * 0.1)); }
    if (id === "cuonghuyet") { S.buffT = 60 + g * 15; apply(); notify("🔥 Cuồng Huyết: +30 % sát thương"); }
    save(); drawPanel();
  }
  // ---------- luyện đan ----------
  function craft(id) {
    const P = PILLS[id];
    if (!hasBuilding("alchemy")) return notify("Cần xây ⚗️ Luyện Đan Phòng trong làng (Vương quốc)");
    if (S.furnace < P.lv) return notify(`Cần lò đan cấp ${P.lv}`);
    for (const [k, n] of Object.entries(P.items ?? {})) if ((S.inv.items[k] ?? 0) < n) return notify(`Thiếu ${ITEMS[k].icon} ${ITEMS[k].vi} - ${ITEMS[k].where}`);
    if (!pay(P.cost)) return;
    for (const [k, n] of Object.entries(P.items ?? {})) S.inv.items[k] -= n;
    const boom = Math.max(0.04, 0.22 - 0.045 * (S.furnace - 1) - (P.lv >= 3 ? 0 : 0.05));
    if (R() < boom) { notify(`💥 Nổ lò! Mất nguyên liệu ${P.vi}`); log(`Nổ lò khi luyện ${P.vi}`); save(); drawPanel(); return; }
    const s = R() + 0.1 * (S.furnace - 1), g = s < 0.55 ? 0 : s < 0.85 ? 1 : s < 1.02 ? 2 : 3;
    addPill(id, g);
    notify(`⚗️ Luyện xong ${P.icon} ${P.vi} · ${GRADE_VI[g]}`);
    if (g === 3 || P.items) log(`Luyện được ${P.vi} ${GRADE_VI[g]}`);
    drawPanel();
  }
  function upFurnace() {
    const c = FURNACE_UP[S.furnace]; if (!c) return;
    if (!hasBuilding("alchemy")) return notify("Cần ⚗️ Luyện Đan Phòng");
    if (!pay(c)) return;
    S.furnace++; notify(`⚗️ Lò đan lên cấp ${S.furnace}`); log(`Lò đan cấp ${S.furnace}`); save(); drawPanel();
  }
  // ---------- luyện khí: vũ khí + ngọc ----------
  function upWeapon() {
    const c = WEAPON_UP[S.weapon.grade + 1]; if (!c) return;
    if (!hasBuilding("forge")) return notify("Cần xây 🗡️ Luyện Khí Các trong làng (Vương quốc)");
    if (!pay(c)) return;
    S.weapon.grade++; S.weapon.sockets.push(null);
    notify(`🗡️ Vũ khí lên ${GRADE_VI[S.weapon.grade]} (+1 lỗ khắc ngọc)`); log(`Vũ khí ${GRADE_VI[S.weapon.grade]}`); apply(); save(); drawPanel();
  }
  function socket(gk) {
    const i = S.weapon.sockets.indexOf(null);
    if (i < 0) return notify("Hết lỗ khắc - tháo bớt ngọc hoặc rèn vũ khí lên phẩm");
    if (!(S.inv.gems[gk] > 0)) return;
    if (--S.inv.gems[gk] <= 0) delete S.inv.gems[gk];
    S.weapon.sockets[i] = gk; apply(); save(); drawPanel();
  }
  function unsocket(i) {
    const gk = S.weapon.sockets[i]; if (!gk) return;
    const c = { gold: 50 * +gk.split(":")[1] };
    if (bank && !pay(c)) return;
    S.weapon.sockets[i] = null; addGem(...gk.split(":").map((v, j) => (j ? +v : v))); apply(); save(); drawPanel();
  }
  function merge(gk) {
    const [t, l] = gk.split(":");
    if (+l >= 5 || !(S.inv.gems[gk] >= 3)) return;
    S.inv.gems[gk] -= 3; if (S.inv.gems[gk] <= 0) delete S.inv.gems[gk];
    addGem(t, +l + 1); notify(`💎 Ghép được ${GEMS[t].icon} ${GEMS[t].vi} cấp ${+l + 1}`); drawPanel();
  }
  // ---------- lính ----------
  const soldiers = () => units.list.filter((u) => u.owner === "player" && u.kind === "person" && !u.hero && u.role !== "farmer" && !u.dead);
  function applySoldiers() {
    const T = soldierStats(S.tier);
    for (const u of soldiers()) {
      if (u.tierOn === S.tier) continue;
      u.hp0 ??= u.maxHp; u.dm0 ??= u.dmgMul ?? 1;
      const f = u.hp / u.maxHp;
      u.maxHp = Math.round(u.hp0 * T.hpMul); u.hp = Math.max(1, Math.round(f * u.maxHp)); u.dmgMul = u.dm0 * T.dmgMul; u.tierOn = S.tier;
    }
  }
  function upTier() {
    const nx = SOLDIER_TIERS[S.tier + 1]; if (!nx) return;
    if (S.L < nx.need) return notify(`Tướng cần đạt ${stageName(nx.need)}`);
    if (!hasBuilding("barracks")) return notify("Cần trại lính trong làng (Vương quốc)");
    const n = Math.max(1, soldiers().length), c = Object.fromEntries(Object.entries(nx.cost).map(([k, v]) => [k, v * n]));
    if (!pay(c)) return;
    S.tier++; applySoldiers(); notify(`🛡️ Toàn quân lên ${nx.vi}`); log(`Lính lên ${nx.vi}`); save(); drawPanel();
  }

  // ---------- truy nã ----------
  const camps = () => lairs.flatMap((L) => (L ? L.camps : []));
  function newBounty() {
    const C = camps().filter((c) => !c.cleared && c.realm != null), list = [];
    const kinds = [...new Set(C.flatMap((c) => c.members.map((m) => m[0])))];
    for (let i = 0; i < 2 && kinds.length; i++) {
      const k = kinds[R() * kinds.length | 0], c = C.find((q) => q.members.some((m) => m[0] === k)), L = c?.realm ?? S.L;
      const need = 6 + (R() * 7 | 0), sample = C.flatMap((q) => q.units).find((u) => u.mkind === k);
      list.push({ kind: "kill", mkind: k, vi: sample?.name?.replace(" tinh anh", "") ?? mkVi(k), need, have: 0, xp: Math.round(xpKill(L, "normal", L) * need * 1.5), gold: 30 + L * 12 });
    }
    const c = C[R() * C.length | 0];
    if (c) list.push({ kind: "camp", camp: c.name, at: [Math.round(c.x), Math.round(c.z)], cid: camps().indexOf(c), need: 1, have: 0, xp: xpKill(c.realm, "boss", c.realm) * 2, gold: 80 + c.realm * 25, gem: true });
    S.bounty = { left: 900, map, list };
    save();
  }
  function payBounty(b) {
    b.done = true; gain(b.xp, "(truy nã)"); give("gold", b.gold); S.daoBonus++; notify("☯️ +1 Đạo Điểm (xong truy nã)");
    if (b.gem) { const t = Object.keys(GEMS)[R() * 5 | 0], l = Math.min(5, 1 + realmOf(S.L)); addGem(t, l); }
    notify(`📜 Xong truy nã: +${b.xp} tu vi · +${b.gold} 💰${b.gem ? " · 💎 ngọc" : ""}`); log(`Xong truy nã (${b.kind === "camp" ? b.camp : b.vi})`); save(); drawPanel();
  }
  function bountyKill(u) { for (const b of S.bounty?.list ?? []) if (!b.done && b.kind === "kill" && b.mkind === u.mkind && S.bounty.map === map) { b.have++; if (b.have >= b.need) payBounty(b); } }
  function bountyCamp(c) { for (const b of S.bounty?.list ?? []) if (!b.done && b.kind === "camp" && b.camp === c.name && camps()[b.cid] === c && S.bounty.map === map) payBounty(b); }

  // ---------- vật phẩm rơi trên đất (cơ duyên mọc, rương kỳ ngộ): cột sáng, tướng đi tới < 3 m thì nhặt ----------
  const drops = [];
  const BEAM = new THREE.CylinderGeometry(0.5, 0.5, 40, 10, 1, true).translate(0, 20, 0);
  function dropAt(x, z, { color = 0x7dffb0, take, label = "" }) {
    const g = new THREE.Group(), y = heightAt?.(x, z) ?? 0;
    g.add(new THREE.Mesh(BEAM, new THREE.MeshBasicMaterial({ color, transparent: true, opacity: 0.35, depthWrite: false, blending: THREE.AdditiveBlending })));
    const gem = new THREE.Mesh(new THREE.OctahedronGeometry(0.6), new THREE.MeshStandardMaterial({ color, emissive: color, emissiveIntensity: 0.8 }));
    gem.position.y = 1.4; g.add(gem); g.position.set(x, y, z); stage.scene.add(g);
    const D = { g, gem, x, z, take, label }; drops.push(D); return D;
  }
  for (const P of pickups) {                                         // { id, every (giây), where: () => [x, z] | null, color, take(), guard(x, z), first }
    S.timers[P.id] ??= P.first ?? Math.min(P.every, 240);
  }
  function stepPickups(dt) {
    for (const P of pickups) {
      if (P.live) continue;
      if ((S.timers[P.id] -= dt) > 0) continue;
      S.timers[P.id] = P.every;
      const at = P.where?.(); if (!at) continue;
      P.live = dropAt(at[0], at[1], { color: P.color, label: P.label, take: () => { P.live = null; P.take(); } });
      P.guard?.(at[0], at[1]);
      notify(P.say ?? "🌟 Có cơ duyên xuất hiện!");
    }
    const H = hero(); if (!H || H.dead) return;
    const hp = H.root.getWorldPosition(new THREE.Vector3());
    for (let i = drops.length - 1; i >= 0; i--) {
      const D = drops[i]; D.gem.rotation.y += dt * 2;
      if (Math.hypot(hp.x - D.x, hp.z - D.z) < 3.2) { drops.splice(i, 1); D.g.removeFromParent(); D.take(); }
    }
  }
  function chest() {                                                  // kỳ ngộ: rương cổ
    const r = R();
    if (r < 0.12) { const ids = Object.keys(ITEMS); addItem(ids[R() * ids.length | 0], 1, "rương cổ"); return; }
    if (r < 0.5) { const t = Object.keys(GEMS)[R() * 5 | 0], l = Math.min(5, 1 + realmOf(S.L) + (R() < 0.3 ? 1 : 0)); addGem(t, l); notify(`🎁 Rương cổ: ngọc ${GEMS[t].icon} ${GEMS[t].vi} cấp ${l}`); return; }
    if (r < 0.8) { const ids = ["tukhi", "hoixuan", "homenh", "cuonghuyet"], id = ids[R() * 4 | 0], g = R() < 0.25 ? 2 : 1; addPill(id, g); notify(`🎁 Rương cổ: ${PILLS[id].icon} ${PILLS[id].vi} ${GRADE_VI[g]}`); return; }
    const n = 30 + realmOf(S.L) * 40; give("spirit", Math.round(n / 3)); give("herb", n); notify(`🎁 Rương cổ: ${n} 🌿 + ${Math.round(n / 3)} 💎`);
  }

  // ---------- thiêu đốt (ngọc Hỏa), làm chậm (ngọc Băng), hút máu (ngọc Huyết), chí mạng (ngọc Lôi) ----------
  const burns = new Map();
  combat.hooks?.pre.push((t, dmg, by) => (by?.hero && by.crit > 0 && R() < by.crit ? { dmg: dmg * 2, crit: true } : null));
  combat.hooks?.hit.push((t, dmg, by) => {
    if (!by?.hero || t.owner === "player") return;
    if (by.lifesteal > 0 && !by.dead) by.hp = Math.min(by.maxHp, by.hp + dmg * by.lifesteal);
    if (by.chill > 0) { t.slowT = Math.max(t.slowT ?? 0, 1.5); t.slow = Math.min(t.slow ?? 1, 1 - by.chill); }
    if (by.fireGem > 0 && !burns.has(t)) burns.set(t, { t: 3, dps: dmg * by.fireGem * 1.2, by, acc: 0 });
  });
  function stepBurns(dt) {
    for (const [u, b] of burns) {
      b.t -= dt; b.acc += dt;
      if (u.dead || b.t <= 0) { burns.delete(u); continue; }
      if (b.acc >= 1) { b.acc = 0; combat.hit(u, b.dps / Math.max(0.01, b.by.dmgMul ?? 1), b.by); }   // (hit tự nhân dmgMul -> chia ra trước)
    }
  }

  // ---------- nhãn cảnh giới trên đầu quái + cảnh báo vùng ----------
  const tags = [];
  const tagBox = document.createElement("div");
  tagBox.style.cssText = "position:fixed;inset:0;pointer-events:none;z-index:40;overflow:hidden";
  document.body.appendChild(tagBox);
  const v3 = new THREE.Vector3();
  function stepTags() {
    const cam = stage.camera, W = innerWidth, Hh = innerHeight, F = hero()?.root.position ?? cam.position;
    const list = [];
    for (const u of units.list) {
      if (u.realmL == null || u.owner === "player" || u.dead || u.hp <= 0 || !u.root.visible || u.asleep) continue;
      const d = u.root.position.distanceTo(cam.position);
      if (d > 75) continue;
      list.push([d, u]);
    }
    list.sort((a, b) => a[0] - b[0]);
    let n = 0;
    for (const [d, u] of list.slice(0, 14)) {
      v3.copy(u.root.position); v3.y = (u.ground ?? v3.y) + (u.air ?? 0) + (u.h ?? 1.8) + 0.9;
      v3.project(cam);
      if (v3.z > 1 || Math.abs(v3.x) > 1.1 || Math.abs(v3.y) > 1.1) continue;
      const el = tags[n] ?? (tags[n] = tagBox.appendChild(Object.assign(document.createElement("div"), { style: "position:absolute;transform:translate(-50%,-100%);font:700 11px sans-serif;text-shadow:0 0 3px #000,0 0 2px #000;white-space:nowrap" })));
      const T = realmTag(u.realmL, S.L), txt = (u.boss ? `👑 ${u.name} · ` : u.role === "elite" ? "★ " : "") + T.text;
      if (el.textContent !== txt) el.textContent = txt;
      el.style.color = T.color; el.style.left = ((v3.x + 1) / 2 * W).toFixed(0) + "px"; el.style.top = ((1 - v3.y) / 2 * Hh).toFixed(0) + "px"; el.style.display = "block";
      el.style.fontSize = (u.boss ? 13 : 11) * Math.max(0.75, 1 - d / 150) + "px";
      n++;
    }
    for (let i = n; i < tags.length; i++) tags[i].style.display = "none";
    void F;
  }
  const warned = new Map();
  function stepWarn() {
    const H = hero(); if (!H || H.dead) return;
    const p = H.root.getWorldPosition(new THREE.Vector3()), now = performance.now();
    for (const c of camps()) {
      if (c.cleared || c.realm == null) continue;
      if (Math.hypot(p.x - c.x, p.z - c.z) > c.r + 60) continue;
      if (realmOf(c.realm) <= realmOf(S.L)) continue;
      if (now - (warned.get(c) ?? -1e9) < 120000) continue;
      warned.set(c, now);
      notify(`⚠️ ${c.name}: quái ${stageName(c.realm)} - mạnh hơn bạn 1 cảnh giới trở lên, cẩn thận!`);
    }
  }

  // ---------- HUD cảnh giới (dưới trái) ----------
  const hud = document.createElement("div");
  hud.className = "m-realm"; hud.style.cssText = "position:fixed;left:16px;top:150px;z-index:65;width:250px;padding:7px 10px;border-radius:10px;background:#120c1ed9;border:1px solid #c9a6ff66;color:#f1e6ff;font:12px sans-serif;cursor:pointer";
  hud.title = "Bảng nhân vật (C)";
  document.body.appendChild(hud);
  hud.onclick = (e) => { e.stopPropagation(); if (e.target.closest("[data-dao]")) { tab = "dao"; toggle(true); } else toggle(); };
  function drawHud() {
    const st = stats(), need = xpNeed(S.L), G = gate(), c = REALMS[realmOf(S.L)].color, f = Math.min(1, S.xp / need);
    hud.innerHTML = `<div style="display:flex;justify-content:space-between"><b style="color:${c}">🌀 ${stageName(S.L)}</b><span>⚔️ ${fmt(st.hp * st.dps)}</span></div>
      <div style="height:7px;margin:4px 0;border-radius:4px;background:#000a;overflow:hidden"><div style="height:100%;width:${(f * 100).toFixed(1)}%;background:linear-gradient(90deg,#5ad1ff,${c})"></div></div>
      <div style="display:flex;justify-content:space-between;opacity:.9"><span>${S.xp} / ${need} tu vi</span><span>📖 C</span></div>
      ${daoLeft(hero()) > 0 ? `<div style="color:#ffd166;cursor:pointer" data-dao="1">☯️ ${daoLeft(hero())} Đạo Điểm chưa cộng (C)</div>` : ""}
      ${G && S.xp >= need ? `<div style="color:#ffd166">⛔ Bình cảnh: cần ${PILLS[G.pill].vi}${G.trib ? " + độ kiếp" : ""}</div>` : ""}
      ${S.injT > 0 ? `<div style="color:#ff8a8a">🤕 Trọng thương ${Math.ceil(S.injT / 60)} phút (máu -30 %)</div>` : ""}
      ${S.buffT > 0 ? `<div style="color:#ffb36a">🔥 Cuồng Huyết ${Math.ceil(S.buffT)} s</div>` : ""}
      ${S.trib ? `<div style="color:#9fd0ff">⛈️ Thiên kiếp ${Math.max(0, 30 - S.trib.t).toFixed(0)} s · tỉ lệ ${Math.round(S.trib.chance * 100)} %</div>` : ""}`;
  }

  // ---------- BẢNG NHÂN VẬT (C) ----------
  const panel = document.createElement("div"); panel.className = "rpg-panel";
  { const c = document.createElement("style");                        // chặn CSS chung (style.css: button rộng 100 %, nhảy lên khi rê chuột)
    c.textContent = ".rpg-panel button,.rpg-hud button{width:auto;font-size:12px;font-weight:600;transition:none}.rpg-panel button:hover{transform:none;box-shadow:none;filter:brightness(1.15)}.rpg-panel table{border-collapse:collapse}";
    document.head.appendChild(c); }
  panel.style.cssText = "position:fixed;left:50%;top:50%;transform:translate(-50%,-50%);z-index:150;width:min(760px,94vw);max-height:84vh;overflow:auto;padding:14px 16px;border-radius:14px;background:#160f24f2;border:1px solid #c9a6ff;color:#f1e6ff;font:13px sans-serif;display:none;box-shadow:0 10px 40px #000a";
  document.body.appendChild(panel);
  let tab = "me";
  const TABS = [["me", "🌀 Nhân vật"], ["dao", "☯️ Đạo Điểm"], ["bag", "🎒 Túi đồ"], ["alch", "⚗️ Luyện đan"], ["forge", "🗡️ Luyện khí"], ["army", "🛡️ Quân"], ["bounty", "📜 Truy nã"], ["log", "📓 Nhật ký"]];
  const btn = (act, text, dis = false, title = "") => `<button data-a="${act}" ${dis ? "disabled" : ""} title="${title}" style="margin:2px;padding:4px 9px;border-radius:7px;border:0;background:${dis ? "#444" : "#8a4bff"};color:#fff;cursor:${dis ? "default" : "pointer"};font:600 12px sans-serif">${text}</button>`;
  const row = (a, b) => `<tr><td style="padding:3px 10px 3px 0;opacity:.8">${a}</td><td>${b}</td></tr>`;
  function body() {
    const st = stats(), H = hero(), G = gate(), need = xpNeed(S.L);
    if (tab === "me") {
      const g = st.g, gp = G ? bestPill(G.pill) : -1, C = G && S.xp >= need ? chanceNow(Math.max(0, gp)) : null;
      return `<table>${row("Tướng", H ? `${H.kit.icon} ${H.kit.name}` : "-")}${row("Cảnh giới", `<b style="color:${REALMS[realmOf(S.L)].color}">${stageName(S.L)}</b> (bậc ${S.L}/${MAX_STAGE})`)}
        ${row("Tu vi", `${S.xp} / ${need}`)}${row("Máu", `${H ? Math.round(H.unit.hp) : "-"} / ${st.hp}`)}${row("Sát thương", `x${st.dmgMul.toFixed(2)} (~${Math.round(st.dps)} DPS)`)}
        ${row("Tốc chạy / hồi chiêu", `x${st.speed} / x${st.cd}`)}${row("Chí mạng · hút máu · làm chậm · giảm sát thương", `${Math.round(g.thunder * 100)} % · ${Math.round(g.blood * 100)} % · ${Math.round(g.ice * 100)} % · ${Math.round(g.earth * 100)} %`)}
        ${row("⚔️ Lực chiến", `<b>${fmt(st.hp * st.dps)}</b> (x${(M(S.L) ** 2).toFixed(0)} so với Luyện Khí 1)`)}
        ${row("Vũ khí", `${GRADE_VI[S.weapon.grade]} · ${S.weapon.sockets.map((s) => (s ? GEMS[s.split(":")[0]].icon + s.split(":")[1] : "⬚")).join(" ")}`)}</table>
        ${G ? `<h3 style="margin:10px 0 4px">⛔ Bình cảnh: ${stageName(S.L)} -> ${stageName(G.to)}</h3>
          <div>Cần: đủ tu vi (${S.xp >= need ? "✅" : "❌"}) + ${PILLS[G.pill].icon} ${PILLS[G.pill].vi} (${gp >= 0 ? "✅ " + GRADE_VI[gp] : "❌ chưa có"})${G.trib ? " + qua THIÊN KIẾP 30 giây" : ""}</div>
          ${C ? `<div style="margin:4px 0">Tỉ lệ thành công: <b style="color:#ffd166">${Math.round(C.chance * 100)} %</b> <small>(${C.parts.filter((p) => p[1]).map(([n, v]) => `${n} ${v >= 0 ? "+" : ""}${Math.round(v * 100)}%`).join(" · ")})</small></div>` : ""}
          ${G.trib ? `<div style="opacity:.85">Hỏng: rớt về ${stageName(G.drop)}, trọng thương 5 phút, mất đan + vật phẩm cơ duyên. Mẹo: lưu thành ván khác (📜) trước khi độ kiếp.</div>` : `<div style="opacity:.85">Hỏng: mất 30 % tu vi.</div>`}
          ${btn("break", G.trib ? "⛈️ Bắt đầu độ kiếp" : "🌟 Đột phá", !(S.xp >= need && gp >= 0) || !!S.trib)}` : S.L >= MAX_STAGE ? "<h3>👑 Đã đạt Đại Thừa hậu kỳ - đỉnh cao</h3>" : `<div style="margin-top:8px;opacity:.85">Còn ${need - S.xp} tu vi để lên ${stageName(S.L + 1)}</div>`}`;
    }
    if (tab === "dao") return daoBody(H);
    if (tab === "bag") {
      const pills = Object.entries(S.inv.pills).filter(([, n]) => n > 0), items = Object.entries(S.inv.items).filter(([, n]) => n > 0), gems = Object.entries(S.inv.gems).filter(([, n]) => n > 0);
      return `<h3 style="margin:4px 0">Đan dược</h3>${pills.map(([k, n]) => { const [id, g] = k.split(":"), P = PILLS[id]; return `<div>${P.icon} ${P.vi} <span style="color:${GRADE_C[g]}">${GRADE_VI[g]}</span> x${n} ${btn(`use:${id}:${g}`, "Dùng")} <small style="opacity:.7">${P.desc}</small></div>`; }).join("") || "<i>trống</i>"}
        <h3 style="margin:10px 0 4px">Vật phẩm cơ duyên</h3>${Object.entries(ITEMS).map(([id, I]) => `<div>${I.icon} ${I.vi}: <b>${S.inv.items[id] ?? 0}</b> <small style="opacity:.7">- ${I.where}</small></div>`).join("")}
        <h3 style="margin:10px 0 4px">Ngọc</h3>${gems.map(([k, n]) => { const [t, l] = k.split(":"); return `<span style="display:inline-block;margin:2px 8px 2px 0">${GEMS[t].icon} ${GEMS[t].vi} ${l} x${n}</span>`; }).join("") || "<i>chưa có</i>"}
        ${items.length ? "" : ""}${Object.keys(S.pend).length ? `<div style="margin-top:8px">🎒 Mang về làng: ${costTxt(S.pend)}</div>` : ""}`;
    }
    if (tab === "alch") {
      const ok = hasBuilding("alchemy"), up = FURNACE_UP[S.furnace];
      return `<div>${ok ? "⚗️ Luyện Đan Phòng" : "❗ Cần xây ⚗️ Luyện Đan Phòng trong làng (nhà chính cấp 2)"} · <b>Lò cấp ${S.furnace}/5</b> · nổ lò ~${Math.round(Math.max(0.04, 0.22 - 0.045 * (S.furnace - 1)) * 100)} % · ${up ? btn("furnace", `⏫ Lò cấp ${S.furnace + 1} (${costTxt(up)})`, !ok) : "lò tối đa"}</div>
        <div style="opacity:.75;margin:4px 0">Linh thảo 🌿: ruộng linh thảo + bãi linh thảo hoang ở trảng rừng sồi · Linh thạch 💎: mỏ thung lũng bắc, Tử Vân Cốc</div>
        <table style="width:100%">${Object.entries(PILLS).map(([id, P]) => `<tr><td>${P.icon} <b>${P.vi}</b><br><small style="opacity:.75">${P.desc}</small></td><td>${costTxt(P.cost)}${P.items ? " + " + Object.entries(P.items).map(([k, n]) => `${ITEMS[k].icon}${n} (có ${S.inv.items[k] ?? 0})`).join(" ") : ""}<br><small>lò ${P.lv}</small></td><td>${btn("craft:" + id, "Luyện", !ok || S.furnace < P.lv)}</td><td>có ${pillCount(id)}</td></tr>`).join("")}</table>`;
    }
    if (tab === "forge") {
      const ok = hasBuilding("forge"), nx = WEAPON_UP[S.weapon.grade + 1], gems = Object.entries(S.inv.gems).filter(([, n]) => n > 0).sort();
      return `<div>${ok ? "🗡️ Luyện Khí Các" : "❗ Cần xây 🗡️ Luyện Khí Các trong làng (nhà chính cấp 3)"}</div>
        <h3 style="margin:8px 0 4px">Vũ khí: <span style="color:${GRADE_C[S.weapon.grade]}">${GRADE_VI[S.weapon.grade]}</span> (+${Math.round(WEAPON_DMG[S.weapon.grade] * 100)} % sát thương)</h3>
        ${nx ? btn("weapon", `⏫ Rèn lên ${GRADE_VI[S.weapon.grade + 1]} (${costTxt(nx)})`, !ok) : "Đã là Cực phẩm"}
        <div style="margin:8px 0">Lỗ khắc: ${S.weapon.sockets.map((s, i) => s ? `<span style="margin-right:8px">${GEMS[s.split(":")[0]].icon} ${GEMS[s.split(":")[0]].vi} ${s.split(":")[1]} ${btn("unsock:" + i, `Tháo (${50 * +s.split(":")[1]}💰)`)}</span>` : `<span style="margin-right:8px">⬚ trống</span>`).join("")}</div>
        <h3 style="margin:8px 0 4px">Ngọc trong túi</h3>${gems.map(([k, n]) => { const [t, l] = k.split(":"), G = GEMS[t]; return `<div>${G.icon} ${G.vi} cấp ${l} x${n} <small style="opacity:.75">(${G.text(G.v[l - 1])})</small> ${btn("sock:" + k, "Khắc")} ${+l < 5 ? btn("merge:" + k, "Ghép 3 -> 1", n < 3) : ""}</div>`; }).join("") || "<i>chưa có ngọc - hạ quái, trùm, mở rương cổ</i>"}`;
    }
    if (tab === "army") {
      const nx = SOLDIER_TIERS[S.tier + 1], n = soldiers().length;
      return `<div>Bậc lính hiện tại: <b>${SOLDIER_TIERS[S.tier].vi}</b> (chỉ số như quái thường ${stageName(SOLDIER_TIERS[S.tier].L)}) · ${n} lính đang ở map này</div>
        <table style="margin-top:6px">${SOLDIER_TIERS.map((T, i) => row(`${i <= S.tier ? "✅" : "🔒"} ${T.vi}`, `tướng đạt ${stageName(T.need)} · ${i ? costTxt(T.cost) + " / lính" : "mặc định"}`)).join("")}</table>
        ${nx ? btn("tier", `⏫ Nâng toàn quân lên ${nx.vi} (${costTxt(Object.fromEntries(Object.entries(nx.cost).map(([k, v]) => [k, v * Math.max(1, n)])))})`, S.L < nx.need || !hasBuilding("barracks")) : "Đã là Thần vệ"}
        <div style="opacity:.75;margin-top:6px">Lính luyện sau này ra luôn ở bậc mới. Cần trại lính trong làng.</div>`;
    }
    if (tab === "bounty") {
      const B = S.bounty;
      if (!B) return "<i>Chưa có truy nã</i>";
      return `<div>Đổi truy nã sau ${Math.ceil(B.left / 60)} phút${B.map !== map ? " · (truy nã của map khác - qua đó mới làm được)" : ""}</div>
        ${B.list.map((b) => `<div style="margin:6px 0;padding:6px 8px;border-radius:8px;background:#ffffff10;${b.done ? "opacity:.5" : ""}">${b.done ? "✅" : "🎯"} ${b.kind === "kill" ? `Hạ ${b.need} ${b.vi} (${b.have}/${b.need})` : `Dẹp ${b.camp} (khoảng ${b.at.join(", ")})`}
          <br><small>Thưởng: ${b.xp} tu vi · ${b.gold} 💰${b.gem ? " · 💎 ngọc" : ""}</small></div>`).join("")}`;
    }
    if (tab === "log") return S.log.map((l) => { const d = new Date(l.t); return `<div><small style="opacity:.6">${d.getHours()}:${String(d.getMinutes()).padStart(2, "0")} ${d.getDate()}/${d.getMonth() + 1}</small> ${l.text}</div>`; }).join("") || "<i>Chưa có gì</i>";
    return "";
  }
  // ---------- ĐẠO ĐIỂM: cộng tự do vào chiêu + chỉ số gốc (daodiem.js) ----------
  const daoOf = (H) => (H && DAO[H.kind] ? (S.dao[H.kind] ??= daoBlank()) : null);
  const daoLeft = (H) => { const d = daoOf(H); return d ? daoPoints(S.L, S.daoBonus) - daoSpent(d) : 0; };
  const RESET_COST = () => ({ gold: 150 + 30 * S.L, spirit: 10 + 2 * S.L });
  const fxTxt = (k, big) => `<b>${FX_VI[k][0]}${big ? "+" : ""}</b> <span style="opacity:.75">(${FX_VI[k][1]}${big ? ", mạnh hơn" : ""})</span>`;
  function daoBody(H) {
    const d = daoOf(H); if (!d) return "<i>Chọn 1 tướng (nhập vai V) để cộng Đạo Điểm</i>";
    const kit = DAO[H.kind], left = daoLeft(H), names = Object.fromEntries((H.S?.list ?? []).map((x) => [x.key, x.name.replace(/^Thần · /, "")]));
    // 25 ô chia 5 cụm (5 tầng lớn), cụm đã đạt tô màu riêng của tầng lớn
    const pips = (n, h = 9) => BIG.map((nm, g) => `<span title="${nm}" style="display:inline-flex;gap:2px;margin-right:6px">${Array.from({ length: 5 }, (_, i) => { const on = g * 5 + i < n;
      return `<span style="display:inline-block;width:9px;height:${h}px;border-radius:2px;background:${on ? BIG_COLOR[g] : "#ffffff1f"}"></span>`; }).join("")}</span>`).join("");
    const plus = (id, lv) => lv >= TRACK_MAX ? "" : btn(id, `＋ ${costOf(lv + 1)}☯`, left < costOf(lv + 1));
    const card = (tr) => {
      const T = kit[tr], lv = d.t[tr] ?? 0, tier = tierOf(lv), br = d.br[tr], base = tr === "N" ? T.name : `${T.name.split("·")[0]}· ${names[tr] ?? T.name.split("· ")[1]}`;
      const nm = tier >= 5 ? base.replace(/· /, "· Thần · ") : base, cnt = lv ? (lv - 1) % 5 + 1 : 0;
      let next;
      if (lv >= TRACK_MAX) next = `<div style="color:#ffd166">✦ Viên Mãn - đã đủ 25 tầng</div>`;
      else if (lv === BRANCH_LV - 1) next = `<div style="margin-top:4px">Tầng ${BRANCH_LV} - vào <b style="color:${BIG_COLOR[2]}">Đại Thành</b>, chọn 1 nhánh (${costOf(BRANCH_LV)}☯, không đổi được trừ khi tẩy điểm):</div>
        <div style="display:flex;gap:6px;margin-top:4px">${["A", "B"].map((b) => { const no = left < costOf(BRANCH_LV);
          return `<button data-a="db:${tr}:${b}" ${no ? "disabled" : ""} style="flex:1;text-align:left;padding:6px 8px;border-radius:8px;border:1px solid #c9a6ff66;background:${no ? "#333" : "#2a1a48"};color:#fff;cursor:${no ? "default" : "pointer"}"><b>${T[b].vi}</b><br><small style="opacity:.8">${T[b].desc}</small></button>`; }).join("")}</div>`;
      else { const nl = lv + 1, nt = tierOf(nl), enter = nl % 5 === 1;
        next = `<div style="opacity:.85">Tầng ${nl}: +8 % sát thương, hồi chiêu x0,97${enter ? ` · <b style="color:${BIG_COLOR[nt - 1]}">vào ${BIG[nt - 1]}</b>: ${BIG_DESC[nt - 1]}${nt === 2 ? ` (${fxTxt(T.lv3)})` : ""}` : ""}</div>`; }
      const now = lv ? `<div style="font-size:12px;opacity:.9;margin-top:2px">Hiện tại: <b style="color:${BIG_COLOR[tier - 1]}">${BIG[tier - 1]} ${cnt}/5</b> · sát thương x${(1 + 0.08 * lv).toFixed(2)}, hồi chiêu x${Math.pow(0.97, lv).toFixed(2)}${tier >= 2 ? ` · ${fxTxt(T.lv3)}` : ""}${lv >= BRANCH_LV && br ? ` · nhánh <b>${T[br].vi}</b>` : ""}${tier >= 4 ? " · dư chấn 50 %" : ""}${tier >= 5 ? " · bóng ảnh 60 %" : ""}</div>` : "";
      return `<div style="padding:8px 10px;margin:6px 0;border-radius:10px;background:#ffffff0d;border:1px solid ${tier ? BIG_COLOR[tier - 1] + "55" : "#ffffff14"}">
        <div style="display:flex;align-items:center;gap:8px"><b style="flex:1">${nm}</b><small style="width:52px;text-align:right">${lv}/25</small>${lv === BRANCH_LV - 1 ? "" : plus("dt:" + tr, lv)}</div>
        <div style="margin-top:4px">${pips(lv)}</div>${now}
        <div style="font-size:12px;margin-top:3px">${next}</div></div>`;
    };
    const stat = (k) => { const Sx = STATS[k], n = d.st[k] ?? 0;
      return `<div style="margin:6px 0;padding:6px 10px;border-radius:10px;background:#ffffff08"><div style="display:flex;align-items:center;gap:8px"><span style="width:110px">${Sx.icon} <b>${Sx.vi}</b></span><span style="flex:1">${pips(n, 7)}</span><small style="width:42px;text-align:right">${n}/25</small>${plus("ds:" + k, n)}</div>
        <div style="font-size:12px;opacity:.8;margin-top:2px">${Sx.desc} · ${Sx.mile}</div></div>`; };
    return `<div style="display:flex;align-items:center;gap:10px;margin-bottom:6px"><span style="font-size:15px">${H.kit.icon} <b>${H.kit.short}</b></span>
        <span style="flex:1">Đạo Điểm còn: <b style="font-size:18px;color:${left ? "#ffd166" : "#aaa"}">${left}</b> / ${daoPoints(S.L, S.daoBonus)} <small style="opacity:.7">(4 / bậc cảnh giới · +1 mỗi trại dẹp, mỗi truy nã xong: ${S.daoBonus} · mỗi tướng cộng riêng)</small></span>
        ${btn("dreset", `♻️ Tẩy điểm (${costTxt(RESET_COST())})`, daoSpent(d) === 0)}</div>
      <div style="opacity:.75;font-size:12px">Mỗi chiêu 25 tầng = 5 tầng lớn: ${BIG.map((b, i) => `<b style="color:${BIG_COLOR[i]}">${b}</b>`).join(" → ")} · giá 1 tầng: 1☯ (tầng 1-10), 2☯ (11-20), 3☯ (21-25)</div>
      <h3 style="margin:8px 0 2px">Chiêu thức</h3>
      ${Object.keys(kit).map(card).join("")}
      <h3 style="margin:10px 0 2px">Chỉ số gốc</h3>${Object.keys(STATS).map(stat).join("")}`;
  }
  function daoAct(k, x, y) {
    const H = hero(), d = daoOf(H); if (!d) return;
    if (k === "dreset") { if (!pay(RESET_COST())) return notify("Không đủ vàng / linh thạch để tẩy điểm"); Object.assign(d, daoBlank()); notify("♻️ Đã tẩy Đạo Điểm - cộng lại tự do"); }
    else {
      const lv = k === "ds" ? d.st[x] ?? 0 : d.t[x] ?? 0, need = costOf(lv + 1);
      if (lv >= (k === "ds" ? STAT_MAX : TRACK_MAX)) return;
      if (daoLeft(H) < need) return notify(`Cần ${need} Đạo Điểm - lên bậc cảnh giới, dẹp trại, làm truy nã để có thêm`);
      const T = DAO[H.kind][x];
      if (k === "dt") { if (lv + 1 === BRANCH_LV) return; d.t[x] = lv + 1;
        if ((lv + 1) % 5 === 1 && lv > 0) { const t = tierOf(lv + 1); notify(`✦ ${T.name}: vào ${BIG[t - 1]}${t === 2 ? ` - mở ${FX_VI[T.lv3][0]}` : ""}`); } }
      else if (k === "db") { if (lv !== BRANCH_LV - 1) return; d.t[x] = BRANCH_LV; d.br[x] = y; notify(`🌟 ${T.name}: Đại Thành -> ${T[y].vi}`); }
      else if (k === "ds") { d.st[x] = lv + 1; if ((lv + 1) % 5 === 0) notify(`✦ ${STATS[x].vi} đạt mốc ${lv + 1}`); }
    }
    S.daoV++; apply(); save();
  }
  function drawPanel() {
    if (panel.style.display === "none") return;
    panel.innerHTML = `<div style="display:flex;gap:4px;flex-wrap:wrap;margin-bottom:10px">${TABS.map(([k, v]) => `<button data-t="${k}" style="padding:5px 10px;border-radius:8px;border:0;background:${k === tab ? "#c9a6ff" : "#ffffff1c"};color:${k === tab ? "#1d1230" : "#fff"};font:600 13px sans-serif;cursor:pointer">${v}</button>`).join("")}<span style="flex:1"></span><button data-x style="border:0;background:none;color:#fff;font-size:20px;cursor:pointer">✖</button></div>${body()}`;
  }
  panel.addEventListener("pointerdown", (e) => e.stopPropagation());
  panel.addEventListener("click", (e) => {
    e.stopPropagation();
    const t = e.target.closest("[data-t]"); if (t) { tab = t.dataset.t; drawPanel(); return; }
    if (e.target.closest("[data-x]")) { toggle(false); return; }
    const a = e.target.closest("[data-a]")?.dataset.a; if (!a) return;
    const [k, x, y] = a.split(":");
    if (k === "break") breakthrough();
    else if (k === "use") usePill(x, +y);
    else if (k === "craft") craft(x);
    else if (k === "furnace") upFurnace();
    else if (k === "weapon") upWeapon();
    else if (k === "sock") socket(`${x}:${y}`);
    else if (k === "unsock") unsocket(+x);
    else if (k === "merge") merge(`${x}:${y}`);
    else if (k === "tier") upTier();
    else if (k === "dt" || k === "db" || k === "ds" || k === "dreset") daoAct(k, x, y);
    drawHud(); drawPanel();
  });
  function toggle(on = panel.style.display === "none") { panel.style.display = on ? "block" : "none"; if (on) drawPanel(); }
  // phím C: ở góc nhập vai (hero_unit.js chuyển cho party.onKeyC; đang cưỡi thú thì C = hạ thấp) · góc RTS: bấm khung cảnh giới dưới trái (C ở RTS là phím xây nhà)
  if (party) party.onKeyC = () => toggle();
  window.addEventListener("keydown", (e) => { if (e.code === "Escape" && panel.style.display !== "none") { toggle(false); e.stopImmediatePropagation(); } }, true);

  // cưỡi phượng hoàng (chọn đầu ván): 20 phút chơi rụng 1 Phượng Hoàng Vũ
  let RIDE_PHX = false; try { RIDE_PHX = JSON.parse(localStorage.getItem("game-pick") || "null")?.mount === "phoenix"; } catch { /* bỏ qua */ }

  // ---------- mỗi khung ----------
  let acc = 0, acc2 = 0;
  stage.onFrame((dt) => {
    if (!(dt > 0)) return;
    dt = Math.min(dt, 0.1);
    S.play += dt;
    tribStep(dt); stepBurns(dt); stepPickups(dt); stepTags();
    if (S.injT > 0 && (S.injT -= dt) <= 0) { S.injT = 0; apply(); notify("💪 Hết trọng thương"); }
    if (S.buffT > 0 && (S.buffT -= dt) <= 0) { S.buffT = 0; apply(); }
    if (RIDE_PHX && (S.timers.feather = (S.timers.feather ?? 1200) - dt) <= 0) { S.timers.feather = 1200; addItem("phuongvu", 1, "phượng hoàng của mình rụng lông"); }
    if ((acc += dt) >= 0.5) {
      acc = 0; apply(); applySoldiers(); drawHud();
      if (!S.bounty || (S.bounty.left -= 0.5) <= 0 || (S.bounty.map === map && S.bounty.list.every((b) => b.done))) { if (camps().length) newBounty(); }
    }
    if ((acc2 += dt) >= 1) { acc2 = 0; stepWarn(); if (panel.style.display !== "none" && tab === "me") drawPanel(); save(); }
  });
  addEventListener("beforeunload", save);
  drawHud();

  const api = {
    get state() { return S; }, gain, addItem, addGem, addPill, chest, dropAt, apply, save, toggle, breakthrough, stats,
    get bounty() { return S.bounty?.map === map ? S.bounty : null; }, camps,             // truy nã của map này (bảng nhiệm vụ questlog.js đọc)
    openTab(t) { tab = t; toggle(true); },                                              // mở bảng nhân vật ở 1 tab (vd "bounty")
    get L() { return S.L; }, get xpNeed() { return xpNeed(S.L); },
    // vũ khí chợ: ownArm(id) đã mua chưa · addArm(id) thêm (đã trả tiền) · equipArm(kind, id | null) cầm / về vũ khí gốc · armOf(kind)
    ownArm: (id) => S.arms.own.includes(id), addArm(id) { if (!S.arms.own.includes(id)) S.arms.own.push(id); save(); },
    equipArm(kind, id) { S.arms.eq[kind] = id && S.arms.own.includes(id) ? id : null; apply(); save(); }, armOf: (kind) => S.arms.eq[kind] ?? null,
    upWeapon, get weapon() { return S.weapon; }, weaponUpCost: () => WEAPON_UP[S.weapon.grade + 1] ?? null, gradeVi: (g) => GRADE_VI[g], costTxt,   // thợ rèn ở chợ (market.js)
    setL(L) { S.L = Math.max(0, Math.min(20, L)); S.xp = 0; apply(); save(); drawHud(); },   // chạy thử
  };
  if (party) party.rpg = api;                                         // khung tướng điện thoại (touch.js) đọc cảnh giới, tu vi
  return api;
}
