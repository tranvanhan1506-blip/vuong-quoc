// Bầy địch do máy điều khiển (bước 2f): cứ vài phút một đợt thú dữ kéo tới đánh làng, đợt sau đông và khoẻ hơn đợt trước.
//   const raids = createRaids({ units, scene, heightAt, nav, lod, fow, target, spawns, first, every, onWave, onClear });
//   target() -> nhà chính (bầy địch kéo về đó, gặp quân / nhà / tường trên đường thì phá)
//   spawns: [{ x, z, vi }] - các chỗ bầy địch xuất hiện (vi: "phía tây"...) · first: giây tới đợt 1 · every: giây giữa các đợt
//   raids.update(dt) · raids.wave (số đợt đã tới) · raids.left (giây tới đợt sau) · raids.alive() -> số quân địch còn sống
//   raids.callNow() -> gọi đợt tiếp theo ngay · raids.paused = true -> ngừng đếm giờ (vd chế độ bình yên)
//   Quân địch có owner = "enemy": combat.js lo đánh (tự tìm quân / nhà gần nhất), file này lo kéo quân về làng.
import { THREE } from "../../lib3d/core.js";
import { makeAnimal } from "../../lib3d/animals.js";
import "../../lib3d/wildlife.js";

const VI = { wolf: "Sói", boar: "Lợn rừng", leopard: "Báo", lion: "Sư tử", tiger: "Hổ", rhino: "Tê giác", bear: "Gấu", hippo: "Hà mã", crocodile: "Cá sấu", elephant: "Voi điên" };
// Đợt 1..6 cố định (bé làm quen dần), từ đợt 7 trộn ngẫu nhiên, đông dần
const WAVES = [
  { wolf: 3 },
  { wolf: 4, boar: 2 },
  { wolf: 3, leopard: 2, boar: 2 },
  { lion: 2, wolf: 4, rhino: 1 },
  { lion: 3, tiger: 1, rhino: 2, wolf: 3 },
  { tiger: 2, bear: 2, rhino: 2, wolf: 4, leopard: 2 },
];
const POOL = ["wolf", "wolf", "leopard", "lion", "tiger", "rhino", "bear", "hippo", "crocodile", "boar", "elephant"];

export function createRaids({ units, scene, heightAt, nav = null, lod = null, fow = null, target, spawns, first = 300, every = 240, onWave = null, onClear = null }) {
  let wave = 0, left = first, seed = 7000, marchT = 0, wasAlive = false;
  const enemies = [];
  let rnd = 12345;
  const R = () => (rnd = (rnd * 16807) % 2147483647) / 2147483647;
  const free = (x, z) => !nav || !nav.isBlocked(x, z);

  function compose(n) {
    if (n <= WAVES.length) return WAVES[n - 1];
    const out = {}, count = 8 + (n - WAVES.length) * 3;
    for (let i = 0; i < count; i++) { const k = POOL[Math.floor(R() * POOL.length)]; out[k] = (out[k] || 0) + 1; }
    return out;
  }

  function spawnWave() {
    wave++;
    const S = spawns[Math.floor(R() * spawns.length)], mix = compose(wave), hpK = 1 + 0.08 * (wave - 1);
    const pack = [];
    Object.entries(mix).forEach(([type, n]) => {
      for (let i = 0; i < n; i++) {
        let x = S.x, z = S.z;
        for (let k = 0; k < 20; k++) {
          const a = R() * Math.PI * 2, d = 3 + R() * 14;
          x = S.x + Math.cos(a) * d; z = S.z + Math.sin(a) * d;
          if (free(x, z)) break;
        }
        const a = makeAnimal(type, { seed: seed++, size: 0.95 + R() * 0.15 });
        a.position.set(x, heightAt(x, z), z);
        a.rotation.y = R() * Math.PI * 2;
        scene.add(a);
        fow && fow.apply(a);
        lod && lod.add(a);
        const u = units.add(a, { kind: "animal", owner: "enemy", name: `${VI[type] ?? type} (địch)` });
        u.maxHp = u.hp = Math.round(u.maxHp * hpK);
        u.raid = wave;
        enemies.push(u);
        pack.push(u);
      }
    });
    left = every;
    marchT = 0;
    wasAlive = true;
    const text = Object.entries(mix).map(([k, n]) => `${n} ${(VI[k] ?? k).toLowerCase()}`).join(", ");
    onWave && onWave({ wave, from: S, units: pack, text });
    return pack;
  }

  // kéo quân địch đang rảnh về phía nhà chính (theo đàn, đi chậm hơn lúc đánh)
  function march() {
    const T = target();
    if (!T) return;
    const P = T.root.position;
    enemies.forEach((u) => {
      if (u.dead || u.target || u.act || u.path.length) return;
      units.goTo(u, new THREE.Vector3(P.x + (R() - 0.5) * 10, 0, P.z + (R() - 0.5) * 10));
      u.boost = 0.8;
    });
  }

  const alive = () => enemies.filter((u) => !u.dead).length;
  function update(dt) {
    if (!api.paused) {
      left -= dt;
      if (left <= 0) spawnWave();
    }
    if ((marchT -= dt) <= 0) {
      marchT = 1;
      for (let i = enemies.length - 1; i >= 0; i--) if (enemies[i].dead) enemies.splice(i, 1);
      march();
      if (wasAlive && !enemies.length) { wasAlive = false; onClear && onClear(wave); }
    }
  }

  const api = {
    update, alive, enemies, paused: false,
    callNow() { left = 0; },
    get wave() { return wave; },
    get left() { return left; },
    // lưu / nạp (bước 4)
    save: () => ({ wave, left: Math.round(left) }),
    load(s) { wave = s.wave ?? 0; left = s.left ?? first; },
  };
  return api;
}
