// Thư viện SƯƠNG ĐEN hắc ám quấn quanh nhân vật (tướng hệ bóng tối: nữ hắc kỵ sĩ, rồng Nyx...).
// Khói đen ánh tím bốc ra từ các khớp (hông, gối, cổ tay, mép áo choàng...), xoáy quanh người rồi tan;
// đồng thời che bớt chỗ giãn của váy / vạt / áo choàng khi chạy, chém.
//   const mist = createDarkMist(scene, { max: 420 });
//   mist.attach(model, ["Hips", "LeftLeg", "RightLeg", "LeftHand", "RightHand", ...])   // tên (hoặc 1 phần tên) xương / vật để toả khói
//   mỗi khung hình: mist.update(dt, { speed })     speed: tốc độ chạy (m/s) -> chạy nhanh thì khói dày, kéo vệt dài sau lưng
//   mist.slash(from, to, { power })   -> luồng khói bùng dọc đường kiếm (chém / đâm), from / to: Vector3 thế giới (gốc -> mũi kiếm)
//   mist.burst(p, { power, radius })  -> khói nổ bung quanh 1 điểm (tiếp đất, lên / xuống rồng)
//   mist.rise(p, { power, n, up })    -> làn khói BỐC LÊN từ 1 điểm sát đất (khe nứt, vũng độc): bay thẳng lên chậm, loe to dần, xen ánh tím
//   mist.wrap(model, chains?, { strands, turns })  -> dải khói xoắn ốc QUẤN quanh chi (mặc định: 2 chân từ đùi xuống bàn chân,
//       2 tay từ khớp vai (dưới giáp vai) xuống bàn tay); bám theo xương từng khung, dày lên khi gối / khuỷu gập sâu (che chỗ lưới bị bóp)
//   const h = mist.wrapBlade(obj, p0, p1, { r, rate, turns, color, glow, size })   (glow: màu ánh cộng sáng xen giữa khói, null = tắt)  -> dải khói XOẮN ỐC chạy dọc 1 vật thẳng (lưỡi kiếm, giáo...):
//       p0 -> p1 là 2 điểm trong khung của obj (gốc -> mũi); khói sinh ở gốc, xoắn trôi tới mũi rồi tan. h.on = false để tạm tắt
//   mist.setLevel("gan" | "xa" | "ratxa") -> gần: đủ hạt · xa: 40% hạt, hạt to hơn · rất xa: tắt hẳn (theo quy ước 3 mức khoảng cách)
//   mist.dispose()
// Nhẹ cho máy yếu: 2 đám hạt (khói phủ màu + vệt tím cộng sáng), 1 lệnh vẽ mỗi đám, không đèn.
import { THREE } from "../../lib3d/core.js";

let smokeTex = null;
function texture() {                                                     // đốm khói loang, mép mềm, không tròn đều
  if (smokeTex) return smokeTex;
  const c = document.createElement("canvas"); c.width = c.height = 64;
  const g = c.getContext("2d");
  for (let k = 0; k < 9; k++) {                                          // nhiều đốm mờ chồng nhau + vài vệt dài -> làn khói, không thành viên tròn
    const x = 32 + (Math.random() - 0.5) * 20, y = 32 + (Math.random() - 0.5) * 20, r = 8 + Math.random() * 14;
    g.save(); g.translate(x, y); g.rotate(Math.random() * Math.PI); g.scale(1, k < 3 ? 0.35 : 0.8);
    const gr = g.createRadialGradient(0, 0, 0, 0, 0, r);
    gr.addColorStop(0, "rgba(255,255,255,0.32)"); gr.addColorStop(0.6, "rgba(255,255,255,0.12)"); gr.addColorStop(1, "rgba(255,255,255,0)");
    g.fillStyle = gr; g.fillRect(-r, -r, 2 * r, 2 * r); g.restore();
  }
  const fade = g.createRadialGradient(32, 32, 18, 32, 32, 32);         // mép ảnh luôn trong suốt
  fade.addColorStop(0, "rgba(0,0,0,0)"); fade.addColorStop(1, "rgba(0,0,0,1)");
  g.globalCompositeOperation = "destination-out"; g.fillStyle = fade; g.fillRect(0, 0, 64, 64);
  smokeTex = new THREE.CanvasTexture(c);
  return smokeTex;
}

