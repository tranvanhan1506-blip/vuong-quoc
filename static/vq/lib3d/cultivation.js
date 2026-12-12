// Tu tiên cho anh hùng (kiểu Phàm Nhân Tu Tiên): cảnh giới, tu vi, bình cảnh, đan dược, thiên kiếp, bế quan, pháp bảo.
//   Cảnh giới: Luyện Khí tầng 1–9 → Trúc Cơ → Kết Đan → Nguyên Anh → Hóa Thần (mỗi cảnh giới từ Trúc Cơ: sơ / trung / hậu kỳ) = 21 bậc (stage 0..20)
//   Tu vi cần cho mỗi bậc tăng ~32% / bậc (càng về sau càng khó). Lên cảnh giới lớn: máu + sức đánh x1,5; trong 1 cảnh giới mỗi bậc +6%.
//   Bình cảnh: hết Luyện Khí / Trúc Cơ / Kết Đan / Nguyên Anh thì kẹt, phải uống đan để đột phá (có thể thất bại: bị thương, mất 30% tu vi).
//     Đột phá lên Nguyên Anh / Hóa Thần: THIÊN KIẾP - sét đánh 30 giây (có vòng đỏ báo trước, chạy né được), đồng đội đứng gần cũng bị đánh.
//   Đan dược (Luyện Đan Phòng): Tụ Khí Đan (+tu vi), Trúc Cơ Đan, Kết Kim Đan, Nguyên Anh Đan, Hóa Thần Đan - từ linh thảo 🌿 + linh thạch 💎
//   Pháp bảo (Luyện Khí Các): phi kiếm, hồ lô lửa, khiên linh quang, chuông trấn hồn - 4 phẩm (hạ, trung, thượng, cực), luyện lên phẩm bằng linh thạch
//   Bế quan: anh hùng ngồi thiền cạnh nhà chính, tốn linh thạch, tăng tu vi đều đều (bị đánh hoặc ra lệnh khác thì dừng)
//
//   const cult = createCultivation({ owner, units, combat, fx, heightAt, bank, build, onEvent, onSound, onStage, hallPos, ai })
//     cult.gain(h, n)            -> cộng tu vi (dừng ở bình cảnh) · cult.canBreak(h) · cult.breakthrough(h)
//     cult.commands(h)           -> nút lệnh cho anh hùng (đột phá, bế quan, uống đan, pháp bảo) · cult.info(h) -> HTML
//     cult.buildingMenu(b)       -> nút lệnh Luyện Đan Phòng / Luyện Khí Các · cult.describe(b) -> hàng chờ
//     cult.update(dt, heroes)    -> hàng chờ luyện đan / rèn, bế quan, thiên kiếp, pháp bảo tự ra tay
//     cult.inv = { pills: { truco: 1, ... }, arts: [{ type, grade }] } · cult.save() / cult.load(d)
//   Mỗi anh hùng h: h.stage (0..20), h.xp, h.art ({ type, grade } | null), h.fails (số lần đột phá hỏng - lần sau dễ hơn)
import { THREE } from "../../lib3d/core.js";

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
const SUBS = ["sơ kỳ", "trung kỳ", "hậu kỳ"];
export const MAX_STAGE = 29;
export const realmOf = (s) => { for (let i = REALMS.length - 1; i >= 0; i--) if (s >= REALMS[i].from) return i; return 0; };
export function stageName(s, short = false) {
  const r = realmOf(s), R = REALMS[r], k = s - R.from;
  if (r === 0) return short ? `LK ${k + 1}` : `Luyện Khí tầng ${k + 1}`;
  return short ? `${R.sh ?? R.vi.split(" ").map((w) => w[0]).join("")} ${["sơ", "trung", "hậu"][k]}` : `${R.vi} ${SUBS[k]}`;
}
export const xpNeed = (s) => Math.round(40 * 1.32 ** s);
export const statMul = (s) => { const r = realmOf(s); return 1.5 ** r * (1 + 0.06 * (s - REALMS[r].from)); };
// bình cảnh: bậc cuối của mỗi cảnh giới -> cần đan để lên cảnh giới sau
export const BOTTLENECK = {
  8: { pill: "truco", to: "Trúc Cơ", chance: 0.6 },
  11: { pill: "kimdan", to: "Kết Đan", chance: 0.5 },
  14: { pill: "nguyenanh", to: "Nguyên Anh", chance: 0.45, trib: true },
  17: { pill: "hoathan", to: "Hóa Thần", chance: 0.4, trib: true },
  20: { pill: "luyenhu", to: "Luyện Hư", chance: 0.35, trib: true },
  23: { pill: "hopthe", to: "Hợp Thể", chance: 0.3, trib: true },
  26: { pill: "daithua", to: "Đại Thừa", chance: 0.25, trib: true },
};
export const PILLS = {
  tukhi:     { vi: "Tụ Khí Đan", icon: "🔵", color: 0x4cc9f0, cost: { herb: 2, spirit: 10 }, time: 15, tip: "Uống: +30% tu vi bậc hiện tại (không phá được bình cảnh)" },
  truco:     { vi: "Trúc Cơ Đan", icon: "🟢", color: 0x52b788, cost: { herb: 4, spirit: 40 }, time: 30, req: 2, tip: "Đột phá Luyện Khí tầng 9 → Trúc Cơ" },
  kimdan:    { vi: "Kết Kim Đan", icon: "🟡", color: 0xffd166, cost: { herb: 8, spirit: 120 }, time: 45, req: 3, tip: "Đột phá Trúc Cơ hậu kỳ → Kết Đan" },
  nguyenanh: { vi: "Nguyên Anh Đan", icon: "🟠", color: 0xf4a261, cost: { herb: 14, spirit: 300 }, time: 60, req: 4, tip: "Đột phá Kết Đan hậu kỳ → Nguyên Anh (phải qua thiên kiếp)" },
  hoathan:   { vi: "Hóa Thần Đan", icon: "🟣", color: 0xc77dff, cost: { herb: 22, spirit: 700 }, time: 80, req: 5, tip: "Đột phá Nguyên Anh hậu kỳ → Hóa Thần (phải qua thiên kiếp)" },
  luyenhu:   { vi: "Luyện Hư Đan", icon: "🔷", color: 0x7ee8fa, cost: { herb: 32, spirit: 1300 }, time: 95, req: 5, tip: "Đột phá Hóa Thần hậu kỳ → Luyện Hư (phải qua thiên kiếp)" },
  hopthe:    { vi: "Hợp Thể Đan", icon: "💠", color: 0x9dffb0, cost: { herb: 45, spirit: 2200 }, time: 110, req: 5, tip: "Đột phá Luyện Hư hậu kỳ → Hợp Thể (phải qua thiên kiếp)" },
  daithua:   { vi: "Đại Thừa Đan", icon: "🌟", color: 0xffe27a, cost: { herb: 60, spirit: 3500 }, time: 130, req: 5, tip: "Đột phá Hợp Thể hậu kỳ → Đại Thừa (phải qua thiên kiếp)" },
};
export const ARTIFACTS = {
  sword:  { vi: "Phi kiếm", icon: "🗡️", color: 0x8be9fd, cost: { spirit: 60, gold: 120 }, tip: "Kiếm bay quanh người, tự lao chém kẻ địch gần nhất" },
  gourd:  { vi: "Hồ lô lửa", icon: "🏺", color: 0xff7b25, cost: { spirit: 60, gold: 100, wood: 60 }, tip: "Tự phun cầu lửa nổ cả vùng nhỏ" },
  shield: { vi: "Khiên linh quang", icon: "🔰", color: 0x9be7ff, cost: { spirit: 50, stone: 150 }, tip: "Lớp khiên sáng đỡ đòn, đứng yên một lúc thì tự hồi" },
  bell:   { vi: "Chuông trấn hồn", icon: "🔔", color: 0xffd166, cost: { spirit: 70, gold: 80, stone: 60 }, tip: "Thỉnh thoảng rung chuông làm choáng kẻ địch quanh mình" },
};
export const GRADES = ["Hạ phẩm", "Trung phẩm", "Thượng phẩm", "Cực phẩm"];
const refineCost = (g) => ({ spirit: 80 * (g + 1) ** 2, gold: 60 * (g + 1) });
const FORGE_TIME = 40;

