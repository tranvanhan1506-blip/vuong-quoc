// ĐẠO ĐIỂM - cộng điểm TỰ DO cho tướng Vương quốc (2026-11-24, học từ Ngộ Đạo của Huyết Nguyệt nhưng tự chọn, không bốc thẻ).
//   (bản 5 cấp cũ bên dưới - từ 24/11 tối là 25 TẦNG, xem khối 2026-11-24 tối ngay dưới; mỗi tướng cộng riêng, lưu theo ván trong S.dao[kind])
//   Cộng vào:
//     - CHIÊU (N đòn thường, Q, E, F, R tuyệt chiêu), mỗi chiêu 5 cấp:
//         mỗi cấp +12 % sát thương chiêu đó, -6 % hồi chiêu
//         cấp 3: chiêu có thêm 1 HIỆU ỨNG MỚI (chảy máu, bùng cháy, nổ chậm, choáng, sét lan, hút địch, bạo kích, hút máu)
//         cấp 5: chọn 1 trong 2 NHÁNH - đổi hẳn cách đánh (vd Nguyệt Ảnh Trảm: "Liên Trảm" tự lao thêm 1 lần · "Huyết Ảnh" nổ to gấp đôi)
//     - CHỈ SỐ GỐC (mỗi loại tối đa 5): Lực +6 % sát thương mọi đòn · Thân Pháp +4 % tốc chạy, +6 % tốc đòn thường · Thần Thức -5 % hồi chiêu, hiệu ứng rộng +8 %
//   Tẩy điểm: tốn vàng + linh thạch (rpg.js).
//   import { DAO, STATS, daoPoints, daoSpent, trackOf, daoMods, createDaoFx } from "./daodiem.js";
//     trackOf(kind, skillLabel) -> "N" | "Q" | "E" | "F" | "R" (nhãn chiêu từng thư viện: Quỷ Cơ "moon" = đòn thường, "bf" = bướm F, "1".."4" = tuyệt chiêu)
//     daoMods(kind, d) -> { dmg: {N,Q,...}, cdK: {Q,..,"1".."4"}, luc, than, thuc, fx: {track: [{kind, big}]}, echo: Set(track) }
//     const DF = createDaoFx({ THREE, scene, units, combat, fx });   DF.onHit(heroUnit, kind, d, track, unit, dmg, point) · DF.update(dt)
// 2026-11-24 tối: 25 TẦNG = 5 tầng lớn x 5 tầng nhỏ (thay 5 cấp cũ; save cũ được hoàn điểm - DAO_VER)
//   Chiêu: mỗi tầng nhỏ +8 % sát thương, hồi chiêu x0,97. Vào tầng lớn mới (cấp 1 / 6 / 11 / 16 / 21):
//     1 SƠ NHẬP · 6 TIỂU THÀNH: mở hiệu ứng mới + tầm chiêu +0,6 m · 11 ĐẠI THÀNH: chọn nhánh A / B
//     16 HOÁ CẢNH: dư chấn - 0,3 s sau mỗi đòn trúng nổ thêm 50 % (ánh vàng trắng) + tung chiêu bùng hào quang màu tướng
//     21 VIÊN MÃN: tên chiêu thành "Thần · …", hào quang vàng khi tung, tầm +1,2 m, BÓNG ẢNH lặp lại đòn 60 % sau 0,6 s
//   Giá 1 tầng nhỏ: tầng lớn 1-2 = 1 điểm · 3-4 = 2 điểm · 5 = 3 điểm (đủ 25 tầng 1 chiêu = 45 điểm)
//   Điểm: 4 / bậc cảnh giới (bậc 0 đã có 4) + 1 / trại dẹp xong + 1 / truy nã xong (rpg.js S.daoBonus)
//   Chỉ số gốc cũng 25 tầng, mỗi 5 tầng 1 MỐC thưởng (statMile)
export const TRACK_MAX = 25, STAT_MAX = 25, DAO_VER = 3;   // 12/12: v3 giá rẻ hơn -> hoàn điểm cộng lại
export const BIG = ["Sơ Nhập", "Tiểu Thành", "Đại Thành", "Hoá Cảnh", "Viên Mãn"];
export const BIG_DESC = ["chỉ tăng sức mạnh", "mở hiệu ứng mới · tầm chiêu +0,6 m", "chọn 1 trong 2 nhánh đổi cách đánh", "dư chấn: 0,3 s sau đòn trúng nổ thêm 50 % · hào quang khi tung", "tên \"Thần · …\" · hào quang vàng · tầm +1,2 m · bóng ảnh lặp đòn 60 %"];
export const BIG_COLOR = ["#b98aff", "#7ad7ff", "#7dffa8", "#ffb35a", "#ffd166"];
export const tierOf = (lv) => (lv > 0 ? Math.ceil(lv / 5) : 0);           // 0 chưa học, 1..5 tầng lớn
export const costOf = (lv) => (lv <= 15 ? 1 : 2);                          // giá để LÊN tầng nhỏ thứ lv (12/12 giống Huyết Nguyệt: 1-15 = 1, 16-25 = 2 -> đủ 1 dòng 35 điểm, cũ 45)
export const lvCost = (n) => { let s = 0; for (let i = 1; i <= n; i++) s += costOf(i); return s; };
export const BRANCH_LV = 11;                                                // tầng nhỏ phải chọn nhánh
export const statMile = (n) => Math.floor((n ?? 0) / 5);                   // số mốc đã đạt (0..5)
export const STATS = {
  luc: { vi: "Lực", icon: "💪", desc: "+2 % sát thương mọi đòn / tầng", mile: "mốc 5 / 15 / 25: +4 % bạo kích · mốc 10 / 20: +8 % máu tối đa" },
  than: { vi: "Thân Pháp", icon: "🌬️", desc: "+1,5 % tốc chạy, +2 % tốc đòn thường / tầng", mile: "mốc 5 / 15 / 25: -5 % sát thương nhận · mốc 10 / 20: +4 % tốc chạy" },
  khinh: { vi: "Khinh Công", icon: "🪽", desc: "nhảy cao hơn ~6 %, né / lướt trên không xa hơn 4-5 %, hồi né -2,4 % / tầng · tầng 25: nhảy 1,1 -> 2,8 m, né + lướt trên không xa gấp đôi, hồi né 1,2 -> 0,5 s", mile: "mốc 5: sau lộn nhào rơi chậm (dễ ngắm bổ nhào) · 10: né liền 2 lần · 15: né để lại bóng ảnh - quái đang nhắm mình mất dấu · 20: lộn nhào trên không 2 lần (nhảy 3 nhịp) · 25: né đúng lúc bị đánh -> quái quanh 12 m chậm lại 1,5 s" },
  thuc: { vi: "Thần Thức", icon: "👁️", desc: "-1,6 % hồi chiêu, hiệu ứng rộng +2,4 % / tầng", mile: "mốc 5 / 15 / 25: +20 linh lực tối đa · mốc 10 / 20: +25 % hồi linh lực" },
};
// mốc thưởng: mốc lẻ (5, 15, 25) & mốc chẵn (10, 20)
export const mileOdd = (n) => Math.ceil(statMile(n) / 2), mileEven = (n) => Math.floor(statMile(n) / 2);
// hiệu ứng: tên + mô tả ngắn (big = bản nhánh cấp 5, mạnh hơn)
export const FX_VI = {
  bleed: ["Chảy máu", "trúng thì chảy máu 3 nhịp × 15 %"], burn: ["Bùng cháy", "đốt 4 nhịp × 12 % (lửa bám người)"],
  explode: ["Nổ chậm", "0,45 s sau nổ vòng 3 m: 60 %"], stun: ["Choáng", "choáng 0,9 s"],
  chain: ["Sét lan", "sét nhảy sang 2 địch gần (7 m): 45 %"], pull: ["Hút địch", "kéo địch quanh 6 m dồn về chỗ trúng"],
  crit: ["Bạo kích", "30 % cơ hội gấp đôi sát thương"], leech: ["Hút máu", "hồi máu 10 % sát thương gây ra"],
};
const T = (name, lv3, A, B) => ({ name, lv3, A, B });
// mỗi nhánh: { vi, desc, fx?: [kind, big, màu?], echo?: true (tự dùng lại chiêu 1 lần), cd?: hệ số hồi chiêu, blade?: màu lửa bám lưỡi vũ khí (createBladeFlame) }
export const DAO = {
  oni: {
    N: T("Đòn thường · Nguyệt Đao", "bleed",
      { vi: "Quỷ Hoả Đao", desc: "đao bốc lửa xanh: mỗi nhát đốt địch (lửa xanh) + bạo kích", fx: [["burn", true, 0x3fb8ff], ["crit"]], blade: 0x3fb8ff },
      { vi: "Hút Hồn", desc: "mỗi nhát hút 18 % máu", fx: [["leech", true]] }),
    Q: T("Q · Nguyệt Ảnh Trảm", "explode",
      { vi: "Liên Trảm", desc: "lao xong TỰ LAO THÊM 1 LẦN nữa", echo: true },
      { vi: "Huyết Ảnh", desc: "bóng khói nổ to gấp rưỡi, mạnh gấp đôi", fx: [["explode", true]] }),
    E: T("E · Giáng Thế", "stun",
      { vi: "Địa Liệt", desc: "dư chấn: đất nổ thêm vòng 4,5 m", fx: [["explode", true]] },
      { vi: "Hút Đất", desc: "hàng gai hút địch dồn vào giữa", fx: [["pull", true]] }),
    F: T("F · Điệp Ảnh Trảm", "bleed",
      { vi: "Bướm Lửa", desc: "bướm cắn đốt cháy địch", fx: [["burn", true]] },
      { vi: "Điệp Liên", desc: "tung bướm xong TỰ TUNG THÊM 1 ĐÀN", echo: true }),
    R: T("1-4 · Tuyệt chiêu", "chain",
      { vi: "Quỷ Hoả Bất Tận", desc: "hồi tuyệt chiêu nhanh 40 %", cd: 0.6 },
      { vi: "Nguyệt Thực Huyết", desc: "tuyệt chiêu hút 18 % máu + sét lan 4 địch", fx: [["leech", true], ["chain", true]] }),
  },
  arissa: {
    E: T("E · Dạ Ảnh Liên Hoàn", "explode",
      { vi: "Ảnh Độn", desc: "lăn xong TỰ LĂN THÊM 1 LẦN nữa", echo: true },
      { vi: "Ám Bạo", desc: "bóng sương nổ to + đốt lửa tím", fx: [["explode", true, 0xa040ff], ["burn", true, 0xa040ff]] }),
    R: T("1-4 · Tuyệt chiêu", "chain",
      { vi: "Long Hồn Bất Diệt", desc: "hồi tuyệt chiêu nhanh 40 %", cd: 0.6 },
      { vi: "Dạ Long Phệ", desc: "tuyệt chiêu hút 18 % máu + chảy máu", fx: [["leech", true], ["bleed", true]] }),
    N: T("Đòn thường · Huyết Nguyệt Kiếm", "crit",
      { vi: "Ám Ảnh Kiếm", desc: "mỗi nhát nổ bóng tối nhỏ quanh địch", fx: [["explode"]] },
      { vi: "Huyết Khế", desc: "mỗi nhát hút 18 % máu", fx: [["leech", true]] }),
    Q: T("Q · Nguyệt Ảnh Trảm", "bleed",
      { vi: "Song Nguyệt", desc: "lao xong TỰ LAO THÊM 1 LẦN nữa", echo: true },
      { vi: "Ám Lôi", desc: "đường lao phóng sét lan 4 địch", fx: [["chain", true]] }),
    F: T("F · Giáng Thế", "stun",
      { vi: "Hắc Viêm", desc: "rãnh nứt đốt cháy địch", fx: [["burn", true]] },
      { vi: "Hố Đen", desc: "sương độc hút địch dồn vào giữa", fx: [["pull", true]] }),
  },
  jenifer: {
    N: T("Đòn thường · Huyết Kiếm", "bleed",
      { vi: "Huyết Bạo", desc: "nhát chém nổ máu quanh địch", fx: [["explode"]] },
      { vi: "Hồng Liên Tâm", desc: "bạo kích + hút 10 % máu", fx: [["crit"], ["leech"]] }),
    Q: T("Q · Huyết Ảnh Bộ", "crit",
      { vi: "Ảnh Bộ Liên Hoàn", desc: "lao xong TỰ LAO THÊM 1 LẦN nữa", echo: true },
      { vi: "Huyết Lôi", desc: "bóng đỏ phóng sét lan 4 địch", fx: [["chain", true]] }),
    E: T("E · Hồng Liên Trảm", "burn",
      { vi: "Liên Hoa Nở", desc: "xoay chém xong nổ vòng hoa máu", fx: [["explode", true]] },
      { vi: "Hồng Liên Hút", desc: "vòng xoay hút địch vào", fx: [["pull", true]] }),
    F: T("F · Huyết Nguyệt Giáng", "explode",
      { vi: "Song Giáng", desc: "đáp xong TỰ NHẢY GIÁNG THÊM 1 LẦN", echo: true },
      { vi: "Trấn Địa", desc: "choáng lâu + nổ to", fx: [["stun", true], ["explode", true]] }),
    R: T("1-4 · Tuyệt chiêu", "leech",
      { vi: "Trăng Máu Sớm", desc: "hồi tuyệt chiêu nhanh 40 %", cd: 0.6 },
      { vi: "Huyết Thực Lôi", desc: "vòng trăng máu phóng sét lan 4 địch + chảy máu", fx: [["chain", true], ["bleed", true]] }),
  },
};
export const daoPoints = (L, bonus = 0) => 4 * ((L ?? 0) + 1) + (bonus ?? 0);
export function daoBlank() { return { t: {}, br: {}, st: { luc: 0, than: 0, thuc: 0, khinh: 0 } }; }
// KHINH CÔNG (2026-11-26): hệ số nhảy / né / lướt theo tầng n (0..25). Lực bật x(1+0,04n), trọng lực x(1+0,024n) -> cao x2,5 mà thời gian trên không chỉ x1,25 (vẫn gọn, không bồng bềnh)
export function khinhK(n = 0) {
  n = Math.max(0, Math.min(STAT_MAX, n ?? 0));
  return { jv: 1 + 0.04 * n, g: 1 + 0.024 * n, run: 1 + 0.03 * n, dodge: 1 + 0.04 * n, time: 1 - 0.008 * n, cd: 1 - 0.024 * n, air: 1 + 0.05 * n };
}
export function daoSpent(d) { if (!d) return 0; let n = 0; for (const k in d.t) n += lvCost(d.t[k]); for (const k in d.st) n += lvCost(d.st[k]); return n; }
export function trackOf(kind, s) {
  if (s == null) return null; s = String(s);
  if (/^[1-4]$/.test(s)) return "R";
  if (kind === "oni" && s === "moon") return "N";
  if (kind === "oni" && s === "bf") return "F";
  return s;
}
const CD_KEYS = { R: ["R", "1", "2", "3", "4"] };
export function daoMods(kind, d) {
  const out = { dmg: {}, cdK: {}, tier: {}, reach: {}, luc: 0, than: 0, thuc: 0, khinh: 0, fx: {}, echo: new Set(), blade: null };
  const kit = DAO[kind]; if (!kit || !d) return out;
  out.luc = d.st?.luc ?? 0; out.than = d.st?.than ?? 0; out.thuc = d.st?.thuc ?? 0; out.khinh = d.st?.khinh ?? 0;
  for (const tr in kit) {
    const lv = d.t?.[tr] ?? 0, tier = tierOf(lv), br = lv >= BRANCH_LV ? kit[tr][d.br?.[tr]] : null;
    out.dmg[tr] = 1 + 0.08 * lv; out.tier[tr] = tier; out.reach[tr] = tier >= 5 ? 1.2 : tier >= 2 ? 0.6 : 0;
    let cd = Math.pow(0.97, lv); if (br?.cd) cd *= br.cd;
    for (const k of CD_KEYS[tr] ?? [tr]) out.cdK[k] = cd;
    const list = [];
    if (tier >= 2) list.push({ kind: kit[tr].lv3, big: false });
    if (br?.fx) for (const [k, big, color] of br.fx) { const i = list.findIndex((x) => x.kind === k); if (i >= 0) { list[i].big ||= !!big; if (color != null) list[i].color = color; } else list.push({ kind: k, big: !!big, color }); }
    if (br?.blade != null) out.blade = br.blade;
    if (br?.echo) out.echo.add(tr);
    out.fx[tr] = list;
  }
  return out;
}