function cloud(max, additive, pull = 0) {                             // pull: kéo hạt về phía máy quay (tính theo cỡ hạt) -> hạt sát đất không bị mặt đất che nửa dưới
  const geo = new THREE.BufferGeometry();
  const pos = new Float32Array(max * 3), col = new Float32Array(max * 4), size = new Float32Array(max), rot = new Float32Array(max);
  geo.setAttribute("position", new THREE.BufferAttribute(pos, 3));
  geo.setAttribute("col", new THREE.BufferAttribute(col, 4));
  geo.setAttribute("size", new THREE.BufferAttribute(size, 1));
  geo.setAttribute("rot", new THREE.BufferAttribute(rot, 1));
  const mat = new THREE.ShaderMaterial({
    uniforms: { map: { value: texture() }, uPx: { value: 800 }, uPull: { value: pull } },
    vertexShader: `attribute float size; attribute float rot; attribute vec4 col; varying vec4 vCol; varying float vRot; uniform float uPx; uniform float uPull;
      void main() { vCol = col; vRot = rot; vec4 mv = modelViewMatrix * vec4(position, 1.0); float L = length(mv.xyz); float k = max(0.05, 1.0 - uPull * size / max(L, 0.001)); mv.xyz *= k; gl_Position = projectionMatrix * mv; gl_PointSize = size * k * uPx / max(0.1, -mv.z); }`,
    fragmentShader: `uniform sampler2D map; varying vec4 vCol; varying float vRot;
      void main() { vec2 q = gl_PointCoord - 0.5; float c = cos(vRot), s = sin(vRot); q = vec2(c * q.x - s * q.y, s * q.x + c * q.y) + 0.5;
        vec4 t = texture2D(map, q); gl_FragColor = vec4(vCol.rgb, vCol.a * t.a); if (gl_FragColor.a < 0.008) discard; }`,
    transparent: true, depthWrite: false, blending: additive ? THREE.AdditiveBlending : THREE.NormalBlending,
  });
  const pts = new THREE.Points(geo, mat);
  pts.frustumCulled = false; pts.renderOrder = additive ? 12 : pull ? 10 : 11;
  pts.onBeforeRender = (renderer, scene, camera) => {
    mat.uniforms.uPx.value = renderer.getDrawingBufferSize(new THREE.Vector2()).y / (2 * Math.tan(THREE.MathUtils.degToRad(camera.fov ?? 50) / 2));
  };
  const P = Array.from({ length: max }, () => ({ alive: false, x: 0, y: 0, z: 0, vx: 0, vy: 0, vz: 0, cx: 0, cz: 0, w: 0, age: 0, life: 1, s0: 0.1, s1: 0.4, a: 0.5, r: 0, vr: 0 }));
  return { pts, geo, pos, col, size, rot, P, max, next: 0, carry: 0 };
}