export function createCultivation({ owner = "player", units, combat, fx, heightAt, bank, build, onEvent = null, onSound = null, onStage = null, hallPos = null, ai = false, maxStage = null }) {
  // maxStage(): trần cảnh giới (vd tộc máy không vượt tướng người chơi quá 1 cảnh giới) - tới trần thì tu vi đứng lại, không đột phá
  const lim = () => Math.min(MAX_STAGE, maxStage?.() ?? MAX_STAGE);
  const inv = { pills: {}, arts: [] };
  const V = new THREE.Vector3();
  const say = (s, type) => onEvent && !ai && onEvent(s, type);
  const snd = (name, p, k = 1) => onSound && onSound(name, p, k);
  const alive = (o) => o && !o.dead && !o.inside;
  const near = (p, r, pick) => units.list.filter((o) => pick(o) && Math.hypot(o.root.position.x - p.x, o.root.position.z - p.z) - o.r < r);
  const hostile = (o) => alive(o) && o.owner !== owner && o.owner !== "wild" && o.kind !== "building" && o.root.visible !== false;
  const foes = (p, r) => near(p, r, (o) => hostile(o) || (alive(o) && o.owner === "wild" && o.target?.owner === owner));
  const pop = (u, text, color) => { const P = u.root.position; combat.popText(V.set(P.x, (u.ground ?? P.y) + (u.air ?? 0) + (u.h ?? 2) + 1.4, P.z), text, color, 0.07); };

  // ---------- tu vi ----------
  const atCap = (h) => h.stage >= MAX_STAGE || (BOTTLENECK[h.stage] && h.xp >= xpNeed(h.stage));
  function gain(h, n) {
    if (h.deadT > 0 || h.stage >= MAX_STAGE || h.trib) return;
    h.xp += n * (ai ? 0.6 : 1);                                    // tộc máy tu chậm hơn
    const L = lim();
    if (h.stage >= L) { h.xp = Math.min(h.xp, Math.floor(xpNeed(h.stage) * 0.99)); return; }
    while (h.stage < L && h.xp >= xpNeed(h.stage) && !BOTTLENECK[h.stage]) {
      h.xp -= xpNeed(h.stage);
      h.stage++;
      levelFx(h, false);
    }
    if (h.stage >= L) h.xp = Math.min(h.xp, Math.floor(xpNeed(h.stage) * 0.99));
    if (BOTTLENECK[h.stage] && h.xp >= xpNeed(h.stage)) {
      h.xp = xpNeed(h.stage);
      if (!h.capSaid) { h.capSaid = true; say(`🧱 ${h.H.vi} chạm bình cảnh ${stageName(h.stage)} - cần ${PILLS[BOTTLENECK[h.stage].pill].vi} để đột phá lên ${BOTTLENECK[h.stage].to}`, "warn"); }
    }
    if (h.stage >= MAX_STAGE) h.xp = 0;
  }
  function levelFx(h, big) {
    onStage && onStage(h);
    const P = h.u.root.position, col = REALMS[realmOf(h.stage)].color;
    fx.column(P, new THREE.Color(col).getHex(), big ? 14 : 8, big ? 2.2 : 1.6);
    fx.ring(P, big ? 12 : 6, new THREE.Color(col).getHex(), 1);
    snd("levelUp", P, big ? 1.6 : 1.2);
    pop(h.u, stageName(h.stage) + "!", col);
    if (big) say(`🌟 ${h.H.vi} đột phá thành công: ${stageName(h.stage)}! Sức mạnh tăng vọt`);
    else if (!ai) say(`⭐ ${h.H.vi} lên ${stageName(h.stage)}`);
  }
  const canBreak = (h) => !!BOTTLENECK[h.stage] && h.xp >= xpNeed(h.stage) && !h.trib && h.stage < lim();
  const chanceOf = (h) => Math.min(0.95, BOTTLENECK[h.stage].chance + 0.12 * (h.fails ?? 0));
  function breakthrough(h) {
    if (!canBreak(h) || !alive(h.u)) return false;
    const B = BOTTLENECK[h.stage];
    if (!ai) {
      if (!(inv.pills[B.pill] > 0)) { say(`⚗️ Chưa có ${PILLS[B.pill].vi} - luyện ở Luyện Đan Phòng`, "warn"); snd("deny", h.u.root.position, 3); return false; }
      inv.pills[B.pill]--;
    }
    if (B.trib) { startTrib(h); return true; }
    finishBreak(h, Math.random() < chanceOf(h));
    return true;
  }
  function finishBreak(h, ok) {
    const B = BOTTLENECK[h.stage];
    if (ok) {
      h.xp = 0; h.stage++; h.fails = 0; h.capSaid = false;
      levelFx(h, true);
    } else {
      h.fails = (h.fails ?? 0) + 1;
      h.xp = Math.round(xpNeed(h.stage) * 0.7);
      h.capSaid = false;
      if (alive(h.u)) { h.u.hp = Math.max(1, h.u.hp * 0.5); pop(h.u, "Tẩu hoả!", "#ff6b6b"); fx.burst(h.u.root.position.clone().setY((h.u.ground ?? 0) + 1.5), 3, 0x7b2cbf); }
      say(`💥 ${h.H.vi} đột phá ${B.to} thất bại - bị thương, mất 30% tu vi. Lần sau dễ hơn (${Math.round(chanceOf(h) * 100)}%)`, "warn");
    }
  }

  // ---------- thiên kiếp ----------
  function startTrib(h) {
    h.trib = { t: 0, dur: 30, next: 2, hits: 0 };
    h.u.path = []; h.u.target = null;
    fx.storm(h.u.root.position, 14, 31, 0x3c3c5a);
    snd("alarm", h.u.root.position, 1);
    say(`⛈️ THIÊN KIẾP giáng xuống ${h.H.vi}! Sống sót 30 giây để lên ${BOTTLENECK[h.stage].to} - chạy né vòng đỏ, đồng đội tránh xa!`, "warn");
  }
  function tribUpdate(h, dt) {
    const T = h.trib, u = h.u;
    if (!alive(u)) {                                                 // chết giữa thiên kiếp: hỏng
      h.trib = null;
      h.fails = (h.fails ?? 0) + 1;
      h.xp = Math.round(xpNeed(h.stage) * 0.6);
      say(`☠️ ${h.H.vi} không qua được thiên kiếp - mất 40% tu vi`, "warn");
      return;
    }
    T.t += dt;
    if ((T.next -= dt) <= 0 && T.t < T.dur - 1) {
      T.next = 1.2 + Math.random() * 1.2 - T.t / T.dur * 0.6;        // càng về cuối sét càng dày
      const P = u.root.position, p = new THREE.Vector3(P.x + (Math.random() - 0.5) * 3, 0, P.z + (Math.random() - 0.5) * 3);
      const r = 3.2;
      fx.warn(p, r, 1.0, 0x9d4edd);
      T.pending ??= [];
      T.pending.push({ t: 1.0, p, r });
    }
    for (let i = (T.pending?.length ?? 0) - 1; i >= 0; i--) {
      const q = T.pending[i];
      if ((q.t -= dt) > 0) continue;
      T.pending.splice(i, 1);
      fx.bolt(q.p, 0xd0bfff);
      snd("thunder", q.p, 1.5);
      const dmg = u.maxHp * (0.1 + T.t / T.dur * 0.08);
      units.list.forEach((o) => {
        if (!alive(o) || o.kind === "building") return;
        const d = Math.hypot(o.root.position.x - q.p.x, o.root.position.z - q.p.z) - o.r;
        if (d < q.r) { o.shieldHp = 0; combat.hit(o, o === u ? dmg : dmg * 0.6); if (o === u) T.hits++; }
      });
    }
    if (T.t >= T.dur) { h.trib = null; finishBreak(h, true); say(`🌩️ ${h.H.vi} vượt qua thiên kiếp (trúng ${T.hits} tia sét)!`); }
  }

  // ---------- bế quan ----------
  const hallNear = (h) => { const c = hallPos && hallPos(); return c && Math.hypot(h.u.root.position.x - c.x, h.u.root.position.z - c.z) < 30; };
  function meditate(h, on = !h.med) {
    if (on) {
      if (!hallNear(h)) { say(`🧘 ${h.H.vi}: phải về gần nhà chính mới bế quan được`, "warn"); return false; }
      if (atCap(h)) { say(`🧱 ${h.H.vi} đã chạm bình cảnh - bế quan không tăng thêm, cần đột phá`, "warn"); return false; }
      if (bank.has("spirit") < 1) { say("💎 Không đủ linh thạch để bế quan", "warn"); return false; }
      h.med = { t: 0, x: h.u.root.position.x, z: h.u.root.position.z, hp: h.u.hp };
      h.u.path = []; h.u.target = null;
      h.medFx = fx.aura(h.u.root, 2.2, 0xb388ff, 1e9);
      say(`🧘 ${h.H.vi} bắt đầu bế quan (tốn 💎 1 mỗi giây)`);
    } else if (h.med) {
      h.med = null; h.medFx?.stop(); h.medFx = null;
    }
    return true;
  }
  function medUpdate(h, dt) {
    const u = h.u, M = h.med;
    if (!alive(u) || u.path.length || u.target || u.hp < M.hp - 1 || Math.hypot(u.root.position.x - M.x, u.root.position.z - M.z) > 1.5) { meditate(h, false); return; }
    M.hp = u.hp;
    u.obj.userData.setPose?.("sit");
    M.t += dt;
    if (M.t >= 1) {
      M.t -= 1;
      if (!bank.pay({ spirit: 1 })) { meditate(h, false); return; }
      gain(h, xpNeed(h.stage) * 0.018 * (ai ? 1 / 0.6 : 1));
      if (atCap(h)) meditate(h, false);
    }
  }
  function usePill(h, key) {
    if (!(inv.pills[key] > 0)) return false;
    if (key === "tukhi") {
      if (atCap(h)) { say("🧱 Đang ở bình cảnh - Tụ Khí Đan không giúp được, cần đột phá", "warn"); return false; }
      inv.pills[key]--;
      gain(h, xpNeed(h.stage) * 0.3);
      fx.column(h.u.root.position, PILLS.tukhi.color, 5, 1);
      snd("heal", h.u.root.position);
      return true;
    }
    return false;
  }

  // ---------- pháp bảo ----------
  function equip(h, i) {
    const a = inv.arts[i];
    if (!a) return false;
    inv.arts.splice(i, 1);
    if (h.art) inv.arts.push(h.art);
    h.art = a;
    h.artT = 1;
    setupArt(h);
    say(`${ARTIFACTS[a.type].icon} ${h.H.vi} luyện hoá ${GRADES[a.grade]} ${ARTIFACTS[a.type].vi}`);
    return true;
  }
  function unequip(h) { if (!h.art) return; inv.arts.push(h.art); h.art = null; setupArt(h); }
  function refine(h) {
    const a = h.art;
    if (!a || a.grade >= GRADES.length - 1) return false;
    const c = refineCost(a.grade);
    if (!bank.pay(c)) return false;
    a.grade++;
    setupArt(h);
    fx.column(h.u.root.position, ARTIFACTS[a.type].color, 6, 1.2);
    snd("levelUp", h.u.root.position, 0.8);
    say(`✨ ${ARTIFACTS[a.type].vi} của ${h.H.vi} lên ${GRADES[a.grade]}`);
    return true;
  }
  // hình pháp bảo đi theo người + chỉ số khiên
  function setupArt(h) {
    h.artFx?.stop(); h.artFx = null;
    const u = h.u;
    if (!u || u.dead) return;
    u.shieldMax = 0;
    if (!h.art) { u.shieldHp = 0; return; }
    const A = ARTIFACTS[h.art.type], g = h.art.grade;
    if (h.art.type === "sword") h.artFx = fx.blades(u.root, 1.6 + u.r, 2 + g, 1e9, A.color, (u.h ?? 2) * 0.75);
    if (h.art.type === "shield") { u.shieldMax = Math.round((120 + 110 * g) * statMul(h.stage)); u.shieldHp = u.shieldMax; h.artFx = fx.shield(u.root, u.r + 1.4, 1e9, A.color); }
    if (h.art.type === "gourd" || h.art.type === "bell") h.artFx = fx.aura(u.root, u.r + 0.9, A.color, 1e9);
  }
  function artUpdate(h, dt) {
    const u = h.u, a = h.art;
    if (!a || !alive(u)) return;
    const g = a.grade, mul = statMul(h.stage);
    if (a.type === "shield") {                                       // yên 6 giây thì khiên hồi
      u.calmT = (u.calmT ?? 0) + dt;
      if (u.calmT > 6 && u.shieldHp < u.shieldMax) u.shieldHp = Math.min(u.shieldMax, u.shieldHp + u.shieldMax * 0.2 * dt);
      return;
    }
    if ((h.artT -= dt) > 0) return;
    const P = u.root.position;
    if (a.type === "sword") {
      h.artT = 3.2 - 0.45 * g;
      const tg = nearest(P, 16);
      if (!tg) { h.artT = 0.6; return; }
      const from = P.clone().setY((u.ground ?? P.y) + (u.air ?? 0) + (u.h ?? 2)), to = tg.root.position.clone().setY((tg.ground ?? tg.root.position.y) + (tg.air ?? 0) + (tg.h ?? 1.2) * 0.6);
      fx.sword(from, to, 0.35, { color: ARTIFACTS.sword.color, onHit: () => { if (alive(tg)) combat.hit(tg, (28 + 24 * g) * mul, u); } });
      snd("pierce", P, 0.6);
    } else if (a.type === "gourd") {
      h.artT = 4.2 - 0.5 * g;
      const tg = nearest(P, 18);
      if (!tg) { h.artT = 0.6; return; }
      const from = P.clone().setY((u.ground ?? P.y) + (u.air ?? 0) + (u.h ?? 2) + 0.5), to = tg.root.position.clone();
      to.y = heightAt(to.x, to.z);
      fx.ball(from, to, 0.7, { kind: "fire", size: 0.45 + g * 0.08, arc: 2, onHit: (q) => {
        fx.burst(q.clone().setY(q.y + 1), 3 + g * 0.4, 0xff8a2a);
        foes(q, 3 + g * 0.4).forEach((o) => combat.hit(o, (34 + 26 * g) * mul, u));
        snd("explosion", q, 0.6);
      } });
    } else if (a.type === "bell") {
      h.artT = 9 - 1.2 * g;
      const list = foes(P, 6 + g);
      if (!list.length) { h.artT = 0.8; return; }
      fx.ring(P, 6 + g, ARTIFACTS.bell.color, 0.8); snd("stun", P, 1);
      list.forEach((o) => { if (o.boss) return; o.stunT = 1.2 + 0.4 * g; o.path = []; fx.stars(o.root, (o.h ?? 1.7) + 0.6 - (o.lift ?? 0), o.stunT); combat.hit(o, (12 + 10 * g) * mul, u); });
    }
  }
  function nearest(p, r) {
    let best = null, bd = r;
    foes(p, r).forEach((o) => { const d = Math.hypot(o.root.position.x - p.x, o.root.position.z - p.z); if (d < bd) { bd = d; best = o; } });
    return best;
  }

  // ---------- Luyện Đan Phòng / Luyện Khí Các ----------
  const isWork = (b) => b.owner === owner && (b.bkey === "alchemy" || b.bkey === "forge");
  function craft(b, kind, key) {
    const T = kind === "pill" ? PILLS[key] : ARTIFACTS[key];
    b.queue ??= [];
    b.custom = true;
    if (b.site) return false;
    if (b.queue.length >= 5) { bank.notify("Hàng chờ đã đầy (5)", "warn"); return false; }
    if (T.req && T.req > build.hallLevel) return false;
    if (!bank.pay(T.cost)) return false;
    b.queue.push({ [kind]: key, t: 0, dur: kind === "pill" ? T.time : FORGE_TIME, cost: T.cost });
    return true;
  }
  function buildingMenu(b) {
    if (!isWork(b)) return null;
    b.custom = true;
    const q = b.queue || [], lockOf = (req) => (b.site ? "Nhà đang xây" : req && req > build.hallLevel ? `Cần nhà chính cấp ${req}` : null);
    if (b.bkey === "alchemy") return Object.entries(PILLS).map(([k, P]) => ({
      id: "pill-" + k, icon: P.icon, label: P.vi, cost: P.cost, tip: P.tip + ` · đang có ${inv.pills[k] ?? 0}`, lock: lockOf(P.req), poor: !bank.can(P.cost),
      badge: (inv.pills[k] ?? 0) || "", progress: q[0]?.pill === k ? q[0].t / q[0].dur : 0, show: () => true, run: () => craft(b, "pill", k),
    }));
    return Object.entries(ARTIFACTS).map(([k, A]) => ({
      id: "art-" + k, icon: A.icon, label: A.vi, cost: A.cost, tip: A.tip + " · rèn ra Hạ phẩm, đeo cho anh hùng rồi luyện lên phẩm", lock: lockOf(0), poor: !bank.can(A.cost),
      badge: inv.arts.filter((a) => a.type === k).length || "", progress: q[0]?.art === k ? q[0].t / q[0].dur : 0, show: () => true, run: () => craft(b, "art", k),
    }));
  }
  function describe(b) {
    if (!isWork(b)) return "";
    const q = b.queue || [], parts = [];
    if (q.length) parts.push(`Hàng chờ: ${q.map((it, i) => `<button type="button" class="hud-q" data-cancel="${i}" title="Bấm để huỷ, hoàn tiền">${it.pill ? PILLS[it.pill].icon : ARTIFACTS[it.art].icon}${i === 0 ? `<i style="width:${Math.round((it.t / it.dur) * 100)}%"></i>` : ""}</button>`).join("")}`);
    if (b.bkey === "alchemy") parts.push("Kho đan: " + (Object.entries(inv.pills).filter(([, n]) => n > 0).map(([k, n]) => `${PILLS[k].icon}${n}`).join(" ") || "trống"));
    else parts.push("Pháp bảo trong kho: " + (inv.arts.map((a) => `${ARTIFACTS[a.type].icon}${GRADES[a.grade][0]}`).join(" ") || "trống") + " · chọn anh hùng để đeo");
    return parts.join("<br>");
  }
  function workUpdate(dt) {
    for (const b of build.list) {
      if (!isWork(b) || b.site || b.dead || !b.queue?.length) continue;
      b.custom = true;
      const it = b.queue[0];
      if ((it.t += dt) < it.dur) continue;
      b.queue.shift();
      if (it.pill) { inv.pills[it.pill] = (inv.pills[it.pill] ?? 0) + 1; say(`⚗️ Luyện xong ${PILLS[it.pill].vi}!`); snd("heal", b.root.position, 0.7); }
      else { inv.arts.push({ type: it.art, grade: 0 }); say(`🗡️ Rèn xong Hạ phẩm ${ARTIFACTS[it.art].vi}! Chọn anh hùng để đeo`); snd("levelUp", b.root.position, 0.6); }
    }
  }

  // ---------- nút lệnh cho anh hùng ----------
  function commands(h, sub) {
    const out = [];
    if (sub === "arts") {                                            // bảng chọn pháp bảo
      inv.arts.forEach((a, i) => out.push({ id: "eq-" + i, icon: ARTIFACTS[a.type].icon, label: `${GRADES[a.grade]} ${ARTIFACTS[a.type].vi}`, show: () => true, tip: ARTIFACTS[a.type].tip, run: () => equip(h, i) }));
      if (h.art) out.push({ id: "uneq", icon: "📤", label: "Tháo pháp bảo", show: () => true, run: () => unequip(h) });
      return out;
    }
    if (canBreak(h)) {
      const B = BOTTLENECK[h.stage], have = inv.pills[B.pill] ?? 0;
      out.push({ id: "break", icon: B.trib ? "⛈️" : "💫", label: `Đột phá ${B.to}`, key: "u", show: () => true, badge: have || "",
        lock: !ai && !have ? `Cần ${PILLS[B.pill].vi}` : null,
        tip: `Dùng ${PILLS[B.pill].vi} · tỉ lệ thành công ${Math.round(chanceOf(h) * 100)}%${B.trib ? " · phải chịu THIÊN KIẾP 30 giây" : ""}`, run: () => breakthrough(h) });
    }
    out.push({ id: "med", icon: "🧘", label: h.med ? "Thôi bế quan" : "Bế quan", key: "m", show: () => true, tip: "Ngồi thiền cạnh nhà chính: tốn 💎 1/giây, tăng tu vi đều", run: () => meditate(h) });
    if ((inv.pills.tukhi ?? 0) > 0) out.push({ id: "tukhi", icon: PILLS.tukhi.icon, label: "Uống Tụ Khí Đan", key: "n", badge: inv.pills.tukhi, show: () => true, tip: PILLS.tukhi.tip, run: () => usePill(h, "tukhi") });
    if (inv.arts.length || h.art) out.push({ id: "arts", icon: "🎒", label: "Pháp bảo", key: "j", show: () => true, tip: "Đeo / đổi pháp bảo", run: () => "arts" });
    if (h.art && h.art.grade < GRADES.length - 1) {
      const c = refineCost(h.art.grade);
      out.push({ id: "refine", icon: "🔥", label: `Luyện ${ARTIFACTS[h.art.type].vi}`, key: "k", cost: c, poor: !bank.can(c), show: () => true, tip: `Lên ${GRADES[h.art.grade + 1]}`, run: () => refine(h) });
    }
    return out;
  }
  function info(h) {
    const need = xpNeed(h.stage), cap = BOTTLENECK[h.stage] && h.xp >= need, pct = h.stage >= MAX_STAGE ? 100 : Math.round((h.xp / need) * 100);
    const R = REALMS[realmOf(h.stage)];
    const xp = h.stage >= MAX_STAGE ? "đại viên mãn" : cap ? `🧱 bình cảnh · cần ${PILLS[BOTTLENECK[h.stage].pill].vi}` : `tu vi ${Math.floor(h.xp)}/${need}`;
    const art = h.art ? ` · ${ARTIFACTS[h.art.type].icon} ${GRADES[h.art.grade]} ${ARTIFACTS[h.art.type].vi}${h.u.shieldMax ? ` (khiên ${Math.ceil(h.u.shieldHp)}/${h.u.shieldMax})` : ""}` : "";
    const state = h.trib ? ` · ⛈️ THIÊN KIẾP còn ${Math.ceil(h.trib.dur - h.trib.t)} giây` : h.med ? " · 🧘 đang bế quan" : "";
    return `<b style="color:${R.color}">☯ ${stageName(h.stage)}</b> · ${xp} <i class="hp" style="display:inline-block;width:70px;vertical-align:middle"><b style="width:${pct}%;background:${R.color}"></b></i>${art}${state}`;
  }

  // ---------- mỗi khung hình ----------
  function update(dt, list) {
    workUpdate(dt);
    for (const h of list) {
      if (h.trib) tribUpdate(h, dt);
      if (!h.u || h.u.dead || h.deadT > 0) continue;
      if (h.med) medUpdate(h, dt);
      artUpdate(h, dt);
    }
  }

  return {
    inv, gain, canBreak, breakthrough, chanceOf, meditate, usePill, equip, unequip, refine, setupArt, commands, info, buildingMenu, describe, update, craft, atCap,
    cancel(b, i) { const it = b.queue?.[i]; if (!it) return; b.queue.splice(i, 1); bank.refund(it.cost); },
    save: () => ({ pills: { ...inv.pills }, arts: inv.arts.map((a) => ({ ...a })) }),
    load(d) { if (!d) return; Object.keys(inv.pills).forEach((k) => delete inv.pills[k]); Object.assign(inv.pills, d.pills); inv.arts.length = 0; (d.arts ?? []).forEach((a) => inv.arts.push(a)); },
  };
}
