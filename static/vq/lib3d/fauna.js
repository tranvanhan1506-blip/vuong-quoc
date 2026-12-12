// BƯỚM + CHIM bay (mô hình tải về, CC-BY - tác giả xem CREDITS.md): đàn bướm chập chờn ven suối / trảng cỏ, đại bàng lượn quanh đỉnh núi, hải âu bay vòng trên biển.
//   import { loadFauna } from "./lib3d/fauna.js";
//   const F = await loadFauna();                                         // 1 lần (static/models/fauna/)
//   const bf = F.butterflies({ heightAt, spots: [[x, z, r, số con], ...], span: 0.3 });   scene.add(bf.group)
//   const eg = F.birds("eagle", { heightAt, rings: [[x, z, bán kính, độ cao trên đất, số con], ...] });   scene.add(eg.group)
//   const gu = F.birds("gull", { rings: [...], minY: mực nước + 6 });
//   const fi = F.fish({ waterAt, heightAt, schools: [[x, z, bán kính, số con, dài (m)], ...] });   scene.add(fi.group)   (waterAt(x, z) -> { level } | null)
//   mỗi khung: bf.update(dt, camera.position) · eg.update(dt, camera.position) · fi.update(dt, camera.position)
// Cá: 1 lưới (bỏ xương), cả bầy 1 lệnh vẽ (InstancedMesh); thân + đuôi uốn sóng trên card đồ hoạ; bơi vòng quanh tâm bầy, giữ dưới mặt nước,
//   trên đáy; con nào lạc ra chỗ cạn / ngoài nước thì bơi ngược lại. Gần (< near) cập nhật mỗi khung, xa hơn cách 4 khung, ngoài far: ẩn.
// Bướm: mỗi con 2 tấm cánh dán ảnh chụp sẵn (tools/fauna_glb.py), vỗ cánh trên card đồ hoạ -> cả đàn 1 lệnh vẽ / màu.
//   3 mức: gần (< near m) vỗ cánh + bay mỗi khung · giữa (< far m) cập nhật cách khung · xa: ẩn hẳn (quá nhỏ)
// Chim: mô hình có xương + động tác bay gốc. Đại bàng: lượn (giữ cánh dang) xen vài nhịp vỗ; hải âu vỗ đều, lượn ngắn.
//   3 mức: gần (< 260 m) động tác mỗi khung · giữa (< 900 m) động tác cách 3 khung · xa: ẩn
import { THREE } from "../../lib3d/core.js";
import { GLTFLoader } from "three/addons/loaders/GLTFLoader.js";
import { clone as cloneSkinned } from "three/addons/utils/SkeletonUtils.js";

let F = null;
export const fauna = () => F;                                         // đã nạp chưa (map dựng đồng bộ gọi cái này)
const rnd = (s) => () => (s = (s * 16807) % 2147483647) / 2147483647;

// loài chim: file, sải cánh thật (m) / sải trong file, 2 xương chỉ hướng đầu (sau -> trước), xương đầu cánh (chọn lúc cánh dang ngang để lượn)
const BIRDS = {
  eagle: { file: "eagle.glb", span: 2.4, fileSpan: 54, aim: ["Pelvis", "Head_"], wing: "Wing_L_06", mesh: null, speed: 15, flapRate: 1.4 },
  gull: { file: "gull.glb", span: 1.3, fileSpan: 4.4, aim: ["Leg", "Skl_Root"], wing: "WingL008", mesh: "Seagull_m_Seagull", speed: 10, flapRate: 1 },
};

export async function loadFauna({ base = "static/models/fauna/" } = {}) {
  if (F) return F;
  const ld = new GLTFLoader(), tl = new THREE.TextureLoader();
  const [tOrange, tBlue, fishG, ...gl] = await Promise.all([tl.loadAsync(base + "bf_orange.png"), tl.loadAsync(base + "bf_blue.png"), ld.loadAsync(base + "fish.glb"), ...Object.values(BIRDS).map((b) => ld.loadAsync(base + b.file).catch(() => null))]);   // thiếu file chim (bản APK bỏ đại bàng) -> chỉ thiếu loài đó
  for (const t of [tOrange, tBlue]) { t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4; }
  const proto = {};
  Object.keys(BIRDS).forEach((k, i) => { if (gl[i]) proto[k] = prepBird(k, gl[i]); });
  const fishP = prepFish(fishG);
  F = { butterflies: (o) => butterflies([tOrange, tBlue], o), birds: (kind, o) => (proto[kind] ? birds(proto[kind], o) : null), fish: (o) => fish(fishP, o), fishInfo: fishP.info };
  return F;
}

