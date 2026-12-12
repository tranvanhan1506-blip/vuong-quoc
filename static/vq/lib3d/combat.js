// Đánh nhau / đi săn cho quân lính (units.js) - mỗi loài một cách tấn công:
//   sư tử, báo, hổ: VỒ (nhảy xổ tới từ xa rồi cắn) · sói, cáo, hà mã: CẮN nhanh · gấu: TÁT
//   voi: GIẬM CHÂN (chồm lên rồi giậm, quật cả những con đứng gần) · tê giác, lợn rừng: HÚC (lấy đà lao tới, hất văng)
//   ngựa vằn, hươu cao cổ, đà điểu: ĐÁ hậu · nai, linh dương: không đánh, chỉ chạy trốn (con mồi)
//   người: theo vũ khí cầm tay (weapons.js) - giáo đâm gần, cung tên / súng gây mê bắn xa (đạn bay thật)
//   const combat = createCombat({ units, scene, heightAt, nav, fow, onKill, onHit });
//   combat.attack(attackers, target) · combat.update(dt, t) (gọi SAU units.update) · combat.info(u) -> chữ mô tả cách đánh
//   Quân đứng yên tự đánh trả khi bị đánh, tự đánh thú dữ tới gần. Con mồi bị đánh thì cả đàn bỏ chạy.
//   u.atkSpec (đặt lúc tạo quân / nhà): cách đánh riêng { style, vi, icon, range, dmg, cd, shot, speed, bonus: { charge, mounted, building } }
//     nhà có atkSpec (tháp) thì tự bắn kẻ địch trong tầm, không đi đâu cả · u.armor: nhân sát thương nhận vào (0.6 = giáp dày)
//   combat.mods[owner] = { dmg, armor } - lò rèn nâng cấp cho người / kỵ binh của phe đó
//   onKill(u, by, hunters) - hunters: những quân đang đánh u lúc nó ngã (để nông dân xẻ thịt)
//   Quân đang bay (u.air > 2.5, xem units.js): chỉ quân bắn xa (hoặc cũng đang bay) mới đánh tới; bonus.air: nhân sát thương lên quân bay
//   Quân bị choáng (u.stunT > 0) không đánh · u.buffT + u.buff: đang được tăng sức (nhân sát thương) · u.dmgMul: hệ số sát thương riêng (anh hùng lên cấp)
//   u.minHp: máu sàn - đánh mãi cũng không xuống dưới (con vật săn để thuần hoá: phoenix_hunt.js)
//   combat.heal(u, n) -> hồi máu (số xanh bay lên) · combat.popText(p, chữ, màu) · combat.dust(p, r)
//   onSound(tên, vị trí, độ to) -> lúc cần phát tiếng (battle_sound.js): sword, spear, bow, dart, orb, arrowHit, dartHit, orbHit, bite, hit, thud, wood, die, dieBeast, collapse
import { THREE } from "../../lib3d/core.js";
import { makeProjectile } from "./weapons.js";
import { isVillage } from "./units.js";

// style: bite | swipe | pounce | charge | stomp | kick ; range: tầm đánh tính từ mép thân (m); dmg; cd: hồi chiêu (giây)
export const ATTACKS = {
  lion:     { style: "pounce", vi: "Vồ mồi", range: 1.6, dmg: 16, cd: 1.1, leap: { min: 3, max: 11, dmg: 38 } },
  tiger:    { style: "pounce", vi: "Vồ mồi", range: 1.6, dmg: 18, cd: 1.1, leap: { min: 3, max: 12, dmg: 40 } },
  leopard:  { style: "pounce", vi: "Vồ mồi", range: 1.4, dmg: 12, cd: 0.9, leap: { min: 3, max: 10, dmg: 28 } },
  wolf:     { style: "bite", vi: "Cắn", range: 1.3, dmg: 9, cd: 0.7 },
  fox:      { style: "bite", vi: "Cắn", range: 1.0, dmg: 5, cd: 0.7 },
  hippo:    { style: "bite", vi: "Táp", range: 1.8, dmg: 26, cd: 1.8 },
  crocodile:{ style: "bite", vi: "Táp", range: 1.6, dmg: 28, cd: 2 },
  bear:     { style: "swipe", vi: "Tát móng vuốt", range: 1.6, dmg: 20, cd: 1.3 },
  elephant: { style: "stomp", vi: "Giậm chân", range: 2.2, dmg: 30, cd: 2.2, splash: { r: 5, dmg: 14 } },
  rhino:    { style: "charge", vi: "Húc sừng", range: 1.6, dmg: 18, cd: 1.5, charge: { min: 7, max: 32, dmg: 46, push: 5 } },
  boar:     { style: "charge", vi: "Húc", range: 1.2, dmg: 8, cd: 1.2, charge: { min: 6, max: 22, dmg: 20, push: 2.5 } },
  zebra:    { style: "kick", vi: "Đá hậu", range: 1.6, dmg: 8, cd: 1.6, prey: true },
  giraffe:  { style: "kick", vi: "Đá hậu", range: 2, dmg: 14, cd: 2, prey: true },
  ostrich:  { style: "kick", vi: "Đá", range: 1.4, dmg: 7, cd: 1.3, prey: true },
  deer:     { style: null, prey: true },
  camel:    { style: "kick", vi: "Đá hậu", range: 1.6, dmg: 9, cd: 1.6, prey: true },
  antelope: { style: null, prey: true },
};

