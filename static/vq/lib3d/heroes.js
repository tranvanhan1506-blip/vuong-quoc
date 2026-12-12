// Anh hùng của từng phe (map chiến thuật): mỗi bộ tộc 4 người riêng, có sẵn từ đầu ván, tu luyện theo cảnh giới (cultivation.js).
//   const heroes = createHeroes({ units, scene, heightAt, combat, fx, cult, lod, fow, owner, tribe, ai, home: () => ({ x, z }), onEvent, onSound, voice });
//     cult: createCultivation(...) của cùng phe · ai: true -> tộc máy (tự dùng chiêu, tự đột phá, tu chậm hơn)
//     onSound(tên, vị trí, độ to) (battle_sound.js) · voice(obj) -> tiếng gầm / phun lửa cho rồng của kỵ sĩ
//   heroes.spawnAll(x, z)        -> gọi cả 4 anh hùng của tộc đứng quanh điểm (x, z)
//   heroes.onKill(u)             -> gọi khi có quân / thú / trùm chết: anh hùng phe này đứng gần (30 m) được tu vi
//   heroes.commands(sel)         -> nút chiêu (E R T) + tu tiên (đột phá, bế quan, pháp bảo) · heroes.info(u) -> chữ mô tả
//   heroes.cast(h, i) · heroes.update(dt) mỗi khung hình · heroes.save() / heroes.load(d)
//   heroes.list -> [{ key, H, u, stage, xp, deadT, cd, art }]
//   Chết thì nằm xuống, sau (20 + 3 x bậc) giây sống lại ở nhà chính (home()), giữ nguyên cảnh giới.
//   Mỗi anh hùng 2 chiêu, chiêu thứ 3 mở khi lên Kết Đan. Thư viện chiêu: SKILLS (dùng lại được cho anh hùng mới).
//   Anh hùng 4 tộc (tribes.js):
//     Vương quốc  - Hiệp sĩ, Thần xạ, Thầy lang, Kỵ sĩ rồng (bay)
//     Bộ lạc Thú  - Chiến binh gấu, Thợ săn ưng, Pháp sư thú (gọi sói), Tù trưởng cưỡi voi
//     Rừng xanh   - Hộ vệ cây, Cung thủ gió, Nữ tu suối, Kiếm tu (phi kiếm)
//     Sa mạc      - Đấu sĩ khiên, Xạ thủ hoả mai, Thầy bói cát, Kỵ sĩ lạc đà
import { THREE } from "../../lib3d/core.js";
import { randomPerson, standAt } from "../../lib3d/characters.js";
import { equip, equipShield, WEAPONS } from "./weapons.js";
import { makeMonster } from "../../lib3d/monsters.js";
import { makeAnimal } from "../../lib3d/animals.js";
import { ATTACKS } from "./combat.js";
import { makeUnit } from "./production.js";
import { erikaReady, makeErika } from "./hero_erika.js";
import { statMul, stageName, realmOf, REALMS } from "./cultivation.js";

export const SKILL3_STAGE = 12;                                     // Kết Đan sơ kỳ: mở chiêu thứ 3
export const HERO_KEYS = ["e", "r", "t"];

