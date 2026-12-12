// CHỢ TRONG THÀNH + THƯƠNG NHÂN (2026-11-25, bản điện thoại: không xây nhà / tạo quân -> thành dựng sẵn, nông dân đổi thành người bán hàng)
//   import { createMarket } from "./lib3d/market.js";
//   const MK = createMarket({ scene, heightAt, nav, makePerson, x0: 24, x1: 62, z: 0, bank, shop, rpg: () => party.rpg, hero: () => party.cur, notify, onStall });
//   - Dãy sạp 2 bên đường chợ (dọc trục x, tâm đường z), mỗi sạp 1 thương nhân đứng sau quầy quay ra đường; đường lát đá; sạp chặn lưới đi
//   - MK.near(x, z, r = 4.5) -> thương nhân gần nhất trong r m (hoặc null) · MK.open(m) -> bảng mua bán của người đó · MK.update(dt) mỗi khung
//   - makePerson(gender) -> Group có userData.update(dt) (peasant_crowd.js makePeasant) · onStall(obj) -> đổ bóng / sáng tối (game.js)
// Hàng: Dược sư (bình máu / linh lực - shop.js), Đan sư (đan dược - rpg.addPill), Thợ rèn (rèn vũ khí lên phẩm, ngọc thô),
//       Tạp hoá (linh thảo, linh thạch, đá - đổi bằng vàng), Quán ăn (ăn ngay hồi máu), sạp vải / gốm (chỉ chào hàng)
import { THREE } from "../../lib3d/core.js";
import { marketStall, marketGate, lanternString } from "../../lib3d/kientruc.js";
import { surface, SCALE } from "../../lib3d/surfaces.js";
import { POTIONS, potionIcon } from "./shop.js";
import { ARMS } from "./armory.js";   // vũ khí tướng bán ở thợ rèn
import { PILLS, GEMS } from "./rpg.js";
import { getSamples } from "../../lib3d/samples.js";
import { signBoard, signPost, tableSet, hintSprite, speechSprite } from "./townplan.js";