// ---------- chim: chuẩn hoá 1 lần (tâm, hướng đầu về +Z, cỡ), tìm lúc cánh dang ngang ----------
function prepBird(kind, gltf) {
  const B = BIRDS[kind], scene = gltf.scene, clip = gltf.animations[0];
  let mesh = null;
  scene.traverse((o) => { if (o.isSkinnedMesh && !mesh && (!B.mesh || o.name.includes(B.mesh))) mesh = o; });
  if (!mesh) scene.traverse((o) => { if (o.isSkinnedMesh && !mesh) mesh = o; });   // tên lưới khác dự kiến: lấy con đầu tiên
  const bones = mesh.skeleton.bones, bone = (part) => bones.find((b) => b.name.includes(part));
  const mixer = new THREE.AnimationMixer(scene), act = mixer.clipAction(clip).play();
  const v = new THREE.Vector3(), w = new THREE.Vector3(), at = (t) => { act.time = t; mixer.update(0); scene.updateMatrixWorld(true); };
  at(0);
  const back = bone(B.aim[0]).getWorldPosition(new THREE.Vector3()), front = bone(B.aim[1]).getWorldPosition(new THREE.Vector3());
  const yaw0 = Math.atan2(front.x - back.x, front.z - back.z);       // hướng đầu trong file (góc so với +Z)
  const c = back.clone().lerp(front, 0.5);                           // tâm thân
  let glide = 0, best = Infinity;                                    // lúc đầu cánh ngang thân nhất
  const tip = bone(B.wing), body = bone(B.aim[0]);
  for (let i = 0; i < 24; i++) {
    const t = (i / 24) * clip.duration; at(t);
    const dy = Math.abs(tip.getWorldPosition(v).y - body.getWorldPosition(w).y);
    if (dy < best) { best = dy; glide = t; }
  }
  at(0); mixer.stopAllAction();
  return { kind, B, scene, clip, mesh: mesh.name, anchor: body.name, yaw0, c, s: B.span / B.fileSpan, glide };
}

function birds(P, { heightAt = () => 0, rings = [], minY = -Infinity, seed = 5, near = 260, far = 900, bob = 6 } = {}) {   // bob: lên xuống bao nhiêu m
  const R = rnd(seed), group = new THREE.Group(), list = [];
  for (const [x, z, r, alt, n] of rings) for (let i = 0; i < n; i++) {
    const holder = new THREE.Group(), pivot = new THREE.Group(), body = cloneSkinned(P.scene);
    body.traverse((o) => { if (o.isMesh) { o.frustumCulled = false; o.castShadow = false; if (o.isSkinnedMesh && o.name !== P.mesh) o.visible = false; } });
    pivot.rotation.y = -P.yaw0; pivot.scale.setScalar(P.s * (0.9 + R() * 0.2));
    pivot.position.copy(P.c).applyAxisAngle(THREE.Object3D.DEFAULT_UP, -P.yaw0).multiplyScalar(-pivot.scale.x);
    pivot.add(body); holder.add(pivot); group.add(holder);
    const mixer = new THREE.AnimationMixer(body), act = mixer.clipAction(P.clip).play();
    act.time = R() * P.clip.duration;
    const anchor = body.getObjectByName(P.anchor);                    // xương thân: động tác gốc có khi dời cả con chim -> mỗi lần cập nhật kéo thân về tâm
    list.push({ holder, pivot, anchor, mixer, act, cx: x, cz: z, r: r * (0.75 + R() * 0.5), alt: alt * (0.85 + R() * 0.3), a: R() * Math.PI * 2, dir: R() < 0.5 ? 1 : -1,
      sp: P.B.speed * (0.85 + R() * 0.3), wob: R() * 10, glide: P.kind === "eagle", state: 0, stT: R() * 6, acc: 0, bank: 0 });
  }
  let frame = 0;
  const tmp = new THREE.Vector3();
  const recenter = (b) => { b.holder.updateMatrixWorld(true); b.holder.worldToLocal(b.anchor.getWorldPosition(tmp)); b.pivot.position.sub(tmp); };
  for (const b of list) { b.mixer.update(0); recenter(b); }
  const update = (dt, cam) => {
    frame++;
    for (const b of list) {
      // bay vòng (lệch tâm theo sóng chậm -> quỹ đạo không tròn đều), nghiêng cánh theo vòng
      b.a += (b.dir * b.sp * dt) / b.r;
      const rr = b.r * (1 + 0.18 * Math.sin(b.a * 0.7 + b.wob)), x = b.cx + Math.cos(b.a) * rr, z = b.cz + Math.sin(b.a) * rr;
      const y = Math.max(minY, heightAt(x, z) + b.alt + bob * Math.sin(b.a * 1.3 + b.wob));
      const h = b.holder, dx = x - h.position.x, dz = z - h.position.z;
      if (dx * dx + dz * dz > 1e-6) h.rotation.y = Math.atan2(dx, dz);
      h.position.set(x, y, z);
      b.bank += (-b.dir * 0.35 - b.bank) * Math.min(1, dt * 2); h.rotation.z = b.bank;
      const d = cam ? h.position.distanceTo(cam) : 0;
      h.visible = d < far;
      if (!h.visible) continue;
      // đại bàng: lượn vài giây (cánh dang, đứng yên động tác) rồi vỗ 2-3 nhịp; hải âu: vỗ đều, thỉnh thoảng lượn ngắn
      b.stT -= dt;
      if (b.stT <= 0) {
        b.state = 1 - b.state;
        const flap = b.state === 1, D = b.act.getClip().duration;
        b.stT = flap ? D / b.act.timeScale * (b.glide ? 2 + Math.floor(Math.random() * 2) : 4 + Math.random() * 4) : (b.glide ? 4 + Math.random() * 5 : 1 + Math.random() * 1.5);
        b.act.paused = !flap;
        if (!flap) b.act.time = P.glide;                              // giữ cánh dang ngang
      }
      b.act.timeScale = P.B.flapRate;
      b.acc += dt;
      if (d < near || frame % 3 === 0) { b.mixer.update(b.acc); b.acc = 0; recenter(b); }
    }
  };
  return { group, list, update };
}

