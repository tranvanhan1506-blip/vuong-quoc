// Vũ khí cầm tay cho người (characters.js) + đạn bay (mũi tên, kim gây mê).
//   equip(person, "spear" | "bow" | "rifle" | "sword")  · equipShield(person) -> khiên tròn tay trái  -> gắn vào bàn tay, person.userData.weapon = { kind, ...WEAPONS[kind], mesh, ready(on) }
//     ready(true): giơ lên ngắm / đâm (giáo xoay mũi ra trước) · ready(false): cầm thả xuống bên người
//   makeProjectile("arrow" | "dart" | "orb", { scale, trail }) -> mesh hướng +x (scale phóng to, trail vệt sáng phía sau)
//   WEAPONS: thông số tầm đánh (m), sát thương, thời gian hồi (giây) - combat.js dùng
// Khung bàn tay: cánh tay buông thì -y chỉ xuống đất; giơ tay tư thế "aim" thì -y chỉ ra trước, +x chỉ lên trời.
import { THREE } from "../../lib3d/core.js";

export const WEAPONS = {
  spear: { vi: "Giáo", icon: "🔱", range: 2.6, dmg: 14, cd: 1.1, hand: 1 },
  bow:   { vi: "Cung tên", icon: "🏹", range: 22, dmg: 10, cd: 1.6, hand: 0, shot: "arrow", speed: 15 },
  rifle: { vi: "Súng gây mê", icon: "🔫", range: 30, dmg: 22, cd: 2.4, hand: 1, shot: "dart", speed: 24 },
  sword: { vi: "Kiếm", icon: "⚔️", range: 1.8, dmg: 13, cd: 0.9, hand: 1 },
  staff: { vi: "Gậy phép", icon: "🪄", range: 16, dmg: 9, cd: 1.4, hand: 1, shot: "orb", speed: 13 },
  greatsword: { vi: "Kiếm lớn", icon: "🗡️", range: 2.2, dmg: 22, cd: 1.4, hand: 1 },
};

const mats = {};
const mat = (c, r = 0.7, m = 0) => (mats[c + "|" + m] ??= new THREE.MeshStandardMaterial({ color: c, roughness: r, metalness: m }));
function part(geo, m, x = 0, y = 0, z = 0) { const o = new THREE.Mesh(geo, m); o.position.set(x, y, z); o.castShadow = true; return o; }

// Giáo: cán gỗ dài 2 m, mũi sắt, dải vải buộc gần mũi. Dựng dọc trục y, mũi ở +y.
function spear() {
  const g = new THREE.Group();
  g.add(part(new THREE.CylinderGeometry(0.016, 0.02, 2, 8), mat(0x8d6e4a, 0.85), 0, 0.35, 0));
  g.add(part(new THREE.ConeGeometry(0.035, 0.24, 4), mat(0xb0bec5, 0.35, 0.8), 0, 1.47, 0));
  g.add(part(new THREE.CylinderGeometry(0.024, 0.024, 0.08, 8), mat(0xc62828, 0.9), 0, 1.25, 0));
  return g;
}
// Cung: thân cong (nửa vòng xuyến) dọc trục x + dây cung thẳng
function bow() {
  const g = new THREE.Group(), R = 0.62, A = Math.PI * 0.31;      // nửa góc cung
  const arc = part(new THREE.TorusGeometry(R, 0.016, 6, 20, A * 2), mat(0x6d4c2f, 0.7), 0, R, 0);
  arc.rotation.z = -Math.PI / 2 - A;                             // giữa thân cung (chỗ nắm) ở gốc, cong ra trước (-y), 2 đầu ở ±x
  g.add(arc);
  const str = part(new THREE.CylinderGeometry(0.003, 0.003, 2 * R * Math.sin(A), 4), mat(0xf1f3f5, 0.6), 0, R * (1 - Math.cos(A)), 0);
  str.rotation.z = Math.PI / 2;
  g.add(str);
  return g;
}
// Súng gây mê: báng gỗ (+y), thân + nòng kim loại (-y), ống ngắm
function rifle() {
  const g = new THREE.Group();
  g.add(part(new THREE.BoxGeometry(0.05, 0.36, 0.045), mat(0x6d4c41, 0.7), 0, 0.2, 0));
  g.add(part(new THREE.BoxGeometry(0.055, 0.3, 0.05), mat(0x37474f, 0.5, 0.6), 0, -0.1, 0));
  g.add(part(new THREE.CylinderGeometry(0.012, 0.012, 0.42, 8), mat(0x263238, 0.4, 0.8), 0, -0.45, 0));
  g.add(part(new THREE.CylinderGeometry(0.016, 0.016, 0.16, 8), mat(0x212121, 0.4, 0.6), 0.045, -0.08, 0));
  g.add(part(new THREE.BoxGeometry(0.03, 0.05, 0.02), mat(0xffb300, 0.6), -0.03, -0.12, 0));   // hộp kim gây mê màu vàng
  return g;
}