// loại người bán: goods = kiểu sạp (kientruc.js marketStall) · sign = biển chữ · hi = câu chào
const KINDS = {
  potion: { wear: { tool: "bottle", hat: "band" }, sub: "Thuốc hồi máu · linh lực", buy: 1, color: 0x1f8a86, tint: 0x2f8aa8, vi: "Dược sư", icon: "🏮", goods: "pot", sign: "藥", g: "f", hi: "Thuốc tốt đây, đi đánh quái nhớ mang theo vài bình!" },
  pill: { wear: { carry: "gourd", hat: "crown" }, sub: "Đan dược tăng tu vi", buy: 1, color: 0x7a3a9a, tint: 0x6a3aa8, vi: "Đan sư", icon: "⚗️", goods: "pill", sign: "丹", g: "m", hi: "Đan dược luyện từ linh thảo thượng hạng, tu vi tăng vùn vụt." },
  smith: { wear: { tool: "hammer", hat: "cap" }, sub: "Binh khí · rèn · ngọc", buy: 1, color: 0x34506e, tint: 0x4a3a2e, vi: "Thợ rèn", icon: "⚒️", goods: "weapon", sign: "鐵", g: "m", hi: "Binh khí tốt cả đấy - mỗi thanh một tính, chọn cho hợp tay. Mang vũ khí cũ tới, ta rèn cho sắc gấp bội." },
  general: { wear: { carry: "herb", hat: "cone" }, sub: "Linh thảo · linh thạch · đá · gỗ", buy: 1, color: 0x4a8a2a, tint: 0xd0a02a, vi: "Tạp hoá", icon: "🧺", goods: "herb", sign: "雜", g: "f", hi: "Linh thảo, linh thạch, đá tảng... thiếu gì cứ hỏi." },
  food: { wear: { carry: "tray", hat: "band" }, sub: "Bánh bao · mì · gà nướng", buy: 1, color: 0xe07a1e, tint: 0xc0602a, vi: "Quán ăn", icon: "🍜", goods: "fruit", sign: null, g: "f", hi: "Bánh bao nóng hổi, ăn vào là khoẻ ngay!" },
  cloth: { wear: { carry: "bolt", tool: "fan" }, sub: "Lụa là · vải vóc", buy: 0, color: 0xc0281e, tint: 0xc83a62, vi: "Hàng vải", icon: "🧵", goods: "cloth", sign: null, g: "f", hi: "Lụa mới về từ phương nam, đẹp lắm!" },
  fruit: { wear: { carry: "basket", hat: "cone" }, sub: "Hoa quả tươi", buy: 0, color: 0xc8402a, tint: 0x7a8a2a, vi: "Hoa quả", icon: "🍑", goods: "fruit", sign: null, g: "f", hi: "Đào tiên mới hái, ngọt lịm đây!" },
  pottery: { wear: { carry: "jar", hat: "cone" }, sub: "Chum vại · bát đĩa", buy: 0, color: 0x8a5a2a, tint: 0x5a7a50, vi: "Hàng gốm", icon: "🏺", goods: "pot", sign: null, g: "m", hi: "Chum vại, bát đĩa - gốm làng ta nung kỹ." },
};
// thứ tự sạp: phía bắc đường rồi phía nam, từ gần sân làng ra cổng - MỖI NGHỀ 1 SẠP (2026-11-26: sạp lặp làm rối),
// 4 sạp mua được gần sân làng, quán ăn (có bàn ghế) giữa chợ, sạp chỉ bày hàng ở cuối
const ORDER = [["potion", "smith", "food", "cloth"], ["pill", "general", "fruit", "pottery"]];
// đan bán sẵn (giá vàng, cảnh giới tối thiểu L) - loại cần vật phẩm cơ duyên vẫn phải tự luyện
const PILL_SALE = [["hoixuan", 40, 0], ["tukhi", 70, 0], ["cuonghuyet", 140, 2], ["homenh", 180, 3], ["truco", 320, 7], ["kimdan", 950, 11]];
const RAW = [["herb", "🌿 Linh thảo", 10, 30], ["spirit", "💎 Linh thạch", 5, 60], ["stone", "🪨 Đá", 50, 40], ["wood", "🪵 Gỗ", 50, 25]];
const FOOD = [["Bánh bao", "🥟", 15, 0.25], ["Bát mì bò", "🍜", 30, 0.5], ["Gà nướng", "🍗", 55, 0.9]];

const CSS = `
.mk-box{position:fixed;inset:0;z-index:140;display:none;align-items:center;justify-content:center;background:#0008}
.mk-box>div{width:min(460px,94vw);max-height:90vh;overflow:auto;padding:10px 12px;border-radius:14px;background:#1a1408f4;border:1px solid #d9b56a;color:#f6ecd4;font:13px sans-serif}
.mk-hd{display:flex;align-items:center;gap:8px}.mk-hd b{font-size:15px;flex:1 1 auto}.mk-hd span{flex:none}
.mk-hi{margin:4px 0 8px;font-style:italic;color:#e8d8b0;opacity:.85}
.mk-row{display:flex;align-items:center;gap:8px;margin:5px 0;padding:4px 6px;border-radius:9px;background:#ffffff08}
.mk-row .ic{flex:none;width:32px;text-align:center;font-size:22px}
.mk-row .tx{flex:1 1 auto;min-width:0;width:auto;line-height:1.3}.mk-row small{opacity:.75}
.mk-box button{all:unset;box-sizing:border-box;flex:none;display:inline-flex;align-items:center;justify-content:center;min-width:44px;height:32px;margin-left:4px;border-radius:8px;padding:0 10px;background:#5a4420;color:#fff3d6;font:700 13px sans-serif;white-space:nowrap;cursor:pointer}
.mk-box button[disabled]{opacity:.4}
.mk-box button.on{background:#2f6a3a}.mk-good{color:#9fe8a0}.mk-bad{color:#ff9f8a}.mk-sec{margin:10px 0 2px;font-weight:700;color:#ffd98a}
`;