export const HEROES = {
  // ---------- Vương quốc ----------
  knight: { vi: "Hiệp sĩ", icon: "🛡️", outfit: "heroKnight", weapon: "sword", shield: 0x8b1a1a, hp: 420, armor: 0.6, speed: 3.1, dmg: 26, seed: 71, skills: ["whirl", "rally", "stomp"] },
  marksman: { vi: "Thần xạ", icon: "🎯", glb: "erika", outfit: "heroArcher", weapon: "bow", hp: 260, speed: 3.1, dmg: 24, range: 30, bonus: { air: 2 }, seed: 72, skills: ["volley", "pierce", "thunder"] },
  healer: { vi: "Thầy lang", icon: "🌿", outfit: "heroHealer", weapon: "staff", hp: 240, speed: 3, dmg: 10, seed: 73, gender: "f", heal: true, skills: ["mend", "snare", "hot"] },
  rider: { vi: "Kỵ sĩ rồng", icon: "🐲", dragon: "green", hp: 380, armor: 0.8, speed: 9, dmg: 20, range: 8, seed: 74, skills: ["flame", "dive", "thunder"] },
  // ---------- Bộ lạc Thú ----------
  bearwarrior: { vi: "Chiến binh gấu", icon: "🐻", outfit: "heroBear", weapon: "spear", hp: 480, armor: 0.62, speed: 3.2, dmg: 28, seed: 81, skills: ["whirl", "stomp", "rally"] },
  falconer: { vi: "Thợ săn ưng", icon: "🦅", outfit: "heroFalcon", weapon: "bow", hp: 250, speed: 3.4, dmg: 22, range: 28, bonus: { air: 2 }, seed: 82, skills: ["hawk", "volley", "pierce"] },
  shaman: { vi: "Pháp sư thú", icon: "🦴", outfit: "heroShaman", weapon: "staff", hp: 260, speed: 3, dmg: 12, seed: 83, heal: true, skills: ["summon", "snare", "thunder"] },
  chief: { vi: "Tù trưởng cưỡi voi", icon: "🐘", mount: { animal: "elephant", seat: 0.78, riderX: 0.1, scale: 1.05 }, outfit: "heroChief", weapon: "spear", hp: 900, armor: 0.7, speed: 4.2, dmg: 34, seed: 84,
    atk: { ...ATTACKS.elephant, splash: { r: 6, dmg: 16 } }, skills: ["stomp", "rally", "charge"] },
  // ---------- Rừng xanh ----------
  warden: { vi: "Hộ vệ cây", icon: "🌳", outfit: "heroWarden", weapon: "sword", shield: 0x2d6a4f, hp: 460, armor: 0.58, speed: 2.9, dmg: 24, seed: 91, skills: ["guard", "stomp", "rally"] },
  windarcher: { vi: "Cung thủ gió", icon: "🍃", outfit: "heroWind", weapon: "bow", hp: 240, speed: 3.6, dmg: 23, range: 34, bonus: { air: 2 }, seed: 92, gender: "f", skills: ["pierce", "volley", "gale"] },
  springnun: { vi: "Nữ tu suối", icon: "💧", outfit: "heroSpring", weapon: "staff", hp: 240, speed: 3, dmg: 10, seed: 93, gender: "f", heal: true, skills: ["mend", "hot", "snare"] },
  swordsage: { vi: "Kiếm tu", icon: "🗡️", outfit: "heroSword", weapon: "sword", hp: 320, armor: 0.8, speed: 3.6, dmg: 30, seed: 94, skills: ["swords", "whirl", "swordring"] },
  // ---------- Sa mạc ----------
  gladiator: { vi: "Đấu sĩ khiên", icon: "🏛️", outfit: "heroGladiator", weapon: "sword", shield: 0xc9a227, hp: 440, armor: 0.6, speed: 3.3, dmg: 27, seed: 101, skills: ["charge", "guard", "whirl"] },
  gunner: { vi: "Xạ thủ hoả mai", icon: "🔫", outfit: "heroGunner", weapon: "rifle", hp: 250, speed: 3.1, dmg: 34, range: 32, seed: 102, wvi: "Súng hoả mai", skills: ["firebomb", "pierce", "volley"] },
  seer: { vi: "Thầy bói cát", icon: "🔮", outfit: "heroSeer", weapon: "staff", hp: 250, speed: 3, dmg: 12, seed: 103, heal: true, skills: ["sandstorm", "mend", "thunder"] },
  cameller: { vi: "Kỵ sĩ lạc đà", icon: "🐫", mount: { animal: "camel", seat: 0.7 }, outfit: "heroCamel", weapon: "spear", hp: 520, armor: 0.75, speed: 7.8, dmg: 20, seed: 104,
    atk: { style: "charge", vi: "Xung phong", icon: "🐫", range: 1.8, dmg: 20, cd: 1.2, charge: { min: 6, max: 26, dmg: 40, push: 3 } }, skills: ["charge", "rally", "sandstorm"] },
};

// ---------- Thư viện chiêu (chỉ tả; cách ra đòn ở CAST bên dưới) ----------
//   need: cần mục tiêu (kẻ địch gần nhất trong 30 m) · snd: tiếng (battle_sound.js)
export const SKILLS = {
  whirl:     { icon: "🌀", vi: "Chém xoáy", cd: 8, snd: "whirl", tip: "Xoay vũ khí chém mọi kẻ địch quanh mình (4 m)" },
  rally:     { icon: "📯", vi: "Hô hào", cd: 25, snd: "horn", tip: "Quân mình quanh 15 m đánh mạnh hơn 30% trong 10 giây" },
  volley:    { icon: "🌧️", vi: "Mưa tên", cd: 14, need: true, snd: "volley", tip: "Mưa tên xuống chỗ mục tiêu, trúng cả vùng 6 m" },
  pierce:    { icon: "🏹", vi: "Tên xuyên", cd: 10, need: true, snd: "pierce", tip: "Phát bắn thần bay thẳng 40 m, xuyên qua mọi kẻ địch (gấp đôi lên quân đang bay)" },
  mend:      { icon: "💚", vi: "Hồi máu vùng", cd: 18, snd: "heal", tip: "Hồi máu cho mọi quân mình quanh 12 m" },
  snare:     { icon: "🌱", vi: "Dây leo trói", cd: 16, need: true, snd: "snare", tip: "Kẻ địch quanh mục tiêu (8 m) chậm lại một nửa trong 6 giây" },
  flame:     { icon: "🔥", vi: "Phun lửa", cd: 10, need: true, tip: "Phun lửa hình nón dài 14 m, đốt mọi thứ trước mặt" },
  dive:      { icon: "☄️", vi: "Bổ nhào", cd: 15, need: true, snd: "dive", tip: "Lao xuống chỗ mục tiêu, nổ tung trúng cả vùng 5 m" },
  stomp:     { icon: "💥", vi: "Chấn địa", cd: 14, snd: "stun", tip: "Đập mạnh xuống đất: kẻ địch quanh 6 m bị thương và choáng 2 giây" },
  charge:    { icon: "🐾", vi: "Xung kích", cd: 12, need: true, snd: "dive", tip: "Lao thẳng tới mục tiêu, húc văng mọi kẻ địch trên đường" },
  summon:    { icon: "🐺", vi: "Gọi bầy sói", cd: 40, snd: "horn", tip: "Gọi 3 con sói linh đánh giúp trong 30 giây" },
  guard:     { icon: "🪵", vi: "Da gỗ", cd: 22, snd: "heal", tip: "Lớp khiên sáng đỡ đòn bao quanh mình trong 8 giây" },
  hot:       { icon: "🌸", vi: "Suối hồi sinh", cd: 24, snd: "heal", tip: "Quân mình quanh 12 m hồi máu dần trong 8 giây" },
  swords:    { icon: "⚔️", vi: "Vạn kiếm quy tông", cd: 12, need: true, snd: "pierce", tip: "Mưa phi kiếm từ trời cắm xuống quanh mục tiêu (5 m)" },
  swordring: { icon: "🌀", vi: "Kiếm trận", cd: 26, snd: "whirl", tip: "8 thanh kiếm xoay quanh mình 6 giây, chém mọi kẻ địch lại gần" },
  firebomb:  { icon: "💣", vi: "Bom lửa", cd: 12, need: true, snd: "explosion", tip: "Ném bom nổ trúng cả vùng 5 m, để lại lửa cháy" },
  sandstorm: { icon: "🌪️", vi: "Bão cát", cd: 20, need: true, snd: "snare", tip: "Bão cát quanh mục tiêu (8 m): kẻ địch chậm lại và mất máu dần 6 giây" },
  gale:      { icon: "🌬️", vi: "Cuồng phong", cd: 20, need: true, snd: "snare", tip: "Gió xoáy quanh mục tiêu (8 m): kẻ địch chậm lại và mất máu dần 6 giây" },
  hawk:      { icon: "🦅", vi: "Ưng kích", cd: 10, need: true, snd: "pierce", tip: "Chim ưng lao xuống mổ 3 kẻ địch gần nhất" },
  thunder:   { icon: "⚡", vi: "Lôi pháp", cd: 16, need: true, snd: "thunder", tip: "Gọi 3 tia sét đánh xuống quanh mục tiêu (4 m mỗi tia)" },
};