// Kiếm: chuôi + đốc chắn ngang + lưỡi thép dài 0,8 m (mũi ở +y)
function sword() {
  const g = new THREE.Group();
  g.add(part(new THREE.CylinderGeometry(0.018, 0.018, 0.18, 6), mat(0x4e342e, 0.8), 0, 0.02, 0));
  g.add(part(new THREE.BoxGeometry(0.2, 0.03, 0.04), mat(0xc9a227, 0.4, 0.8), 0, 0.12, 0));
  g.add(part(new THREE.BoxGeometry(0.05, 0.8, 0.012), mat(0xd7dde2, 0.25, 0.9), 0, 0.53, 0));
  g.add(part(new THREE.ConeGeometry(0.025, 0.08, 4), mat(0xd7dde2, 0.25, 0.9), 0, 0.97, 0));
  return g;
}
// Gậy phép (thầy lang): cán gỗ cong nhẹ, đầu quấn dây leo ôm viên ngọc xanh phát sáng (mũi ở +y)
function staff() {
  const g = new THREE.Group();
  g.add(part(new THREE.CylinderGeometry(0.018, 0.022, 1.6, 7), mat(0x6d4c2f, 0.85), 0, 0.25, 0));
  [0, 1, 2].forEach((i) => { const a = (i / 3) * Math.PI * 2, v = part(new THREE.TorusGeometry(0.06, 0.012, 5, 10, Math.PI * 1.2), mat(0x4e7d3a, 0.8), Math.cos(a) * 0.02, 1.08, Math.sin(a) * 0.02); v.rotation.set(Math.PI / 2, a, 0); g.add(v); });
  const gem = part(new THREE.OctahedronGeometry(0.07, 1), new THREE.MeshStandardMaterial({ color: 0x7dffd4, emissive: 0x2ec4b6, emissiveIntensity: 1.6, roughness: 0.2 }), 0, 1.14, 0);
  gem.castShadow = false;
  g.add(gem);
  return g;
}
// Kiếm lớn hai tay: chuôi dài, chắn tay thẳng, lưỡi dài 1,2 m mặt cắt hình thoi (mũi ở +y)
function greatsword() {
  const g = new THREE.Group(), steel = mat(0xa8aeb6, 0.3, 0.85);
  g.add(part(new THREE.CylinderGeometry(0.018, 0.018, 0.32, 6), mat(0x2a1a12, 0.9), 0, 0.06, 0));
  g.add(part(new THREE.SphereGeometry(0.032, 8, 6), steel, 0, -0.12, 0));
  g.add(part(new THREE.BoxGeometry(0.42, 0.035, 0.04), steel, 0, 0.23, 0));
  g.add(part(new THREE.CylinderGeometry(0.03, 0.036, 1.05, 4).scale(1, 1, 0.3), steel, 0, 0.775, 0));
  g.add(part(new THREE.ConeGeometry(0.03, 0.14, 4).scale(1, 1, 0.3), steel, 0, 1.37, 0));
  return g;
}
const MAKE = { spear, bow, rifle, sword, staff, greatsword };
// Tư thế cầm: [lúc thả tay, lúc giơ lên] - xoay quanh trục z của bàn tay
export const HOLD = { spear: [0, Math.PI], bow: [Math.PI / 2, 0], rifle: [0, 0], sword: [0.5, Math.PI * 0.7], staff: [0, 0.5], greatsword: [0.4, Math.PI * 0.75] };

