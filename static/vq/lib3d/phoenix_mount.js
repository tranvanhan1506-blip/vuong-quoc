// PHƯỢNG HOÀNG: cờ "đã khuất phục" (phoenix_hunt.js, Hẻm Nanh Heo) + cưỡi phượng hoàng (giờ là 1 thú trong flymount.js / mounts.js).
//   isPhoenixTamed() / setPhoenixTamed(v): đã khuất phục phượng hoàng hoang chưa (localStorage "phoenix-tamed", xoá khi ván mới)
//   createPhoenixMount(opts) -> createFlyMount với thú "phoenix" (giữ cho trang cũ)
import { createFlyMount } from "./flymount.js";
import { mountDef } from "./mounts.js";

const KEY = "phoenix-tamed";
export const isPhoenixTamed = () => { try { return localStorage.getItem(KEY) === "1"; } catch { return false; } };
export const setPhoenixTamed = (v = true) => { try { v ? localStorage.setItem(KEY, "1") : localStorage.removeItem(KEY); } catch { /* bỏ qua */ } };
export const PHOENIX_SPAN = 10;
export const createPhoenixMount = (opts) => createFlyMount({ def: mountDef("phoenix"), ...opts });