// ---------- hiệu ứng chạy trong game ----------
export function createDaoFx({ THREE, scene, units, combat, fx = null }) {
  const dots = [], bombs = [], arcs = [], pulls = [], echoes = [];   // echoes: dư chấn (Hoá Cảnh) / bóng ảnh (Viên Mãn) chờ nổ
  const last = new WeakMap();                                         // unit -> { track: giờ proc cuối } chặn proc dồn dập (bướm 0,15 s / nhịp)
  const now = () => performance.now() / 1000;
  const foes = (p, R) => units.list.filter((o) => !o.dead && o.hp > 0 && o.owner !== "player" && !o.inside && o.root && Math.hypot(o.root.position.x - p.x, o.root.position.z - p.z) < R);
  const top = (u) => u.root.position.clone().setY((u.ground ?? u.root.position.y) + (u.h ?? 1.6) * 0.6);
  const COL = { bleed: 0xc01828, burn: 0xff7a20, explode: 0xff3050, chain: 0x9fc8ff, pull: 0x8a5aff, stun: 0xffe070, crit: 0xffd166, leech: 0x60ff90 };
  function hitU(H, u, n) { if (u && !u.dead && n > 0) combat.hit(u, n, H); }
  function arc(a, b, color) {                                         // tia sét gấp khúc, tắt dần 0,25 s
    const pts = []; const n = 7;
    for (let i = 0; i <= n; i++) { const p = a.clone().lerp(b, i / n); if (i && i < n) p.add(new THREE.Vector3((Math.random() - 0.5) * 0.7, (Math.random() - 0.5) * 0.7, (Math.random() - 0.5) * 0.7)); pts.push(p); }
    const L = new THREE.Line(new THREE.BufferGeometry().setFromPoints(pts), new THREE.LineBasicMaterial({ color, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending }));
    L.renderOrder = 5; scene.add(L); arcs.push({ L, t: 0.25 });
  }
  function proc(H, kind, k, u, dmg, p, big, wide, color) {
    const c = color ?? COL[k];
    if (k === "crit") { if (Math.random() < (big ? 0.45 : 0.3)) { hitU(H, u, dmg); combat.popText?.(p.clone().setY(p.y + 1.2), "Bạo kích!", "#ffd166", 0.06); fx?.sparks?.(p, c, 16, { speed: 8 }); } return; }
    if (k === "leech") { const n = Math.round(dmg * (big ? 0.18 : 0.1) * (H.dmgMul ?? 1)); if (n > 0 && H.hp > 0) { combat.heal?.(H, n); fx?.sparks?.(H.root.position.clone().setY(H.root.position.y + 1.2), c, 8, { speed: 3, implode: true }); } return; }
    if (k === "stun") { if (u.kind !== "building") { u.stunT = Math.max(u.stunT ?? 0, big ? 1.6 : 0.9); fx?.sparks?.(p.clone().setY(p.y + 0.8), c, 10, { speed: 3, up: 1 }); } return; }
    if (k === "bleed") { dots.push({ H, u, n: big ? 5 : 3, every: 0.5, t: 0.5, dmg: dmg * (big ? 0.22 : 0.15), c, kind: k }); return; }
    if (k === "burn") { dots.push({ H, u, n: big ? 6 : 4, every: 0.5, t: 0.5, dmg: dmg * (big ? 0.18 : 0.12), c, kind: k }); return; }
    if (k === "explode") { bombs.push({ H, p: p.clone(), t: 0.45, r: (big ? 4.5 : 3) * wide, dmg: dmg * (big ? 1.2 : 0.6), c, skip: u }); fx?.flash?.(p, c, 2, 0.15); return; }
    if (k === "chain") { let from = p, done = new Set([u]);
      for (let i = 0; i < (big ? 4 : 2); i++) { const nx = foes(from, 7 * wide).filter((o) => !done.has(o)).sort((a, b) => a.root.position.distanceTo(from) - b.root.position.distanceTo(from))[0]; if (!nx) break;
        const q = top(nx); arc(from, q, c); fx?.flash?.(q, c, 1.5, 0.12); hitU(H, nx, dmg * 0.45); done.add(nx); from = q; }
      if (done.size > 1) fx?.sound?.("ice", p, 0.5); return; }
    if (k === "pull") { for (const o of foes(p, (big ? 8 : 6) * wide)) if (o !== u && o.kind !== "building") pulls.push({ o, to: p.clone(), t: 0.35 }); fx?.sparks?.(p, c, 24, { speed: 8, implode: true }); }
  }
  return {
    onHit(H, kind, mods, track, u, dmg, p) {
      if (!u || u.dead) return;
      let m = last.get(u); if (!m) last.set(u, (m = {}));
      const tier = mods?.tier?.[track] ?? 0;
      if (tier >= 4 && now() - (m["~" + track] ?? -9) > 0.25) {          // Hoá Cảnh / Viên Mãn: mỗi địch tối đa 1 lần / 0,25 s / chiêu
        m["~" + track] = now();
        echoes.push({ H, u, t: 0.3, dmg: dmg * 0.5, c: 0xfff0b0, k: "after" });
        if (tier >= 5) echoes.push({ H, u, t: 0.6, dmg: dmg * 0.6, c: 0xffc040, k: "shadow" });
      }
      const list = mods?.fx?.[track]; if (!list?.length) return;
      const wide = 1 + 0.024 * (mods.thuc ?? 0);
      const t = now(), rare = t - (m[track] ?? -9) > 0.6;               // nổ / sét / hút / độc: tối đa 1 lần / 0,6 s / địch / chiêu
      for (const e of list) {
        if (!rare && e.kind !== "crit" && e.kind !== "leech") continue;
        proc(H, kind, e.kind, u, dmg, p ?? top(u), e.big, wide, e.color);
      }
      if (rare) m[track] = t;
    },
    update(dt) {
      for (let i = echoes.length - 1; i >= 0; i--) { const E = echoes[i]; if ((E.t -= dt) > 0) continue; echoes.splice(i, 1); if (E.u.dead) continue;
        const p = top(E.u); hitU(E.H, E.u, E.dmg);
        if (E.k === "after") { fx?.flash?.(p, E.c, 1.6, 0.14); fx?.sparks?.(p, E.c, 8, { speed: 5 }); }
        else { fx?.flash?.(p, E.c, 2.4, 0.2); fx?.sparks?.(p, E.c, 14, { speed: 6, implode: true }); combat.popText?.(p.clone().setY(p.y + 1), "Ảnh", "#ffd166", 0.04); } }
      for (let i = dots.length - 1; i >= 0; i--) { const D = dots[i]; if (D.u.dead) { dots.splice(i, 1); continue; }
        if ((D.t -= dt) > 0) continue; D.t = D.every; D.n--; hitU(D.H, D.u, D.dmg);
        const p = top(D.u); fx?.sparks?.(p, D.c, D.kind === "burn" ? 10 : 7, { speed: D.kind === "burn" ? 2.5 : 3, up: D.kind === "burn" ? 1.6 : 0.2, life: 0.45 });
        if (D.n <= 0) dots.splice(i, 1); }
      for (let i = bombs.length - 1; i >= 0; i--) { const B = bombs[i]; if ((B.t -= dt) > 0) continue; bombs.splice(i, 1);
        fx?.impact?.(B.p, { r: B.r, power: 0.7, color: B.c }); fx?.sound?.("slam", B.p, 0.6);
        for (const o of foes(B.p, B.r)) hitU(B.H, o, B.dmg); }
      for (let i = pulls.length - 1; i >= 0; i--) { const P = pulls[i]; const o = P.o.root.position, k = Math.min(1, dt / P.t) * 0.6;
        if (!P.o.dead && o.distanceTo(P.to) > 1.2) { o.x += (P.to.x - o.x) * k; o.z += (P.to.z - o.z) * k; }
        if ((P.t -= dt) <= 0) pulls.splice(i, 1); }
      for (let i = arcs.length - 1; i >= 0; i--) { const A = arcs[i]; A.t -= dt; A.L.material.opacity = Math.max(0, A.t / 0.25);
        if (A.t <= 0) { scene.remove(A.L); A.L.geometry.dispose(); A.L.material.dispose(); arcs.splice(i, 1); } }
    },
  };
}