// Khiên tròn gỗ bọc viền sắt, sơn xanh có hình tròn vàng - đeo ở cẳng tay trái, mặt khiên quay ra ngoài
export function equipShield(person, color = 0x2a6fdb) {
  const arms = person.userData.arms;
  if (!arms) return null;
  const g = new THREE.Group();
  const face = part(new THREE.CylinderGeometry(0.32, 0.32, 0.04, 18), mat(color, 0.7), 0, 0, 0);
  face.rotation.x = Math.PI / 2;
  g.add(face);
  const rim = part(new THREE.TorusGeometry(0.32, 0.02, 5, 18), mat(0x78909c, 0.4, 0.8), 0, 0, 0);
  g.add(rim);
  const boss = part(new THREE.SphereGeometry(0.07, 8, 6), mat(0xc9a227, 0.4, 0.8), 0, 0, -0.03);
  g.add(boss);
  g.position.set(0, 0.12, -0.08);                               // ngoài cẳng tay trái (phía -z)
  arms[0].hand.add(g);
  person.userData.shield = g;
  return g;
}

export function equip(person, kind) {
  const W = WEAPONS[kind], arms = person.userData.arms;
  if (!W || !arms) return null;
  const old = person.userData.weapon;
  if (old) old.mesh.removeFromParent();
  const mesh = MAKE[kind]();
  const S = person.userData.legLen / 0.972;                     // chiều cao người so với người lớn chuẩn
  mesh.position.set(0, -0.05 * S, 0);
  mesh.scale.setScalar(1 / Math.max(0.5, arms[W.hand].hand.getWorldScale(new THREE.Vector3()).x || 1));
  arms[W.hand].hand.add(mesh);
  const weapon = {
    kind, ...W, mesh,
    ready(on) { mesh.rotation.z = HOLD[kind][on ? 1 : 0]; },
  };
  weapon.ready(false);
  person.userData.weapon = weapon;
  return weapon;
}

// makeProjectile(kind, { scale, trail }) -> mũi tên / kim gây mê bay dọc +x; scale: phóng to cho dễ thấy từ xa, trail: vệt sáng mờ phía sau
const TRAIL = { arrow: 0xfff3c4, dart: 0xffd54f, orb: 0x7dffd4 };
export function makeProjectile(kind, { scale = 1, trail = false } = {}) {
  const g = new THREE.Group();
  if (trail) {                                                  // vệt bay: nón dài trong mờ, đầu to sát đuôi tên, nhỏ dần về sau
    const L = kind === "arrow" ? 1.4 : 1.8, geo = new THREE.ConeGeometry(kind === "arrow" ? 0.03 : kind === "orb" ? 0.08 : 0.035, L, 6, 1, true);
    const m = new THREE.Mesh(geo, new THREE.MeshBasicMaterial({ color: TRAIL[kind] ?? 0xffffff, transparent: true, opacity: 0.55, depthWrite: false, blending: THREE.AdditiveBlending }));
    m.rotation.z = Math.PI / 2;                                  // đỉnh nón quay về sau (-x)
    m.position.x = -(kind === "arrow" ? 0.35 : 0.1) - L / 2;
    m.name = "trail";
    g.add(m);
  }
  g.scale.setScalar(scale);
  if (kind === "arrow") {
    const shaft = part(new THREE.CylinderGeometry(0.008, 0.008, 0.75, 5), mat(0xa1887f, 0.8));
    shaft.rotation.z = Math.PI / 2;
    g.add(shaft);
    const tip = part(new THREE.ConeGeometry(0.02, 0.07, 4), mat(0x90a4ae, 0.4, 0.8), 0.4, 0, 0);
    tip.rotation.z = -Math.PI / 2;
    g.add(tip);
    [-1, 1].forEach((s) => { const f = part(new THREE.BoxGeometry(0.1, 0.002, 0.035), mat(0xe53935, 0.8), -0.32, 0, s * 0.012); f.rotation.x = s * 0.6; g.add(f); });
  } else if (kind === "orb") {                                  // viên cầu sáng của gậy phép
    const o = new THREE.Mesh(new THREE.SphereGeometry(0.07, 10, 8), new THREE.MeshBasicMaterial({ color: 0xc8fff0 }));
    const h = new THREE.Mesh(new THREE.SphereGeometry(0.13, 10, 8), new THREE.MeshBasicMaterial({ color: 0x2ec4b6, transparent: true, opacity: 0.45, depthWrite: false, blending: THREE.AdditiveBlending }));
    g.add(o, h);
  } else {
    const body = part(new THREE.CylinderGeometry(0.012, 0.012, 0.12, 6), mat(0xeceff1, 0.4, 0.3));
    body.rotation.z = Math.PI / 2;
    g.add(body);
    const tail = part(new THREE.ConeGeometry(0.025, 0.06, 6), mat(0xffb300, 0.6), -0.08, 0, 0);
    tail.rotation.z = Math.PI / 2;
    g.add(tail);
  }
  return g;
}
