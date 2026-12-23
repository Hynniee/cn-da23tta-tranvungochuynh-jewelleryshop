import Password from "./pages/Password";

import Tracking from "./pages/Tracking";
import { createBrowserRouter, RouterProvider } from "react-router-dom";
import Layout from "./components/Layout";
import Home from "./pages/Home";

import JewelryCare from "./pages/JewelryCare";
import ServicePage from "./pages/ServicePage";
import Support from "./pages/Support";

import Shop from "./pages/Shop";
import Products from "./pages/Products";
import ProductDetail from "./pages/ProductDetail";
import Cart from "./pages/Cart";
import Checkout from "./pages/Checkout";
import ThankYou from "./pages/ThankYou";
import Auth from "./pages/Auth";
import Account from "./pages/Account";

import Recommendations from "./pages/Recommendations";

import AppointmentConfirmation from "./pages/AppointmentConfirmation";
import About from "./pages/About";
import PrivacyPolicy from "./pages/PrivacyPolicy";
import NewsletterUnsubscribe from "./pages/NewsletterUnsubscribe";
import { Wishlist } from "./pages/Simple";
function ErrorPage({ code }: { code: number }) {
  return (
    <section className="lux-empty">
      <h1>
        {code} ·{" "}
        {code === 403
          ? "Bạn không có quyền truy cập"
          : code === 404
            ? "Không tìm thấy trang"
            : "Không thể tải trang"}
      </h1>
      <p>
        {code === 403
          ? "Vui lòng dùng tài khoản có quyền truy cập."
          : code === 404
            ? "Đường dẫn có thể đã thay đổi."
            : "Vui lòng thử lại sau."}
      </p>
      <a className="ui-secondary" href="/">
        Về trang chủ
      </a>
    </section>
  );
}
const router = createBrowserRouter([
  {
    element: <Layout />,
    errorElement: <ErrorPage code={500} />,
    children: [
      { path: "/", element: <Home /> },
      { path: "/shop", element: <Shop /> },
      { path: "/products", element: <Products /> },
      { path: "/product/:slug", element: <ProductDetail /> },
      {
        path: "/blog",
        lazy: async () => ({
          Component: (await import("./pages/Journal")).default,
        }),
        hydrateFallbackElement: <p role="status">Đang tải…</p>,
      },
      {
        path: "/blog/:id",
        lazy: async () => ({
          Component: (await import("./pages/Journal")).default,
        }),
        hydrateFallbackElement: <p role="status">Đang tải…</p>,
      },
      { path: "/track", element: <Tracking /> },
      { path: "/cart", element: <Cart /> },
      { path: "/checkout", element: <Checkout /> },
      { path: "/thank-you", element: <ThankYou /> },
      { path: "/forgot-password", element: <Password /> },
      { path: "/account/password", element: <Password change /> },
      { path: "/login", element: <Auth /> },
      { path: "/register", element: <Auth register /> },
      { path: "/account", element: <Account /> },
      { path: "/wishlist", element: <Wishlist /> },
      { path: "/about", element: <About /> },
      {
        path: "/advisor",
        lazy: async () => ({
          Component: (await import("./pages/Advisor")).default,
        }),
        hydrateFallbackElement: <p role="status">Đang tải…</p>,
      },
      {
        path: "/ring-sizer",
        lazy: async () => ({
          Component: (await import("./pages/RingSizer")).default,
        }),
        hydrateFallbackElement: <p role="status">Đang tải…</p>,
      },
      { path: "/jewelry-care", element: <JewelryCare /> },
      { path: "/services/bespoke", element: <ServicePage kind="bespoke" /> },
      {
        path: "/services/maintenance",
        element: <ServicePage kind="maintenance" />,
      },
      { path: "/policies/exchange", element: <ServicePage kind="exchange" /> },
      { path: "/policies/privacy", element: <PrivacyPolicy /> },
      { path: "/newsletter/unsubscribe", element: <NewsletterUnsubscribe /> },
      { path: "/support", element: <Support /> },
      {
        path: "/jewelry-quiz",
        lazy: async () => ({
          Component: (await import("./pages/JewelryQuiz")).default,
        }),
        hydrateFallbackElement: <p role="status">Đang tải…</p>,
      },
      {
        path: "/appointments",
        lazy: async () => ({
          Component: (await import("./pages/Appointment")).default,
        }),
        hydrateFallbackElement: <p role="status">Đang tải…</p>,
      },
      { path: "/appointments/:code", element: <AppointmentConfirmation /> },
      { path: "/for-you", element: <Recommendations /> },
      {
        path: "/diamond-dss",
        lazy: async () => ({
          Component: (await import("./pages/DiamondDSS")).default,
        }),
        hydrateFallbackElement: <p role="status">Đang tải…</p>,
      },
      {
        path: "/diamond/:id",
        lazy: async () => ({
          Component: (await import("./pages/DiamondDetail")).default,
        }),
        hydrateFallbackElement: <p role="status">Đang tải…</p>,
      },
      { path: "/403", element: <ErrorPage code={403} /> },
      { path: "/500", element: <ErrorPage code={500} /> },
      { path: "*", element: <ErrorPage code={404} /> },
    ],
  },
  {
    path: "/admin",
    errorElement: <ErrorPage code={500} />,
    lazy: async () => ({ Component: (await import("./pages/Admin")).default }),
    hydrateFallbackElement: <p role="status">Đang tải trang quản trị…</p>,
  },
]);
export default function App() {
  return <RouterProvider router={router} />;
}
