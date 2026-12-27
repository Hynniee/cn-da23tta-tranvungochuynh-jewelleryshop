import { RouteLoading } from "./PageState";
import { syncWishlist } from "../store/wishlist";
import { readStoredObject } from "../lib/storage";
import { token } from "../lib/api";
import { useLocation, useNavigationType } from "react-router-dom";
import { Outlet, ScrollRestoration } from "react-router-dom";
import Header from "./Header";
import Footer from "./Footer";
import MiraAIChat from "./MiraAIChat";
import {
  useEffect,
  useLayoutEffect,
  useRef,
  useSyncExternalStore,
} from "react";
import { trackBehavior } from "../lib/behavior";
function subscribeSession(update: () => void) {
  window.addEventListener("storage", update);
  return () => window.removeEventListener("storage", update);
}
function isAdminSession() {
  return (
    Boolean(token()) &&
    readStoredObject<{ role?: string }>("mira_user", {}).role === "admin"
  );
}
export default function Layout() {
  const { pathname } = useLocation();
  const previousPath = useRef(pathname);
  const navigationType = useNavigationType();
  useLayoutEffect(() => {
    const fromDetail = /^\/(product|diamond|blog)\/[^/]+\/?$/.test(
      previousPath.current,
    );
    previousPath.current = pathname;
    if (
      navigationType === "POP" &&
      fromDetail &&
      !/^\/(shop|products)\/?$/.test(pathname)
    ) {
      window.scrollTo({ top: 0, behavior: "instant" });
    }
  }, [pathname, navigationType]);
  const session = token();
  const showAdmin = useSyncExternalStore(subscribeSession, isAdminSession);
  useEffect(() => {
    void syncWishlist();
  }, [session]);
  const compact =
    /^\/(cart|checkout|track|account|login|register|forgot-password|thank-you|support)(\/|$)/.test(
      pathname,
    );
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
      <RouteLoading />
      <Header showAdmin={showAdmin} />
      <a className="skip-link" href="#main-content">
        Đến nội dung chính
      </a>
      <div id="main-content" tabIndex={-1}>
        <Outlet />
      </div>
      <Footer compact={compact} />
      <MiraAIChat />
      <ScrollRestoration
        getKey={(location) =>
          ["/shop", "/products"].includes(location.pathname)
            ? location.key
            : location.pathname + location.search
        }
      />
    </>
  );
}