// ---------- bướm: 2 tấm cánh / con, vẽ hàng loạt, vỗ cánh trên card đồ hoạ ----------
function butterflyGeo(aspect) {                                        // sải 1 (x -0.5..0.5), dài aspect (z), đầu +z = mép trên ảnh; 2 tấm chia giữa thân
  const h = aspect / 2, P = [], UV = [], I = [];
  for (const [x0, x1, u0, u1] of [[-0.5, 0, 0, 0.5], [0, 0.5, 0.5, 1]]) {
    const k = P.length / 3;
    P.push(x0, 0, -h, x1, 0, -h, x1, 0, h, x0, 0, h); UV.push(u0, 0, u1, 0, u1, 1, u0, 1);
    I.push(k, k + 2, k + 1, k, k + 3, k + 2);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute("position", new THREE.Float32BufferAttribute(P, 3)); g.setAttribute("uv", new THREE.Float32BufferAttribute(UV, 2)); g.setIndex(I);
  return g;
}
function butterflies(texs, { heightAt = () => 0, spots = [], span = 0.3, seed = 9, near = 45, far = 140, aspect = 320 / 512 } = {}) {
  const R = rnd(seed), group = new THREE.Group(), uTime = { value: 0 };
  const all = [];
  for (const [x, z, r, n] of spots) for (let i = 0; i < n; i++) all.push({ cx: x, cz: z, r, ph: R() * 50, f: [0.13 + R() * 0.1, 0.17 + R() * 0.1, 0.23 + R() * 0.15], col: R() < 0.6 ? 0 : 1,
    s: span * (0.8 + R() * 0.4), hy: 0.5 + R() * 1.5, flap: 8 + R() * 5, x, z, y: 0, yaw: 0 });
  const meshes = texs.map((map, ci) => {
    const list = all.filter((b) => b.col === ci);
    const mat = new THREE.MeshBasicMaterial({ map, alphaTest: 0.5, side: THREE.DoubleSide, color: 0xd8d8d8 });
    mat.onBeforeCompile = (sh) => {
      sh.uniforms.uTime = uTime;
      sh.vertexShader = sh.vertexShader.replace("#include <common>", "#include <common>\nuniform float uTime;\nattribute vec2 aFlap;").replace("#include <begin_vertex>", `#include <begin_vertex>
  float wa = mix(-0.25, 1.15, 0.5 + 0.5 * sin(uTime * aFlap.y + aFlap.x));   // góc cánh: hơi cụp xuống .. dựng gần đứng
  float sx = sign(transformed.x), ax = abs(transformed.x);
  transformed.x = sx * ax * cos(wa); transformed.y = ax * sin(wa);`);
    };
    const im = new THREE.InstancedMesh(butterflyGeo(aspect), mat, Math.max(1, list.length));
    im.count = list.length; im.frustumCulled = false; im.userData.noCast = true;
    im.geometry.setAttribute("aFlap", new THREE.InstancedBufferAttribute(new Float32Array(list.flatMap((b) => [b.ph, b.flap])), 2));
    im.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    group.add(im);
    return { im, list };
  });
  const m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), e = new THREE.Euler(), p = new THREE.Vector3(), sc = new THREE.Vector3();
  let t = 0, frame = 0;
  const update = (dt, cam) => {
    t += dt; uTime.value = t; frame++;
    for (const { im, list } of meshes) {
      let n = 0;
      for (const b of list) {
        const d = cam ? Math.hypot(b.x - cam.x, b.z - cam.z) : 0;
        if (d > far) continue;                                         // xa: không vẽ
        if (d < near || (frame + n) % 2 === 0) {                       // giữa: cập nhật cách khung
          const T = t + b.ph, [f1, f2, f3] = b.f;
          const nx = b.cx + b.r * (0.6 * Math.sin(T * f1) + 0.4 * Math.sin(T * f3 * 1.7 + 1)), nz = b.cz + b.r * (0.6 * Math.cos(T * f2) + 0.4 * Math.sin(T * f1 * 2.3 + 2));
          const dx = nx - b.x, dz = nz - b.z;
          if (dx * dx + dz * dz > 1e-8) b.yaw = Math.atan2(dx, dz);
          b.x = nx; b.z = nz;
          b.y = heightAt(nx, nz) + b.hy + 0.35 * Math.sin(T * 2.1) + 0.12 * Math.sin(T * 7.3);   // chập chờn lên xuống
        }
        e.set(0.25 * Math.sin(t * 3 + b.ph), b.yaw, 0);                // hơi chúc đầu lên xuống
        m4.compose(p.set(b.x, b.y, b.z), q.setFromEuler(e), sc.setScalar(b.s));
        im.setMatrixAt(n, m4);
        im.geometry.attributes.aFlap.setXY(n, b.ph, b.flap);
        n++;
      }
      im.count = n; im.instanceMatrix.needsUpdate = true; im.geometry.attributes.aFlap.needsUpdate = true;
    }
  };
  return { group, update, count: all.length };
}

