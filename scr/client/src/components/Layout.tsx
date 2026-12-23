import { syncWishlist } from "../store/wishlist";
import { token } from "../lib/api";
import { useLocation } from "react-router-dom";
import { Outlet, ScrollRestoration, useMatch } from "react-router-dom";
import Header from "./Header";
import Footer from "./Footer";
import MiraAIChat from "./MiraAIChat";
import { useEffect } from "react";
import { trackBehavior } from "../lib/behavior";
export default function Layout() {
  const { pathname } = useLocation();
  const session = token();
  useEffect(() => {
    void syncWishlist();
  }, [session]);
  const compact =
    /^\/(cart|checkout|track|account|login|register|forgot-password|thank-you|support)(\/|$)/.test(
      pathname,
    );
  const isAdvisorPage = useMatch("/advisor");
  useEffect(() => {
    const click = (event: MouseEvent) => {
      const anchor =
        event.target instanceof Element
          ? (event.target.closest("a[href]") as HTMLAnchorElement | null)
          : null;
      if (!anchor || anchor.origin !== location.origin) return;
      const slug = anchor.pathname.match(/^\/product\/([^/]+)$/)?.[1];
      if (slug)
        trackBehavior("CLICK", { productSlug: decodeURIComponent(slug) });
    };
    document.addEventListener("click", click);
    return () => document.removeEventListener("click", click);
  }, []);
  return (
    <>
      <Header />
      <a className="skip-link" href="#main-content">
        Đến nội dung chính
      </a>
      <div id="main-content" tabIndex={-1}>
        <Outlet />
      </div>
      <Footer compact={compact} />
      {!isAdvisorPage && <MiraAIChat />}
      <ScrollRestoration
        getKey={(location) => location.pathname + location.search}
      />
    </>
  );
}