export function createMarket({ scene, heightAt, nav, makePerson, x0 = 24, x1 = 51, z = 0, gap = 9, half = 8.5, bank, shop, rpg = () => null, hero = () => null, notify = () => {}, onStall = () => {} }) {
  if (!document.getElementById("mk-css")) { const st = document.createElement("style"); st.id = "mk-css"; st.textContent = CSS; document.head.appendChild(st); }
  const group = new THREE.Group(); group.name = "market"; scene.add(group);
  const merchants = [];
  // đường chợ lát GẠCH ẤM rộng hết 2 dãy sạp (khác hẳn đá xám sân làng - 2026-11-25 người dùng: "chưa phân biệt đâu là chợ")
  // 2026-11-26: lối đi giữa 2 dãy sạp ~14 m (trước ~7 m - "đi trong chợ khá nhỏ"), sạp cách nhau 9 m
  const RW = 2 * (half + 1.8);
  {
    const L = x1 - x0 + 14, cx = (x0 + x1) / 2, geo = new THREE.PlaneGeometry(L, RW, Math.ceil(L / 4), Math.ceil(RW / 3)).rotateX(-Math.PI / 2), p = geo.attributes.position, uv = geo.attributes.uv;
    for (let i = 0; i < p.count; i++) { const x = p.getX(i) + cx, zz = p.getZ(i) + z; p.setY(i, heightAt(x, zz) + 0.06); uv.setXY(i, x / SCALE.ashlar, zz / SCALE.ashlar); }
    geo.computeVertexNormals();
    const m = surface("ashlar").clone(); m.color.set(0xd2a888);
    const road = new THREE.Mesh(geo, m); road.position.x = cx; road.receiveShadow = true; group.add(road);
  }
  // cổng chào 市集 hai đầu chợ (lối đi dọc trục x) + biển chữ Việt "CHỢ" dưới xà
  const span = 2 * half - 1.5;
  for (const [gx, rot] of [[x0 - 5.5, Math.PI / 2], [x1 + 5.5, -Math.PI / 2]]) {
    const gt = marketGate({ text: "市 集", span });
    gt.position.set(gx, heightAt(gx, z), z); gt.rotation.y = rot; group.add(gt); onStall(gt);
    const sp = signPost({ title: "🏮 CHỢ", sub: "Thuốc · Đan · Binh khí · Tạp hoá · Quán ăn", w: 4.4 }), sx = gx, sz2 = z + span / 2 + 3;   // biển cắm bên lề, cạnh cổng
    sp.position.set(sx, heightAt(sx, sz2), sz2); sp.rotation.y = rot; group.add(sp);
    for (const [dx] of sp.userData.posts) nav?.block(sx, sz2 + dx * (rot > 0 ? 1 : -1), 0.4, 0.4, 0);
    for (const sz of [-1, 1]) nav?.block(gx, z + sz * span / 2, 1.3, 1.3, 0);
  }
  // dây lồng đèn giăng ngang đường: cột đặt ở KHE giữa 2 sạp (không chắn lối đi)
  const nRow = Math.max(...ORDER.map((r) => r.length)), PL = half - 0.9;
  for (let i = 0; i < nRow - 1; i++) {
    const x = x0 + (i + 0.5) * gap;
    const ls = lanternString({ len: 2 * PL, H: 4.6, sag: 0.8, n: 6 });
    ls.position.set(x, heightAt(x, z), z); ls.rotation.y = Math.PI / 2; group.add(ls);
    for (const sz of [-1, 1]) nav?.block(x, z + sz * PL, 0.5, 0.5, 0);
  }
  let seed = 7;
  ORDER.forEach((row, side) => {
    const sz = side ? -1 : 1;                                        // bắc (+z) / nam (-z)
    row.forEach((kind, i) => {
      const x = x0 + i * gap; if (x > x1 + 0.1) return;
      const K = KINDS[kind], sZ = z + sz * half, rot = sz > 0 ? Math.PI : 0;   // mặt quầy (+z của sạp) quay ra đường
      const st = marketStall({ goods: K.goods, sign: K.sign, seed: seed++, color: K.color });   // mỗi nghề 1 màu mái / cờ
      st.position.set(x, heightAt(x, sZ), sZ); st.rotation.y = rot;
      group.add(st); onStall(st);
      nav?.block(x, sZ, 3.8, 2.6, rot);
      // đồ riêng sạp (không gộp vào sạp): biển chữ Việt trên mái, bàn ghế quán ăn
      const dress = new THREE.Group(); dress.position.copy(st.position); dress.rotation.y = rot; group.add(dress);
      const bd = signBoard({ title: `${K.icon} ${K.vi.toUpperCase()}`, sub: K.sub, w: 3.5, color: K.color });
      bd.position.set(0, 2.78, 1.85); dress.add(bd);                 // dựng trên mép trước mái vải: đứng gần (máy quay điện thoại thấp) vẫn thấy
      if (kind === "food") for (const tx of [-1.5, 1.5]) {
        const t = tableSet({ seed: seed + tx }); t.position.set(tx, 0, 3.3); t.rotation.y = tx * 0.3; dress.add(t);
        const wx = x + (rot ? -tx : tx), wz = sZ - sz * 3.3; nav?.block(wx, wz, 2.2, 2.2, 0);
      }
      let person = null;
      try { person = makePerson?.(K.g, K.tint); } catch (e) { console.warn("Thương nhân: không dựng được người", e); }
      const mz = sZ + sz * 0.6;                                       // đứng sau quầy (giữa sạp, lùi về phía kệ)
      if (person) {
        person.position.set(x, heightAt(x, mz), mz); person.rotation.y = sz > 0 ? Math.PI / 2 : -Math.PI / 2; group.add(person);   // người (peasant_crowd) nhìn theo +X gốc -> quay ra đường: bắc π/2, nam −π/2
        const U = person.userData, W = K.wear ?? {};                 // đồ nghề theo nghề (peasant_crowd.js): cầm tay / ôm trước ngực / mũ
        if (W.carry) U.setCarry?.(W.carry);
        if (W.tool) U.hold?.(W.tool);
        if (W.hat) U.setHat?.(W.hat);
      }
      let hint = null;
      if (K.buy) { hint = hintSprite("🛒 Bấm để mua"); hint.position.set(x, heightAt(x, mz) + 2.55, mz); group.add(hint); }
      const bub = speechSprite(K.hi, 1.6); bub.position.set(x, heightAt(x, mz) + 1.65, mz - sz * 1.3); group.add(bub);   // lơ lửng trên quầy, ngang mặt người bán (máy quay điện thoại thấp - cao hơn là ra khỏi khung hình)
      merchants.push({ kind, ...K, x, z: mz, face: [x, z], person, hint, bub, yaw0: sz > 0 ? Math.PI / 2 : -Math.PI / 2, near: false, cool: 0, talk: 0 });
    });
  });

  // ---------- bảng mua bán ----------
  const box = document.createElement("div"); box.className = "mk-box"; box.innerHTML = "<div></div>"; document.body.appendChild(box);
  let cur = null;
  const gold = () => Math.floor(bank?.has("gold") ?? 0);
  const row = (ic, title, sub, btns) => `<div class="mk-row"><div class="ic">${ic}</div><div class="tx"><b>${title}</b>${sub ? `<br><small>${sub}</small>` : ""}</div>${btns}</div>`;
  const b = (act, label, ok) => `<button data-a="${act}" ${ok ? "" : "disabled"}>${label}</button>`;
  function body(m) {
    const g = gold(), R = rpg(), L = R?.L ?? 0, H = hero();
    let h = `<div class="mk-hd"><span style="font-size:22px">${m.icon}</span><b>${m.vi}</b><span>💰 ${g}</span><button data-a="x">✕</button></div><div class="mk-hi">"${m.hi}"</div>`;
    if (m.kind === "potion") {
      const bag = shop?.bag ?? {};
      h += Object.entries(POTIONS).map(([id, P]) => row(potionIcon(id, 28), `${P.vi} <small>(có ${bag[id] ?? 0})</small>`, P.tip,
        b(`pot:${id}:1`, `${P.gold} 💰`, g >= P.gold) + b(`pot:${id}:5`, "×5", g >= P.gold * 5))).join("");
    } else if (m.kind === "pill") {
      h += PILL_SALE.map(([id, price, minL]) => { const P = PILLS[id]; const lock = L < minL;
        return row(P.icon, P.vi, lock ? `Cần cảnh giới bậc ${minL + 1} mới bán cho` : P.desc, b(`pill:${id}:${price}`, `${price} 💰`, !lock && g >= price)); }).join("");
      h += `<div class="mk-hi" style="font-size:12px">Đan bán sẵn là Hạ phẩm · uống trong bảng nhân vật ☯</div>`;
    } else if (m.kind === "smith") {
      const kind = H?.kind, eq = kind ? R?.armOf?.(kind) : null;
      h += `<div class="mk-sec">🗡️ Binh khí cho ${H?.kit?.short ?? "tướng"}</div>`;
      h += Object.entries(ARMS).map(([id, A]) => {
        const own = R?.ownArm?.(id), lock = L < A.minL;
        const sub = `<span class="mk-good">▲ ${A.good}</span><br><span class="mk-bad">▼ ${A.bad}</span>${lock ? `<br>Cần cảnh giới bậc ${A.minL + 1}` : ""}`;
        const btn = !own ? b(`arm:buy:${id}`, `${A.price} 💰`, !lock && g >= A.price && !!kind)
          : eq === id ? `<button class="on" disabled>Đang cầm</button>` : b(`arm:eq:${id}`, "Cầm", !!kind);
        return row(A.icon, A.vi, sub, btn);
      }).join("");
      if (eq) h += row("↩️", "Vũ khí gốc", "Cất binh khí mua, cầm lại vũ khí của tướng", b("arm:off", "Đổi", true));
      h += `<div class="mk-sec">⚒️ Rèn & ngọc</div>`;
      const W = R?.weapon, c = R?.weaponUpCost?.();
      h += W ? row("🗡️", `Vũ khí: ${R.gradeVi(W.grade)}`, c ? `Rèn lên ${R.gradeVi(W.grade + 1)}: ${R.costTxt(c)} · +1 lỗ khắc ngọc` : "Đã là Cực phẩm", b("forge", "Rèn", !!c && (bank?.can(c) ?? false))) : "";
      h += row("💠", "Ngọc thô (cấp 1, ngẫu nhiên)", "Khắc vào vũ khí trong bảng ☯ · 3 viên cùng loại ghép lên cấp", b("gem", "200 💰", g >= 200));
    } else if (m.kind === "general") {
      h += RAW.map(([k, name, n, price]) => row(name.split(" ")[0], `${name.split(" ").slice(1).join(" ")} ×${n}`, `Có ${Math.floor(bank?.has(k) ?? 0)}`, b(`raw:${k}:${n}:${price}`, `${price} 💰`, g >= price))).join("");
    } else if (m.kind === "food") {
      h += FOOD.map(([name, ic, price, k], i) => row(ic, name, `Ăn ngay: hồi ${Math.round(k * 100)} % máu`, b(`food:${i}`, `${price} 💰`, g >= price))).join("");
    } else h += `<div class="mk-hi">(Hàng này chỉ bày bán cho vui - mua thuốc, đan, rèn vũ khí ở các sạp có biển chữ.)</div>`;
    return h;
  }
  function draw() { if (cur) box.firstChild.innerHTML = body(cur); }
  function act(a) {
    const [k, p1, p2, p3] = a.split(":"), R = rpg(), H = hero();
    const coin = () => getSamples("static/vq/sfx/").play("coin", { vol: 0.8 });   // tiếng xu leng keng khi mua
    const pay = (n) => { const ok = bank?.pay({ gold: n }); if (ok) coin(); return ok; };
    if (k === "x") return close();
    if (k === "pot") { const g0 = gold(); shop?.buy(p1, +p2); if (gold() < g0) coin(); }
    else if (k === "pill") { if (pay(+p2)) { R?.addPill(p1, 0); notify(`⚗️ Mua ${PILLS[p1].icon} ${PILLS[p1].vi}`); } }
    else if (k === "forge") R?.upWeapon();
    else if (k === "arm" && H?.kind) {                                 // vũ khí tướng (armory.js): mua xong cầm luôn
      const A = ARMS[p2];
      if (p1 === "buy" && A && pay(A.price)) { R?.addArm(p2); R?.equipArm(H.kind, p2); notify(`${A.icon} Mua ${A.vi} - ${H.kit?.short ?? "tướng"} cầm ngay`); }
      else if (p1 === "eq" && A) { R?.equipArm(H.kind, p2); notify(`${A.icon} ${H.kit?.short ?? "Tướng"} cầm ${A.vi}`); }
      else if (p1 === "off") { R?.equipArm(H.kind, null); notify("↩️ Cầm lại vũ khí gốc"); }
    }
    else if (k === "gem") { if (pay(200)) { const t = Object.keys(GEMS)[(Math.random() * 5) | 0]; R?.addGem(t, 1); notify(`💠 Được ngọc ${GEMS[t].icon} ${GEMS[t].vi} cấp 1`); } }
    else if (k === "raw") { if (pay(+p3)) { bank.add(p1, +p2); notify(`🧺 +${p2} ${RAW.find((r) => r[0] === p1)[1]}`); } }
    else if (k === "food") { const [name, ic, price, f] = FOOD[+p1]; if (H?.unit && pay(price)) { H.unit.hp = Math.min(H.unit.maxHp, H.unit.hp + H.unit.maxHp * f); notify(`${ic} Ăn ${name}: hồi máu`); } }
    draw();
  }
  box.addEventListener("pointerdown", (e) => {
    e.stopPropagation();
    if (e.target === box) return close();
    const t = e.target.closest("[data-a]"); if (t && !t.disabled) act(t.dataset.a);
  });
  function open(m) { cur = m; draw(); box.style.display = "flex"; }
  function close() { box.style.display = "none"; cur = null; }

  function near(x, zz, r = 4.5) {
    let best = null, bd = r;
    for (const m of merchants) { const d = Math.hypot(m.x - x, m.z - zz); if (d < bd) { bd = d; best = m; } }
    return best;
  }
  let t = 0;
  function update(dt) {
    for (const m of merchants) m.person?.userData.update?.(dt);
    const HP = hero()?.root?.position;                               // chữ "🛒 Bấm để mua" hiện dần khi tướng tới gần sạp mua được
    // CHÀO KHÁCH: tướng tới gần (< 8 m) -> người bán quay sang nhìn, vẫy tay + bong bóng câu chào (mỗi người nghỉ 15 s mới chào lại); đi xa thì quay lại quầy
    for (const m of merchants) {
      const P = m.person; if (!P) continue;
      const d = HP ? Math.hypot(HP.x - m.x, HP.z - m.z) : 99, near = d < 8;
      m.cool -= dt; m.talk -= dt;
      if (near && !m.near && m.cool <= 0 && !cur) { P.userData.wave?.(2.2); m.talk = 4; m.cool = 15; }
      m.near = near;
      let want = m.yaw0;
      if (near) { const a = Math.atan2(-(HP.z - m.z), HP.x - m.x), off = Math.atan2(Math.sin(a - m.yaw0), Math.cos(a - m.yaw0)); want = m.yaw0 + Math.max(-1.2, Math.min(1.2, off)); }   // quay đầu tối đa ~70° (vẫn đứng sau quầy)
      const dy = Math.atan2(Math.sin(want - P.rotation.y), Math.cos(want - P.rotation.y)); P.rotation.y += dy * Math.min(1, dt * 4);
      const B = m.bub.material, show = m.talk > 0 && d < 14 ? 1 : 0;
      B.opacity += (show - B.opacity) * Math.min(1, dt * 6); m.bub.visible = B.opacity > 0.02;
    }
    for (const m of merchants) if (m.hint) {
      const d = HP ? Math.hypot(HP.x - m.x, HP.z - m.z) : 99, want = d < 7 && !cur && m.talk <= 0 ? 1 : 0, M = m.hint.material;   // đang chào khách: nhường chỗ cho bong bóng
      M.opacity += (want - M.opacity) * Math.min(1, dt * 5); m.hint.visible = M.opacity > 0.02;
    }
    if (cur && (t += dt) > 0.5) { t = 0; draw(); const H = hero(); if (H && Math.hypot(H.root.position.x - cur.x, H.root.position.z - cur.z) > 9) close(); }   // đi xa sạp: đóng bảng
  }
  return { group, merchants, near, open, close, update, get isOpen() { return !!cur; } };
}