export function createHeroes({ units, scene, heightAt, combat, fx, cult, lod = null, fow = null, owner = "player", tribe = null, ai = false, home = () => ({ x: 0, z: 0 }), onEvent = null, onSound = null, voice = null }) {
  const keys = tribe?.heroes ?? ["knight", "marksman", "healer", "rider"];
  const snd = (name, u, power = 1) => onSound && onSound(name, u.root.position, power);
  const list = [], later = [], summons = [];
  const V = new THREE.Vector3();
  const alive = (o) => o && !o.dead && !o.inside;
  const near = (p, r, pick) => units.list.filter((o) => pick(o) && Math.hypot(o.root.position.x - p.x, o.root.position.z - p.z) - o.r < r);
  const isFoe = (o) => alive(o) && o.owner !== owner && o.kind !== "building" && (o.owner !== "wild" || o.target?.owner === owner || !ai);
  const foes = (p, r) => near(p, r, isFoe);
  const friends = (p, r) => near(p, r, (o) => alive(o) && o.owner === owner && o.kind !== "building" && o.kind !== "vehicle");
  const say = (s, type) => onEvent && !ai && onEvent(s, type);

  // ---------- dựng 1 anh hùng ----------
  function build(key, x, z) {
    const H = HEROES[key], y = heightAt(x, z);
    let obj, u;
    if (H.dragon) {                                                // rồng nhỏ + người cưỡi (gắn vào xương lưng - bay lên thì người đi theo)
      obj = makeMonster("dragon", { size: 0.6, color: H.dragon, seed: H.seed });
      if (voice) obj.userData.sound = voice(obj);
      const rider = randomPerson(H.seed, { outfit: "heroRider", age: "adult", gender: "m" });
      equip(rider, "spear");
      rider.userData.setPose("ride");
      rider.userData.weapon.ready(true);
      rider.scale.setScalar(1 / 0.6);
      rider.position.set(0.05, 0.55 + rider.userData.legLen * 0.2, 0);
      obj.userData.bones.spine.add(rider);
      obj.position.set(x, y, z);
      scene.add(obj);
      u = units.add(obj, { kind: "animal", owner, name: H.vi, icon: H.icon, hp: H.hp, speed: H.speed, radius: 1.6, sight: 70 });
      u.atkSpec = { style: "bite", vi: "Phun lửa nhỏ", icon: "🔥", range: H.range, dmg: H.dmg, cd: 1.5 };
      u.flying = true;
      u.rider = rider;
      obj.userData.flySpeed = H.speed / 0.6;
    } else if (H.mount) {                                          // thú cưỡi (voi, lạc đà) + người cưỡi
      const M = H.mount;
      obj = makeAnimal(M.animal, { seed: H.seed });
      if (M.scale) obj.scale.multiplyScalar(M.scale);
      const hb = new THREE.Box3().setFromObject(obj);
      const rider = randomPerson(H.seed + 7, { outfit: H.outfit, age: "adult", gender: H.gender ?? "m" });
      equip(rider, H.weapon);
      rider.userData.setPose("ride");
      rider.scale.setScalar(1.1 / (M.scale ?? 1));
      rider.position.set(M.riderX ?? -0.05, (hb.max.y / (M.scale ?? 1)) * M.seat + rider.userData.legLen * 0.25, 0);
      rider.userData.weapon.ready(true);
      obj.add(rider);
      obj.position.set(x, y, z);
      scene.add(obj);
      u = units.add(obj, { kind: "animal", owner, name: H.vi, icon: H.icon, hp: H.hp, speed: H.speed, sight: 60 });
      u.atkSpec = { ...H.atk, dmg: H.dmg };
      Object.assign(u, { mounted: true, rider });
    } else if (H.glb === "erika" && erikaReady()) {              // Thần xạ: mô hình Mixamo Erika Archer (hero_erika.js), chưa tải thì người dựng code
      const p = obj = makeErika();
      p.scale.setScalar(1.1);
      p.position.set(x, y, z);
      scene.add(p);
      u = units.add(p, { kind: "person", owner, name: H.vi, icon: H.icon, hp: H.hp, speed: H.speed, sight: 55, radius: 0.5 });
      const W = WEAPONS[H.weapon];
      u.atkSpec = { style: "shoot", vi: H.wvi ?? W.vi, icon: W.icon, range: H.range ?? W.range, dmg: H.dmg, cd: W.cd, shot: W.shot, speed: W.speed, bonus: H.bonus };
      u.h = 1.9;
    } else {
      const p = obj = randomPerson(H.seed, { outfit: H.outfit, age: "adult", gender: H.gender ?? "m" });
      equip(p, H.weapon);
      if (H.shield) equipShield(p, H.shield);
      p.scale.setScalar(1.1);                                     // anh hùng to hơn lính thường một chút
      standAt(p, x, y, z);
      p.position.y = y + p.userData.legLen * 1.1;
      scene.add(p);
      u = units.add(p, { kind: "person", owner, name: H.vi, icon: H.icon, hp: H.hp, speed: H.speed, sight: 55 });
      const W = WEAPONS[H.weapon];
      u.atkSpec = { style: W.shot ? "shoot" : "melee", vi: H.wvi ?? W.vi, icon: W.icon, range: H.range ?? W.range, dmg: H.dmg, cd: W.cd, shot: W.shot, speed: W.speed, bonus: H.bonus };
    }
    if (H.armor) u.armor = H.armor;
    u.role = "hero";
    u.tribe = tribe?.key ?? null;
    if (u.atkSpec?.style === "shoot") tribe?.apply?.(u, key);      // tộc Rừng xanh bắn xa hơn
    else if (tribe?.key === "desert") u.speed *= 1.12;
    fow && fow.apply(obj);
    lod && lod.add(obj);
    return u;
  }

  // ---------- huy hiệu cảnh giới nổi trên đầu ----------
  function badgeTex(h) {
    const c = document.createElement("canvas");
    c.width = 192; c.height = 56;
    const g = c.getContext("2d"), col = REALMS[realmOf(h.stage)].color;
    g.fillStyle = "rgba(20,24,40,.82)";
    g.beginPath(); g.roundRect(6, 6, 180, 44, 20); g.fill();
    g.lineWidth = 4; g.strokeStyle = col; g.stroke();
    g.font = "bold 26px sans-serif"; g.textAlign = "center"; g.textBaseline = "middle";
    g.fillStyle = col; g.fillText("☯ " + stageName(h.stage, true), 96, 29);
    const t = new THREE.CanvasTexture(c);
    t.colorSpace = THREE.SRGBColorSpace;
    return t;
  }
  function setBadge(h) {
    if (!h.badge) {
      h.badge = new THREE.Sprite(new THREE.SpriteMaterial({ depthTest: false, sizeAttenuation: false, transparent: true }));
      h.badge.scale.set(0.05, 0.0146, 1);
      h.badge.renderOrder = 12;
      scene.add(h.badge);
    }
    h.badge.material.map?.dispose();
    h.badge.material.map = badgeTex(h);
    h.badge.material.needsUpdate = true;
  }

  // chỉ số theo cảnh giới
  function apply(h, full = false) {
    const { u, H } = h;
    if (!u || u.dead) return;
    const f = u.hp / u.maxHp, k = statMul(h.stage) * (tribe?.key === "beast" && u.kind === "animal" ? 1.15 : 1);
    u.maxHp = Math.round(H.hp * statMul(h.stage));
    u.hp = full ? u.maxHp : Math.max(1, Math.round(u.maxHp * f));
    u.dmgMul = k;
    u.name = `${H.vi} · ${stageName(h.stage)}`;
    setBadge(h);
    cult.setupArt(h);
  }

  function spawn(key, x, z, { stage = 0, xp = 0, hp = null, fails = 0, art = null } = {}) {
    let h = list.find((o) => o.key === key);
    const u = build(key, x, z);
    if (!h) { h = { key, H: HEROES[key], stage, xp, fails, art, cd: {}, deadT: 0, owner }; list.push(h); }
    h.u = u;
    h.deadT = 0;
    u.hero = h;
    apply(h, true);
    if (hp != null) u.hp = Math.max(1, Math.min(u.maxHp, hp));
    u.onDeath = () => {
      h.deadT = 20 + 3 * h.stage;
      if (h.badge) h.badge.visible = false;
      h.artFx?.stop(); h.artFx = null;
      if (h.med) cult.meditate(h, false);
      say(`💀 ${h.H.vi} ngã xuống! Sống lại ở nhà chính sau ${h.deadT} giây`, "warn");
    };
    return h;
  }
  function spawnAll(x, z) {
    keys.forEach((k, i) => { const a = (i / 4) * Math.PI * 2 + 0.4; spawn(k, x + Math.cos(a) * 5, z + Math.sin(a) * 5); });
  }

  // ---------- tu vi ----------
  const gain = (h, n) => cult.gain(h, n);
  function onKill(dead) {
    if (dead.owner === owner || dead.summon) return;
    const n = Math.round(dead.maxHp * (dead.boss ? 0.08 : dead.kind === "building" ? 0.05 : 0.25));
    list.forEach((h) => { if (alive(h.u) && h.u.root.position.distanceTo(dead.root.position) < 30 + (dead.r ?? 0)) gain(h, n); });
  }

  // ---------- chiêu ----------
  function targetOf(h, r = 30) {
    const u = h.u;
    if (isFoe(u.target) && u.target.owner !== "wild") return u.target;
    let best = null, bd = r;
    foes(u.root.position, r).forEach((o) => { if (o.root.visible === false) return; const d = o.root.position.distanceTo(u.root.position); if (d < bd) { bd = d; best = o; } });
    return best;
  }
  const facePt = (u, p) => { u.root.rotation.y = Math.atan2(-(p.z - u.root.position.z), p.x - u.root.position.x); };
  const handPos = (u) => { const o = u.rider ?? u.obj; return o.userData.arms ? o.userData.arms[1].hand.getWorldPosition(new THREE.Vector3()) : u.root.position.clone().add(new THREE.Vector3(0, 2.5, 0)); };
  const gy = (p) => heightAt(p.x, p.z);
  const area = (c, r, dmg, u, skipAir = false) => foes(c, r).forEach((o) => { if (!(skipAir && o.air > 2.5)) combat.hit(o, dmg, u); });
  function zone(h, tg, color, kind) {                               // bão cát / cuồng phong: chậm + mất máu dần
    const c = tg.root.position.clone(), u = h.u;
    fx.storm(c, 8, 6, color);
    for (let i = 1; i <= 6; i++) later.push({ t: i, fn: () => foes(c, 8).forEach((o) => { o.slowT = 1.2; o.slow = 0.5; combat.hit(o, 14, u); }) });
  }

  const CAST = {
    whirl(h) {
      const u = h.u;
      h.spin = 0.45;
      fx.slash(u.root, 4.5, 0xdff6ff);
      area(u.root.position, 4 + u.r, 45, u, true);
    },
    rally(h) {
      const u = h.u, P = u.root.position;
      fx.ring(P, 15, 0xffd166, 1.1);
      friends(P, 15).slice(0, 30).forEach((o) => { o.buffT = 10; o.buff = 1.3 + h.stage * 0.01; fx.aura(o.root, o.r + 0.4, 0xffc93c, 10); });
      combat.popText(V.set(P.x, (u.ground ?? P.y) + 3.4, P.z), "Xông lên!", "#ffd166", 0.07);
    },
    volley(h, p, tg) {
      const c = tg.root.position.clone();
      for (let i = 0; i < 14; i++) {
        later.push({ t: 0.25 + i * 0.09, fn: () => {
          const a = Math.random() * Math.PI * 2, d = Math.sqrt(Math.random()) * 6, q = new THREE.Vector3(c.x + Math.cos(a) * d, 0, c.z + Math.sin(a) * d);
          q.y = gy(q);
          fx.ball(new THREE.Vector3(q.x - 3, q.y + 22, q.z - 3), q, 0.45, { kind: "holy", size: 0.18, arc: 0, onHit: (pt) => { fx.ring(pt, 1.6, 0xfff3c4, 0.4); area(pt, 2.2, 18, h.u); } });
        } });
      }
    },
    pierce(h, p, tg) {
      const u = h.u, from = handPos(u), dir = tg.root.position.clone().sub(u.root.position).setY(0).normalize(), L = 40;
      facePt(u, tg.root.position);
      const to = from.clone().addScaledVector(dir, L);
      to.y = from.y + ((tg.air ?? 0) > 2.5 ? tg.air * 0.6 : 0);
      fx.beam(from, to, 0xfff1a8, 0.45);
      units.list.forEach((o) => {
        if (!isFoe(o)) return;
        const dx = o.root.position.x - u.root.position.x, dz = o.root.position.z - u.root.position.z, along = dx * dir.x + dz * dir.z, side = Math.abs(dx * dir.z - dz * dir.x);
        if (along > 0 && along < L && side < 1.5 + o.r) combat.hit(o, 120 * (o.air > 2.5 ? 2 : 1), u);
      });
    },
    mend(h, p) {
      const P = h.u.root.position;
      fx.ring(P, 12, 0x5cff7a, 1); fx.column(P, 0x5cff7a, 5, 1.2);
      friends(P, 12).forEach((o, i) => { if (combat.heal(o, 90 * p) && i < 14) fx.column(o.root.position, 0x5cff7a, 3, 0.9); });
    },
    snare(h, p, tg) {
      const c = tg.root.position;
      fx.ring(c, 8, 0x7bd389, 0.9);
      foes(c, 8).forEach((o) => { o.slowT = 6; o.slow = 0.5; fx.aura(o.root, o.r + 0.5, 0x6ccf5a, 6); });
      fx.beam(handPos(h.u), c.clone().setY(gy(c) + 1), 0x7bd389, 0.5);
    },
    flame(h, p, tg) {
      const u = h.u;
      facePt(u, tg.root.position);
      u.obj.userData.breathe?.(1.6);
      h.flameT = 1.8; h.flameTick = 0;
    },
    dive(h, p, tg) {
      const u = h.u, c = tg.root.position.clone();
      u.target = null;
      units.goTo(u, c);
      u.obj.userData.flyHeight = 2 / 0.6;
      fx.warn(c, 5, 1.1, 0xffa040);
      later.push({ t: 1.1, fn: () => {
        c.y = gy(c);
        fx.burst(c.clone().setY(c.y + 1), 5, 0xff8a2a); fx.ring(c, 6, 0xffb060, 0.7);
        area(c, 5, 80, u);
        u.obj.userData.flyHeight = 7 / 0.6;
      } });
    },
    stomp(h) {
      const u = h.u, P = u.root.position.clone();
      fx.ring(P, 7, 0xd7c29a, 0.8); fx.ring(P, 4, 0xffe8b0, 0.5);
      foes(P, 6 + u.r).forEach((o) => { if (o.air > 2.5) return; combat.hit(o, 50, u); if (!o.boss) { o.stunT = 2; o.path = []; fx.stars(o.root, (o.h ?? 1.7) + 0.6 - (o.lift ?? 0), 2); } });
    },
    charge(h, p, tg) {
      const u = h.u, a = u.root.position.clone(), b = tg.root.position.clone(), d = b.clone().sub(a).setY(0), L = Math.min(22, d.length());
      d.normalize();
      const end = a.clone().addScaledVector(d, L);
      units.goTo(u, end);
      u.boost = 2.2; h.chargeT = 1.4;
      const hit = new Set();
      h.chargeTick = (dt) => foes(u.root.position, 2.5 + u.r).forEach((o) => {
        if (hit.has(o)) return;
        hit.add(o); combat.hit(o, 70, u);
        if (!o.boss && o.kind !== "building") { o.stunT = 0.8; o.root.position.addScaledVector(d, 2.5); }
        fx.burst(o.root.position.clone().setY((o.ground ?? 0) + 1), 1.4, 0xffd8a8);
      });
    },
    summon(h) {
      const u = h.u, P = u.root.position;
      fx.ring(P, 6, 0x9bf6ff, 0.9);
      for (let i = 0; i < 3; i++) {
        const a = (i / 3) * Math.PI * 2, x = P.x + Math.cos(a) * 3.5, z = P.z + Math.sin(a) * 3.5;
        const w = makeUnit("wolf", { scene, units, heightAt, x, z, seed: 900 + Math.floor(Math.random() * 999), owner });
        w.summon = true; w.ttl = 30; w.name = "Sói linh"; w.dmgMul = statMul(h.stage) * 0.8;
        w.maxHp = w.hp = Math.round(w.maxHp * statMul(h.stage));
        fow && fow.apply(w.obj); lod && lod.add(w.obj);
        fx.column(w.root.position, 0x9bf6ff, 4, 1);
        summons.push(w);
      }
    },
    guard(h, p) {
      const u = h.u, n = Math.round(200 * p);
      u.shieldHp = (u.shieldHp ?? 0) + n;
      h.guardT = 8; h.guardN = n;
      fx.shield(u.root, u.r + 1.5, 8, 0x95d5b2);
    },
    hot(h, p) {
      const P = h.u.root.position.clone(), list = friends(P, 12);
      fx.ring(P, 12, 0x48cae4, 1.2);
      list.forEach((o) => fx.aura(o.root, o.r + 0.4, 0x48cae4, 8));
      for (let i = 1; i <= 8; i++) later.push({ t: i, fn: () => list.forEach((o) => alive(o) && combat.heal(o, 18 * p)) });
    },
    swords(h, p, tg) {
      const c = tg.root.position.clone(), u = h.u;
      for (let i = 0; i < 10; i++) later.push({ t: 0.1 + i * 0.08, fn: () => {
        const a = Math.random() * Math.PI * 2, d = Math.sqrt(Math.random()) * 5, q = new THREE.Vector3(c.x + Math.cos(a) * d, 0, c.z + Math.sin(a) * d);
        q.y = gy(q) + 0.5;
        fx.sword(new THREE.Vector3(q.x + 2, q.y + 18, q.z + 2), q, 0.4, { color: 0x8be9fd, onHit: (pt) => { fx.ring(pt, 1.5, 0x8be9fd, 0.4); area(pt, 2, 26, u); } });
      } });
    },
    swordring(h) {
      const u = h.u;
      fx.blades(u.root, 3.2, 8, 6, 0x8be9fd, (u.h ?? 2) * 0.6);
      for (let i = 1; i <= 12; i++) later.push({ t: i * 0.5, fn: () => alive(u) && area(u.root.position, 3.6 + u.r, 16, u) });
    },
    firebomb(h, p, tg) {
      const u = h.u, from = handPos(u), to = tg.root.position.clone();
      facePt(u, to);
      to.y = gy(to);
      fx.ball(from, to, 0.8, { kind: "fire", size: 0.4, arc: 4, onHit: (q) => {
        fx.burst(q.clone().setY(q.y + 1), 5, 0xff8a2a); fx.fire(q, 4, 4);
        area(q, 5, 75, u);
        onSound && onSound("explosion", q, 1);
        for (let i = 1; i <= 4; i++) later.push({ t: i, fn: () => area(q, 4, 10, u) });
      } });
    },
    sandstorm(h, p, tg) { zone(h, tg, 0xe0c48a); },
    gale(h, p, tg) { zone(h, tg, 0xb7e4c7); },
    hawk(h, p, tg) {
      const u = h.u, P = u.root.position, list = foes(P, 30).sort((a, b) => a.root.position.distanceTo(P) - b.root.position.distanceTo(P)).slice(0, 3);
      list.forEach((o, i) => later.push({ t: 0.2 + i * 0.35, fn: () => {
        if (!alive(o)) return;
        const q = o.root.position.clone().setY((o.ground ?? 0) + (o.air ?? 0) + 1);
        fx.ball(q.clone().add(new THREE.Vector3(-4, 16, 2)), q, 0.4, { kind: "holy", size: 0.3, arc: 0, onHit: () => { fx.burst(q, 1.4, 0xffe066); combat.hit(o, 70 * (o.air > 2.5 ? 1.5 : 1), u); } });
      } }));
    },
    thunder(h, p, tg) {
      const c = tg.root.position.clone(), u = h.u;
      for (let i = 0; i < 3; i++) {
        const q = i === 0 ? c.clone() : new THREE.Vector3(c.x + (Math.random() - 0.5) * 8, 0, c.z + (Math.random() - 0.5) * 8);
        fx.warn(q, 4, 0.6 + i * 0.3, 0x9d4edd);
        later.push({ t: 0.6 + i * 0.3, fn: () => { fx.bolt(q, 0xd0bfff); onSound && onSound("thunder", q, 1.2); area(q, 4, 60, u); } });
      }
    },
  };
  const skillsOf = (h) => h.H.skills.slice(0, h.stage >= SKILL3_STAGE ? 3 : 2);
  function cast(h, i) {
    const id = h.H.skills[i], S = SKILLS[id];
    if (!S || i >= skillsOf(h).length) return false;
    if (!alive(h.u) || (h.cd[id] ?? 0) > 0 || h.u.stunT > 0 || h.trib) return false;
    const tg = S.need ? targetOf(h) : null;
    if (S.need && !tg) { if (!ai) { snd("deny", h.u, 3); say(`${h.H.icon} ${h.H.vi}: không thấy kẻ địch nào gần để dùng "${S.vi}"`); } return false; }
    if (h.med) cult.meditate(h, false);
    CAST[id](h, statMul(h.stage), tg);
    if (S.snd) snd(S.snd, h.u, 1.2);
    h.cd[id] = S.cd;
    return true;
  }

  function commands(sel) {
    if (sel.length !== 1 || !sel[0].hero || sel[0].owner !== owner) return [];
    const h = sel[0].hero;
    if (h.sub === "arts") {                                         // bảng chọn pháp bảo
      return [...cult.commands(h, "arts").map((c) => ({ ...c, run: () => { h.sub = null; return c.run(); } })),
        { id: "back", icon: "↩️", label: "Quay lại", key: "b", show: () => true, run: () => { h.sub = null; } }];
    }
    const sk = h.H.skills.map((id, i) => {
      const S = SKILLS[id], left = h.cd[id] ?? 0, locked = i >= skillsOf(h).length;
      return {
        id: "sk-" + id, icon: S.icon, label: S.vi, key: HERO_KEYS[i], tip: S.tip + ` · hồi chiêu ${S.cd} giây`, show: () => true,
        lock: locked ? "Mở khi lên Kết Đan" : null, cd: left > 0 ? left : 0, cdMax: S.cd, run: () => cast(h, i),
      };
    });
    const cu = cult.commands(h).map((c) => (c.id === "arts" ? { ...c, run: () => { h.sub = "arts"; } } : c));
    return [...sk, ...cu];
  }

  function info(u) {
    const h = u.hero;
    if (!h) return "";
    const sk = h.H.skills.map((id, i) => `${SKILLS[id].icon} ${SKILLS[id].vi} (${HERO_KEYS[i].toUpperCase()})${i >= skillsOf(h).length ? " 🔒" : ""}`).join(" · ");
    return `${cult.info(h)}<br>${sk}`;
  }

  // tộc máy: tự dùng chiêu khi có kẻ địch gần, tự đột phá khi chạm bình cảnh
  function aiThink(h) {
    const u = h.u;
    if (cult.canBreak(h) && !foes(u.root.position, 40).length) { cult.breakthrough(h); return; }
    const hurt = friends(u.root.position, 12).some((o) => o.hp < o.maxHp * 0.6);
    const fight = foes(u.root.position, 20).length > 0;
    skillsOf(h).forEach((id, i) => {
      if ((h.cd[id] ?? 0) > 0) return;
      if ((id === "mend" || id === "hot") ? hurt : fight) cast(h, i);
    });
  }

  // ---------- mỗi khung hình ----------
  function update(dt) {
    for (let i = later.length - 1; i >= 0; i--) { const L = later[i]; if ((L.t -= dt) <= 0) { later.splice(i, 1); L.fn(); } }
    for (let i = summons.length - 1; i >= 0; i--) {                // sói linh hết giờ thì tan biến
      const w = summons[i];
      if (w.dead || (w.ttl -= dt) <= 0) {
        summons.splice(i, 1);
        if (!w.dead) { fx.column(w.root.position, 0x9bf6ff, 3, 0.8); lod && lod.remove(w.obj); w.obj.removeFromParent(); units.remove(w); }
      }
    }
    cult.update(dt, list);
    for (const h of list) {
      for (const k in h.cd) if (h.cd[k] > 0) h.cd[k] -= dt;
      const u = h.u;
      if (h.deadT > 0) {                                          // chờ sống lại ở nhà chính
        if ((h.deadT -= dt) <= 0) {
          const c = home(), a = Math.random() * Math.PI * 2;
          spawn(h.key, c.x + Math.cos(a) * 6, c.z + Math.sin(a) * 6);
          fx.column(h.u.root.position, 0xffffff, 7, 1.4);
          snd("revive", h.u);
          say(`✨ ${h.H.vi} đã sống lại ở nhà chính`);
        }
        continue;
      }
      if (u.dead) continue;
      if (h.shownStage !== h.stage) { h.shownStage = h.stage; apply(h); }   // vừa lên cảnh giới
      if (h.badge) {                                              // huy hiệu cảnh giới trên đầu (trên thanh máu)
        const P = u.root.position;
        h.badge.visible = u.root.visible !== false && !u.inside;
        u.h ??= new THREE.Box3().setFromObject(u.obj).getSize(V).y;
        h.badge.position.set(P.x, (u.ground ?? P.y) + (u.air ?? 0) + u.h + 0.85, P.z);
      }
      if (h.spin > 0) { h.spin -= dt; u.root.rotation.y += dt * 16; }
      if (h.chargeT > 0) { h.chargeT -= dt; h.chargeTick?.(dt); if (h.chargeT <= 0) { u.boost = 1; h.chargeTick = null; } }
      if (h.guardT > 0 && (h.guardT -= dt) <= 0) u.shieldHp = Math.max(0, Math.min(u.shieldHp ?? 0, u.shieldMax ?? 0));
      if (h.H.heal && (h.healT = (h.healT ?? 0) - dt) <= 0) {     // thầy thuốc: tự chữa cho quân mình bị thương gần đó
        h.healT = 2.5;
        let best = null, bf = 0.95;
        friends(u.root.position, 14).forEach((o) => { const f = o.hp / o.maxHp; if (f < bf) { bf = f; best = o; } });
        if (best) { combat.heal(best, 22 * statMul(h.stage)); fx.beam(handPos(u), best.root.position.clone().setY((best.ground ?? 0) + (best.air ?? 0) + 1.2), 0x7dffd4, 0.35); }
      }
      if (h.H.dragon) rider(h, dt);
      if (ai && (h.thinkT = (h.thinkT ?? 0) - dt) <= 0) { h.thinkT = 1; aiThink(h); }
    }
  }
  // kỵ sĩ rồng: đi / đánh thì bay, đứng nghỉ 2 giây thì đáp xuống; đòn thường = phun lửa nhỏ
  function rider(h, dt) {
    const u = h.u, ud = u.obj.userData;
    const busy = u.path.length > 0 || alive(u.target) || h.flameT > 0;
    h.restT = busy ? 0 : (h.restT ?? 0) + dt;
    const up = h.restT < 2;
    ud.mode = up ? "fly" : "idle";
    ud.flyHeight ??= 7 / 0.6;
    u.air = ud.altitude ?? 0;
    u.flying = up || u.air > 0.5;
    u.speed = h.H.speed * Math.min(1, 0.25 + u.air / 5);
    if (u.act && u.act.type === "bite" && !u.act.fired) { u.act.fired = true; ud.breathe?.(0.5); }
    if (h.flameT > 0) {                                           // chiêu phun lửa: nón dài 14 m
      h.flameT -= dt;
      if (h.flameT < 1.5 && (h.flameTick -= dt) <= 0) {
        h.flameTick = 0.3;
        const P = u.root.position, a = u.root.rotation.y, fxx = Math.cos(a), fz = -Math.sin(a);
        foes(P, 14 + u.r).forEach((o) => {
          const dx = o.root.position.x - P.x, dz = o.root.position.z - P.z, d = Math.hypot(dx, dz) || 1;
          if ((dx * fxx + dz * fz) / d > Math.cos(0.45)) combat.hit(o, 16, u);
        });
      }
    }
  }

  function save() {
    return list.map((h) => { const P = h.u.root.position; return { k: h.key, s: h.stage, xp: Math.round(h.xp), f: h.fails ?? 0, art: h.art, x: +P.x.toFixed(1), z: +P.z.toFixed(1), hp: Math.round(h.u.hp), dead: h.deadT > 0 }; });
  }
  function load(arr = []) {
    list.forEach((h) => { h.artFx?.stop(); if (!h.u.dead) { lod && lod.remove(h.u.obj); h.u.obj.removeFromParent(); units.remove(h.u); } h.badge?.removeFromParent(); h.badge = null; });
    list.length = 0;
    const c = home();
    keys.forEach((k, i) => {
      const s = arr.find((o) => o.k === k), a = (i / 4) * Math.PI * 2 + 0.4;
      const x = s && !s.dead ? s.x : c.x + Math.cos(a) * 6, z = s && !s.dead ? s.z : c.z + Math.sin(a) * 6;
      spawn(k, x, z, { stage: s?.s ?? (s?.lv ? Math.min(8, s.lv - 1) : 0), xp: s?.xp ?? 0, fails: s?.f ?? 0, art: s?.art ?? null, hp: s && !s.dead ? s.hp : null });
    });
  }

  return { list, owner, keys, spawn, spawnAll, onKill, gain, cast, commands, info, update, save, load, skillsOf };
}
