// BẢN ĐIỆN THOẠI (đường riêng, 2026-11-25): chỉ chơi NHẬP VAI - cày cấp, nhiệm vụ, lên cảnh giới; không điều khiển quân / xây nhà / tạo lính
//   import { mobileRpg } from "./lib3d/mobilemode.js";   if (mobileRpg()) { ... }
//   bật khi: mở trang /dien-thoai (ghi nhớ localStorage "vq-mobile" = "1" -> qua cổng sang Hẻm Nanh Heo / Tử Vân Cốc vẫn là bản điện thoại)
//            hoặc đã ghi nhớ + máy cảm ứng (máy có chuột không bao giờ vào bản này, trừ khi mở thẳng /dien-thoai hoặc thêm ?mobile)
//   tắt: mở /the-gioi-moi?pc (xoá ghi nhớ) · html.mobile-rpg gắn trên trang (mobile.css ẩn phần RTS)
import { touchWanted } from "./touch.js";

let ON = null;
export function mobileRpg() {
  if (ON != null) return ON;
  try {
    const q = location.search + location.hash;
    if (/[?&]pc\b/.test(q)) localStorage.removeItem("vq-mobile");
    if (window.VQ_PHONE || location.pathname.startsWith("index.html") || /[?&#]mobile\b/.test(q)) localStorage.setItem("vq-mobile", "1");
    ON = !!window.VQ_PHONE || location.pathname.startsWith("index.html") || /[?&#]mobile\b/.test(q) || (localStorage.getItem("vq-mobile") === "1" && touchWanted());
  } catch { ON = false; }
  if (ON) document.documentElement.classList.add("mobile-rpg", "touch-ui");
  return ON;
}