// ---------- cá: lưới ở tư thế gốc (đã tính xương), chuẩn hoá: dài 1, đầu hướng +Z, tâm ở gốc ----------
function prepFish(gltf) {
  let mesh = null;
  gltf.scene.traverse((o) => { if (o.isSkinnedMesh && !mesh) mesh = o; });
  gltf.scene.updateMatrixWorld(true);
  const src = mesh.geometry, n = src.attributes.position.count, pos = new Float32Array(n * 3), v = new THREE.Vector3();
  for (let i = 0; i < n; i++) { mesh.getVertexPosition(i, v); v.applyMatrix4(mesh.matrixWorld); v.toArray(pos, i * 3); }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute("position", new THREE.BufferAttribute(pos, 3));
  if (src.attributes.uv) geo.setAttribute("uv", src.attributes.uv);
  if (src.index) geo.setIndex(src.index);
  // trục thân (cá trong file nằm chéo): trục chính của các đỉnh trên mặt ngang (PCA); đầu ở phía xương gốc (chuỗi xương chạy từ đầu ra đuôi)
  let mx = 0, mz = 0; for (let i = 0; i < n; i++) { mx += pos[i * 3]; mz += pos[i * 3 + 2]; } mx /= n; mz /= n;
  let sxx = 0, szz = 0, sxz = 0; for (let i = 0; i < n; i++) { const dx = pos[i * 3] - mx, dz = pos[i * 3 + 2] - mz; sxx += dx * dx; szz += dz * dz; sxz += dx * dz; }
  const th = 0.5 * Math.atan2(2 * sxz, sxx - szz), ux = Math.cos(th), uz = Math.sin(th);
  const bones = mesh.skeleton.bones, head = bones[0].getWorldPosition(new THREE.Vector3()), tail = bones[bones.length - 1].getWorldPosition(new THREE.Vector3());
  const hs = Math.sign((head.x - tail.x) * ux + (head.z - tail.z) * uz) || 1;
  geo.rotateY(-Math.atan2(ux * hs, uz * hs));                          // hướng đầu -> +Z
  geo.computeBoundingBox();
  const b = geo.boundingBox, c = b.getCenter(new THREE.Vector3()), len = b.max.z - b.min.z;
  geo.translate(-c.x, -c.y, -c.z); geo.scale(1 / len, 1 / len, 1 / len);
  geo.computeVertexNormals(); geo.computeBoundingSphere();
  const mat = (Array.isArray(mesh.material) ? mesh.material[0] : mesh.material).clone();
  return { geo, mat, info: { th: +th.toFixed(2), hs, head: head.toArray().map((v) => +v.toFixed(2)), tail: tail.toArray().map((v) => +v.toFixed(2)), box: [geo.boundingBox.min.toArray(), geo.boundingBox.max.toArray()].map((a) => a.map((v) => +v.toFixed(2))) } };
}

