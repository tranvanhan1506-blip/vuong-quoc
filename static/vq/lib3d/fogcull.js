// KHÔNG VẼ CHỖ SƯƠNG ĐÃ CHE KÍN: mặt phẳng xa của máy quay bám theo sương (camera.far = fog.far x pad) mỗi khung hình
//   -> nhà / cây / quái / đất ở sau bức sương (nhìn chỉ thấy màu sương) bị cắt khỏi khung vẽ (three.js tự bỏ vật ngoài tầm: đỡ CPU + GPU)
//   Sương đổi theo vùng / thời tiết / độ nghiêng máy quay thì tầm vẽ đổi theo. Nền núi xa (backdrop.js) co lại vào trong tầm vẽ để vẫn thấy.
//   import { fogCull } from "./lib3d/fogcull.js";
//   fogCull(stage, { min: 250, pad: 1.04, backdrop })    // gọi 1 lần SAU các onFrame chỉnh sương (chạy cuối khung)
//   -> { get far(), off } (off = true: tạm tắt, vd lúc bay lên cao xem toàn cảnh)
export function fogCull(stage, { min = 250, max = 1e9, pad = 1.04, backdrop = null } = {}) {
  const cam = stage.camera, ctl = { off: false, get far() { return cam.far; } };
  const R0 = backdrop?.radius ?? 2400;
  stage.onFrame(() => {
    const F = stage.scene.fog;
    if (ctl.off || !F || !F.isFog) return;
    const far = Math.min(max, Math.max(min, F.far * pad));
    if (Math.abs(far - cam.far) > cam.far * 0.01) { cam.far = far; cam.updateProjectionMatrix(); }
    if (backdrop?.mesh) {                                              // nền núi xa: luôn nằm trong tầm vẽ (co đều -> nhìn vẫn như cũ)
      const k = Math.min(1, (cam.far * 0.96) / (R0 * 1.06));
      backdrop.mesh.scale.setScalar(k);
    }
  });
  return ctl;
}
