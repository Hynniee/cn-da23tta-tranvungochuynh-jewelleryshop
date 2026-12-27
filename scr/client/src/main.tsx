import { CategoryContext, useCategoryData } from "./controllers/useCategories";
import React from "react";
import ReactDOM from "react-dom/client";
import BackToTop from "./components/BackToTop";
import App from "./App";
import Notifications from "./components/Notifications";
import "@fontsource/be-vietnam-pro/400.css";
import "@fontsource/be-vietnam-pro/400-italic.css";
import "@fontsource/be-vietnam-pro/600-italic.css";
import "@fontsource/be-vietnam-pro/500.css";
import "@fontsource/be-vietnam-pro/600.css";
import "@fontsource/be-vietnam-pro/700.css";
import "./style.css";
import "./typography.css";
import "./personal-tools.css";
import "./refinements.css";
import "./promotions.css";
import "./system.css";
import "./account-experience.css";
import "./notifications.css";
import "./decision-support.css";
import "./admin-notifications.css";
import "./support.css";
import "./type-system.css";
import "./ui-consistency.css";
import "./services.css";
import "./home-highlights.css";
import "./newsletter.css";
import "./store-updates.css";
import "@fontsource/noto-serif/latin-400.css";
import "@fontsource/noto-serif/vietnamese-400.css";
import "@fontsource/noto-serif/latin-400-italic.css";
import "@fontsource/noto-serif/vietnamese-400-italic.css";
import "./maison.css";
import "./storefront.css";
import "./consultation.css";
import "./catalog-orders.css";
import "./interface.css";
import { notify } from "./lib/notifications";

let reporting = false;
document.addEventListener(
  "invalid",
  (event) => {
    const field = event.target;
    if (!(
      field instanceof HTMLInputElement ||
      field instanceof HTMLTextAreaElement ||
      field instanceof HTMLSelectElement
    ))
      return;
    event.preventDefault();
    if (reporting) return;
    reporting = true;
    queueMicrotask(() => {
      reporting = false;
    });
    const v = field.validity;
    const message = v.customError
      ? field.validationMessage
      : v.valueMissing
        ? field instanceof HTMLSelectElement
          ? "Vui lòng chọn một mục."
          : field.type === "checkbox"
            ? "Vui lòng đánh dấu để tiếp tục."
            : "Vui lòng nhập thông tin bắt buộc."
        : field.type === "email"
          ? "Vui lòng nhập địa chỉ email hợp lệ."
          : field instanceof HTMLInputElement && field.pattern === "0[0-9]{9}"
            ? "Số điện thoại gồm 10 chữ số, bắt đầu bằng 0."
            : v.patternMismatch
              ? field.title || "Thông tin chưa đúng định dạng."
              : v.tooShort
                ? "Nội dung quá ngắn. Vui lòng nhập thêm."
                : v.rangeUnderflow || v.rangeOverflow
                  ? "Giá trị nằm ngoài khoảng cho phép."
                  : "Vui lòng kiểm tra lại thông tin đã nhập.";
    const active = document.activeElement;
    notify(message, "info", () => {
      if (
        field.isConnected &&
        !field.validity.valid &&
        (document.activeElement === active ||
          document.activeElement === document.body)
      )
        field.focus();
    });
  },
  true,
);
function StoreApp() {
  const categories = useCategoryData();
  return (
    <CategoryContext.Provider value={categories}>
      <App />
    </CategoryContext.Provider>
  );
}
ReactDOM.createRoot(document.getElementById("root")!).render(
  <React.StrictMode>
    <StoreApp />
    <BackToTop />
    <Notifications />
  </React.StrictMode>,
);
