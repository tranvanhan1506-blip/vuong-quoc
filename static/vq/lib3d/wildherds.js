// Bầy thú hoang trên bản đồ chiến thuật (con mồi để săn + thú dữ): sinh ra theo đàn, thong thả đi lang thang quanh chỗ ở.
//   const wild = spawnHerds({ units, scene, heightAt, nav, herds: [{ type, count, x, z, r }], seed });
//   make(type, { seed, size, age, sex }) (tuỳ chọn) -> { obj, opts } (opts cho units.add) hoặc null = dùng makeAnimal như cũ
//     (thú GLB: kingdomwild.js) · onSpawn(u) (tuỳ chọn): gọi sau khi thêm quân (vd đưa vào createLod)
//   wild.update(dt) mỗi khung hình · wild.herds -> [{ type, home, members }]
//   Quân thú hoang có owner = "wild"; đánh nhau / chạy trốn do combat.js lo, file này chỉ lo đi dạo.
import { THREE } from "../../lib3d/core.js";
import { makeAnimal } from "../../lib3d/animals.js";
import "../../lib3d/wildlife.js";
import { rng } from "../../lib3d/nature.js";

// Thành phần đàn: con đầu đàn đực trưởng thành, rồi cái, con choai, con non xen kẽ (con thứ i trong đàn count con)
//   -> { age: "adult" | "young" | "baby", sex: "m" | "f" } cho makeAnimal (con non nhỏ hơn hẳn - wildlife.js ageSpec)
const HERD_MIX = [["adult", "m"], ["adult", "f"], ["baby", "f"], ["adult", "f"], ["young", "m"], ["baby", "m"], ["adult", "f"], ["young", "f"], ["baby", "f"]];
const MIX_BY = {
  bear: [["adult", "f"], ["baby", "m"], ["baby", "f"], ["young", "m"]],                      // gấu: mẹ dắt con (đực sống riêng - đàn 1 con)
  wolf: [["adult", "m"], ["adult", "f"], ["young", "m"], ["young", "f"], ["baby", "m"], ["baby", "f"], ["adult", "m"]],   // bầy sói: cặp đầu đàn + con các lứa
};
export function herdMember(i, count = 9, type = "") {
  if (count === 1) return { age: "adult", sex: "m" };
  const mix = MIX_BY[type] ?? HERD_MIX, [age, sex] = mix[i % mix.length];
  return { age, sex };
}

export function spawnHerds({ units, scene, heightAt, nav = null, herds: spec, seed = 7, make = null, onSpawn = null }) {
  const R = rng(seed);
  const free = (x, z) => !nav || !nav.isBlocked(x, z);
  const herds = spec.map((h, hi) => {
    const members = [];
    for (let i = 0; i < h.count; i++) {
      let x = h.x, z = h.z;
      for (let k = 0; k < 20; k++) {                              // tìm chỗ trống quanh tâm đàn
        const a = R() * Math.PI * 2, d = 3 + R() * (6 + h.count * 1.5);
        x = h.x + Math.cos(a) * d; z = h.z + Math.sin(a) * d;
        if (free(x, z)) break;
      }
      const o = { seed: 900 + hi * 37 + i * 5, size: h.size ?? 0.95 + R() * 0.1, ...herdMember(i, h.count, h.type) };
      const made = make?.(h.type, o);
      const a = made?.obj ?? makeAnimal(h.type, o);
      a.position.set(x, heightAt(x, z), z);
      a.rotation.y = R() * Math.PI * 2;
      scene.add(a);
      const u = units.add(a, made?.opts ?? { kind: "animal", owner: "wild" });
      made?.after?.(u);
      onSpawn?.(u);
      u.herd = hi;
      members.push(u);
    }
    return { type: h.type, home: new THREE.Vector3(h.x, 0, h.z), r: h.r ?? 40, members, t: 3 + R() * 8 };
  });

  const busy = (u) => u.dead || u.target || u.act || u.fleeT > 0;
  function update(dt) {
    herds.forEach((h) => {
      if ((h.t -= dt) > 0) return;
      h.t = 8 + R() * 14;
      const idle = h.members.filter((u) => !u.dead && !busy(u));
      if (!idle.length || h.members.some((u) => !u.dead && busy(u))) return;   // đàn đang đánh nhau / chạy trốn thì thôi đi dạo
      // đi tới 1 chỗ mới trong vùng ở (lạc xa quá thì quay về)
      const c = idle.reduce((s, u) => s.add(u.root.position), new THREE.Vector3()).divideScalar(idle.length);
      const far = c.distanceTo(h.home) > h.r * 1.5;
      let p = null;
      for (let k = 0; k < 10 && !p; k++) {
        const a = R() * Math.PI * 2, d = far ? 0 : R() * h.r;
        const q = new THREE.Vector3(h.home.x + Math.cos(a) * d, 0, h.home.z + Math.sin(a) * d);
        if (free(q.x, q.z)) p = q;
      }
      if (!p) return;
      units.moveTo(idle, p);
      idle.forEach((u) => { u.boost = 0.35; });                  // đi thong thả (combat.js trả về 1 khi chạy / đánh)
    });
  }
  return { herds, update };
}