// ---------- lửa bám lưỡi vũ khí (nhánh cấp 5 có blade: màu) ----------
//   const BF = createBladeFlame({ THREE, scene, bone, base: Vector3, tip: Vector3, color });   BF.update(dt, on, camPos) · BF.dispose()
//   Hạt sáng sinh dọc đoạn base -> tip (toạ độ xương), bay lên rồi tắt; nằm ở toạ độ thế giới nên vung đao để lại vệt lửa.
export function createBladeFlame({ THREE, scene, bone, base, tip, color = 0x3fb8ff, max = 420, rate = 380 }) {
  const pos = new Float32Array(max * 3), age = new Float32Array(max), life = new Float32Array(max), size = new Float32Array(max), vel = new Float32Array(max * 3);
  const geo = new THREE.BufferGeometry();
  geo.setAttribute("position", new THREE.BufferAttribute(pos, 3));
  geo.setAttribute("aT", new THREE.BufferAttribute(new Float32Array(max), 1));     // 0 mới sinh .. 1 tắt (>1 = ẩn)
  geo.setAttribute("aS", new THREE.BufferAttribute(size, 1));
  const mat = new THREE.ShaderMaterial({
    uniforms: { uCol: { value: new THREE.Color(color) }, uScale: { value: 620 } },
    vertexShader: `attribute float aT; attribute float aS; varying float vT;
      uniform float uScale;
      void main() { vT = aT; vec4 mv = modelViewMatrix * vec4(position, 1.0); gl_Position = projectionMatrix * mv;
        gl_PointSize = aT > 1.0 ? 0.0 : aS * (1.0 - 0.6 * aT) * uScale / max(0.5, -mv.z); }`,
    fragmentShader: `uniform vec3 uCol; varying float vT;
      void main() { vec2 q = gl_PointCoord - 0.5; float d = length(q) * 2.0; if (d > 1.0 || vT > 1.0) discard;
        float a = (1.0 - d) * (1.0 - d) * (1.0 - vT);
        vec3 c = mix(vec3(0.85, 0.97, 1.0), uCol, smoothstep(0.0, 0.45, vT + d * 0.35));   // lõi trắng xanh -> rìa xanh
        gl_FragColor = vec4(c * a * 2.4, a); }`,
    transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
  });
  const pts = new THREE.Points(geo, mat); pts.frustumCulled = false; pts.renderOrder = 6; pts.name = "dao_blade_flame";
  scene.add(pts);
  const aT = geo.attributes.aT.array; aT.fill(2);
  let next = 0, acc = 0, live = 0;
  const _a = new THREE.Vector3(), _b = new THREE.Vector3(), _w = new THREE.Vector3();
  function visibleChain(o) { for (; o; o = o.parent) if (!o.visible) return false; return true; }
  return {
    pts,
    setColor(c) { mat.uniforms.uCol.value.set(c); },
    update(dt, on = true, camPos = null) {
      bone.updateWorldMatrix(true, false);
      _a.copy(base).applyMatrix4(bone.matrixWorld); _b.copy(tip).applyMatrix4(bone.matrixWorld);
      if (on && camPos && camPos.distanceTo(_a) > 70) on = false;                 // xa thì thôi sinh hạt
      if (on && !visibleChain(bone)) on = false;
      if (on) {
        acc += dt * rate;
        while (acc >= 1) { acc -= 1;
          const i = next; next = (next + 1) % max; const k = Math.pow(Math.random(), 0.8);   // dồn về phía mũi một chút
          _w.copy(_a).lerp(_b, k);
          pos[i * 3] = _w.x + (Math.random() - 0.5) * 0.1; pos[i * 3 + 1] = _w.y + (Math.random() - 0.5) * 0.1; pos[i * 3 + 2] = _w.z + (Math.random() - 0.5) * 0.1;
          vel[i * 3] = (Math.random() - 0.5) * 0.35; vel[i * 3 + 1] = 0.9 + Math.random() * 1.1; vel[i * 3 + 2] = (Math.random() - 0.5) * 0.35;
          age[i] = 0; aT[i] = 0; life[i] = 0.35 + Math.random() * 0.4; size[i] = 0.14 + Math.random() * 0.16 + 0.08 * k;
        }
      } else acc = 0;
      live = 0;
      for (let i = 0; i < max; i++) {
        if (aT[i] > 1) continue;
        age[i] += dt; const t = age[i] / life[i];
        if (t >= 1) { aT[i] = 2; continue; }
        aT[i] = t; live++;
        pos[i * 3] += vel[i * 3] * dt; pos[i * 3 + 1] += vel[i * 3 + 1] * dt; pos[i * 3 + 2] += vel[i * 3 + 2] * dt;
        vel[i * 3] *= 0.96; vel[i * 3 + 2] *= 0.96;
      }
      pts.visible = live > 0;
      geo.attributes.position.needsUpdate = true; geo.attributes.aT.needsUpdate = true; geo.attributes.aS.needsUpdate = true;
    },
    dispose() { scene.remove(pts); geo.dispose(); mat.dispose(); },
  };
}