export function createDarkMist(scene, {
  max = 600,                                                             // số hạt khói tối đa (vệt tím = 1/4)
  smoke = [0.03, 0.015, 0.045], smokeAlpha = 1.65,                         // khói đen ánh tím
  wisp = [0.32, 0.08, 0.55], wispAlpha = 0.22,                           // vệt tím mờ cộng sáng
  fog = [0.04, 0.02, 0.06], fogAlpha = 3.45,                              // sương bò sát đất (đám riêng = max / 3 hạt, không tranh hạt với khói khớp)
  swirl = 1.6,                                                           // tốc độ xoáy quanh người (rad / giây)
  scale = 1,                                                             // cỡ nhân vật (1 = người ~1,9 m)
  wrapMax = 320, wrapAlpha = 1.7,                                       // dải khói quấn chi: số hạt tối đa, độ đậm
  runBoost = 45, runAlpha = 0.35,                                        // chạy nhanh: thêm bao nhiêu hạt / giây / khớp, đậm thêm bao nhiêu
} = {}) {
  const S = cloud(max, false), W = cloud(Math.max(16, Math.floor(max / 4)), true), G = cloud(Math.max(16, Math.floor(max / 3)), false, 0.55);
  const R = cloud(wrapMax, false), RG = cloud(Math.max(16, Math.floor(wrapMax / 3)), true);   // RG: ánh tím cộng sáng của dải xoắn dọc kiếm
  scene.add(S.pts, W.pts, G.pts, R.pts, RG.pts);
  let chains = [], wrapT = 0, wrapStrands = 3, wrapTurns = 1.6;
  let anchors = [], feet = [], root = null, level = 1, sizeMul = 1, groundCarry = 0;
  const tmp = new THREE.Vector3(), prevRoot = new THREE.Vector3(), vel = new THREE.Vector3(), rootPos = new THREE.Vector3();
  let hasPrev = false;

  function attach(model, names = ["Hips", "LeftUpLeg", "RightUpLeg", "LeftLeg", "RightLeg", "LeftFoot", "RightFoot", "LeftHand", "RightHand", "Spine2"]) {
    root = model; anchors = [];
    model.traverse((o) => { if (names.some((n) => o.name.endsWith(n) || o.name.endsWith(n.replace(/\W/g, "")))) anchors.push(o); });
    if (!anchors.length) anchors = [model];
    // hông / đùi / chân toả gấp đôi (chỗ áo giáp, váy hay bị kéo giãn nhất); bàn chân còn toả sương bò sát đất
    anchors = anchors.flatMap((o) => (/Hips|UpLeg|Leg$/.test(o.name) ? [o, o] : [o]));
    feet = anchors.filter((o, i, a) => /Foot$/.test(o.name) && a.indexOf(o) === i);
    hasPrev = false;
    return anchors.length;
  }
  const take = (cl) => { for (let k = 0; k < cl.max; k++) { const i = (cl.next + k) % cl.max; if (!cl.P[i].alive) { cl.next = i + 1; return cl.P[i]; } } return null; };
  function spawn(cl, p, { vx = 0, vy = 0, vz = 0, life = 1.4, s0 = 0.12, s1 = 0.55, a = 1, center = null, free = false }) {   // free: không bám theo người (khói tại chỗ)
    const q = take(cl); if (!q) return null;
    const j = 0.06 * scale;
    Object.assign(q, { alive: true, ground: false, free, age: 0, life: life * (0.75 + Math.random() * 0.5),
      x: p.x + (Math.random() - 0.5) * j, y: p.y + (Math.random() - 0.5) * j, z: p.z + (Math.random() - 0.5) * j,
      vx, vy, vz, s0: s0 * scale * sizeMul, s1: s1 * scale * sizeMul * (0.8 + Math.random() * 0.5), a,
      cx: center ? center.x : p.x, cz: center ? center.z : p.z, w: swirl * (0.6 + Math.random() * 0.8) * (Math.random() < 0.85 ? 1 : -1),
      r: Math.random() * 6.28, vr: (Math.random() - 0.5) * 1.5 });
    return q;
  }

  function update(dt, { speed = null } = {}) {
    dt = Math.min(dt, 0.1);
    // tốc độ: tự đo theo gốc nhân vật nếu không truyền vào
    if (root) {
      root.getWorldPosition(tmp);
      if (hasPrev && dt > 0) vel.subVectors(tmp, prevRoot).divideScalar(dt); else vel.set(0, 0, 0);
      prevRoot.copy(tmp); rootPos.copy(tmp); hasPrev = true;
    }
    const spd = speed ?? Math.hypot(vel.x, vel.z);
    const run = Math.min(1, spd / (5 * scale));                        // 0 đứng yên .. 1 chạy nhanh
    if (level > 0 && anchors.length) {
      const rate = (7 + runBoost * run) * level;                             // hạt / giây / khớp
      S.carry += dt * rate * anchors.length;
      const center = root ? root.getWorldPosition(new THREE.Vector3()) : null;
      while (S.carry >= 1) {
        S.carry -= 1;
        const an = anchors[(Math.random() * anchors.length) | 0];
        an.getWorldPosition(tmp);
        // chạy: hạt bị bỏ lại phía sau (vận tốc ngược hướng chạy, chậm dần) -> vệt khói kéo dài
        spawn(S, tmp, { vx: (Math.random() - 0.5) * 0.25 * scale, vy: (0.08 + Math.random() * 0.2) * scale, vz: (Math.random() - 0.5) * 0.25 * scale,
          life: 0.8 + 0.8 * run, s0: 0.06, s1: 0.26 + 0.22 * run, a: 0.45 + runAlpha * run, center });
        if (Math.random() < 0.18) spawn(W, tmp, { vy: 0.35 * scale, life: 0.8, s0: 0.05, s1: 0.22, a: 0.7 + 0.3 * run, center });
      }
    }
    if (level > 0 && feet.length) {                                    // sương bò sát đất: dẹt, to, chậm, loang ra quanh chân
      groundCarry += dt * (10 + 22 * run) * level * feet.length;
      while (groundCarry >= 1) {
        groundCarry -= 1;
        feet[(Math.random() * feet.length) | 0].getWorldPosition(tmp);
        const a = Math.random() * 6.28, sp = (0.4 + Math.random() * 0.5) * scale;
        tmp.y = Math.max(0.04 * scale, Math.min(tmp.y, 0.25 * scale)) * (0.4 + Math.random() * 0.4);
        const q = spawn(G, tmp, { vx: Math.cos(a) * sp, vy: 0.02 * scale, vz: Math.sin(a) * sp, life: 1.2 + 0.6 * run, s0: 0.18, s1: 0.6 + 0.25 * run, a: 1, center: rootPos });
        if (q) q.ground = true;
      }
    }
    step(S, dt, smoke, smokeAlpha); step(W, dt, wisp, wispAlpha); step(G, dt, fog, fogAlpha);
    stepWrap(dt);
  }

  // ---------- dải khói quấn chi ----------
  // Mỗi chuỗi xương = đường gấp khúc (đùi -> gối -> cổ chân -> mũi chân). Hạt lưu toạ độ RIÊNG theo chi: u (0 đầu chi .. 1 cuối chi),
  // dải thứ k, lệch góc nhỏ -> mỗi khung tính lại vị trí thật từ xương => luôn bám sát chi, không trễ. Góc quanh trục chi
  // = pha chung (quay theo thời gian) + số vòng xoắn * u + k / số dải -> thành các dải xoắn ốc trôi dần xuống.
  const DEF_CHAINS = [
    { bones: ["LeftUpLeg", "LeftLeg", "LeftFoot", "LeftToeBase"], r: [0.115, 0.085, 0.07], ref: "side", b0: 0.7, b1: 1.6 },
    { bones: ["RightUpLeg", "RightLeg", "RightFoot", "RightToeBase"], r: [0.115, 0.085, 0.07], ref: "side", b0: 0.7, b1: 1.6 },
    { bones: ["LeftArm", "LeftForeArm", "LeftHand", "LeftHandIndex1"], r: [0.085, 0.07, 0.06], ref: "fwd", b0: 1.6, b1: 2.0 },
    { bones: ["RightArm", "RightForeArm", "RightHand", "RightHandIndex1"], r: [0.085, 0.07, 0.06], ref: "fwd", b0: 1.6, b1: 2.0 },   // tay chạy luôn gập ~90° -> chỉ dày khi gập > ~92°
  ];
  function wrap(model, list = DEF_CHAINS, { strands = 3, turns = 1.6 } = {}) {
    wrapStrands = strands; wrapTurns = turns;
    const find = (n) => { let b = null; model.traverse((o) => { if (!b && o.name.endsWith(n)) b = o; }); return b; };
    chains = chains.filter((c) => c.blade).concat(list.map((c) => ({ ...c, objs: c.bones.map(find), P: c.bones.map(() => new THREE.Vector3()), L: [], len: 0, bend: 0, carry: 0, a: new THREE.Vector3(), b: new THREE.Vector3() }))
      .filter((c) => c.objs.every(Boolean)));
    if (!root) root = model;
    return chains.filter((c) => !c.blade).length;
  }
  const qRoot = new THREE.Quaternion(), refV = new THREE.Vector3(), dSeg = new THREE.Vector3(), d2 = new THREE.Vector3();
  function measure(c) {                                                  // vị trí khớp thế giới + độ dài từng đoạn + mức gập khớp giữa
    if (c.local) c.local.forEach((v, i) => c.P[i].copy(v).applyMatrix4(c.obj.matrixWorld));
    else c.objs.forEach((o, i) => o.getWorldPosition(c.P[i]));
    c.len = 0; c.L.length = 0;
    for (let i = 0; i < c.P.length - 1; i++) { const l = c.P[i].distanceTo(c.P[i + 1]); c.L.push(l); c.len += l; }
    if (c.P.length < 3) { c.bend = 0; return; }
    dSeg.subVectors(c.P[1], c.P[0]).normalize(); d2.subVectors(c.P[2], c.P[1]).normalize();
    const ang = Math.acos(Math.max(-1, Math.min(1, dSeg.dot(d2))));     // 0 = duỗi thẳng
    c.bend = Math.max(0, Math.min(1, (ang - (c.b0 ?? 0.7)) / ((c.b1 ?? 1.6) - (c.b0 ?? 0.7))));   // chân: ~40° bắt đầu dày, ~92° tối đa
  }
  function placeWrap(c, u, th, rr, out) {                                // điểm trên mặt trụ quanh chi tại u, góc th
    let s = u * c.len, i = 0;
    while (i < c.L.length - 1 && s > c.L[i]) { s -= c.L[i]; i++; }
    const t = Math.min(1, s / Math.max(c.L[i], 1e-4));
    out.lerpVectors(c.P[i], c.P[i + 1], t);
    dSeg.subVectors(c.P[i + 1], c.P[i]).normalize();
    if (c.ref === "obj") refV.set(1, 0, 0).transformDirection(c.obj.matrixWorld);   // vật thẳng: trục ngang của chính vật
    else refV.set(c.ref === "side" ? 1 : 0, 0, c.ref === "side" ? 0 : 1).applyQuaternion(qRoot);   // trục tham chiếu theo người -> mặt trụ không xoay lung tung
    c.a.copy(refV).addScaledVector(dSeg, -refV.dot(dSeg)).normalize(); c.b.crossVectors(dSeg, c.a);
    const r = (c.r[Math.min(i, c.r.length - 1)] * (1 - t) + c.r[Math.min(i + 1, c.r.length - 1)] * t) * rr * scale;
    out.addScaledVector(c.a, Math.cos(th) * r).addScaledVector(c.b, Math.sin(th) * r);
    return out;
  }
  function wrapBlade(obj, p0, p1, { r = 0.045, rate = 45, turns = 3, color = null, glow = [0.5, 0.05, 0.35], size = 1 } = {}) {
    const c = { obj, local: [p0.clone(), p1.clone()], objs: [], P: [new THREE.Vector3(), new THREE.Vector3()], L: [], len: 0, bend: 0, carry: 0,
      a: new THREE.Vector3(), b: new THREE.Vector3(), r: [r, r * 0.7], ref: "obj", rate, turns, color, glow, size, on: true, blade: true };
    chains.push(c); if (!root) root = obj;
    return c;
  }
  function stepWrap(dt) {
    if (!chains.length) return;
    wrapT += dt;
    if (root) root.getWorldQuaternion(qRoot);
    chains.forEach((c, ci) => {
      measure(c);
      if (level <= 0 || c.on === false) return;
      c.carry += dt * (c.rate ?? (18 + 70 * c.bend) * (c.ref === "side" ? 1.3 : 1.1)) * level;   // chân dày hơn tay; gập sâu -> dày gấp ~4
      while (c.carry >= 1) {
        c.carry -= 1;
        const glowP = c.glow && Math.random() < 0.4, q = take(glowP ? RG : R); if (!q) break;
        const sz = (c.size ?? 1) * (glowP ? 0.6 : 1);
        Object.assign(q, { alive: true, ground: false, age: 0, life: 0.7 + Math.random() * 0.5, chain: ci,
          u: c.blade ? Math.random() * 0.08 : Math.random() * 0.85, du: c.blade ? 0.7 + Math.random() * 0.3 : (0.25 + Math.random() * 0.25), k: (Math.random() * wrapStrands) | 0, j: (Math.random() - 0.5) * 0.5,
          rr: 1.05 + Math.random() * 0.35, s0: 0.09 * scale * sizeMul * sz, s1: (0.2 + 0.1 * c.bend) * scale * sizeMul * sz * (0.8 + Math.random() * 0.5),
          a: 0.55 + 0.45 * c.bend, r: Math.random() * 6.28, vr: (Math.random() - 0.5) * 2 });
      }
    });
    moveWrap(R, dt, false); moveWrap(RG, dt, true);
  }
  function moveWrap(R, dt, glow) {                                       // dời hạt dải xoắn theo chi / vật (R: đám khói đen hoặc đám ánh tím)
    for (let i = 0; i < R.max; i++) {
      const p = R.P[i];
      if (!p.alive) { R.col[i * 4 + 3] = 0; R.size[i] = 0; continue; }
      p.age += dt; const t = p.age / p.life;
      const c = chains[p.chain];
      if (t >= 1 || !c) { p.alive = false; R.col[i * 4 + 3] = 0; R.size[i] = 0; continue; }
      p.u = Math.min(1, p.u + p.du * dt); p.r += p.vr * dt;
      const th = wrapT * 2.6 + (c.turns ?? wrapTurns) * 6.283 * p.u + (p.k / wrapStrands) * 6.283 + p.j;
      placeWrap(c, p.u, th, p.rr + 0.25 * t, tmp);                       // cuối đời nở ra xa chi một chút rồi tan
      R.pos.set([tmp.x, tmp.y, tmp.z], i * 3);
      R.size[i] = p.s0 + (p.s1 - p.s0) * Math.sqrt(t); R.rot[i] = p.r;
      const rgb = glow ? c.glow : c.color ?? smoke;
      R.col.set([rgb[0], rgb[1], rgb[2], Math.min(1, t * 6) * Math.pow(1 - t, 1.2) * (glow ? 0.9 : wrapAlpha) * p.a], i * 4);
    }
    ["position", "col", "size", "rot"].forEach((a) => (R.geo.attributes[a].needsUpdate = true));
  }
  function step(cl, dt, rgb, alpha) {
    for (let i = 0; i < cl.max; i++) {
      const p = cl.P[i];
      if (!p.alive) { cl.col[i * 4 + 3] = 0; cl.size[i] = 0; continue; }
      p.age += dt; const t = p.age / p.life;
      if (t >= 1) { p.alive = false; cl.col[i * 4 + 3] = 0; cl.size[i] = 0; continue; }
      // xoáy quanh trục đứng qua tâm người (quấn quanh), chậm dần + bốc lên nhẹ + cuộn rối
      if (root && !p.free && t < 0.55) { const k = Math.min(1, dt * 6); p.x += (rootPos.x - p.cx) * k; p.z += (rootPos.z - p.cz) * k; p.cx += (rootPos.x - p.cx) * k; p.cz += (rootPos.z - p.cz) * k; }   // nửa đầu đời: bám theo người (quấn quanh), sau đó tụt lại thành vệt
      const dx = p.x - p.cx, dz = p.z - p.cz, wt = p.w * dt * (1 - t);
      p.x += -dz * wt; p.z += dx * wt;
      const drag = Math.exp(-dt * 1.6);
      p.vx = p.vx * drag + (Math.random() - 0.5) * 1.2 * scale * dt; p.vz = p.vz * drag + (Math.random() - 0.5) * 1.2 * scale * dt;
      p.vy = p.ground ? p.vy * drag : p.vy * drag + 0.1 * scale * dt;
      p.x += p.vx * dt; p.y += p.vy * dt; p.z += p.vz * dt; p.r += p.vr * dt;
      cl.pos.set([p.x, p.y, p.z], i * 3);
      cl.size[i] = p.s0 + (p.s1 - p.s0) * Math.sqrt(t);
      cl.rot[i] = p.r;
      cl.col.set([rgb[0], rgb[1], rgb[2], Math.min(1, t * 8) * Math.pow(1 - t, 1.4) * alpha * p.a], i * 4);
    }
    ["position", "col", "size", "rot"].forEach((a) => (cl.geo.attributes[a].needsUpdate = true));
  }

  function slash(from, to, { power = 1, n = 60 } = {}) {               // khói bùng dọc lưỡi kiếm, hất theo hướng chém
    if (level <= 0) return;
    const d = new THREE.Vector3().subVectors(to, from), L = d.length() || 1; d.divideScalar(L);
    const k = Math.round(n * power * level);
    for (let i = 0; i < k; i++) {
      const u = Math.random(); tmp.copy(from).addScaledVector(d, u * L);
      spawn(S, tmp, { vx: d.x * 1.2 * u + (Math.random() - 0.5) * 0.6, vy: d.y * 1.2 * u + (Math.random() - 0.3) * 0.5, vz: d.z * 1.2 * u + (Math.random() - 0.5) * 0.6,
        life: 0.7 + Math.random() * 0.5, s0: 0.12, s1: 0.6, a: 0.9 * power, center: root ? root.getWorldPosition(new THREE.Vector3()) : null });
      if (i % 3 === 0) spawn(W, tmp, { vx: d.x * 0.8, vy: 0.2, vz: d.z * 0.8, life: 0.6, s0: 0.06, s1: 0.3, a: power });
    }
  }
  function burst(p, { power = 1, radius = 0.8, n = 70 } = {}) {        // tiếp đất / lên xuống rồng: vòng khói loang ra sát đất
    if (level <= 0) return;
    const k = Math.round(n * power * level);
    for (let i = 0; i < k; i++) {
      const a = Math.random() * Math.PI * 2, sp = (1.5 + Math.random() * 1.5) * radius;
      spawn(S, p, { vx: Math.cos(a) * sp, vy: 0.15 + Math.random() * 0.3, vz: Math.sin(a) * sp, life: 1 + Math.random() * 0.6, s0: 0.2, s1: 0.8, a: power, center: p });
    }
  }
  function rise(p, { power = 1, n = 2, up = 1 } = {}) {
    if (level <= 0) return;
    const k = Math.max(1, Math.round(n * level));
    for (let i = 0; i < k; i++) {
      const a = Math.random() * Math.PI * 2, sp = 0.08 + Math.random() * 0.12;
      spawn(S, p, { vx: Math.cos(a) * sp, vy: (0.75 + Math.random() * 0.6) * up, vz: Math.sin(a) * sp, life: 1.6 + Math.random() * 1.0, s0: 0.25, s1: 1.3, a: 0.9 * power, center: p, free: true });
      if (Math.random() < 0.2) spawn(W, p, { vy: 0.6 * up, life: 0.9, s0: 0.05, s1: 0.25, a: 0.6 * power, center: p, free: true });
    }
  }
  function setLevel(l) {
    level = l === "ratxa" ? 0 : l === "xa" ? 0.4 : 1; sizeMul = l === "xa" ? 1.5 : 1;
    S.pts.visible = W.pts.visible = G.pts.visible = R.pts.visible = RG.pts.visible = level > 0;
  }
  function dispose() { [S, W, G, R, RG].forEach((cl) => { scene.remove(cl.pts); cl.geo.dispose(); cl.pts.material.dispose(); }); }
  const stats = () => ({ smoke: S.P.filter((p) => p.alive).length, ground: G.P.filter((p) => p.alive).length, feet: feet.map((o) => o.name), wisp: W.P.filter((p) => p.alive).length, anchors: anchors.length, level,
    wrap: R.P.filter((p) => p.alive).length, chains: chains.map((c) => c.bend.toFixed(2)) });
  return { attach, wrap, wrapBlade, update, slash, burst, rise, setLevel, dispose, stats };
}
