// ĐỘI TƯỚNG NHẬP VAI: Arissa (hero_arissa.js) + Jenifer (hero_jenifer.js) thành quân trong units.js (quái thấy, đánh được) + người chơi điều khiển trực tiếp.
//   const P = await createParty({ stage, units, combat, land, nav, spawn: [x, z], bounds, notify, heroes: ["arissa", "jenifer"] });
//   P.toggle() / phím V: bật / tắt GÓC NHẬP VAI (rpg_camera.js) cho tướng đang chọn - lúc bật:
//     WASD đi theo hướng máy quay · giữ Shift: chạy · chuột trái: chém (bấm liên tục ra combo) · giữ chuột phải + kéo: xoay máy quay · lăn: gần / xa
//     Q E F (R) chiêu · Tab / nút 👤: đổi tướng (máy quay lướt sang) · Esc hoặc V: về góc RTS. Phím / chuột khác của RTS bị chặn
//     Arissa: E gọi rồng Nyx sà xuống phun lửa (Nyx không còn cưỡi được) · Jenifer: R tuyệt chiêu Huyết Nguyệt Thực
//   mount: "blue" | "demon" | "phoenix" | "baby" (chọn lúc bắt đầu ván - gamepick.js) -> P.mount (flymount.js): G gọi / lên / xuống
//   Tướng KHÔNG đang điều khiển: đi theo tướng đang điều khiển (cách ~3 m), địch tới gần thì tự chém
//   Góc RTS: chọn tướng như quân thường, chuột phải ra lệnh đi (tự lái theo đường, mặt quay đúng hướng)
//   Góc RTS: chọn đúng 1 tướng -> Q E F (R) tung chiêu về phía con trỏ chuột (cùng phím với góc nhập vai) · F1 / F2 chọn tướng (bấm đúp: máy quay tới)
//   party.commands() / party.describe(u) / party.useHud: ghép chiêu vào khung lệnh RTS (rts_hud.js) - xem mục "điều khiển tướng ở GÓC RTS"
//   P.heroes -> [H, ...] · P.cur (tướng đang chọn) · P.cam · P.select(i) · P.mounts (thú cưỡi, nhận phím) · P.baby (rồng con: cấp, kinh nghiệm)
//   Mỗi H: H.unit (quân units.js) · H.A (thân tướng) · H.S (chiêu) · H.ride (rồng Nyx, chỉ Arissa, có sau khi dựng) · H.root · H.kind
//   createArissaHero(opts) -> đội chỉ có Arissa, trả về chính Arissa (giữ cho các trang cũ: H.cam, H.active, H.toggle, H.cast...)
// Chết: ngã xuống, 10 giây sau hồi sinh ở chỗ xuất hiện (combat.revive). Rồng Nyx dựng khi bấm E lần đầu (lần đầu ~7 s đứng máy, sau đó ~0,05 s).
import { THREE } from "../../lib3d/core.js";
import { keybinds } from "../../lib3d/keybinds.js";   // đổi phím (bảng ⚙ Cài đặt -> ⌨️ Phím): đổi e.code trước khi tới đây
import { loadArissa } from "./hero_arissa.js";
import { loadJenifer } from "./hero_jenifer.js";
import { loadOni } from "./hero_oni.js";
import { createOniSkills } from "./skills_oni.js";
import { createAfterimage } from "../../lib3d/afterimage.js";
import { createHitFx } from "../../lib3d/hitfx.js";
import { createDarkMist } from "./darkmist.js";
import { makeNyx, createDragonRide } from "./dragon_ride.js";
import { createRpgCamera } from "./rpg_camera.js";
import { createArissaSkills } from "./skills_arissa.js";
import { createJeniferSkills } from "./skills_jenifer.js";
import { createDarkVfx } from "./vfx_dark.js";
import { createSkillPolish } from "./skillpolish.js";
import { createDaAn } from "./daan.js";
import { daoMods, trackOf, createDaoFx, createBladeFlame, khinhK } from "./daodiem.js";
import { ARMS, equipWeapon, tickWeapon, createWeaponFx } from "./armory.js";   // vũ khí mua ở chợ
import { addSkinLods } from "./skinlod.js";
import { createFlyMount } from "./flymount.js";
import { mountDef, babyGrowth } from "./mounts.js";
import { createSkyGround } from "../../lib3d/skyground.js";
import { addRimLight } from "../../lib3d/rimlight.js";
import { skillIcon, skillInfo } from "../../lib3d/skillicons.js";
import { potionIcon } from "./shop.js";
import { createTouchControls } from "./touch.js";
import { createGuide } from "./guide.js";
import { createCombatFeel } from "./combatfeel.js";
import { mobileRpg } from "./mobilemode.js";

// sát thương mỗi nhát theo đòn
// LINH LỰC: chiêu tốn cố định (thiếu -> không tung) · tối đa / hồi theo bậc (power.js manaMax / manaRegen, rpg.js đặt H.mpMax / H.mpRegen)
//   hồi x MANA.idle khi không giao tranh MANA.calm giây · đòn chém thường trúng +MANA.hit
const MANA_COST = { Q: 15, E: 20, F: 25, R: 40, 1: 40, 2: 40, 3: 40, 4: 40 };
const MANA = { idle: 2.5, calm: 4, hit: 2 };
const DMG = { Chem: 45, Chem2: 38, LaoChem: 60, NhayChem: 70, ChemNgang: 50, GiangThe: 80 };
export const HERO_HP = 900, RESPAWN = 10;

// ---------- bộ của từng tướng ----------
export const HERO_KITS = {
  arissa: { name: "Arissa – Nữ Hắc Kỵ Sĩ", short: "Arissa", icon: "🗡️", hp: HERO_HP, color: "#c9a6ff", bg: "#1d1230", bar: "#6a2cff,#e04bff", energy: "Long Hồn", keys: ["Q", "E", "F", "1", "2", "3", "4"], dragon: false,   // 2026-11-18: bỏ chiêu E gọi rồng Nyx (người dùng không muốn)
    help: "WASD chạy · giữ Shift chạy nhanh · chuột trái chém · Q E F chiêu · 1-4 tuyệt chiêu (50 Long Hồn) · giữ chuột phải xoay · lăn chuột gần/xa · 5 / 6 uống máu / linh lực · V / Esc về RTS" },
  jenifer: { name: "Jenifer – Huyết Nguyệt Kiếm", short: "Jenifer", icon: "🩸", hp: 850, color: "#ff6b86", bg: "#2a0a14", bar: "#501018,#ff2a48", energy: "Huyết Khí", keys: ["Q", "E", "F", "1", "2", "3", "4"], dragon: false,
    help: "WASD chạy · giữ Shift chạy nhanh · chuột trái chém (tự biến thân chiến binh) · Q E F chiêu · 1-4 tuyệt chiêu (50 Huyết Khí, R = 1) · 5 / 6 uống máu / linh lực · V / Esc về RTS" },
  oni: { name: "Quỷ Cơ – Nguyệt Quỷ Đao", short: "Quỷ Cơ", icon: "👹", hp: 880, color: "#8fb4ff", bg: "#0b1022", bar: "#1a2a6a,#3a7cff", energy: "Quỷ Hoả", keys: ["Q", "E", "F", "1", "2", "3", "4"], dragon: false,
    help: "WASD chạy · giữ Shift chạy nhanh, bấm nhanh Shift né · Space nhảy, Space lần 2 lộn nhào, trên không: chuột trái bổ nhào chém, Shift lướt · chuột trái chém · Q E F chiêu · 1-4 tuyệt chiêu (50 Quỷ Hoả) · 5 / 6 uống máu / linh lực · V / Esc về RTS" },
};
for (const k of ["arissa", "jenifer"]) HERO_KITS[k].help = HERO_KITS[k].help.replace("giữ Shift chạy nhanh", "giữ Shift chạy nhanh, bấm nhanh Shift né · Space nhảy, Space lần 2 lộn nhào, trên không: chuột trái bổ nhào chém, Shift lướt");
// NHẢY NÉ (mọi tướng, 2026-11-20): bấm nhanh Shift (< 0,22 s) -> lướt 5 m theo hướng WASD (không bấm hướng: lùi về sau), không trúng đòn 0,35 s, hồi 1,2 s; giữ Shift: chạy như cũ
//   Quỷ Cơ hoá khói lướt (bóng mờ + vệt khói) · Arissa lộn nhào về trước (sương đen) · Jenifer lướt huyết ảnh (bóng đỏ + tia máu)
const DODGE = { dist: 5, time: 0.38, iframe: 0.35, cd: 1.2, tap: 0.22 };
// né bằng động tác thật (clip Mixamo thêm - tools/dong_tac_them.py): [clip, giây bắt đầu, giây kết thúc, nhân tốc, quãng m] - chỉ chạy đoạn lăn / bước, bỏ đoạn đứng chờ
const DODGE_CLIP = { lan: ["Lan", 0.3, 1.1, 1.4, 5], lui: ["NeLui", 0.1, 1.0, 1.6, 4], trai: ["NeTrai", 0.1, 0.9, 1.6, 4], phai: ["NePhai", 0.1, 0.9, 1.6, 4] };
// nhảy: Space · Space lần 2 trên không = lộn nhào (bật thêm 1 lần) · v: m/s bật lên, g: trọng lực, run: tốc bay ngang m/s
const JUMP = { v: 7, v2: 6.5, g: 20, run: 4.5 };
// trên không: chuột trái = bổ nhào chém xuống (NhayChem từ lúc vung, đáp đất nổ vùng r m, nhân sát thương k) · bấm nhanh Shift = lướt ngang dist m trong T giây (1 lần / lần nhảy)
const AIR_SLAM = { r: 3.2, k: 1.6, from: 0.85, speed: 1.3 };
const AIR_DASH = { dist: 6, T: 0.22, iframe: 0.22 };
// nhảy lần 2: khựng hang giây trên không, bung sóng xung kích dưới chân (vfx.airBurst) rồi mới bật lên lộn nhào · màu sóng theo tướng
const FLIP_KICK = { hang: 0.1, r: 3.4, color: { oni: 0x7fd0ff, arissa: 0xff6a88, jenifer: 0xff5a5a } };
const MOUNT_HELP = "W A S D bay theo hướng nhìn (như đi bộ) · giữ chuột phải kéo: xoay nhìn · Space lên · C xuống · Shift tăng tốc · F phun lửa · G hạ cánh · V / Esc về RTS";
const RIDE_HELP = "🐉 W bay nhanh · S chậm lại · A D rẽ · Space lên cao · C hạ thấp · Shift tăng tốc · E phun lửa · F Thăng Long · R hạ cánh xuống rồng · V / Esc về RTS";

export async function createArissaHero(opts) {
  const P = await createParty({ ...opts, heroes: ["arissa"] });
  return P.heroes[0];
}