function fish(P, { waterAt, heightAt = () => -1e9, schools = [], seed = 17, near = 70, far = 220 } = {}) {
  const R = rnd(seed), list = [];
  const deep = (x, z) => { const w = waterAt(x, z); return w ? w.level - heightAt(x, z) : 0; };
  for (const [x, z, r, n, len = 0.35] of schools) {
    if (deep(x, z) < 0.45) continue;                                   // tâm bầy không có nước đủ sâu: bỏ
    let rr = r; for (let k = 0; k < 8 && rr > 2; k++) { if ([0, 1, 2, 3, 4, 5].every((i) => deep(x + Math.cos(i * 1.05) * rr, z + Math.sin(i * 1.05) * rr) > 0.35)) break; rr *= 0.75; }
    for (let i = 0; i < n; i++) list.push({ cx: x, cz: z, r: rr * (0.35 + R() * 0.65), a: R() * Math.PI * 2, dir: R() < 0.7 ? 1 : -1, sp: 0.6 + R() * 0.9,
      len: len * (0.75 + R() * 0.5), d: 0.25 + R() * 0.6, wob: R() * 10, x, z, y: 0, yaw: 0 });
  }
  const mat = P.mat.clone(), U = { uT: { value: 0 } };
  mat.onBeforeCompile = (sh) => {
    sh.uniforms.uT = U.uT;
    sh.vertexShader = "uniform float uT;\n" + sh.vertexShader.replace("#include <begin_vertex>", `#include <begin_vertex>
      float along = clamp(0.5 - transformed.z, 0.0, 1.0);            // 0 đầu .. 1 đuôi
      float ph = float(gl_InstanceID) * 1.731;
      transformed.x += sin(uT * 9.0 + ph - along * 4.5) * 0.11 * along * along;`);
  };
  const im = new THREE.InstancedMesh(P.geo, mat, Math.max(1, list.length));
  im.count = list.length; im.frustumCulled = false; im.castShadow = false;
  const group = new THREE.Group(); group.add(im);
  const m = new THREE.Matrix4(), q = new THREE.Quaternion(), s = new THREE.Vector3(), p = new THREE.Vector3(), up = new THREE.Vector3(0, 1, 0), zero = new THREE.Matrix4().makeScale(0, 0, 0);
  let frame = 0, t = 0;
  const update = (dt, cam) => {
    frame++; t += dt; U.uT.value = t;
    let any = false;
    for (let i = 0; i < list.length; i++) {
      const f = list[i], d = cam ? Math.hypot(f.x - cam.x, f.z - cam.z) : 0;
      if (d > far) { im.setMatrixAt(i, zero); continue; }
      any = true;
      if (d > near && (frame + i) % 4) continue;
      const step = d > near ? dt * 4 : dt;
      f.a += (f.dir * f.sp * step) / Math.max(1.5, f.r);
      const rr = f.r * (1 + 0.25 * Math.sin(f.a * 0.6 + f.wob)), x = f.cx + Math.cos(f.a) * rr, z = f.cz + Math.sin(f.a) * rr;
      const w = waterAt(x, z), g = heightAt(x, z);
      if (!w || w.level - g < 0.3) { f.dir = -f.dir; f.r *= 0.9; continue; }   // lạc ra chỗ cạn: quay đầu, thu vòng
      const y = Math.max(g + 0.15, Math.min(w.level - 0.2, w.level - f.d * (w.level - g)));
      const dx = x - f.x, dz = z - f.z;
      if (dx * dx + dz * dz > 1e-8) f.yaw = Math.atan2(dx, dz);
      f.x = x; f.z = z; f.y = y;
      q.setFromAxisAngle(up, f.yaw); s.setScalar(f.len);
      im.setMatrixAt(i, m.compose(p.set(x, y + 0.03 * Math.sin(t * 2 + f.wob), z), q, s));
    }
    group.visible = any;
    im.instanceMatrix.needsUpdate = true;
  };
  for (let i = 0; i < list.length; i++) im.setMatrixAt(i, zero);
  return { group, list, update };
}