export function createCombat({ units, scene, heightAt, nav = null, fow = null, onKill = null, onHit = null, onSound = null }) {
  // gắn thêm từ ngoài (rpg.js): pre(target, dmg, by) -> { dmg, crit } | null · hit(target, dmg, by) · kill(u, by, hunters)
  const hooks = { pre: [], hit: [], kill: [] };
  const snd = (name, u, power = 1) => onSound && onSound(name, u.root.position, power * (u.boss ? 1.6 : 1));
  const shots = [], fx = [], corpses = [];
  const mods = {};
  const V = () => new THREE.Vector3();
  const tmp = V(), tmp2 = V();

  // Thông số đánh của 1 quân (tính 1 lần)
  function atkOf(u) {
    if (u.atk !== undefined) return u.atk;
    if (u.atkSpec !== undefined) { u.atk = u.atkSpec; u.cdT = 0; return u.atk; }
    const w = u.obj.userData.weapon;
    if (u.kind === "person") u.atk = w ? { style: w.shot ? "shoot" : "melee", vi: w.vi, icon: w.icon, range: w.range, dmg: w.dmg, cd: w.cd, shot: w.shot, speed: w.speed } : null;
    else if (u.kind === "animal") u.atk = ATTACKS[u.obj.userData.type] ?? { style: "bite", vi: "Cắn", range: 1.3, dmg: 8, cd: 1 };
    else u.atk = null;
    u.cdT = 0;
    return u.atk;
  }
  const canFight = (u) => { const a = atkOf(u); return !!(a && a.style); };
  const isPrey = (u) => !!atkOf(u)?.prey;
  const alive = (u) => u && !u.dead && !u.inside;
  const hostile = (a, b) => a.owner !== b.owner;
  const edge = (a, b) => Math.hypot(b.root.position.x - a.root.position.x, b.root.position.z - a.root.position.z) - a.r - b.r;
  const faceTo = (u, p, dt, k = 1) => {
    const R = u.root, want = Math.atan2(-(p.z - R.position.z), p.x - R.position.x);
    const d = Math.atan2(Math.sin(want - R.rotation.y), Math.cos(want - R.rotation.y));
    R.rotation.y += Math.sign(d) * Math.min(Math.abs(d), dt * 6 * k);
    return Math.abs(d);
  };
  const free = (x, z) => !nav || !nav.isBlocked(x, z);

  // ---------- Thanh máu nổi trên đầu (cỡ cố định trên màn hình) ----------
  const barBg = new THREE.SpriteMaterial({ color: 0x111111, depthTest: false, sizeAttenuation: false, transparent: true, opacity: 0.75 });
  const barMats = { g: new THREE.SpriteMaterial({ color: 0x5cff7a, depthTest: false, sizeAttenuation: false }), y: new THREE.SpriteMaterial({ color: 0xffd166, depthTest: false, sizeAttenuation: false }), r: new THREE.SpriteMaterial({ color: 0xff4d4d, depthTest: false, sizeAttenuation: false }) };
  const BW = 0.045, BH = 0.006;
  function bar(u) {
    if (u.bar) return u.bar;
    const bg = new THREE.Sprite(barBg), fg = new THREE.Sprite(barMats.g);
    bg.center.set(0, 0.5); fg.center.set(0, 0.5);
    bg.scale.set(BW, BH * 1.6, 1); fg.scale.set(BW, BH, 1);
    bg.renderOrder = 10; fg.renderOrder = 11;
    const g = new THREE.Group();
    g.add(bg, fg);
    scene.add(g);
    u.h = u.h ?? new THREE.Box3().setFromObject(u.obj).getSize(V()).y;
    u.bar = { g, bg, fg };
    return u.bar;
  }
  function drawBar(u, show) {
    if (!show) { if (u.bar) u.bar.g.visible = false; return; }
    const b = bar(u), f = Math.max(0, u.hp / u.maxHp), P = u.root.position;
    b.g.visible = true;
    b.g.position.set(P.x, u.ground + (u.air ?? 0) + u.h + 0.5, P.z);
    // nền căn giữa; thanh máu ngắn lại nhưng giữ mép trái trùng mép trái nền (dời tâm theo tỉ lệ)
    b.bg.center.set(0.5, 0.5); b.fg.center.set(0.5 / Math.max(0.02, f), 0.5);
    b.fg.scale.x = BW * Math.max(0.02, f);
    b.fg.material = f > 0.6 ? barMats.g : f > 0.3 ? barMats.y : barMats.r;
  }

  // ---------- Số sát thương bay lên ----------
  const texCache = new Map();
  function textTex(s, color) {
    const key = s + color;
    if (texCache.has(key)) return texCache.get(key);
    const c = document.createElement("canvas"), font = "bold 40px sans-serif";
    let g = c.getContext("2d");
    g.font = font;
    c.width = Math.max(128, Math.ceil(g.measureText(s).width) + 24); c.height = 64;   // chữ dài (vd "Xông lên!") thì khung rộng ra
    g = c.getContext("2d");
    g.font = font; g.textAlign = "center"; g.textBaseline = "middle";
    g.lineWidth = 7; g.strokeStyle = "rgba(0,0,0,.75)"; g.strokeText(s, c.width / 2, 32);
    g.fillStyle = color; g.fillText(s, c.width / 2, 32);
    const t = new THREE.CanvasTexture(c);
    t.colorSpace = THREE.SRGBColorSpace;
    texCache.set(key, t);
    return t;
  }
  function popText(p, s, color = "#ff5252", size = 0.05) {
    const m = new THREE.Sprite(new THREE.SpriteMaterial({ map: textTex(s, color), depthTest: false, sizeAttenuation: false, transparent: true }));
    const tw = m.material.map.image.width / 128;                  // giữ cỡ chữ như nhau, chữ dài thì sprite dài ra
    m.scale.set(size * tw, size / 2, 1);
    m.renderOrder = 12;
    m.position.copy(p);
    scene.add(m);
    fx.push({ o: m, t: 0, dur: 1.1, kind: "text", y0: p.y });
  }
  // Vòng bụi khi voi giậm / tê giác húc
  const dustGeo = new THREE.RingGeometry(0.6, 1, 32);
  function dust(p, r) {
    const m = new THREE.Mesh(dustGeo, new THREE.MeshBasicMaterial({ color: 0xd7c29a, transparent: true, opacity: 0.8, depthWrite: false, side: THREE.DoubleSide }));
    m.rotation.x = -Math.PI / 2;
    m.position.set(p.x, heightAt(p.x, p.z) + 0.2, p.z);
    scene.add(m);
    fx.push({ o: m, t: 0, dur: 0.7, kind: "dust", r });
  }

  // ---------- Gây sát thương, chết ----------
  function hit(target, dmg, by) {
    if (alive(target) && target.invuln && by) target.onEvade?.(by);   // né trúng lúc (Khinh Công mốc 25 - hero_unit)
    if (!alive(target) || target.invuln) return;                // tướng đang miễn sát thương (chiêu)
    target.obj.userData.onHit?.();                             // Paladin: động tác trúng đòn
    const ab = by && atkOf(by), soldier = (o) => o.kind === "person" || o.mounted;
    if (ab?.bonus) {                                          // khắc chế: giáo đánh thú húc / kỵ binh, máy phá nhà...
      if (ab.bonus.charge && atkOf(target)?.style === "charge") dmg *= ab.bonus.charge;
      if (ab.bonus.mounted && target.mounted) dmg *= ab.bonus.mounted;
      if (ab.bonus.building && target.kind === "building") dmg *= ab.bonus.building;
    }
    if (ab?.bonus?.air && target.air > 2.5) dmg *= ab.bonus.air;   // khắc chế quân đang bay
    if (by) dmg *= (by.buffT > 0 ? by.buff ?? 1 : 1) * (by.dmgMul ?? 1);   // được hô hào tăng sức / anh hùng lên cấp
    if (by && soldier(by)) dmg *= mods[by.owner]?.dmg ?? 1;   // lò rèn: vũ khí
    if (by && target.kind === "building" && by.kind === "animal" && !by.boss && atkOf(by)?.style !== "charge" && atkOf(by)?.style !== "stomp") dmg *= 0.35;   // nanh vuốt cắn gỗ đá chẳng ăn thua (trừ thú húc, voi giậm)
    if (soldier(target)) dmg *= mods[target.owner]?.armor ?? 1;   // lò rèn: giáp
    dmg *= target.armor ?? 1;
    if (target.shieldT > 0) dmg *= target.shieldK ?? 0.5;          // chiêu Hộ thể của quái (lairs.js)
    let crit = false;
    for (const f of hooks.pre) { const r = f(target, dmg, by); if (r) { dmg = r.dmg ?? dmg; crit ||= !!r.crit; } }   // rpg.js: ngọc Lôi chí mạng...
    dmg = Math.max(1, Math.round(dmg * (0.85 + Math.random() * 0.3)));
    target.calmT = 0;                                          // vừa bị đánh (khiên linh quang chờ yên mới hồi lại)
    if (target.shieldHp > 0) {                                 // khiên linh quang (pháp bảo - cultivation.js) đỡ trước
      const k = Math.min(target.shieldHp, dmg);
      target.shieldHp -= k; dmg -= k;
      if (dmg <= 0) { const P = target.root.position; popText(tmp.set(P.x, (target.ground ?? P.y) + (target.air ?? 0) + (target.h ?? 1.5) + 1, P.z), "🛡" + k, "#9be7ff"); return; }
    }
    target.hp -= dmg;
    if (target.minHp != null && target.hp < target.minHp) target.hp = target.minHp;   // máu sàn: không chết, chỉ kiệt sức (phượng hoàng săn để thuần)
    target.hurtT = 4;
    const P = target.root.position;
    target.lastCrit = crit;                                    // 12/12: tướng đọc để chớp vàng + rung mạnh (combatfeel.js)
    if (crit) {                                                // bạo kích: số to vàng + chữ BẠO KÍCH
      popText(tmp.set(P.x, (target.ground ?? P.y) + (target.air ?? 0) + (target.h ?? 1.5) + 1.1, P.z), "💥" + dmg, "#ffd84a", 0.085);
      popText(tmp.set(P.x, (target.ground ?? P.y) + (target.air ?? 0) + (target.h ?? 1.5) + 1.75, P.z), "BẠO KÍCH", "#ffb02a", 0.042);
    } else popText(tmp.set(P.x, (target.ground ?? P.y) + (target.air ?? 0) + (target.h ?? 1.5) + 1, P.z), "-" + dmg);
    onHit && onHit(target, dmg, by);
    for (const f of hooks.hit) f(target, dmg, by);
    if (target.kind === "building") snd("wood", target, 0.8);
    if (target.hp <= 0) { kill(target, by); return; }
    if (isPrey(target)) { flee(target, by); return; }
    // đánh trả: đang rảnh (không có lệnh đi) thì quay sang đánh kẻ vừa đánh mình
    // thú hoang đang đi dạo (wildherds.js) cũng quay lại đánh, cả đàn (u.herd) trong 30 m xông vào cùng
    const wildT = target.owner === "wild";
    if (by && alive(by) && canFight(target) && !target.target && (!target.path.length || wildT)) {
      setTarget(target, by);
      if (wildT && target.herd !== undefined) for (const o of units.list)
        if (o !== target && o.herd === target.herd && o.owner === "wild" && alive(o) && !o.target && canFight(o) && o.root.position.distanceTo(target.root.position) < 30) setTarget(o, by);
    }
  }

  function flee(u, from) {
    const herd = units.list.filter((o) => alive(o) && o.owner === u.owner && isPrey(o) && o.root.position.distanceTo(u.root.position) < 30);
    herd.forEach((o) => {
      const P = o.root.position, dx = P.x - from.root.position.x, dz = P.z - from.root.position.z, d = Math.hypot(dx, dz) || 1;
      const a = Math.atan2(dz, dx) + (Math.random() - 0.5) * 0.8;
      units.goTo(o, tmp2.set(P.x + Math.cos(a) * 25, 0, P.z + Math.sin(a) * 25));   // chạy 1 quãng rồi dừng (còn trong tầm súng / cung)
      o.target = null;
      o.boost = 1.15;
      o.fleeT = 6;
      void d;
    });
  }

  function kill(u, by) {
    const hunters = units.list.filter((o) => o.target === u && !o.dead);
    u.dead = true;
    u.hp = 0;
    u.path = [];
    u.v = 0;
    u.target = null;
    u.ring.visible = false;
    if (u.bar) u.bar.g.visible = false;
    if (units.selected.includes(u)) units.select(units.selected.filter((s) => s !== u));
    if (u.kind === "vehicle" && u.passengers.length) units.unload(u);
    if (u.kind === "animal") u.obj.userData.move = 0;
    if (u.kind === "person") { u.obj.userData.setPose("stand"); u.obj.userData.weapon?.ready(false); u.obj.userData.onDie?.(); }   // Paladin: động tác ngã
    corpses.push({ u, t: 0, y0: u.root.position.y, rx: u.root.rotation.x, rz: u.root.rotation.z });
    units.list.forEach((o) => { if (o.target === u) { o.target = null; o.pose = null; o.obj.userData.weapon?.ready(false); } });
    snd(u.kind === "building" ? "collapse" : u.kind === "animal" ? "dieBeast" : u.kind === "person" ? "die" : "thud", u);
    u.onDeath && u.onDeath(u, by);
    onKill && onKill(u, by, hunters);
    for (const f of hooks.kill) f(u, by, hunters);
  }

  // ---------- Ra lệnh tấn công ----------
  function setTarget(u, target) {
    if (!canFight(u) || !alive(target) || u === target) return false;
    u.target = target;
    if (!u.task?.gather && !u.task?.build) u.task = null;     // nông dân bị đánh: đánh trả xong làm việc tiếp
    u.repathT = 0;
    u.boost = 1;
    return true;
  }
  function attack(attackers, target) {
    let n = 0;
    attackers.forEach((u) => {
      if (u.kind !== "building") u.task = null;                // lệnh của người chơi: bỏ việc đang làm
      if (setTarget(u, target)) n++;
      else if (alive(u) && u.kind !== "vehicle") units.goTo(u, target.root.position);   // không biết đánh (vd con mồi) -> chỉ đi theo
    });
    return n;
  }

  // ---------- Động tác đánh ----------
  // u.act = { type, t, dur, ... } - chạy trong update(); gây sát thương đúng lúc (giữa động tác)
  function startAct(u, type, extra = {}) { u.act = { type, t: 0, done: false, ...extra }; }

  function strike(u, tg) {
    const a = atkOf(u);
    u.cdT = a.cd;
    if (a.style === "shoot") {
      let hand;
      if (u.kind === "building") hand = (u.obj.userData.muzzle ?? u.obj).getWorldPosition(V());   // tháp: bắn từ trên đỉnh
      else {
        const who = u.obj.userData.arms ? u.obj : u.rider ?? u.obj;       // kỵ cung (cưỡi nai...): bắn từ tay người cưỡi
        if (who === u.obj) startAct(u, "recoil", { dur: 0.35 });
        who.userData.onShoot?.();                                      // tướng Erika (hero_erika.js): động tác bắn cung
        hand = who.userData.arms ? who.userData.arms[who.userData.weapon?.hand ?? 0].hand.getWorldPosition(V()) : u.root.position.clone().setY((u.ground ?? u.root.position.y) + (u.h ?? 1.5));
      }
      snd(a.shot === "dart" ? "dart" : a.shot === "orb" ? "orb" : "bow", u, 0.8);
      const m = makeProjectile(a.shot, { scale: 2, trail: true });              // to gấp đôi + vệt sáng: nhìn từ góc chiến thuật vẫn thấy
      m.position.copy(hand);
      scene.add(m);
      const to = tg.root.position.clone();
      to.y = (tg.ground ?? to.y) + (tg.air ?? 0) + (tg.h ?? 1.2) * 0.55;
      const d = hand.distanceTo(to);
      shots.push({ m, from: hand, tg, to, t: 0, dur: d / a.speed, arc: a.shot === "arrow" ? 0.6 + d * 0.15 : d * 0.03, dmg: a.dmg, by: u, shot: a.shot });
      return;
    }
    if (a.style === "melee") { u.obj.userData.onAttack?.(); startAct(u, "thrust", { dur: u.obj.userData.onAttack ? 0.55 : 0.4, tg, dmg: a.dmg }); return; }   // Paladin: động tác chém thật (gây sát thương giữa nhát)
    if (a.style === "stomp") { startAct(u, "stomp", { dur: 0.9, tg, dmg: a.dmg }); return; }
    if (a.style === "kick") { startAct(u, "kick", { dur: 0.6, tg, dmg: a.dmg }); return; }
    startAct(u, "bite", { dur: a.style === "swipe" ? 0.45 : 0.35, tg, dmg: a.dmg });       // cắn, tát, vồ khi đã sát, húc khi đã sát
  }

  function runAct(u, dt) {
    const A = u.act, R = u.root, P = R.position, ud = u.obj.userData;
    A.t += dt;
    const k = Math.min(1, A.t / A.dur), mid = A.t >= A.dur * 0.5 && !A.done;
    const fwdX = Math.cos(R.rotation.y), fwdZ = -Math.sin(R.rotation.y);
    switch (A.type) {
      case "bite": {                                                 // chồm tới cắn rồi lùi lại
        const s = Math.sin(k * Math.PI) * 0.6 * dt / A.dur * Math.PI;
        const dir = k < 0.5 ? 1 : -1;
        P.x += fwdX * s * dir; P.z += fwdZ * s * dir;
        ud.mouth = Math.sin(k * Math.PI);
        if (mid) { A.done = true; snd(atkOf(u)?.style === "bite" ? "bite" : "hit", u); hit(A.tg, A.dmg, u); }
        if (k >= 1) ud.mouth = 0;
        break;
      }
      case "kick": {                                                 // chổng mông đá: cúi đầu, nhổm hông
        R.rotation.z = -Math.sin(k * Math.PI) * 0.25;
        if (mid) { A.done = true; snd("hit", u); hit(A.tg, A.dmg, u); }
        if (k >= 1) R.rotation.z = 0;
        break;
      }
      case "stomp": {                                                // voi chồm 2 chân trước lên rồi giậm xuống
        R.rotation.z = k < 0.6 ? Math.sin((k / 0.6) * Math.PI / 2) * 0.32 : 0.32 * (1 - (k - 0.6) / 0.4) ** 0.5 * (k < 0.8 ? 1 : (1 - k) / 0.2);
        if (k >= 0.8 && !A.done) {
          A.done = true;
          R.rotation.z = 0;
          dust(P, 6);
          snd("thud", u, 1.3);
          hit(A.tg, A.dmg, u);
          const sp = atkOf(u).splash;
          if (sp) units.list.forEach((o) => { if (o !== A.tg && alive(o) && hostile(u, o) && edge(u, o) < sp.r) hit(o, sp.dmg, u); });
        }
        if (k >= 1) R.rotation.z = 0;
        break;
      }
      case "thrust": {                                               // đâm giáo: đẩy tay phải ra trước
        if (ud.arms) {                                               // người dựng code: xoay khớp tay (Paladin: đã chạy động tác ở onAttack)
          const arm = ud.arms[1];
          arm.sh.rotation.z = 1.45 + Math.sin(k * Math.PI) * 0.25;
          arm.el.rotation.z = 0.12 - Math.sin(k * Math.PI) * 0.1;
          ud.arms[0].sh.rotation.z = 1.2;
        }
        if (mid) { A.done = true; snd(atkOf(u)?.icon === "⚔️" ? "sword" : "spear", u); hit(A.tg, A.dmg, u); }
        break;
      }
      case "recoil": {                                               // giật súng / buông dây cung
        ud.arms?.forEach((a) => { a.sh.rotation.z = 1.45 + Math.sin(k * Math.PI) * 0.12; });
        break;
      }
      case "leap": {                                                 // vồ: nhảy vòng cung tới mục tiêu
        const tx = A.tg.root.position.x - A.dx * (A.tg.r + u.r * 0.6), tz = A.tg.root.position.z - A.dz * (A.tg.r + u.r * 0.6);
        const x = A.x0 + (tx - A.x0) * k, z = A.z0 + (tz - A.z0) * k;
        if (free(x, z)) { P.x = x; P.z = z; }
        P.y += Math.sin(k * Math.PI) * A.hgt;
        R.rotation.z = (0.5 - k) * 0.5;                              // ngóc lên lúc bật, chúi xuống lúc đáp
        ud.mouth = k;
        ud.move = 1.8;
        if (k >= 1 && !A.done) { A.done = true; R.rotation.z = 0; ud.mouth = 0; snd("bite", u, 1.2); hit(A.tg, A.dmg, u); u.cdT = atkOf(u).cd; }
        break;
      }
    }
    if (A.t >= A.dur) {
      u.act = null;
      if (u.kind === "animal") R.rotation.z = 0;
    }
  }

  // ---------- Tìm kẻ địch quanh mình ----------
  const AGGRO = { lion: 16, tiger: 16, leopard: 14, wolf: 15, bear: 10, rhino: 12, hippo: 8, crocodile: 6, boar: 6 };
  // phe: "player" (quân mình) · "ai1".."ai3" (tộc máy - ai_tribe.js) · "wild" (thú hoang) · "enemy" (bầy địch kéo tới đánh làng - raids.js) · "boss" (rồng, kaiju - bosses.js)
  // u.march = true: đang hành quân (tộc máy kéo đi đánh) -> vừa đi vừa tìm địch như bầy địch
  const foeOf = (u, o) => o.owner === "enemy" || o.owner === "boss" || (isVillage(o.owner) && isVillage(u.owner) && o.owner !== u.owner);
  function acquire(u) {
    let best = null, bd = Infinity;
    const wild = u.owner === "wild", tower = u.kind === "building", raider = u.owner === "enemy";
    const r = tower ? atkOf(u).range : wild ? AGGRO[u.obj.userData.type] : raider ? 18 : 14;
    if (!r) return null;
    const reachAir = atkOf(u)?.style === "shoot" || u.flying;
    for (const o of units.list) {
      if (!alive(o) || !hostile(u, o) || o.owner === u.owner) continue;
      if (o.air > 2.5 && !reachAir) continue;                  // đang bay: cận chiến không với tới
      if (raider) {                                            // bầy địch: đánh mọi thứ của làng (cả nhà, tường), bỏ qua thú hoang
        if (!isVillage(o.owner)) continue;
        const d = edge(u, o) + (o.kind === "building" ? 4 : 0);   // ưu tiên quân hơn nhà khi gần như nhau
        if (d < r && d < bd) { bd = d; best = o; }
        continue;
      }
      if (wild && o.kind === "building") continue;            // thú hoang không phá nhà
      if (!wild && foeOf(u, o)) { const d = edge(u, o) + (o.kind === "building" && !tower ? 6 : 0); if (d < (u.march && o.kind !== "building" ? r + 8 : r) && d < bd) { bd = d; best = o; } continue; }   // quân làng, tháp: tự đánh địch
      if (tower && o.owner !== "wild" && !isPrey(o)) { const d = edge(u, o); if (d < r && d < bd) { bd = d; best = o; } continue; }
      if (!wild && (o.owner !== "wild" || isPrey(o) || !(AGGRO[o.obj.userData.type] > 0))) continue;   // quân mình chỉ tự đánh thú dữ, không tự săn
      if (wild && !isVillage(o.owner)) continue;
      const d = edge(u, o);
      if (d < r && d < bd) { bd = d; best = o; }
    }
    return best;
  }

  // ---------- Mỗi khung hình ----------
  let scanT = 0;
  function update(dt, t) {
    scanT -= dt;
    const scan = scanT <= 0;
    if (scan) scanT = 0.5;
    for (const u of units.list) {
      if (u.dead && !u.inside && u.owner !== "player" && fow && u.kind !== "building") u.root.visible = fow.visible(u.root.position.x, u.root.position.z);   // xác quân lạ: hiện / ẩn theo sương như lúc sống (trước đây chết trong sương thì kẹt ẩn / kẹt hiện)
      if (u.dead || u.inside) continue;
      const P = u.root.position, a = atkOf(u);
      if (u.cdT > 0) u.cdT -= dt;
      if (u.hurtT > 0) u.hurtT -= dt;
      if (u.fleeT > 0 && (u.fleeT -= dt) <= 0) u.boost = 1;
      if (u.act) runAct(u, dt);
      // quân lạ ở chỗ không nhìn thấy (sương mù) thì ẩn
      if (u.asleep) { u.root.visible = false; continue; }          // quái trại đang ngủ (lairs.js): ẩn, không đánh
      if (u.owner !== "player" && fow) u.root.visible = fow.visible(P.x, P.z);
      drawBar(u, u.root.visible && (u.hurtT > 0 || u.hp < u.maxHp || units.selected.includes(u)) && u.hp > 0);
      if (!a || !a.style) continue;
      if (u.buffT > 0) u.buffT -= dt;
      if (u.stunT > 0) continue;                                 // choáng: đứng im, không đánh
      let tg = u.target;
      if (tg && (!alive(tg) || edge(u, tg) > (u.owner === "wild" ? 45 : 60))) { u.target = tg = null; u.pose = null; u.obj.userData.weapon?.ready(false); }   // chết / xa quá thì bỏ đuổi
      if (!tg) {
        if (scan && (!u.path.length || u.owner === "enemy" || u.march) && !u.act && !(u.fleeT > 0)) { const o = acquire(u); if (o) setTarget(u, o); }   // bầy địch / quân máy hành quân: vừa đi vừa tìm
        continue;
      }
      if (u.act) continue;
      const d = edge(u, tg);
      if (u.kind === "building") {                               // tháp: không đuổi, ngoài tầm thì bỏ
        if (d > a.range) { u.target = null; continue; }
        if (u.cdT <= 0) strike(u, tg);
        continue;
      }
      // vồ từ xa
      if (a.leap && u.cdT <= 0 && d > a.leap.min && d < a.leap.max) {
        const dx = tg.root.position.x - P.x, dz = tg.root.position.z - P.z, l = Math.hypot(dx, dz) || 1;
        u.path = []; u.v = 0;
        u.root.rotation.y = Math.atan2(-dz, dx);
        startAct(u, "leap", { dur: 0.3 + d * 0.05, tg, dmg: a.leap.dmg, x0: P.x, z0: P.z, dx: dx / l, dz: dz / l, hgt: 0.6 + d * 0.08 });
        continue;
      }
      // húc: lấy đà lao thẳng tới
      if (a.charge && u.cdT <= 0 && !u.charging && d > a.charge.min && d < a.charge.max) { u.charging = true; u.boost = 1.9; }
      if (u.charging) {
        if (d < a.range + 0.6) {
          u.charging = false; u.boost = 1; u.cdT = a.cd;
          const dx = tg.root.position.x - P.x, dz = tg.root.position.z - P.z, l = Math.hypot(dx, dz) || 1;
          snd("thud", u, 1.2); hit(tg, a.charge.dmg, u);
          dust(tg.root.position, 4);
          if (alive(tg) && tg.kind !== "vehicle") {                     // hất văng
            const nx = tg.root.position.x + (dx / l) * a.charge.push, nz = tg.root.position.z + (dz / l) * a.charge.push;
            if (free(nx, nz)) { tg.root.position.x = nx; tg.root.position.z = nz; }
          }
          u.v *= 0.2;
          continue;
        }
        if (d > a.charge.max + 5) { u.charging = false; u.boost = 1; }
      }
      if (d > a.range) {
        // đuổi theo: tìm đường lại mỗi 0.6 giây (mục tiêu chạy đi)
        u.pose = null;
        u.obj.userData.weapon?.ready(false);
        if ((u.repathT = (u.repathT ?? 0) - dt) <= 0 || !u.path.length) {
          u.repathT = tg.kind === "building" ? 1.5 : 0.6;
          // nhà / cổng / tường: đi tới MẶT phía mình (đi vào tâm thì ô gần nhất có khi nằm phía bên kia cổng đang đóng -> vòng cả thành)
          if (tg.kind === "building") { const T = tg.root.position, dx = P.x - T.x, dz = P.z - T.z, l = Math.hypot(dx, dz) || 1, k = Math.min(tg.r ?? 2, 4) + 1.5; units.goTo(u, V().set(T.x + (dx / l) * k, 0, T.z + (dz / l) * k)); }
          else units.goTo(u, tg.root.position);
        }
        continue;
      }
      // trong tầm: đứng lại, quay về phía mục tiêu, đánh khi hồi chiêu xong
      u.path = [];
      if (tg.air > 2.5 && a.style !== "shoot" && !u.flying) { u.pose = null; continue; }   // đứng dưới chờ nó hạ xuống
      u.pose = "aim";
      u.obj.userData.weapon?.ready(true);
      const off = faceTo(u, tg.root.position, dt, u.kind === "person" ? 2 : 1);
      if (u.cdT <= 0 && off < 0.5) strike(u, tg);
    }

    // đạn bay
    for (let i = shots.length - 1; i >= 0; i--) {
      const s = shots[i];
      s.t += dt;
      if (alive(s.tg)) { s.to.x = s.tg.root.position.x; s.to.z = s.tg.root.position.z; if (s.tg.air) s.to.y = s.tg.ground + s.tg.air + (s.tg.h ?? 1.2) * 0.55; }     // bám nhẹ theo mục tiêu (cả lên xuống khi đang bay)
      const k = Math.min(1, s.t / s.dur);
      const prev = s.m.position.clone();
      s.m.position.lerpVectors(s.from, s.to, k);
      s.m.position.y += Math.sin(k * Math.PI) * s.arc;
      tmp.subVectors(s.m.position, prev);
      if (tmp.lengthSq() > 1e-8) { s.m.rotation.set(0, Math.atan2(-tmp.z, tmp.x), Math.atan2(tmp.y, Math.hypot(tmp.x, tmp.z)), "YZX"); }
      if (k >= 1) { if (alive(s.tg)) snd(s.shot === "dart" ? "dartHit" : s.shot === "orb" ? "orbHit" : "arrowHit", s.tg, 0.8); hit(s.tg, s.dmg, s.by); scene.remove(s.m); shots.splice(i, 1); }
    }
    // chữ bay, bụi
    for (let i = fx.length - 1; i >= 0; i--) {
      const f = fx[i];
      f.t += dt;
      const k = f.t / f.dur;
      if (f.kind === "text") { f.o.position.y = f.y0 + k * 1.5; f.o.material.opacity = 1 - k * k; }
      else { f.o.scale.setScalar(0.5 + k * f.r); f.o.material.opacity = 0.8 * (1 - k); }
      if (k >= 1) { scene.remove(f.o); f.o.material.dispose(); fx.splice(i, 1); }
    }
    // ngã xuống, nằm 20 giây rồi chìm dần
    for (let i = corpses.length - 1; i >= 0; i--) {
      const c = corpses[i], R = c.u.root;
      c.t += dt;
      if (c.u.hold) c.t = Math.min(c.t, 1);                       // xác thú đang được xẻ thịt: nằm đó, chưa chìm
      else if (c.held) { c.held = false; c.t = Math.max(c.t, 19); }
      if (c.u.hold) c.held = true;
      if (c.u.kind === "building") {                             // nhà sập: lún dần xuống đất rồi mất
        R.position.y = c.y0 - Math.min(1, c.t / 3) ** 2 * (c.u.h ?? 4);
        if (c.t > 3.2) { units.remove(c.u); corpses.splice(i, 1); }
        continue;
      }
      if (c.u.air > 0) { c.u.air = Math.max(0, c.u.air - dt * 14); R.position.y = c.u.ground + c.u.lift + c.u.air; c.y0 = R.position.y; }   // chết lúc đang bay: rơi xuống
      const k = Math.min(1, c.t / 0.7);
      if (c.u.kind === "animal") R.rotation.x = c.rx + k * k * Math.PI / 2 * 0.95;                       // nằm nghiêng
      else if (c.u.kind === "person") { if (!c.u.obj.userData.onDie) { R.rotation.z = c.rz + k * k * Math.PI / 2; R.position.y = c.y0 - k * (c.u.lift - 0.15); } }   // ngã ngửa (Paladin tự ngã theo động tác)
      else R.rotation.x = c.rx + k * 0.25;                                                                // xe nghiêng
      if (c.t > 20) R.position.y -= dt * 0.4;
      if (c.t > 24) { units.remove(c.u); corpses.splice(i, 1); }
    }
    void t;
  }

  // hồi sinh quân đã ngã (tướng): bỏ khỏi danh sách xác (không bị lún / xoá), đầy máu, thêm lại vào quân nếu đã bị xoá
  function revive(u, hp = u.maxHp) {
    const i = corpses.findIndex((c) => c.u === u); if (i >= 0) corpses.splice(i, 1);
    u.dead = false; u.hp = hp; u.target = null; u.act = null; u.path = [];
    if (!units.list.includes(u)) units.list.push(u);
  }

  function info(u) {
    const a = atkOf(u);
    if (!a || !a.style) return u.kind === "vehicle" ? "🚗 Không đánh được · chở người đi xa" : u.kind === "building" ? "" : "🏃 Không biết đánh · chỉ chạy trốn";
    const icon = a.icon || { pounce: "🐾", bite: "🦷", swipe: "🐾", stomp: "🦶", charge: "💥", kick: "🦵" }[a.style];
    const range = a.range >= 5 ? ` · tầm ${a.range} m` : "";
    const extra = a.leap ? ` (vồ xa ${a.leap.max} m: ${a.leap.dmg})` : a.charge ? ` (lấy đà húc: ${a.charge.dmg})` : a.splash ? " (quật cả con đứng gần)" : "";
    return `${icon} ${a.vi} · sát thương ${a.dmg}${extra}${range}`;
  }

  function heal(u, n) {
    if (!alive(u) || u.hp >= u.maxHp) return 0;
    const got = Math.min(u.maxHp - u.hp, Math.round(n));
    u.hp += got;
    const P = u.root.position;
    if (got >= 1) popText(tmp.set(P.x, (u.ground ?? P.y) + (u.air ?? 0) + (u.h ?? 1.5) + 1, P.z), "+" + got, "#5cff7a");
    return got;
  }

  return {
    attack, update, info, hit, kill, revive, canFight, isPrey, atkOf, mods, heal, popText, dust, setTarget, hooks,
    set fow(f) { fow = f; },                                     // gắn sương mù sau (quân lạ chỗ không thấy thì ẩn)
  };
}