export async function createParty({ stage, units, combat, land, nav = null, spawn = [0, 0], notify = () => {}, nyx = true, bounds = null, heroes = ["arissa", "jenifer"], mount = null, home = null }) {   // home: [x, z] chỗ hồi sinh (mặc định = spawn)
  const scene = stage.scene, standAt = land.standAt ?? land.heightAt, el = stage.renderer.domElement;
  const groundAt = (x, z) => Math.max(land.heightAt(x, z), land.waterAt?.(x, z)?.level ?? -1e9);
  // sàn cho thú bay (Nyx, phượng hoàng): cả núi / vách / nhà dựng bằng lưới -> không bay xuyên núi; bỏ quân đang đi (lưới động)
  const moving = new Set();
  const sky = createSkyGround({ scene, groundAt: (x, z) => Math.max(standAt(x, z), groundAt(x, z)), ignore: [land.group],
    skip: (o) => { if (o === scene) { moving.clear(); for (const u of units.list) if (u.kind !== "building") moving.add(u.root); } return moving.has(o); } });
  stage.onFrame((dt) => sky.tick(dt));
  const overRock = (p) => sky.at(p.x, p.z) > Math.max(standAt(p.x, p.z), groundAt(p.x, p.z)) + 2;   // bên dưới là núi / mái nhà: không đáp được
  // chống xuyên tường: ô bị chặn trên lưới đường đi (nhà, tường thành, vách, đá to) và thấp hơn 4,5 m trên mặt đất (đứng trên tường thì không tính)
  const cam = createRpgCamera(stage, { heightAt: groundAt, solidAt: nav ? (x, z, y) => nav.isBlocked(x, z) && y < land.heightAt(x, z) + 4.5 : null });
  // khoá mục tiêu: địch (quái, quân lạ, trùm) còn sống trong 25 m quanh tướng đang điều khiển
  const isFoe = (o) => !o.dead && !o.inside && o.kind !== "building" && (o.owner === "enemy" || o.owner === "boss" || (o.owner === "wild" && !!o.target));
  const bossy = (o) => o.owner === "boss" || (o.role === "boss" && (o.h ?? 1.8 * (o.scale ?? 1)) >= 2.4);   // trùm thế giới, hoặc thủ lĩnh trại to (Người cây, Tù trưởng...) - thủ lĩnh cỡ người thường: máy quay chiến đấu thường
  const foeView = new WeakMap();                                       // máy quay cần { root, r, h, boss, dead } - bọc 1 lần cho mỗi con
  const viewOf = (o) => { let v = foeView.get(o); if (!v) { v = { unit: o, root: o.root, get r() { return o.r ?? 0.6; }, get h() { return o.h ?? 1.8 * (o.scale ?? 1); }, get dead() { return o.dead || o.hp <= 0; }, boss: bossy(o) }; foeView.set(o, v); } return v; };
  cam.lockList = () => { const H = party.cur; if (!H) return []; const P = H.root.position; return units.list.filter((o) => isFoe(o) && Math.abs(o.root.position.x - P.x) < 26 && Math.abs(o.root.position.z - P.z) < 26).map(viewOf); };
  keybinds.setActive(() => cam.active);                               // phím đã đổi chỉ có hiệu lực ở góc nhập vai
  const vfx = createDarkVfx(scene);
  stage.onFrame((dt) => vfx.update(dt, stage.camera));
  // hiệu ứng chiêu "đẹp hơn" (vệt kiếm, chớp trúng, đá văng, bụi, chữ tuyệt chiêu, trời tối, tiếng chiêu) - dùng chung cả đội
  const fx = createSkillPolish({ scene, camera: stage.camera, heightAt: (x, z) => land.heightAt(x, z) });
  const DF = createDaoFx({ THREE, scene, units, combat, fx });                // Đạo Điểm: chảy máu, nổ chậm, sét lan... (daodiem.js)
  stage.onFrame((dt) => { if (dt > 0) DF.update(Math.min(dt, 0.1)); });
  createWeaponFx({ combat, fx, DF, heroOf: (u) => party.heroes.find((H) => H.unit === u) ?? null });   // băng / choáng / sét lan... theo vũ khí đang cầm
  stage.onFrame((dt) => fx.update(dt));
  // 12/12 cảm giác đánh (combatfeel.js): chớp trắng + nảy thân + đẩy lùi quái, đếm combo, rung điện thoại, quái chết tan tro, viền đỏ máu thấp, bụi chân
  const CF = createCombatFeel({ THREE, scene, stage, nav, fx, cam });
  combat.hooks.kill.push((u, by) => { if (by?.owner === "player" && u.owner !== "player" && u.root.position.distanceTo(stage.camera.position) < 60) CF.ash(u); });
  // trúng đòn thường: vệt chém + máu (quái thịt) / tia lửa (nhà) - lib3d/hitfx.js · bóng mờ lúc nhảy né (Jenifer)
  const HF = createHitFx(scene, { groundY: -1e5 }), GHOST = createAfterimage(scene, { color: 0xff2040, opacity: 0.2, count: 8, every: 0.03, life: 0.26 });   // bóng huyết ảnh Jenifer: nhạt, dày khung hơn -> mượt, không thô
  HF.setViewport(innerHeight); addEventListener("resize", () => HF.setViewport(innerHeight));
  const DECOY = createAfterimage(scene, { color: 0xbfd8ff, opacity: 0.38, count: 3, life: 1.0, every: 0.5 });   // bóng ảnh Khinh Công mốc 15: xanh nhạt, đứng lại ~1 s
  stage.onFrame((dt) => { HF.update(dt); GHOST.update(dt); DECOY.update(dt); });
  const party = { heroes: [], cur: null, cam, mounts: [], select, toggle, notify, get active() { return cam.active; } };

  // ---------- giao diện chung (nút, chữ hướng dẫn, thanh máu, thanh chiêu) ----------
  const btn = document.createElement("button");
  btn.textContent = "🎮 Nhập vai (V)"; btn.className = "m-rpgbtn";
  btn.style.cssText = "position:fixed;top:8px;left:50%;transform:translateX(-50%);z-index:120;padding:6px 14px;border-radius:8px;border:1px solid #c9a6ff;background:#1d1230cc;color:#f1e6ff;font:600 14px sans-serif;cursor:pointer";
  btn.onclick = (e) => { e.stopPropagation(); toggle(); btn.blur(); };
  document.body.appendChild(btn);
  const swap = document.createElement("button");
  swap.className = "m-swapbtn";
  swap.style.cssText = "position:fixed;top:8px;left:calc(50% + 120px);z-index:120;padding:6px 10px;border-radius:8px;border:1px solid #c9a6ff;background:#1d1230cc;color:#f1e6ff;font:600 13px sans-serif;cursor:pointer;display:none";
  swap.onclick = (e) => { e.stopPropagation(); select((party.heroes.indexOf(party.cur) + 1) % party.heroes.length); swap.blur(); };
  document.body.appendChild(swap);
  const help = document.createElement("div");
  help.style.cssText = "position:fixed;top:44px;left:50%;transform:translateX(-50%);z-index:120;padding:4px 10px;border-radius:6px;background:#0009;color:#eee;font:12px sans-serif;display:none;pointer-events:none;white-space:nowrap";
  document.body.appendChild(help);
  const hpBar = document.createElement("div");
  hpBar.style.cssText = "position:fixed;bottom:131px;left:50%;transform:translateX(-50%);z-index:120;width:300px;height:14px;border-radius:7px;background:#000a;border:1px solid #c9a6ff;display:none;overflow:hidden";
  hpBar.innerHTML = '<div style="height:100%;width:100%;background:linear-gradient(#e0405a,#8c1530)"></div><span style="position:absolute;inset:0;text-align:center;color:#fff;font:11px/14px sans-serif"></span>';
  document.body.appendChild(hpBar);
  const mpBar = document.createElement("div");                     // linh lực: ngay dưới thanh máu
  mpBar.style.cssText = "position:fixed;bottom:118px;left:50%;transform:translateX(-50%);z-index:120;width:300px;height:10px;border-radius:5px;background:#000a;border:1px solid #6fb8ff;display:none;overflow:hidden";
  mpBar.innerHTML = '<div style="height:100%;width:100%;background:linear-gradient(#5fc8ff,#1f5fd0)"></div><span style="position:absolute;inset:0;text-align:center;color:#e8f4ff;font:9px/10px sans-serif;text-shadow:0 0 2px #000"></span>';
  document.body.appendChild(mpBar);
  const bar = document.createElement("div");
  bar.style.cssText = "position:fixed;bottom:151px;left:50%;transform:translateX(-50%);z-index:120;display:none;gap:6px;align-items:flex-end;font:11px sans-serif;color:#f1e6ff";
  document.body.appendChild(bar);
  let barOn = null, barOn2 = null;                                                  // thanh chiêu nổi đang hiện? (null = khung sau tính lại)
  function buildBar(H) {
    const K = H.kit;
    bar.innerHTML = K.keys.map((k) => `<div data-k="${k}" style="position:relative;width:64px;height:52px;border-radius:8px;border:1px solid ${K.color};background:${K.bg}d9;overflow:hidden;cursor:pointer;text-align:center"><i style="position:absolute;left:0;right:0;bottom:0;background:#000b"></i><b style="position:absolute;top:1px;right:3px;font-size:11px;color:#ffd98a">${keybinds.label((/^\d$/.test(k) ? "Digit" : "Key") + k)}</b><span style="position:relative;display:flex;justify-content:center;margin-top:5px">${skillInfo(H.kind, k) ? skillIcon(skillInfo(H.kind, k).shape, K.color, { ult: /^\d$/.test(k), size: 24 }) : ""}</span><u style="position:relative;text-decoration:none;display:block;line-height:11px;padding:0 2px"></u><s style="position:absolute;inset:0;text-decoration:none;font:700 20px/52px sans-serif;color:#fff"></s></div>`).join("")
      + [["hp", "hpL", "5", "#ff5a6a"], ["mp", "mpL", "6", "#5fc8ff"]].map(([t, ic, kk, c], i) => `<div data-p="${t}" title="${t === "hp" ? "Uống bình máu" : "Uống bình linh lực"} (mua ở 🏮 Dược Phường)" style="position:relative;width:44px;height:52px;border-radius:8px;border:1px solid ${c};background:#120c10d9;cursor:pointer;text-align:center;${i ? "" : "margin-left:8px"}"><b style="position:absolute;top:1px;right:3px;font-size:11px;color:#ffd98a">${keybinds.label("Digit" + kk)}</b><span style="display:block;margin-top:6px">${potionIcon(ic, 26)}</span><u style="position:absolute;left:0;right:0;bottom:2px;text-decoration:none;font:700 11px sans-serif;color:#fff"></u></div>`).join("")
      + `<div style="width:90px;margin-left:6px">${K.energy} <span></span><div style="height:8px;border-radius:4px;background:#000a;border:1px solid ${K.color};overflow:hidden"><div style="height:100%;width:0;background:linear-gradient(90deg,${K.bar})"></div></div></div>`;
    bar.querySelectorAll("[data-k]").forEach((d) => d.addEventListener("pointerdown", (e) => { e.stopPropagation(); H.cast(d.dataset.k); }));
    bar.querySelectorAll("[data-p]").forEach((d) => d.addEventListener("pointerdown", (e) => { e.stopPropagation(); party.shop?.drink(d.dataset.p, H); }));
    hpBar.style.borderColor = btn.style.borderColor = K.color;
  }
  keybinds.onChange(() => { if (party.cur) buildBar(party.cur); });   // đổi phím: thanh chiêu hiện phím mới
  function drawUi() {
    const H = party.cur; if (!H) return;
    for (const k of H.S.list) {
      const d = bar.querySelector(`[data-k="${k.key}"]`); if (!d) continue;
      d.querySelector("i").style.height = (100 * k.left / k.cd) + "%";
      const u = d.querySelector("u"), nm = skillInfo(H.kind, k.key)?.short ?? k.name; if (u.textContent !== nm) u.textContent = nm;
      d.querySelector("s").textContent = k.left > 0 ? Math.ceil(k.left) : "";
    }
    bar.style.opacity = H.mounted ? "0.35" : "1";                    // đang cưỡi: chiêu tướng tạm khoá
    const en = H.energy;
    bar.lastChild.querySelector("div>div").style.width = en + "%"; bar.lastChild.querySelector("span").textContent = Math.round(en);
    const U = H.unit, k = Math.max(0, U.hp / U.maxHp);
    hpBar.firstChild.style.width = (k * 100).toFixed(1) + "%";
    hpBar.lastChild.textContent = `${H.kit.short} ${Math.ceil(Math.max(0, U.hp))} / ${U.maxHp}`;
    mpBar.firstChild.style.width = (100 * H.mp / H.mpMax).toFixed(1) + "%";
    mpBar.lastChild.textContent = `💧 Linh lực ${Math.floor(H.mp)} / ${H.mpMax}`;
    for (const d of bar.querySelectorAll("[data-p]")) { const n = party.shop?.count(d.dataset.p) ?? 0; d.lastChild.textContent = "×" + n; d.style.opacity = n ? "1" : "0.45"; }   // số bình còn
    for (const d of bar.querySelectorAll("[data-k]")) d.style.filter = H.mp < (MANA_COST[d.dataset.k] ?? 0) ? "grayscale(0.85) brightness(0.6)" : "";   // thiếu linh lực: ô chiêu tối
    const MD = party.mount?.def;
    const h = H.mounted ? `${MD.icon} ${MD.name}: ${MOUNT_HELP}` : H.riding ? RIDE_HELP : H.kit.help + (MD ? ` · G ${MD.icon} ${MD.name}` + (party.baby ? ` (cấp ${party.baby.level})` : "") : ""); if (help.textContent !== h) help.textContent = h;
  }
  function refreshUi() {
    const on = cam.active;
    btn.textContent = on ? `🗺️ Về góc RTS (V)` : `🎮 Nhập vai ${party.cur ? party.cur.kit.short : ""} (V)`;
    help.style.display = on && !party.touch ? "block" : "none"; barOn = null;          // thanh chiêu nổi + thanh máu: khung hình sau tự bật / tắt (xem dưới cùng)
    const next = party.heroes[(party.heroes.indexOf(party.cur) + 1) % party.heroes.length];
    swap.style.display = party.heroes.length > 1 ? "block" : "none";
    if (next) swap.textContent = `👤 ${next.kit.short} (Tab)`;
  }

  // ---------- bật / tắt góc nhập vai · đổi tướng ----------
  function toggle() {
    const H = party.cur; if (!H) return;
    if (cam.active && party.locked) return;                           // bản điện thoại: luôn ở góc nhập vai
    if (cam.active) { cam.exit(); keys.clear(); }
    else {
      if (H.dead) { notify(`${H.kit.short} đang hồi sinh...`); return; }
      units.select?.(party.useHud ? [H.unit] : []); H.unit.path.length = 0;   // có khung lệnh RTS: vẫn chọn tướng -> khung lệnh hiện chiêu
      cam.enter(H.focus, { yaw: H.root.rotation.y });
    }
    refreshUi();
  }
  function select(i) {
    const H = party.heroes[i]; if (!H || H === party.cur) return;
    if (party.cur?.riding || party.cur?.mounted) { notify("Đang cưỡi - hạ cánh rồi mới đổi tướng"); return; }
    party.cur = H; keys.clear(); H.unit.path.length = 0; if (party.useHud && cam.active) units.select?.([H.unit]);
    buildBar(H);
    if (cam.active) { cam.setFocus(H.focus); cam.riding = !!H.riding; cam.distTo = H.riding ? 14 : cam.P.explore; cam.unlock(); }
    refreshUi();
    notify(`${H.kit.icon} Đang điều khiển ${H.kit.name}`);
  }

  // ---------- phím / chuột (chỉ khi góc nhập vai; chuyển cho tướng đang chọn) ----------
  const keys = new Set();
  party.keys = keys;
  // cần gạt điện thoại (touch.js): party.stick = { x: phải +, y: tới + } (-1..1, đi mọi hướng) · null = đọc phím W A S D
  party.stick = null;
  const fwdAx = (k) => (party.stick ? party.stick.y : k("KeyW") - k("KeyS"));
  const sideAx = (k) => (party.stick ? party.stick.x : k("KeyD") - k("KeyA"));
  const typing = (e) => /INPUT|TEXTAREA|SELECT/.test(e.target?.tagName ?? "");
  let shiftAt = 0, lockZ = 0;
  const OWN = new Set(["KeyW", "KeyA", "KeyS", "KeyD", "ShiftLeft", "ShiftRight", "KeyR", "Space", "KeyQ", "KeyE", "KeyF", "KeyC", "Tab", "KeyG", "KeyT", "KeyZ", "Digit1", "Digit2", "Digit3", "Digit4", "Digit5", "Digit6"]);
  window.addEventListener("keydown", (e) => {
    if ((e.code === "ShiftLeft" || e.code === "ShiftRight") && !e.repeat) shiftAt = performance.now();   // bấm nhanh Shift = nhảy né (xem keyup)
    if (typing(e) || e.key === "?" || e.code === "KeyJ") return;     // ?: bảng phím (keyhelp.js) · J: bảng nhiệm vụ (questlog.js) - dùng được cả lúc nhập vai
    if (e.code === "KeyV" && !e.ctrlKey && !e.altKey) { toggle(); e.preventDefault(); e.stopImmediatePropagation(); return; }
    if (!cam.active && e.code === "KeyG" && !e.repeat && !e.ctrlKey && party.mounts.length && party.cur && !party.cur.dead
      && !(units.selected ?? []).some((u) => u.role === "farmer")) {   // góc RTS: G = vào nhập vai + gọi thú cưỡi (đang chọn nông dân: G vẫn là phím xây cổng)
      toggle(); for (const m of party.mounts) m.key?.("KeyG", party.cur);
      e.preventDefault(); e.stopImmediatePropagation(); return;
    }
    const fn = /^F([1-4])$/.exec(e.code);                            // F1 F2...: chọn tướng (bấm đúp: máy quay tới) - cả 2 góc
    if (fn && !e.ctrlKey && !e.altKey && party.heroes[+fn[1] - 1]) { pickHero(+fn[1] - 1); e.preventDefault(); e.stopImmediatePropagation(); return; }
    if (!cam.active) {                                               // góc RTS: đang chọn 1 tướng -> Q E F R tung chiêu về phía con trỏ chuột
      const H = selHero();                                           //   (map có khung lệnh RTS - party.useHud: khung lệnh tự bắt phím, ở đây bỏ qua)
      if (H && !party.useHud && !e.ctrlKey && !e.altKey && !e.repeat && /^Key[QEFR]$/.test(e.code)) { castAt(H, e.code.slice(3)); e.preventDefault(); e.stopImmediatePropagation(); }
      return;
    }
    if (e.code === "Escape") { toggle(); e.preventDefault(); e.stopImmediatePropagation(); return; }
    if (e.code === "F3") return;                                     // đo FPS vẫn dùng được
    if (e.code === "KeyC" && !e.repeat && party.onKeyC && !party.cur?.mounted && !party.cur?.riding) { party.onKeyC(); e.preventDefault(); e.stopImmediatePropagation(); return; }   // C: bảng nhân vật (rpg.js)
    keys.add(e.code);
    const H = party.cur;
    if (!e.repeat && e.code === "Tab") select((party.heroes.indexOf(H) + 1) % party.heroes.length);
    if (!e.repeat && e.code === "KeyZ") { if (cam.lock) lockZ = performance.now(); else { lockZ = 0; if (!cam.lockOn()) notify("Không có địch trong 25 m để khoá"); } }   // Z: khoá · đang khoá: bấm Z đổi mục tiêu, giữ Z (> 0,4 s) bỏ khoá
    if (!e.repeat && H) H.key(e.code);
    for (const m of party.mounts) if (!e.repeat) m.key?.(e.code, H);
    if (OWN.has(e.code) || e.key.length === 1) { e.preventDefault(); e.stopImmediatePropagation(); }   // chặn phím tắt RTS
  }, true);
  window.addEventListener("keyup", (e) => {
    keys.delete(e.code);
    if (e.code === "KeyZ" && lockZ && cam.active) { if (performance.now() - lockZ > 400) cam.unlock(); else cam.lockNext(1); lockZ = 0; }
    if ((e.code === "ShiftLeft" || e.code === "ShiftRight") && cam.active && performance.now() - shiftAt < DODGE.tap * 1000) party.cur?.dodge?.();   // bấm nhanh Shift: nhảy né
  }, true);
  window.addEventListener("blur", () => keys.clear());
  const block = (e) => { if (cam.active && e.target === el) { e.preventDefault(); e.stopImmediatePropagation(); } };
  let mouseHeld = false;                                                    // giữ chuột trái: chém liên tục (vòng khung gọi click)
  window.addEventListener("pointerdown", (e) => {
    if (!cam.active || e.target !== el) return;
    if (e.button === 0) { mouseHeld = true; party.cur?.click(); }
    block(e);
  }, true);
  window.addEventListener("pointerup", (e) => { if (e.button === 0) mouseHeld = false; }, true);
  window.addEventListener("blur", () => { mouseHeld = false; });
  for (const ev of ["pointerup", "click", "dblclick", "contextmenu"]) window.addEventListener(ev, block, true);

  // ---------- điều khiển tướng ở GÓC RTS (cùng phím với góc nhập vai) ----------
  //   chọn đúng 1 tướng -> Q E F (R) tung chiêu: bấm phím = quay mặt về chỗ con trỏ chuột rồi tung · bấm nút trên khung lệnh = nhắm địch gần nhất
  //   party.commands() -> nút lệnh cho khung lệnh RTS (rts_hud.js: chiêu có số giây hồi, nhập vai V, thú cưỡi G) hoặc null khi không chọn tướng
  //   party.useHud = true: map có khung lệnh RTS -> bỏ thanh chiêu nổi, chọn tướng ở góc nhập vai luôn (khung lệnh hiện chiêu của tướng)
  //   party.onFocus(H): F1 / F2 bấm đúp -> map đưa máy quay tới tướng · party.heroOf(unit) · party.describe(unit) -> chữ năng lượng cho khung thông tin
  const ndc = new THREE.Vector2(), aimRay = new THREE.Raycaster(), aimP = new THREE.Vector3();
  let pointer = null, overCanvas = false;
  window.addEventListener("pointermove", (e) => {
    overCanvas = e.target === el;
    if (overCanvas) { const r = el.getBoundingClientRect(); pointer = [((e.clientX - r.left) / r.width) * 2 - 1, -((e.clientY - r.top) / r.height) * 2 + 1]; }
  }, { passive: true });
  function aimPoint() {                                              // điểm mặt đất dưới con trỏ (đi dọc tia, gặp đất thì chia đôi cho chính xác)
    if (!pointer || !overCanvas) return null;
    aimRay.setFromCamera(ndc.set(pointer[0], pointer[1]), stage.camera);
    const o = aimRay.ray.origin, d = aimRay.ray.direction, below = (t) => { aimP.copy(o).addScaledVector(d, t); return aimP.y <= groundAt(aimP.x, aimP.z); };
    let prev = 0;
    for (let t = 1; t < 2500; t += Math.max(1, t * 0.02)) {
      if (below(t)) { let a = prev, b = t; for (let k = 0; k < 12; k++) { const m = (a + b) / 2; if (below(m)) b = m; else a = m; } below(b); return aimP; }
      prev = t;
    }
    return null;
  }
  function nearestEnemy(H, R = 25) {
    const P = H.root.position; let best = null, bd = R;
    for (const o of units.list) {
      if (o.dead || o.inside || (o.owner !== "enemy" && o.owner !== "boss")) continue;
      const d = Math.hypot(o.root.position.x - P.x, o.root.position.z - P.z); if (d < bd) { bd = d; best = o; }
    }
    return best;
  }
  const heroOf = (u) => party.heroes.find((H) => H.unit === u) ?? null;
  function selHero() { const s = units.selected ?? []; return s.length === 1 ? heroOf(s[0]) : null; }
  function makeCur(H) {
    if (party.cur === H) return true;
    if (party.cur?.riding || party.cur?.mounted) { notify("Đang cưỡi - hạ cánh rồi mới đổi tướng"); return false; }
    party.cur = H; keys.clear(); buildBar(H); refreshUi(); return true;
  }
  function castAt(H, key) {
    if (!makeCur(H)) return;
    if (!cam.active && !H.dead && !H.mounted && !H.riding) {
      const P = H.root.position, tg = (overCanvas && aimPoint()) || nearestEnemy(H)?.root.position;
      if (tg && Math.hypot(tg.x - P.x, tg.z - P.z) > 0.3) H.root.rotation.y = Math.atan2(tg.x - P.x, tg.z - P.z);
      H.unit.path.length = 0;
    }
    H.key((/^\d$/.test(key) ? "Digit" : "Key") + key);
  }
  const tapAt = [];
  function pickHero(i) {
    const H = party.heroes[i], now = performance.now(), dbl = now - (tapAt[i] ?? 0) < 400; tapAt[i] = now;
    if (cam.active) { select(i); return; }
    if (!makeCur(H)) return;
    units.select?.([H.unit]);
    if (dbl) party.onFocus?.(H);
  }
  const iconCache = {};
  const ICONS = { arissa: { Q: "🌙", E: "🐉", F: "☄️" }, jenifer: { Q: "💨", E: "🌹", F: "🌕", R: "🩸" }, oni: { Q: "🌘", E: "🗡️", F: "🦋", 1: "👹", 2: "🌀", 3: "🌑", 4: "⛰️" } };
  party.useHud = false;
  party.heroOf = heroOf;
  party.describe = (u) => { const H = heroOf(u); return H ? `💧 Linh lực ${Math.floor(H.mp)} / ${H.mpMax} · ⚡ ${H.kit.energy} ${Math.round(H.energy)} / 100 · F${party.heroes.indexOf(H) + 1}: chọn (bấm đúp: máy quay tới)` : ""; };
  party.commands = () => {
    const H = cam.active ? party.cur : selHero(); if (!H) return null;
    const K = H.kit, en = H.energy, out = [];
    const why = H.dead ? `${K.short} đang hồi sinh` : (H.mounted || H.riding) ? "Đang cưỡi - hạ cánh (G) rồi mới dùng chiêu" : null;
    for (const k of H.S.list) {
      if (!K.keys.includes(k.key)) continue;
      const need = k.energy ?? k.blood ?? 0;
      const inf = skillInfo(H.kind, k.key), ult = /^\d$/.test(k.key);   // icon SVG theo dáng chiêu + tên ngắn (lib3d/skillicons.js)
      out.push({ id: "sk-" + k.key + k.name, icon: inf ? (iconCache[H.kind + k.key] ??= skillIcon(inf.shape, K.color, { ult })) : ICONS[H.kind]?.[k.key] ?? "✨",
        label: inf?.short ?? k.name, ult, key: k.key.toLowerCase(), cd: k.left ?? 0, cdMax: k.cd, lock: why, poor: need > en || H.mp < (MANA_COST[k.key] ?? 0), show: () => true,
        group: "skill", groupLabel: `⚔ Kỹ năng · ${K.energy}`, groupCols: 4,
        tip: (inf ? `${k.name} - ${inf.kind}\n` : "") + `💧 Tốn ${MANA_COST[k.key] ?? 0} linh lực (còn ${Math.floor(H.mp)})\n` + (need ? `Cần ${need} ${K.energy}\n` : "") + (cam.active ? "Đánh theo hướng tướng đang nhìn" : "Phím: tung về phía con trỏ chuột · bấm nút: nhắm địch gần nhất"),
        run: () => castAt(H, k.key) });
    }
    out.push({ id: cam.active ? "rpg-out" : "rpg-in", icon: cam.active ? "🗺️" : "🎮", label: cam.active ? "Về góc RTS" : "Nhập vai", key: "v", show: () => true, group: "cmd", groupLabel: "🏰 Lệnh Vương quốc · Quân", groupCols: 3,
      tip: cam.active ? "Esc cũng về góc RTS" : "Góc sau lưng: WASD đi, chuột trái chém", run: () => { if (makeCur(H)) toggle(); } });
    const MD = party.mount?.def;
    if (MD) out.push({ id: H.mounted ? "mount-off" : "mount-on", icon: MD.icon, label: H.mounted ? "Hạ cánh" : `Gọi ${MD.name}`, key: "g", show: () => true, group: "cmd", lock: H.dead ? `${K.short} đang hồi sinh` : null,
      tip: "Gọi thú cưỡi tới rồi lên lưng (tự sang góc nhập vai)", run: () => { if (!makeCur(H)) return; if (!cam.active) toggle(); for (const m of party.mounts) m.key?.("KeyG", party.cur); } });
    return out;
  };

  // ---------- dựng các tướng ----------
  const spots = [[0, 0], [2.5, -2], [-2.5, -2]];
  for (let i = 0; i < heroes.length; i++) {
    const sp = [spawn[0] + spots[i % 3][0], spawn[1] + spots[i % 3][1]];
    const hp = home ? [home[0] + spots[i % 3][0], home[1] + spots[i % 3][1]] : sp;
    try { party.heroes.push(await makeHero(heroes[i], sp, hp)); }
    catch (e) { console.warn(`Tướng ${heroes[i]}: lỗi`, e); }
  }
  if (!party.heroes.length) throw new Error("không dựng được tướng nào");
  party.cur = party.heroes[0]; buildBar(party.cur); refreshUi();
  // thú cưỡi chọn lúc bắt đầu ván (gamepick.js): G gọi / lên / xuống - mọi map có đội tướng
  party.sky = sky;
  if (mount) {
    party.mount = createFlyMount({ def: mountDef(mount), stage, party, groundAt, bounds, notify, units, combat, sky, overRock });
    party.mounts.push(party.mount);
    if (mount === "baby") party.baby = babyGrowth({ party, units, mount: party.mount, notify, stage });
    else setTimeout(() => party.mount.ensure(), 1500);                 // nạp sẵn (khỏi chờ lúc bấm G)
  }

  party.home = home ?? spawn;                                         // làng: hồi sinh / mua thuốc (touch.js)
  party.locked = mobileRpg();                                         // bản điện thoại (mobilemode.js): chỉ nhập vai, không về góc RTS
  party.nearestEnemy = nearestEnemy;                                  // touch.js: bấm đánh / chiêu tự quay mặt về địch gần nhất
  party.guide = createGuide({ stage, nav, heightAt: groundAt, hero: () => (cam.active ? party.cur : null), notify });   // 12/12: mũi tên dẫn đường tới nhiệm vụ / chỗ cần tìm (guide.js)
  party.touch = createTouchControls({ party, cam, el, stage });        // điện thoại / máy tính bảng: cần gạt + nút (touch.js), null = máy có chuột
  stage.onFrame(() => {
    const sh = cam.active ? null : selHero();
    if (sh && sh !== party.cur && !party.cur?.riding && !party.cur?.mounted) makeCur(sh);                         // góc RTS chọn tướng nào -> tướng đó thành tướng đang điều khiển (V vào luôn tướng đó)
    // thanh chiêu nổi + thanh máu: chỉ map KHÔNG có khung lệnh RTS (Hẻm Nanh Heo, Tử Vân Cốc) - hiện ở góc nhập vai và khi đang chọn tướng ở góc RTS
    const on = !party.useHud && (cam.active || !!sh);   // cảm ứng góc nhập vai: ẩn thanh chiêu nổi (touch.js có nút riêng)
    if (party.locked && !cam.active && party.cur && !party.cur.dead) toggle();   // bản điện thoại: vào (lại) góc nhập vai ngay
    const hpOn = on && !(party.touch && cam.active);                  // cảm ứng góc nhập vai: touch.js có khung máu / linh lực riêng (góc trái trên)
    if (on !== barOn || hpOn !== barOn2) { barOn = on; barOn2 = hpOn; bar.style.display = on && !(party.touch && cam.active) ? "flex" : "none"; hpBar.style.display = mpBar.style.display = hpOn ? "block" : "none"; }
    if (hpOn || cam.active) drawUi();
  });
  return party;

  // =====================================================================================================
  async function makeHero(kind, spawnAt, homeAt = spawnAt) {
    const K = HERO_KITS[kind];
    const root = new THREE.Group(); root.name = "hero:" + kind;
    root.position.set(spawnAt[0], standAt(spawnAt[0], spawnAt[1]), spawnAt[1]);
    scene.add(root);
    const mist = createDarkMist(scene, { max: 700, smokeAlpha: 1.15, fogAlpha: 2.3, runBoost: 20, runAlpha: 0.05 });   // 2026-11-26: chạy / lướt bớt đậm (người dùng: "bóng mờ khá đậm và thô")
    const targets = [], marks = kind === "arissa" ? createDaAn(scene, { mist }) : null;
    let U = null, S = null, dead = false, deadT = 0, hurt = 0, lods = null;
    const tgCache = new WeakMap();                                     // unit -> mục tiêu (cố định giữa các khung)
    const me = { kind, kit: K, root, mist, get dead() { return dead; }, mods: daoMods(kind, null), mp: 100, mpMax: 100, mpRegen: 2.5, calmT: 99,
      setDao(d) { me.dao = d; me.mods = daoMods(kind, d); if (A) A.comboSpeed = (1 + 0.02 * me.mods.than) * (ARMS[me.wpn]?.mods.spd ?? 1); if (S) S.cdK = me.mods.cdK; me.syncBlade?.(); } };   // rpg.js gọi khi cộng / tẩy Đạo Điểm
    const reachNow = () => me.mods.reach?.[(me.castT ?? 0) > 0 ? me.castTr : "N"] ?? 0;   // tầm chiêu thêm (Đạo Điểm Tiểu Thành / Viên Mãn)
    const skHit = (tg, info) => {                                      // chiêu trúng: nhân sát thương theo cấp chiêu + hiệu ứng Đạo Điểm
      const tr = trackOf(kind, info.skill), dmg = info.dmg * (me.mods.dmg[tr] ?? 1);
      combat.hit(tg.unit, dmg, U); DF.onHit(U, kind, me.mods, tr, tg.unit, dmg, info.point);
      if (party.cur === me) { const c = tg.unit.lastCrit; CF.struck(tg.unit, { power: 1.2, step: 1, crit: c, point: info.point }); if (c) { fx.flash?.(info.point, 0xffd84a, 2.6, 0.2); cam.shake(0.16); } }
    };
    function onHit(tg, info) {
      if (!U || !tg.unit || tg.unit.dead) return;
      const m = marks?.add(tg.obj);                                    // Dạ Ấn (Arissa): 3 dấu -> kích nổ +60%
      const nd = (DMG[info.move] ?? 40) * (m?.detonate ? 1.6 : 1) * (me.mods.dmg.N ?? 1) * (info.mul ?? 1);   // mul: bổ nhào trên không
      combat.hit(tg.unit, nd, U); DF.onHit(U, kind, me.mods, "N", tg.unit, nd, info.point);
      S?.gain(5); me.mp = Math.min(me.mpMax, me.mp + MANA.hit); me.calmT = 0;
      HF.hit(info.point, info.dir, { kinds: tg.unit.kind === "building" ? ["slash", "spark"] : kind === "oni" ? ["slash", "blood", "smoke"] : ["slash", "blood"], power: 1 });
      mist.burst(info.point, { power: 0.5, radius: 0.35, n: 16 });
      fx.hit(info.point, kind === "arissa" ? 0xff2a50 : 0xff1838, !!m?.detonate);   // đòn thường trúng: chớp + tia lửa + tiếng
      if (party.cur === me) {                                          // 12/12: đòn sau trong combo rung / đẩy mạnh hơn, bạo kích chớp vàng
        const step = Math.max(0, A.state?.step ?? 0), c = tg.unit.lastCrit;
        CF.struck(tg.unit, { from: [root.position.x, root.position.z], power: info.mul ?? 1, step, crit: c, point: info.point });
        cam.shake(0.1 + step * 0.06 + (c ? 0.12 : 0)); if (c) fx.flash?.(info.point, 0xffd84a, 2.6, 0.2);
      }
    }
    let A;
    if (kind === "arissa") {
      A = await loadArissa({ root, targets, mist, onHit });
      mist.attach(A.model, ["Hips", "LeftUpLeg", "RightUpLeg", "LeftLeg", "RightLeg", "LeftFoot", "RightFoot", "LeftHand", "RightHand", "Spine2", "Spine"]); mist.wrap(A.model);
      // bản xa / rất xa (tools/skin_lod.py): cùng bộ xương, đổi lưới theo khoảng cách máy quay
      addSkinLods(A.model, ["static/models/arissa_thu/arissa_lod1.glb", "static/models/arissa_thu/arissa_lod2.glb"]).then((L) => { lods = L; me.lods = L; }).catch((e) => console.warn("Arissa: không có bản xa", e));
    } else if (kind === "oni") {
      A = await loadOni({ root, targets, mist, onHit });             // bản xa tự nạp (A.lods / A.updateLod)
    } else {
      A = await loadJenifer({ root, targets, mist, onHit });         // bản xa tự nạp (A.lods / A.updateLod)
    }
    A.model.traverse((o) => { if (o.isMesh) { o.castShadow = true; o.frustumCulled = false; } });
    A.setBase("Dung", 0);
    Object.assign(root.userData, { vi: K.short, poseName: "stand", setPose() {}, update() {}, onHit() { hurt = 0.25; }, onDie: die });
    U = units.add(root, { kind: "person", owner: "player", name: K.name, icon: K.icon, hp: K.hp, radius: 0.45, speed: 4.5 });
    U.h = 1.75; U.hero = true; U.lift = 0;
    U.onEvade = (by) => {                                              // Khinh Công mốc 25: né đúng lúc bị đánh -> quái quanh 12 m chậm lại 1,5 s
      if (!dg || dg.evaded || kMile() < 5) return;
      dg.evaded = true;
      for (const o of units.list) if (!o.dead && o.owner !== "player" && o.kind !== "building" && Math.hypot(o.root.position.x - root.position.x, o.root.position.z - root.position.z) < 12) { o.slowT = 1.5; o.slow = 0.3; }
      combat.popText?.(root.position.clone().setY(root.position.y + 2.2), "✦ Né hoàn hảo", "#9ad8ff", 0.07);
      fx.sound?.("dash", root.position, 1); if (party.cur === me) cam.shake(0.12);
    };

    // ---------- chiêu ----------
    const say = (t) => notify(K.icon + " " + t);
    if (kind === "arissa") {
      S = createArissaSkills({ hero: A, scene, vfx, mist, marks, targets, power: 100,
        onHit(tg, info) { if (tg.unit && !tg.unit.dead) skHit(tg, info); },
        onImpact(p, k) { if (party.cur === me) cam.shake(0.35 * k); }, say, fx });
    } else if (kind === "oni") {
      const query = (R) => { const out = [], P = root.position;
        for (const o of units.list) {
          if (o === U || o.dead || o.owner === "player" || o.kind === "building" || o.inside) continue;
          if (Math.abs(o.root.position.x - P.x) > R || Math.abs(o.root.position.z - P.z) > R) continue;
          let tg = tgCache.get(o); if (!tg) { tg = { unit: o }; tgCache.set(o, tg); }
          tg.obj = o.root; tg.radius = o.r + 0.15 + reachNow(); tg.h0 = 0.1; tg.h1 = o.h ?? 1.8; out.push(tg);
        }
        return out; };
      S = await createOniSkills({ hero: A, scene, camera: stage.camera, vfx, fx, query, standAt, power: 100,
        onHit(tg, info) { if (!tg.unit || tg.unit.dead) return; skHit(tg, info); if (info.stun) tg.unit.stunT = Math.max(tg.unit.stunT ?? 0, info.stun); },
        onImpact(p, k) { if (party.cur === me) cam.shake(0.35 * k); }, say });
    } else {
      S = createJeniferSkills({ hero: A, scene, vfx, mist, targets, power: 100,
        onHit(tg, info) {
          if (!tg) { if (info.heal && !dead) U.hp = Math.min(U.maxHp, U.hp + info.heal); return; }   // R: hút máu
          if (!tg.unit || tg.unit.dead) return;
          skHit(tg, info);
          if (info.stun) tg.unit.stunT = Math.max(tg.unit.stunT ?? 0, info.stun);
        },
        onImpact(p, k) { if (party.cur === me) cam.shake(0.35 * k); }, say, fx });
    }
    function cast(key) {
      if (dead) return;
      if (jp || dg) return;                                             // đang nhảy / né: chưa tung chiêu
      if (me.mounted || me.riding) { notify("🐉 Đang cưỡi: F phun lửa · G hạ cánh rồi mới dùng chiêu của tướng"); return; }
      faceLock();
      if (!K.keys.includes(key)) return;
      if (key === "E" && K.dragon && !ride) { callDragon(() => cast("E")); return; }   // Nyx dựng khi dùng E lần đầu rồi phun luôn
      const cost = MANA_COST[key] ?? 0;
      if (me.mp < cost) { const k = S.list.find((x) => x.key === key), left = k?.left ?? 0;
        if (left > 0) notify(`⏳ ${k.name}: còn ${Math.ceil(left)} s`); else notify(`💧 Thiếu linh lực: ${k?.name ?? key} cần ${cost}, còn ${Math.floor(me.mp)} - chờ hồi hoặc uống thuốc`); return; }
      if (!S.cast(key)) { const k = S.list.find((x) => x.key === key); if (k?.left > 0) notify(`⏳ ${k.name}: còn ${Math.ceil(k.left)} s`); }
      else { me.mp -= cost; me.calmT = 0; const tr = trackOf(kind, key); if (!me.echoing && me.mods.echo.has(tr)) me.echo = key;
        me.castTr = tr; me.castT = 4;                                   // tầm chiêu theo tầng Đạo Điểm (Tiểu Thành +0,6 m, Viên Mãn +1,2 m) trong 4 s sau khi tung
        const tier = me.mods.tier?.[tr] ?? 0;                           // Hoá Cảnh: hào quang màu tướng · Viên Mãn: hào quang vàng
        if (tier >= 4) { const p = root.position.clone().setY(root.position.y + 0.1), c = tier >= 5 ? 0xffd166 : new THREE.Color(K.color ?? "#ffffff").getHex();
          vfx.airBurst(p, { color: c, r: tier >= 5 ? 3.4 : 2.4, life: 0.55 }); if (tier >= 5) fx.flash?.(p.clone().setY(p.y + 1.2), 0xffd166, 5, 0.3); } }   // nhánh "tự dùng lại 1 lần" (Liên Trảm...) - lần dùng lại không tốn linh lực
    }
    function key(code) {
      if (code === "Digit5" || code === "Digit6") { party.shop?.drink(code === "Digit5" ? "hp" : "mp", me); return; }   // uống thuốc (Dược Phường) - cả lúc cưỡi thú
      if (me.mounted) { if (code === "KeyQ" || code === "KeyE" || code === "KeyR") cast(code.slice(3)); return; }   // đang cưỡi thú: F / G do flymount.js lo, Q E R báo
      if (/^Digit[1-4]$/.test(code)) { cast(code.slice(5)); return; }
      if (code === "Space") { jump(); return; }
      if (code === "KeyR") cast("1");                                           // R = tuyệt chiêu 1 (cả 3 tướng)
      if (code === "KeyQ" || code === "KeyE" || code === "KeyF") cast(code.slice(3));
    }
    function faceLock() {                                               // đang khoá mục tiêu: đánh / tung chiêu là quay mặt vào mục tiêu ngay
      const L = party.cur === me && cam.active && cam.lock; if (!L || A.state) return;
      const q = L.root.position, P = root.position; if (Math.hypot(q.x - P.x, q.z - P.z) > 0.3) root.rotation.y = Math.atan2(q.x - P.x, q.z - P.z);
    }
    function click() {
      if (dead || me.riding || me.mounted || dg) return; if (jp) { airSlam(); return; }
      faceLock();
      if (!A.state && !S.busy && !me.lunge) {                          // 12/12: quái cách 1,8-5,5 m -> lướt nhanh tới rồi chém (đỡ phải chỉnh cần gạt)
        const e = nearestEnemy(me, 6.5);
        if (e) { const q = e.root.position, P = root.position, d = Math.hypot(q.x - P.x, q.z - P.z) - (e.r ?? 0.5);
          if (d > 1.8 && d < 5.5) { root.rotation.y = Math.atan2(q.x - P.x, q.z - P.z); me.lunge = { e, left: d - 1.2, t: 0.22 }; mist.burst?.(P.clone().setY(P.y + 0.6), { power: 0.3, radius: 0.3, n: 8 }); } }
      }
      A.comboPress();
    }
    // ---------- nhảy né ----------
    let dg = null, dgCd = 0, dgStock = 1;
    const kMile = () => Math.floor((me.mods?.khinh ?? 0) / 5);         // mốc Khinh Công đã đạt (0..5)
    function dodge() {
      if (jp) { airDash(); return; }                                   // đang nhảy: lướt trên không
      if (dead || me.riding || me.mounted || S.busy || !U) return;
      if (dg || dgCd > 0) {                                            // mốc 10: né liền 2 lần - lần 2 cắt ngang lần 1 (đã đi được ~nửa đường)
        if (!(kMile() >= 2 && dgStock > 0 && (!dg || dg.t > dg.T * 0.45))) return;
        dgStock--;
        if (dg) { A.model.rotation.x = dg.rx; A.model.position.copy(dg.base); U.air = 0; dg = null; }
      }
      if (A.state) A.cancel?.();                                       // né huỷ đòn thường đang chém
      const k = (c) => (keys.has(c) ? 1 : 0), d = new THREE.Vector3();
      d.addScaledVector(cam.forward, fwdAx(k)).addScaledVector(cam.right, sideAx(k)); d.y = 0;
      if (d.lengthSq() < 1e-4) d.set(-Math.sin(root.rotation.y), 0, -Math.cos(root.rotation.y));   // không bấm hướng: lùi về sau
      d.normalize();
      const h = Math.atan2(d.x, d.z), rel = Math.atan2(Math.sin(h - root.rotation.y), Math.cos(h - root.rotation.y));
      const fwdDash = Math.abs(rel) < 2.2;                              // hướng né về trước / sang ngang: quay mặt theo; lùi: giữ mặt
      // có clip thật: lùi -> né lùi · sang trái -> bước né trái (giữ mặt) · trước / phải -> lăn (quay mặt theo hướng lăn)
      const mode = !A.has?.("Lan") ? null : !fwdDash ? "lui" : rel > 0.8 && A.has("NeTrai") ? "trai" : rel < -0.8 && A.has("NePhai") ? "phai" : "lan";
      if (fwdDash && mode !== "trai" && mode !== "phai") root.rotation.y = h;
      const C = mode && DODGE_CLIP[mode], T = C ? (C[2] - C[1]) / C[3] : DODGE.time;
      const KC = khinhK(me.mods?.khinh), T2 = C ? T : T * KC.time;   // Khinh Công: né xa hơn, hồi nhanh hơn (có clip: giữ nhịp clip, chỉ xa hơn = nhanh hơn)
      dg = { d, t: 0, base: A.model.position.clone(), rx: A.model.rotation.x, fwd: fwdDash, clip: !!C, T: T2, dist: (C ? C[4] : DODGE.dist) * KC.dodge, ifr: C ? T * 0.75 : DODGE.iframe }; dgCd = DODGE.cd * KC.cd;
      if (C) A.play(C[0], { from: C[1], to: C[2], speed: C[3], fade: 0.06 });
      fx.sound?.("dash", root.position, 0.8);
      if (kind === "oni") S.dodgeFx?.(root.position.clone(), root.position.clone().addScaledVector(d, dg.dist));
      else if (kind === "jenifer") GHOST.on(A.model, T);
      else mist.burst(root.position.clone().setY(root.position.y + 0.8), { power: 0.4, radius: 0.5, n: 12 });
      if (kMile() >= 3) {                                              // mốc 15: bóng ảnh ở chỗ cũ - quái đang nhắm mình mất dấu 1 nhịp
        DECOY.on(A.model, 0.01);
        for (const o of units.list) if (!o.dead && o.target === U && o.owner !== "player" && Math.hypot(o.root.position.x - root.position.x, o.root.position.z - root.position.z) < 12) {
          o.target = null; o.stunT = Math.max(o.stunT ?? 0, 0.5); combat.popText?.(o.root.position.clone().setY(o.root.position.y + (o.h ?? 2)), "?", "#cfe6ff");
        }
      }
    }
    function dodgeTick(dt) {
      dgCd = Math.max(0, dgCd - dt); if (dgCd <= 0 && !dg) dgStock = 1; if (!dg) return false;
      dg.t += dt; const k = Math.min(1, dg.t / dg.T), M = A.model;
      const q = dg.dist * (1 - (1 - k) * (1 - k));                  // quãng đã lướt (nhanh đầu, chậm cuối) - dời thẳng, không phụ thuộc số khung hình
      const nx = root.position.x + dg.d.x * (q - (dg.q ?? 0)), nz = root.position.z + dg.d.z * (q - (dg.q ?? 0)); dg.q = q;
      if (!bounds || (nx > bounds[0] && nx < bounds[1] && nz > bounds[2] && nz < bounds[3])) { root.position.x = nx; root.position.z = nz; U.ground = standAt(nx, nz); }
      U.drive = { x: dg.d.x, z: dg.d.z, speed: 0 };
      if (!dg.clip) {                                                  // không có clip: lướt + xoay người bằng code (như cũ)
      U.air = Math.sin(Math.PI * k) * (kind === "arissa" && dg.fwd ? 0.5 : 0.25);
      A.setBase("Chay");
      if (kind === "arissa" && dg.fwd) {                               // lộn nhào quanh hông (cao ~0,9 m)
        const th = k * Math.PI * 2, hh = 0.9;
        M.rotation.x = dg.rx + th; M.position.set(dg.base.x, dg.base.y + hh * (1 - Math.cos(th)), dg.base.z - hh * Math.sin(th));
        if (Math.random() < 0.6) mist.burst(root.position.clone().setY(root.position.y + 0.9), { power: 0.3, radius: 0.3, n: 4 });
      } else M.rotation.x = dg.rx + Math.sin(Math.PI * k) * (dg.fwd ? 0.35 : -0.3);   // nghiêng người lướt
      }
      if (kind === "oni" && Math.random() < 0.8) S.smoke?.emit(root.position.clone().setY(root.position.y + 0.4 + Math.random() * 1.2), 0, 0.5, 0, 0.6, 0.45);
      if (kind === "jenifer" && Math.random() < 0.5) HF.hit(root.position.clone().setY(root.position.y + 1), dg.d.clone().negate(), { kinds: ["blood"], power: 0.3 });
      if (k >= 1) { M.rotation.x = dg.rx; M.position.copy(dg.base); U.air = 0; dg = null; }
      return true;
    }
    // ---------- nhảy (Space) + lộn nhào trên không (Space lần 2) - cần clip Nhay / Roi / LonNhao ----------
    let jp = null;
    const jv = new THREE.Vector3();
    me.dbgDodge = () => ({ dg: dg && { t: +dg.t.toFixed(2), T: +dg.T.toFixed(2) }, dgCd: +dgCd.toFixed(2), dgStock, km: kMile(), busy: !!S.busy });   // thử ngầm
    function jump() {
      if (dead || me.riding || me.mounted || dg || S.busy || !U || !A.has?.("Nhay")) return;
      if (jp) {                                                        // đang trên không: lộn nhào 1 lần, bật thêm
        if ((jp.flips ?? 0) >= (kMile() >= 4 ? 2 : 1) || jp.slam || !A.has("LonNhao")) return;   // mốc 20: lộn nhào 2 lần
        jp.flips = (jp.flips ?? 0) + 1; jp.flip = true; jp.hang = FLIP_KICK.hang; jp.vy = 0;            // khựng lại 1 nhịp: đạp khí
        const feet = root.position.clone().setY(root.position.y + 0.1), col = FLIP_KICK.color[kind] ?? 0xbfe4ff;
        vfx.airBurst(feet, { color: col, r: FLIP_KICK.r });
        mist.burst(feet, { power: 0.45, radius: 0.7, n: 10 });
        fx.sound?.("dash", root.position, 0.9);
        if (party.cur === me) cam.shake(0.18);
        return;
      }
      if (A.state) A.cancel?.();                                       // nhảy huỷ đòn thường đang chém
      const KC = khinhK(me.mods?.khinh); jp = { vy: JUMP.v * KC.jv, y: 0, flip: false, K: KC };   // Khinh Công: bật cao hơn
      A.play("Nhay", { from: 0.72, to: 1.28, speed: 1.1, fade: 0.08 });
      fx.sound?.("dash", root.position, 0.4);
    }
    function airSlam() {                                               // bổ nhào chém xuống
      if (!jp || jp.slam || S.busy || !A.has?.("NhayChem")) return;
      jp.slam = true; jp.dash = null;
      jp.vy = -Math.max(9, jp.y / 0.2);                                // lao xuống ~0,2 s, đáp đúng lúc lưỡi bổ xuống
      A.attack("NhayChem", { force: true, from: AIR_SLAM.from, speed: AIR_SLAM.speed, rmScale: 0, noHit: true });
      fx.sound?.("dash", root.position, 0.7);
      if (kind === "jenifer") GHOST.on(A.model, 0.3);
    }
    function slamLand() {                                              // đáp đất: nổ vùng, trúng mọi địch trong bán kính
      const P = root.position, pt = new THREE.Vector3();
      for (const tg of targets) {
        if (!tg.unit || tg.unit.dead || tg.unit.owner === "player") continue;
        const o = tg.obj.position, d = Math.hypot(o.x - P.x, o.z - P.z) - (tg.radius ?? 0.5);
        if (d > AIR_SLAM.r) continue;
        pt.set(o.x, P.y + 0.8, o.z);
        onHit(tg, { move: "NhayChem", point: pt.clone(), dir: new THREE.Vector3(o.x - P.x, -1, o.z - P.z).normalize(), mul: AIR_SLAM.k });
      }
      mist.burst(P.clone().setY(P.y + 0.3), { power: 1.2, radius: AIR_SLAM.r * 0.6, n: 60 });
      HF.hit(P.clone().setY(P.y + 0.2), new THREE.Vector3(0, 1, 0), { kinds: kind === "oni" ? ["spark", "smoke"] : ["spark"], power: 1.4 });
      fx.hit?.(P.clone().setY(P.y + 0.3), kind === "arissa" ? 0xff2a50 : kind === "oni" ? 0x3fb8ff : 0xff1838, true);
      if (party.cur === me) cam.shake(0.35);
    }
    function airDash() {                                               // lướt ngang trên không, 1 lần / lần nhảy
      if (!jp || jp.dashed || jp.slam) return;
      const k = (c) => (keys.has(c) ? 1 : 0), d = new THREE.Vector3();
      d.addScaledVector(cam.forward, fwdAx(k)).addScaledVector(cam.right, sideAx(k)); d.y = 0;
      if (d.lengthSq() < 1e-4) d.set(Math.sin(root.rotation.y), 0, Math.cos(root.rotation.y));   // không bấm hướng: lướt tới trước
      d.normalize(); root.rotation.y = Math.atan2(d.x, d.z);
      jp.dashed = true; jp.dash = { d, t: 0, q: 0 }; jp.vy = Math.max(jp.vy, 0);
      fx.sound?.("dash", root.position, 0.8);
      if (kind === "oni") S.dodgeFx?.(root.position.clone(), root.position.clone().addScaledVector(d, AIR_DASH.dist * (jp.K?.air ?? 1)));
      else if (kind === "jenifer") GHOST.on(A.model, AIR_DASH.T + 0.1);
      else mist.burst(root.position.clone().setY(root.position.y + 0.9), { power: 0.45, radius: 0.5, n: 12 });
    }
    function jumpTick(dt) {
      if (!jp) return false;
      const D = jp.dash;
      if (D) {                                                         // đang lướt: treo trên không, dời thẳng theo hướng lướt
        D.t += dt; const k = Math.min(1, D.t / AIR_DASH.T), q = AIR_DASH.dist * (jp.K?.air ?? 1) * (1 - (1 - k) * (1 - k));
        const nx = root.position.x + D.d.x * (q - D.q), nz = root.position.z + D.d.z * (q - D.q); D.q = q;
        if (!bounds || (nx > bounds[0] && nx < bounds[1] && nz > bounds[2] && nz < bounds[3])) { root.position.x = nx; root.position.z = nz; }
        A.model.rotation.x = Math.sin(Math.PI * k) * 0.45;             // chúi người tới khi lướt
        if (kind === "oni" && Math.random() < 0.8) S.smoke?.emit(root.position.clone().setY(root.position.y + 0.6 + Math.random()), 0, 0.5, 0, 0.6, 0.45);
        U.drive = { x: D.d.x, z: D.d.z, speed: 0 }; U.air = jp.y;
        if (k >= 1) { jp.dash = null; A.model.rotation.x = 0; }
        return true;
      }
      if (jp.hang > 0) {                                               // đang khựng (sóng xung kích vừa bung) -> hết khựng thì bật lên lộn nhào
        jp.hang -= dt; U.air = jp.y; U.drive = { x: 0, z: 0, speed: 0 };
        if (jp.hang <= 0) {
          jp.vy = JUMP.v2 * (jp.K?.jv ?? 1);
          A.play("LonNhao", { from: 0.5, to: 1.45, speed: 1.25, fade: 0.06 });
          if (kind === "jenifer") GHOST.on(A.model, 0.6);
        }
        return true;
      }
      jp.vy -= JUMP.g * (jp.K?.g ?? 1) * (jp.flip && !jp.slam && jp.vy < 0 && kMile() >= 1 ? 0.5 : 1) * dt; jp.y += jp.vy * dt;   // mốc 5: rơi chậm sau lộn nhào
      if (jp.y <= 0 && jp.vy < 0) {                                    // tiếp đất: bổ nhào -> nổ vùng (NhayChem chạy tiếp) · thường -> khuỵu gối (clip Nhay)
        const slam = jp.slam; jp = null; U.air = 0; A.model.rotation.x = 0;
        if (slam) slamLand(); else { A.play("Nhay", { from: 1.3, to: 1.62, speed: 1.6, fade: 0.06 }); CF.dust(root.position, 2.4); }
        return true;
      }
      U.air = jp.y;
      jv.set(0, 0, 0);                                                 // bay ngang theo W A S D (như lúc chạy)
      if (party.cur === me && cam.active) {
        const k = (c) => (keys.has(c) ? 1 : 0);
        jv.addScaledVector(cam.forward, fwdAx(k)).addScaledVector(cam.right, sideAx(k)); jv.y = 0;
      }
      if (jv.lengthSq() > 1e-4) {
        jv.normalize();
        const h = Math.atan2(jv.x, jv.z), d = Math.atan2(Math.sin(h - root.rotation.y), Math.cos(h - root.rotation.y));
        root.rotation.y += THREE.MathUtils.clamp(d, -dt * 8, dt * 8);
        U.drive = { x: jv.x, z: jv.z, speed: JUMP.run * (jp.K?.run ?? 1) * (U.speedMul ?? 1) * (jp.flip ? 1.3 : 1) };
      } else U.drive = { x: 0, z: 0, speed: 0 };
      const s = A.state;                                               // hết đoạn bật / lộn mà chưa chạm đất: tư thế rơi (lặp)
      if (!jp.slam && jp.y > 0.25 && (!s || (s.name !== "Roi" && s.t >= s.dur - 0.18)) && A.has("Roi")) A.play("Roi", { loop: true, fade: 0.18 });
      return true;
    }

    const heroPos = new THREE.Vector3();
    const focus = () => (me.mountFocus ? me.mountFocus() : ride && ride.controlsHero && root.parent !== scene ? ride.dragonPos() : root.getWorldPosition(heroPos));

    // ---------- chết / hồi sinh ----------
    function die() {
      dead = true; deadT = 0; U.drive = null; jp = null; U.air = 0;
      notify(`💀 ${K.short} ngã xuống · hồi sinh sau ${RESPAWN} giây`);
      party.onHeroDie?.(me);                                           // rpg.js: mất bớt tu vi
    }
    function respawn() {
      dead = false;
      A.model.rotation.x = 0; A.model.position.y = 0;
      if (!root.parent) scene.add(root);
      root.position.set(homeAt[0], standAt(homeAt[0], homeAt[1]), homeAt[1]);   // hồi sinh ở làng (home), không phải chỗ vừa qua cổng
      combat.revive(U); U.ground = root.position.y;
      if (!U.ring.parent) scene.add(U.ring, U.mark);
      A.setBase("Dung", 0);
      notify(`✨ ${K.short} hồi sinh`);
      party.onHeroRespawn?.(me);
    }

    // ---------- rồng Nyx (Arissa): dựng khi bấm R lần đầu ----------
    let ride = null, nyxObj = null, building = false;
    function buildNyx() {
      if (nyxObj) return;
      const t0 = performance.now();
      nyxObj = makeNyx(); nyxObj.userData.skyIgnore = true;
      const p = root.position; nyxObj.position.set(p.x - 14, standAt(p.x, p.z) + 9, p.z - 10);
      scene.add(nyxObj);
      ride = createDragonRide({ dragon: nyxObj, hero: A, scene, mist, bounds, groundAt, sky });
      ride.dragonPos = () => nyxObj.getWorldPosition(new THREE.Vector3());
      S.ride = ride; me.ride = ride; me.nyx = nyxObj;
      console.log(`PROBE Nyx dựng ${Math.round(performance.now() - t0)} ms`);
    }
    // dựng Nyx chặn máy (lần đầu ~7 s có ảnh vẽ sẵn, sau đó ~0,05 s nhờ bộ nhớ trình duyệt) -> chỉ dựng khi bấm R lần đầu, báo trước
    // Nyx chỉ còn là rồng trợ chiến của chiêu E (thú cưỡi giờ chọn lúc bắt đầu ván) -> không lên rồng nữa
    function callDragon(then = null) {
      if (dead || building || me.mounted) return;
      if (!ride) {
        if (!nyx) return;
        building = true; notify("🐉 Đang gọi rồng Nyx... (lần đầu máy có thể đứng vài giây)");
        setTimeout(() => requestAnimationFrame(() => setTimeout(() => { buildNyx(); building = false; notify("🐉 Nyx đã tới"); then?.(); }, 30)), 30);
        return;
      }
      return;
      if (ride.state === "free") ride.center.copy(root.position);
      if (ride.state === "riding" && overRock(nyxObj.position)) { notify("🐉 Bên dưới là núi - bay ra chỗ đất trống rồi hạ cánh"); return; }
      ride.toggle();
    }

    // ---------- mỗi khung ----------
    const mv = new THREE.Vector3(), wp = new THREE.Vector3();
    let held = false, wasRiding = false, edgeSaid = false, swingT = 0, foeScan = 0, hpWas = 1e9;
    const foeList = [];
    stage.onFrame((dt) => {
      const mine = party.cur === me && cam.active;                     // người chơi đang điều khiển tướng này
      // mục tiêu gần (quái, thú, quân địch) cho đường kiếm
      targets.length = 0;
      const P = root.position;
      me.castT = Math.max(0, (me.castT ?? 0) - dt);
      let near = null, nearD = 1e9;
      for (const o of units.list) {
        if (o === U || o.dead || o.owner === "player" || o.kind === "building" || o.inside) continue;
        if (Math.abs(o.root.position.x - P.x) > 20 || Math.abs(o.root.position.z - P.z) > 20) continue;   // 20 m: trăng rồng Arissa 18 m, kim máu Jenifer 14 m
        // giữ 1 đối tượng cố định cho mỗi con: chiêu nhớ "đã trúng" bằng Set(tg) -> tạo mới mỗi khung làm Q trúng lặp mỗi khung
        let tg = tgCache.get(o); if (!tg) { tg = { unit: o }; tgCache.set(o, tg); }
        tg.obj = o.root; tg.radius = o.r + 0.15 + reachNow(); tg.h0 = 0.1; tg.h1 = o.h ?? 1.8;
        targets.push(tg);
        if (o.owner === "enemy" || o.owner === "boss") { const d = Math.hypot(o.root.position.x - P.x, o.root.position.z - P.z) - o.r; if (d < nearD) { nearD = d; near = o; } }
      }
      const riding = !!(ride && ride.controlsHero) || !!me.mounted;
      me.riding = !!(ride && ride.controlsHero);
      if (riding !== held) { held = riding; U.held = riding; if (!riding) { root.getWorldPosition(wp); U.ground = standAt(wp.x, wp.z); } }
      if (dead) {
        deadT += dt; U.drive = null;
        A.model.rotation.x = Math.max(-1.45, A.model.rotation.x - dt * 3.2);
        if (deadT > RESPAWN) respawn();
      } else if (!riding && dodgeTick(dt)) {
        // đang nhảy né: units.js lái theo U.drive
      } else if (!riding && jumpTick(dt)) {
        // đang nhảy / lộn nhào trên không
      } else if (!riding) {
        // hướng đi: tướng đang điều khiển = WASD theo máy quay · góc RTS = theo đường units.js đã tìm · đồng đội = theo tướng đang điều khiển
        mv.set(0, 0, 0);
        let run = false, face = null, sprint = 1;
        if (mine) {
          const k = (c) => (keys.has(c) ? 1 : 0);
          mv.addScaledVector(cam.forward, fwdAx(k)).addScaledVector(cam.right, sideAx(k));
          run = true; if (keys.has("ShiftLeft") || keys.has("ShiftRight")) sprint = 1.35;   // 2026-11-21: WASD chạy luôn (Shift liên tục dễ bật Sticky Keys Windows -> mất phím), giữ Shift chạy nhanh hơn
        } else if (U.path.length) {
          const w = U.path[0], dx = w.x - P.x, dz = w.z - P.z, d = Math.hypot(dx, dz);
          if (d < (U.path.length === 1 ? 0.5 : 1.5)) U.path.shift(); else { mv.set(dx / d, 0, dz / d); run = d > 6 || U.path.length > 1; }
        } else if (near && nearD < 6 && (cam.active || nearD < 3) && !(cam.active && party.cur !== me && party.cur.root.position.distanceTo(P) > 15)) {   // đồng đội / đứng yên ở góc RTS: địch tới gần thì xông vào chém
          const dx = near.root.position.x - P.x, dz = near.root.position.z - P.z, d = Math.hypot(dx, dz);
          if (nearD > 1.3) { mv.set(dx / d, 0, dz / d); run = nearD > 3; }
          else { face = Math.atan2(dx, dz); if ((swingT -= dt) < 0 && !A.state && !S.busy) { swingT = 0.5; A.comboPress(); } }
        } else if (cam.active && party.cur !== me && !party.cur.dead && !party.cur.riding && !party.cur.mounted) {   // tướng chính đang bay: đứng chờ  // đi theo tướng đang điều khiển (bên trái phía sau ~3 m)
          const L = party.cur.root, lp = L.getWorldPosition(wp);
          const tx = lp.x - Math.sin(L.rotation.y) * 2.2 + Math.cos(L.rotation.y) * 1.8, tz = lp.z - Math.cos(L.rotation.y) * 2.2 - Math.sin(L.rotation.y) * 1.8;
          const dx = tx - P.x, dz = tz - P.z, d = Math.hypot(dx, dz);
          if (d > 25 && !party.cur.riding && !party.cur.mounted) { P.set(tx, standAt(tx, tz), tz); U.ground = P.y; }   // bị bỏ xa (rồng bay, dịch chuyển): nhảy tới
          else if (d > 1.2) { mv.set(dx / d, 0, dz / d); run = d > 4; }
        }
        if (mine && cam.lock && mv.lengthSq() < 1e-4) { const q = cam.lock.root.position; face = Math.atan2(q.x - P.x, q.z - P.z); }   // khoá mục tiêu: đứng yên thì luôn quay mặt vào mục tiêu
        if (mine && mouseHeld && cam.active) click();                          // giữ chuột: tự bấm tiếp combo
        if (mine && mv.lengthSq() > 1e-4 && A.canMove && !S.busy) A.cancel(0.14);   // đòn thường đã chém xong nhát cuối: bấm hướng là chạy luôn
        const busy = !!A.state || S.busy;
        if (face != null && !busy) { const dd = Math.atan2(Math.sin(face - root.rotation.y), Math.cos(face - root.rotation.y)); root.rotation.y += THREE.MathUtils.clamp(dd, -dt * 10, dt * 10); }
        if (mv.lengthSq() > 1e-4 && !busy) {
          mv.normalize();
          const h = Math.atan2(mv.x, mv.z), d = Math.atan2(Math.sin(h - root.rotation.y), Math.cos(h - root.rotation.y));
          root.rotation.y += THREE.MathUtils.clamp(d, -dt * 12, dt * 12);
          A.setBase(run ? "Chay" : "Di");
          U.drive = { x: mv.x, z: mv.z, speed: A.speed() * (U.speedMul ?? 1) * sprint };   // speedMul: tốc chạy theo cảnh giới (rpg.js)
        } else {
          if (!busy) A.setBase("Dung");
          U.drive = { x: 0, z: 0, speed: 0 };                          // luôn lái tay: units.js không tự xoay gốc (tướng mặt +Z, quân thường +X)
        }
      }
      if (me.lunge) {                                                  // lướt tới quái (click)
        const L = me.lunge, q = L.e.root.position, P = root.position, dx = q.x - P.x, dz = q.z - P.z, d = Math.hypot(dx, dz) || 1;
        const s = Math.min(L.left, 22 * dt), nx = P.x + dx / d * s, nz = P.z + dz / d * s;
        if (L.e.dead || (L.t -= dt) <= 0 || L.left <= 0.05 || nav?.isBlocked?.(nx, nz)) me.lunge = null;
        else { P.x = nx; P.z = nz; L.left -= s; root.rotation.y = Math.atan2(dx, dz); }
      }
      if (mine && !dead && U.drive?.speed > 0 && !U.air) {             // bụi chân khi chạy nhanh (giữ Shift / đẩy hết cần gạt)
        me.stepT = (me.stepT ?? 0) - dt;
        if (me.stepT <= 0 && (keys.has("ShiftLeft") || keys.has("ShiftRight"))) { me.stepT = 0.17; CF.dust(root.position, 1); }
      }
      if (party.cur === me) CF.lowHp(dead || !U ? 1 : U.hp / U.maxHp);
      if (!me.ultFx && A.bladeBone) me.ultFx = createBladeFlame({ THREE, scene, bone: A.bladeBone, base: new THREE.Vector3(0, 0.3, 0), tip: (A.daoTip ?? new THREE.Vector3(0, 1.2, 0)).clone(), color: new THREE.Color(K.color ?? "#ffd98a").getHex(), max: 160, rate: 70 });
      me.ultFx?.update(dt, !dead && !me.bf && party.cur === me && (me.energy ?? 0) >= 50, stage.camera.position);   // đủ năng lượng tuyệt chiêu: lưỡi kiếm toả lửa màu tướng
      A.update(dt);
      me.bf?.update(dt, !dead, stage.camera.position);              // Đạo Điểm nhánh lửa vũ khí (Quỷ Hoả Đao)
      if (lods) lods.update(stage.camera.position, root.getWorldPosition(wp), [30, 85]);
      else A.updateLod?.(stage.camera.position, 30, 85);
      S.update(dt);
      if (party.cur === me) {
        cam.air = U.air ?? 0;                                           // máy quay lùi ra / bám chặt khi tướng ở trên cao
        cam.riding = !!(me.riding || me.mounted);
        // địch đang giao chiến (máy quay chiến đấu / đánh trùm): trong 15 m mà đang nhắm mình / đồng đội, hoặc sát < 7 m; trùm: trong 25 m
        if (cam.active && (foeScan -= dt) <= 0) {
          foeScan = 0.25; foeList.length = 0;
          for (const o of units.list) {
            if (!isFoe(o)) continue;
            const d = Math.hypot(o.root.position.x - P.x, o.root.position.z - P.z), b = bossy(o);
            if (d < (b ? 25 : 15) && (b || d < 7 || (o.target && o.target.owner === "player"))) foeList.push(viewOf(o));
          }
          cam.setFoes(foeList);
        }
        if (cam.active && U.hp < hpWas - Math.max(1, U.maxHp * 0.02)) cam.shake(0.14);   // bị đánh: rung nhẹ
        hpWas = U.hp;
      }                        // máy quay lùi ra / bám chặt khi tướng ở trên cao
      if (!jp && !dg && S.lift !== undefined) { if (S.lift != null) { U.air = S.lift; me.lifted = true; } else if (me.lifted) { U.air = 0; me.lifted = false; } }   // chiêu nâng người (Arissa Thiên Long Giáng)
      if (me.echo && !S.busy && !A.state && !dead) { const k = me.echo; me.echo = null; me.echoing = true; S.ready?.(k); S.cast(k); me.echoing = false; }
      marks?.update(dt);
      U.invuln = !!S.invulnerable || !!(dg && dg.t < dg.ifr) || !!jp?.dash;
      if (S.status) for (const tg of targets) { const st = S.status(tg.obj); if (st?.t > 0) { tg.unit.slowT = Math.max(tg.unit.slowT ?? 0, 0.2); tg.unit.slow = 0.7; } }   // vũng bóng: chậm 30%
      if (ride) {
        if (ride.state === "free") ride.center.copy(root.position);
        // lái tay khi đang cưỡi + góc nhập vai; góc RTS: rồng tự bay vòng quanh chỗ đang bay
        const manual = mine;
        if (manual !== ride.manual) { ride.manual = manual; if (!manual) ride.center.copy(nyxObj.position); }
        const k = (c) => (manual && keys.has(c) ? 1 : 0);
        ride.input.fwd = k("KeyW") - k("KeyS");
        ride.input.turn = k("KeyD") - k("KeyA");
        ride.input.up = k("Space") - k("KeyC");
        ride.input.fast = !!(k("ShiftLeft") || k("ShiftRight"));
        ride.update(dt);
        if (mine && ride.state === "riding" && !cam.dragging) {        // máy quay bám sau lưng rồng (giữ chuột phải thì tự xoay nhìn quanh)
          const d = Math.atan2(Math.sin(ride.heading - cam.yaw), Math.cos(ride.heading - cam.yaw));
          cam.yaw += d * Math.min(1, dt * 2.2);
        }
        if (ride.edge && !edgeSaid && mine) { notify("🐉 Đã tới mép bản đồ - Nyx tự quay vào"); edgeSaid = true; } else if (!ride.edge) edgeSaid = false;
      }
      mist.update(dt, { speed: A.speed() });
      if (me.riding !== wasRiding) { if (party.cur === me) cam.distTo = me.riding ? 14 : cam.P.explore; wasRiding = me.riding; }   // cưỡi rồng: lùi máy quay ra xa
      if (hurt > 0) { hurt -= dt; me.calmT = 0; }
      me.calmT += dt;                                                  // hồi linh lực: nhanh hơn khi không giao tranh
      if (!dead) me.mp = Math.min(me.mpMax, me.mp + me.mpRegen * (me.calmT > MANA.calm ? MANA.idle : 1) * dt);
    });
    Object.assign(me, { unit: U, A, S, cam, ride, cast, key, click, dodge, jump, focus, toggle, buildNyx });
    me.onDrink = (id) => {                                             // uống thuốc: vầng sáng xoáy lên quanh người (đỏ máu / xanh linh lực / tím Hồi Nguyên)
      const c = id.startsWith("hp") ? 0xff4a5a : id.startsWith("mp") ? 0x4ac0ff : 0xc79bff, p = root.position.clone().setY(root.position.y + 0.1);
      vfx.airBurst(p, { color: c, r: 1.6, life: 0.5 });
      HF.hit(p.clone().setY(p.y + 1.2), new THREE.Vector3(0, 1, 0), { kinds: ["spark"], power: 0.6 });
      fx.sound?.("charge", root.position, 0.5);
    };
    // viền sáng (rim light) quanh tướng: tướng nổi khỏi nền tối; tướng đang điều khiển sáng hơn. Bản xa nạp sau -> quét lại mỗi giây
    me.rim = addRimLight(A.model, { color: K.color ?? "#ffd98a", strength: 0.35 });   // lib3d/rimlight.js
    let rimT = 0;
    stage.onFrame((dt) => { if ((rimT -= dt) <= 0) { rimT = 1; me.rim.refresh(); } me.rim.strength += ((party.cur === me ? 0.7 : 0.3) - me.rim.strength) * Math.min(1, dt * 4); }, "viền sáng tướng");
    me.syncBlade = () => {                                             // nhánh cấp 5 có lửa bám lưỡi (daodiem.js blade): bật / đổi màu / tắt khi tẩy điểm
      const c = me.mods.blade, bone = A?.bladeBone;
      if (c != null && bone) { if (!me.bf) me.bf = createBladeFlame({ THREE, scene, bone, base: new THREE.Vector3(0, 0.35, 0), tip: (A.daoTip ?? new THREE.Vector3(0, 1.2, 0)).clone(), color: c }); else me.bf.setColor(c); }
      else if (me.bf) { me.bf.dispose(); me.bf = null; }
    };
    me.setDao(me.dao);
    // vũ khí mua ở chợ (armory.js): rpg.js apply() gọi khi trang bị / tháo; null = vũ khí gốc
    me.wpn = null;
    me.setWeapon = (id) => { id = ARMS[id] ? id : null; if (id === me.wpn) return; me.wpn = id; me.setDao(me.dao); return equipWeapon(A, kind, id); };
    let wT = 0; stage.onFrame((dt) => { if (me.wpn) tickWeapon(A, (wT += dt)); }, "vầng sáng vũ khí");
    { const raw = S && Object.getOwnPropertyDescriptor(S, "list")?.get;   // Viên Mãn: tên chiêu "Thần · …"
      if (raw) Object.defineProperty(S, "list", { configurable: true, get: () => raw.call(S).map((x) => ((me.mods.tier?.[trackOf(kind, x.key)] ?? 0) >= 5 ? { ...x, name: "Thần · " + x.name } : x)) }); }
    Object.defineProperties(me, {
      energy: { get: () => S.energy ?? S.blood ?? 0 },
      active: { get: () => cam.active && party.cur === me },
    });
    return me;
  }
}
