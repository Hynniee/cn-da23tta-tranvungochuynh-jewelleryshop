import React from "react";
import ReactDOM from "react-dom/client";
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
document.addEventListener(
  "invalid",
  (event) => {
    const field = event.target;
    if (!(
      field instanceof HTMLInputElement ||
      field instanceof HTMLSelectElement ||
      field instanceof HTMLTextAreaElement
    ))
      return;
    field.setCustomValidity("");
    const v = field.validity;
    if (v.valueMissing)
      field.setCustomValidity(
        field instanceof HTMLSelectElement
          ? "Vui lòng chọn một mục."
          : field instanceof HTMLInputElement && field.type === "checkbox"
            ? "Vui lòng đánh dấu để tiếp tục."
            : "Vui lòng nhập thông tin này.",
      );
    else if (v.typeMismatch && field.type === "email")
      field.setCustomValidity("Vui lòng nhập địa chỉ email hợp lệ.");
    else if (
      v.patternMismatch &&
      field instanceof HTMLInputElement &&
      field.pattern === "0[0-9]{9}"
    )
      field.setCustomValidity("Số điện thoại gồm 10 chữ số, bắt đầu bằng 0.");
    field.addEventListener("input", () => field.setCustomValidity(""), {
      once: true,
    });
  },
  true,
);
ReactDOM.createRoot(document.getElementById("root")!).render(
  <React.StrictMode>
    <App />
    <Notifications />
  </React.StrictMode>,
);
