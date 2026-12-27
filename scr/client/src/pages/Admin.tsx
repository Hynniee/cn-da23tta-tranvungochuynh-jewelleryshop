import AdminCategories from "../components/AdminCategories";
import { useCategories } from "../controllers/useCategories";
import AdminPager from "../components/AdminPager";
import OrderActionDialog from "../components/OrderActionDialog";
import AdminMembership from "../components/AdminMembership";
import { ErrorPage } from "../components/PageState";
import Storefront from "../components/Storefront";
import { PanelsTopLeft, Star, BookOpenText } from "lucide-react";
import { compareProductStock } from "../lib/inventory";
import {
  orderLabels,
  orderTransitions,
  paymentMethodLabel,
} from "../lib/commerce";
import Image from "../components/Image";
import AdminPromotions from "../components/AdminPromotions";
import AdminCustomers from "../components/AdminCustomers";
import AdminAppointments from "../components/AdminAppointments";
import AdminMessages from "../components/AdminMessages";
import AdminReports from "../components/AdminReports";
import { Reviews, Blog, StatusPie } from "../components/Editorial";
import { defaultProductSizes } from "../lib/product-sizes";
import { readStoredObject } from "../lib/storage";
import { notify } from "../lib/notifications";
import {
  FormEvent,
  Fragment,
  ReactNode,
  useEffect,
  useMemo,
  useRef,
  useState,
} from "react";
import { Link, useNavigate, useSearchParams } from "react-router-dom";
import {
  CalendarDays,
  Crown,
  BarChart3,
  ChevronDown,
  Gem,
  LayoutDashboard,
  FolderTree,
  LogOut,
  Mail,
  Menu,
  MessageCircle,
  PackageCheck,
  Plus,
  Search,
  ShoppingBag,
  Trash2,
  Tags,
  Users,
  X,
} from "lucide-react";
import { request, token } from "../lib/api";
import {
  productForm,
  productChanges,
  type ProductForm,
} from "../lib/product-editor";

type Tab =
  | "overview"
  | "products"
  | "categories"
  | "orders"
  | "analytics"
  | "promotions"
  | "customers"
  | "membership"
  | "appointments"
  | "blog"
  | "appearance"
  | "reviews"
  | "messages";
type Product = {
  _id: string;
  name: string;
  slug: string;
  category: string;
  material: string;
  price: number;
  stock: number;
  sizeStocks?: { size: string; stock: number }[];
  inventoryEstimated?: boolean;
  images?: string[];
  featured?: boolean;
  hotDeal?: boolean;
  visible?: boolean;
  stone?: string;
  sizes?: string[];
  description?: string;
  engravingAllowed?: boolean;
};
type Order = {
  isTest?: boolean;
  _id: string;
  total: number;
  status: string;
  orderCode?: string;
  paymentMethod?: string;
  cancelReason?: string;
  refundReference?: string;
  paymentStatus?: string;
  amountReceived?: number;
  bankAmount?: number;
  createdAt: string;
  customer?: {
    name?: string;
    email?: string;
    phone?: string;
    address?: string;
    addressLine?: string;
    wardName?: string;
    provinceName?: string;
    note?: string;
  };
  items?: {
    name?: string;
    price?: number;
    quantity?: number;
    size?: string;
    material?: string;
    engraving?: string;
    image?: string;
  }[];
  subtotal?: number;
  shippingFee?: number;
  discountTotal?: number;
  voucher?: { code?: string };
};
const EMPTY_PRODUCT: ProductForm = {
  stone: "Không đính đá",
  sizes: defaultProductSizes("Nhẫn").join(", "),
  description: "",
  engravingAllowed: false,
  name: "",
  slug: "",
  category: "Nhẫn",
  material: "Vàng Trắng 18K",
  price: "",
  stock: "0",
  sizeStocks: {},
  image: "",
};
const ORDER_LABEL = orderLabels;
const ORDER_FILTERS = [
  { id: "pending_payment", label: "Chờ thanh toán" },
  { id: "pending", label: "Chờ xác nhận" },
  { id: "confirmed", label: "Chờ giao hàng" },
  { id: "shipping", label: "Đang giao" },
  { id: "delivered", label: "Đã giao" },
  { id: "completed", label: "Hoàn tất" },
  { id: "cancelled", label: "Đã hủy" },
  { id: "refunded", label: "Đã hoàn tiền" },
];
const matchesOrder = (order: Order, filter: string) =>
  !filter ||
  (filter === "refunded"
    ? order.paymentStatus === "REFUNDED"
    : order.status === filter);

const money = (value: number) =>
  `${Number(value || 0).toLocaleString("vi-VN")}₫`;
const date = (value: string) => new Date(value).toLocaleDateString("vi-VN");
const slugify = (value: string) =>
  value
    .toLowerCase()
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/đ/g, "d")
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-|-$/g, "");

export default function Admin() {
  const includeShowcase = true;
  const navigate = useNavigate();
  const [params, setParams] = useSearchParams();
  const user = readStoredObject<{
    role?: string;
    name?: string;
    email?: string;
  }>("mira_user", {});
  const catalog = useCategories();
  const [products, setProducts] = useState<Product[]>([]);
  const [orders, setOrders] = useState<Order[]>([]);
  const [compact, setCompact] = useState(
    () => localStorage.getItem("mira_admin_compact") === "1",
  );
  const [tab, setTab] = useState<Tab>("overview");
  const navigationRef = useRef<HTMLElement>(null);
  useEffect(() => {
    const navigation = navigationRef.current;
    if (!navigation) return;
    const revealActive = () => {
      if (!window.matchMedia("(max-width: 760px)").matches) return;
      const active = navigation.querySelector<HTMLElement>("button.active");
      if (!active) return;
      const container = navigation.getBoundingClientRect();
      const button = active.getBoundingClientRect();
      if (button.left < container.left || button.right > container.right)
        navigation.scrollLeft += button.left - container.left - 12;
    };
    revealActive();
    const observer = new ResizeObserver(revealActive);
    observer.observe(navigation);
    return () => observer.disconnect();
  }, [tab]);
  useEffect(() => {
    const requested = params.get("tab");
    if (
      [
        "overview",
        "products",
        "categories",
        "orders",
        "analytics",
        "promotions",
        "customers",
        "membership",
        "messages",
        "appointments",
        "blog",
        "appearance",
        "reviews",
      ].includes(requested || "")
    )
      setTab(requested as Tab);
  }, [params]);
  const [unreadMessages, setUnreadMessages] = useState(0);
  useEffect(() => {
    if (!token() || !["admin", "manager"].includes(user.role || "")) return;
    const controller = new AbortController();
    let busy = false,
      queued = false;
    const refresh = async () => {
      if (document.hidden || controller.signal.aborted) return;
      if (busy) {
        queued = true;
        return;
      }
      busy = true;
      try {
        const data = await request("/support/admin/unread", {
          signal: controller.signal,
        });
        if (!controller.signal.aborted) setUnreadMessages(data.count);
      } catch {
        /* The inbox shows connection errors when opened. */
      } finally {
        busy = false;
        if (queued) {
          queued = false;
          void refresh();
        }
      }
    };
    void refresh();
    const timer = setInterval(refresh, 10000);
    window.addEventListener("supportchange", refresh);
    window.addEventListener("focus", refresh);
    document.addEventListener("visibilitychange", refresh);
    return () => {
      controller.abort();
      clearInterval(timer);
      window.removeEventListener("supportchange", refresh);
      window.removeEventListener("focus", refresh);
      document.removeEventListener("visibilitychange", refresh);
    };
  }, [user.role]);
  const [notifications, setNotifications] = useState<
    Partial<Record<Tab, { count: number; message: string }>>
  >({});
  const [notificationError, setNotificationError] = useState("");
  const [updatingOrders, setUpdatingOrders] = useState<string[]>([]);
  const pendingOrderUpdates = useRef(new Set<string>());
  const orderVersion = useRef(0);
  const refreshing = useRef(false);
  const [search, setSearch] = useState("");
  const [orderSearch, setOrderSearch] = useState("");
  const orderFilter = params.get("status") || "";
  const detailOrder = params.get("order");
  const stockFilter = params.get("stock") || "";
  const shownOrders = orders.filter((order) => {
    if (detailOrder) return order._id === detailOrder;
    const query = orderSearch.trim().toLocaleLowerCase("vi-VN");
    return (
      matchesOrder(order, orderFilter) &&
      [
        order.orderCode,
        order._id,
        order.customer?.name,
        order.customer?.phone,
      ].some((value) => value?.toLocaleLowerCase("vi-VN").includes(query))
    );
  });
  const [showForm, setShowForm] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [form, setForm] = useState<ProductForm>(EMPTY_PRODUCT);
  const [busy, setBusy] = useState(false);
  const [updatingFlag, setUpdatingFlag] = useState<string | null>(null);
  const [imageFile, setImageFile] = useState<File | null>(null);
  const [imagePreview, setImagePreview] = useState("");
  const imageInputRef = useRef<HTMLInputElement>(null);
  useEffect(() => {
    if (!showForm) setImageFile(null);
  }, [showForm]);
  useEffect(() => {
    if (!imageFile) {
      setImagePreview("");
      return;
    }
    const url = URL.createObjectURL(imageFile);
    setImagePreview(url);
    return () => URL.revokeObjectURL(url);
  }, [imageFile]);
  const [error, setError] = useState("");
  const [writeWarning, setWriteWarning] = useState("");
  const [checkingWrite, setCheckingWrite] = useState(false);
  async function checkWriteStatus() {
    setCheckingWrite(true);
    try {
      await request("/products/write-status", {
        method: "POST",
        signal: AbortSignal.timeout(5000),
      });
      setWriteWarning("");
    } catch (error) {
      setWriteWarning(
        error instanceof Error
          ? error.message
          : "Chưa kiểm tra được kết nối ghi vào cơ sở dữ liệu",
      );
    } finally {
      setCheckingWrite(false);
    }
  }
  useEffect(() => {
    if (
      tab === "products" &&
      token() &&
      ["admin", "manager"].includes(user.role || "")
    )
      void checkWriteStatus();
  }, [tab]);
  const [expandedInventory, setExpandedInventory] = useState<string | null>(
    null,
  );
  const [analytics, setAnalytics] = useState<{
    commerce: {
      statusCounts: { _id: string; count: number }[];
      monthlyRevenue: { _id: string; orders: number; revenue: number }[];
    };
    events: number;
    recommendations: number;
    recommendationCTR: number;
    aiConversations: number;
    paidOrders: number;
    paymentMismatches: number;
  } | null>(null);
  const productFormRef = useRef<HTMLFormElement>(null);
  useEffect(() => {
    if (!showForm) return;
    const previousOverflow = document.body.style.overflow;
    const previousFocus =
      document.activeElement instanceof HTMLElement
        ? document.activeElement
        : null;
    document.body.style.overflow = "hidden";
    productFormRef.current
      ?.querySelector<HTMLInputElement>("input")
      ?.focus({ preventScroll: true });
    function handleKeyDown(event: KeyboardEvent) {
      if (event.key === "Escape") {
        event.preventDefault();
        setShowForm(false);
        return;
      }
      if (event.key !== "Tab") return;
      const controls = Array.from(
        productFormRef.current?.querySelectorAll<HTMLElement>(
          "button:not(:disabled), input:not(:disabled), select:not(:disabled), textarea:not(:disabled), a[href]",
        ) || [],
      ).filter((element) => element.getClientRects().length);
      const first = controls[0],
        last = controls[controls.length - 1];
      if (event.shiftKey && document.activeElement === first) {
        event.preventDefault();
        last?.focus();
      } else if (!event.shiftKey && document.activeElement === last) {
        event.preventDefault();
        first?.focus();
      }
    }
    document.addEventListener("keydown", handleKeyDown);
    return () => {
      document.body.style.overflow = previousOverflow;
      document.removeEventListener("keydown", handleKeyDown);
      if (previousFocus?.isConnected)
        previousFocus.focus({ preventScroll: true });
    };
  }, [showForm]);

  async function loadNotifications() {
    try {
      setNotifications(await request("/admin/notifications"));
      setNotificationError("");
    } catch (error) {
      setNotificationError(
        error instanceof Error
          ? error.message
          : "Chưa tải được thông báo quản trị",
      );
    }
  }
  async function readCustomerNotifications() {
    try {
      await request("/admin/notifications/customers/read", { method: "POST" });
      await loadNotifications();
    } catch (error) {
      setNotificationError(
        error instanceof Error
          ? error.message
          : "Chưa ghi nhận được thông báo đã xem",
      );
    }
  }
  async function loadData() {
    if (refreshing.current) return;
    refreshing.current = true;
    const version = orderVersion.current;
    try {
      const results = await Promise.allSettled([
        request("/products/admin/all").then(setProducts),
        request(includeShowcase ? "/orders?includeShowcase=1" : "/orders").then(
          (nextOrders) => {
            if (version === orderVersion.current) setOrders(nextOrders);
          },
        ),
        request(includeShowcase ? "/analytics?includeShowcase=1" : "/analytics")
          .then(setAnalytics)
          .catch(() => undefined),
        loadNotifications(),
      ]);
      const failure = results.find((result) => result.status === "rejected");
      if (failure?.status === "rejected") throw failure.reason;
    } finally {
      refreshing.current = false;
    }
  }

  useEffect(() => {
    if (!token() || !["admin", "manager"].includes(user.role || "")) return;
    const refresh = () => {
      if (!document.hidden) void loadData().catch((e) => setError(e.message));
    };
    refresh();
    const timer = window.setInterval(refresh, 15000);
    window.addEventListener("focus", refresh);
    document.addEventListener("visibilitychange", refresh);
    return () => {
      clearInterval(timer);
      window.removeEventListener("focus", refresh);
      document.removeEventListener("visibilitychange", refresh);
    };
  }, [tab]);

  const lowStock = useMemo(
    () => products.filter((p) => Number(p.stock) <= 5).length,
    [products],
  );
  const [productPage, setProductPage] = useState(1);
  useEffect(() => {
    setProductPage(1);
    setExpandedInventory(null);
  }, [stockFilter, search, tab]);
  const visibleProducts = products
    .filter((p) =>
      stockFilter === "empty"
        ? p.stock <= 0
        : stockFilter !== "low" || p.stock <= 5,
    )
    .filter((p) => p.name.toLowerCase().includes(search.toLowerCase()))
    .sort(compareProductStock);
  const productSize = 10;
  const productPages = Math.ceil(visibleProducts.length / productSize);
  const currentProductPage = Math.min(productPage, Math.max(1, productPages));
  const productStart = (currentProductPage - 1) * productSize;

  function logout() {
    localStorage.removeItem("mira_token");
    localStorage.removeItem("mira_user");
    navigate("/login");
  }

  async function createProduct(event: FormEvent) {
    event.preventDefault();
    setBusy(true);
    setError("");
    try {
      const existing = editingId
        ? products.find((product) => product._id === editingId)
        : undefined;
      // Validate fields before uploading so invalid forms do not leave unused files.
      const initialChanges = productChanges(
        form,
        existing ? productForm(existing) : undefined,
      );
      if (editingId && !imageFile && !Object.keys(initialChanges).length) {
        setShowForm(false);
        return;
      }
      // Check writes before uploading; a readable secondary cannot save edits.
      await request("/products/write-status", {
        method: "POST",
        signal: AbortSignal.timeout(5000),
      });
      setWriteWarning("");
      let submittedForm = form;
      if (imageFile) {
        const result = await request("/uploads/products", {
          method: "POST",
          headers: { "Content-Type": imageFile.type },
          body: imageFile,
        });
        submittedForm = { ...form, image: result.url };
        setForm(submittedForm);
        setImageFile(null);
      }
      const changes = productChanges(
        submittedForm,
        existing ? productForm(existing) : undefined,
      );
      if (existing?.inventoryEstimated && !("sizeStocks" in changes)) {
        const confirmed = productChanges(submittedForm);
        changes.sizeStocks = confirmed.sizeStocks;
        changes.stock = confirmed.stock;
      }
      if (existing && "images" in changes) {
        changes.images = submittedForm.image.trim()
          ? [submittedForm.image.trim(), ...(existing.images?.slice(1) || [])]
          : existing.images?.slice(1) || [];
      }
      if (editingId && !Object.keys(changes).length) {
        setShowForm(false);
        return;
      }
      const savedProduct: Product = await request(
        editingId ? `/products/${editingId}` : "/products",
        {
          method: editingId ? "PUT" : "POST",
          body: JSON.stringify(changes),
        },
      );
      // Use the confirmed write response. A secondary read can still show the
      // previous document while replication catches up.
      setProducts((current) =>
        editingId
          ? current.map((product) =>
              product._id === savedProduct._id ? savedProduct : product,
            )
          : [savedProduct, ...current],
      );
      notify(
        editingId
          ? `Đã cập nhật sản phẩm · Tồn kho: ${savedProduct.stock}`
          : `Đã thêm sản phẩm vào kho · Tồn kho: ${savedProduct.stock}`,
      );
      setForm(EMPTY_PRODUCT);
      setEditingId(null);
      setShowForm(false);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Không thể lưu sản phẩm");
    } finally {
      setBusy(false);
    }
  }

  const allFeatured = products.length > 0 && products.every((p) => p.featured);
  async function featureAllProducts() {
    const featured = !allFeatured;
    setUpdatingFlag("all");
    setError("");
    try {
      await request("/products/admin/feature-all", {
        method: "POST",
        body: JSON.stringify({ featured }),
      });
      setProducts((current) =>
        current.map((product) => ({ ...product, featured })),
      );
      notify(
        featured
          ? "Đã bật nổi bật cho tất cả sản phẩm"
          : "Đã tắt nổi bật cho tất cả sản phẩm",
      );
    } catch (e) {
      setError(e instanceof Error ? e.message : "Không thể cập nhật sản phẩm");
    } finally {
      setUpdatingFlag(null);
    }
  }

  async function toggleProductFlag(
    product: Product,
    flag: "featured" | "visible",
  ) {
    const enabled =
      flag === "visible" ? product.visible !== false : Boolean(product[flag]);
    setUpdatingFlag(product._id);
    setError("");
    try {
      const saved: Product = await request(`/products/${product._id}`, {
        method: "PUT",
        body: JSON.stringify({ [flag]: !enabled }),
      });
      setProducts((current) =>
        current.map((item) =>
          item._id === saved._id ? { ...item, ...saved } : item,
        ),
      );
    } catch (e) {
      setError(e instanceof Error ? e.message : "Không thể cập nhật sản phẩm");
    } finally {
      setUpdatingFlag(null);
    }
  }

  async function deleteProduct(id: string) {
    if (!window.confirm("Xóa sản phẩm này khỏi cửa hàng?")) return;
    try {
      await request(`/products/${id}`, { method: "DELETE" });
      notify("Đã xóa sản phẩm");
      await loadData();
    } catch (e) {
      setError(e instanceof Error ? e.message : "Không thể xóa sản phẩm");
    }
  }

  const [action, setAction] = useState<{ id: string; status: string } | null>(
    null,
  );
  async function updateOrder(
    id: string,
    status: string,
    confirmPayment = false,
    detail?: string,
    balance?: { amountReceived: number; previousAmount: number | null },
  ) {
    if (pendingOrderUpdates.current.has(id)) return;
    const refund = status === "refund";
    if ((refund || status === "cancelled") && detail === undefined) {
      setAction({ id, status });
      return;
    }
    const reference = refund ? detail : undefined;
    const reason = status === "cancelled" ? detail : undefined;
    pendingOrderUpdates.current.add(id);
    orderVersion.current++;
    setUpdatingOrders((previous) => [...previous, id]);
    setError("");
    try {
      const updated = await request(
        "/orders/" + id + (refund ? "/refund" : "/status"),
        {
          method: "PATCH",
          body: JSON.stringify({
            status,
            confirmPayment,
            reference,
            reason,
            ...balance,
          }),
        },
      );
      orderVersion.current++;
      setOrders((previous) =>
        previous.map((order) => (order._id === id ? updated : order)),
      );
      notify(
        balance
          ? "Đã lưu số tiền đối soát"
          : refund
            ? "Đã ghi nhận hoàn tiền"
            : `Đã chuyển đơn ${updated.orderCode || updated._id.slice(-6).toUpperCase()} sang “${ORDER_LABEL[updated.status]}”`,
      );
      await loadNotifications();
    } catch (e) {
      setError(e instanceof Error ? e.message : "Không thể cập nhật đơn");
    } finally {
      orderVersion.current++;
      pendingOrderUpdates.current.delete(id);
      setUpdatingOrders((previous) =>
        previous.filter((orderId) => orderId !== id),
      );
    }
  }

  if (!token() || !["admin", "manager"].includes(user.role || "")) {
    return <ErrorPage code={403} admin />;
  }

  return (
    <main className={"admin-shell" + (compact ? " compact" : "")}>
      {action && (
        <OrderActionDialog
          admin
          refund={action.status === "refund"}
          code={
            orders.find((o) => o._id === action.id)?.orderCode ||
            action.id.slice(-8).toUpperCase()
          }
          onClose={() => setAction(null)}
          onConfirm={(text) => {
            setAction(null);
            void updateOrder(action.id, action.status, false, text);
          }}
        />
      )}
      <aside className="admin-sidebar">
        <button
          className="compact-switch"
          title={compact ? "Mở rộng menu" : "Thu gọn menu"}
          aria-label={compact ? "Mở rộng menu" : "Thu gọn menu"}
          onClick={() => {
            localStorage.setItem("mira_admin_compact", compact ? "0" : "1");
            setCompact(!compact);
          }}
        >
          {compact ? "›" : "‹"}
        </button>
        <Link to="/" className="admin-logo">
          {compact ? "M" : "MIRA"}
          <span>QUẢN TRỊ CỬA HÀNG</span>
        </Link>
        <nav
          className="admin-nav"
          ref={navigationRef}
          aria-label="Quản trị cửa hàng"
        >
          {(
            [
              {
                id: "overview",
                label: "Tổng quan",
                icon: <LayoutDashboard size={17} />,
              },
              { id: "products", label: "Sản phẩm", icon: <Gem size={17} /> },
              { id: "categories", label: "Danh mục", icon: <FolderTree size={17} /> },
              {
                id: "orders",
                label: "Đơn hàng",
                icon: <ShoppingBag size={17} />,
              },
              {
                id: "customers",
                label: "Khách hàng",
                icon: <Users size={17} />,
              },
              {
                id: "membership",
                label: "Hạng thành viên",
                icon: <Crown size={17} />,
              },
              {
                id: "messages",
                label: "Tin nhắn",
                icon: <MessageCircle size={17} />,
              },
              {
                id: "promotions",
                label: "Khuyến mãi",
                icon: <Tags size={17} />,
              },
              { id: "reviews", label: "Đánh giá", icon: <Star size={17} /> },
              {
                id: "appearance",
                label: "Trang chủ",
                icon: <PanelsTopLeft size={17} />,
              },
              {
                id: "appointments",
                label: "Lịch hẹn",
                icon: <CalendarDays size={17} />,
              },
              { id: "blog", label: "Blog", icon: <BookOpenText size={17} /> },
              {
                id: "analytics",
                label: "Thống kê",
                icon: <BarChart3 size={17} />,
              },
            ] as { id: Tab; label: string; icon: ReactNode }[]
          ).map((item) => {
            const notice =
              item.id === "messages"
                ? {
                    count: unreadMessages,
                    message: `${unreadMessages} tin nhắn khách hàng chưa đọc`,
                  }
                : item.id === "membership" ||
                    item.id === "overview" ||
                    item.id === "appearance" ||
                    item.id === "blog" ||
                    item.id === "reviews"
                  ? undefined
                  : notifications[item.id];
            return (
              <button
                key={item.id}
                className={tab === item.id ? "active" : ""}
                onClick={() => {
                  setTab(item.id);
                  setParams({ tab: item.id });
                }}
                aria-label={item.label}
                aria-current={tab === item.id ? "page" : undefined}
                aria-describedby={
                  notice?.count ? `admin-notice-${item.id}` : undefined
                }
                title={
                  notice?.count
                    ? `${item.label}: ${notice.message}`
                    : item.label
                }
              >
                {item.icon}
                <span className="admin-nav-label">{item.label}</span>
                {!!notice?.count && (
                  <>
                    <span
                      className="admin-notification-badge"
                      aria-hidden="true"
                    >
                      {notice.count > 99 ? "99+" : notice.count}
                    </span>
                    <span
                      className="admin-notification-description"
                      id={`admin-notice-${item.id}`}
                    >
                      {notice.message}
                    </span>
                  </>
                )}
              </button>
            );
          })}
        </nav>
        <div className="admin-user">
          <span>{(user.name || "A").charAt(0)}</span>
          <div>
            <b>{user.name || "Administrator"}</b>
            <small>{user.email}</small>
          </div>
          <button
            onClick={logout}
            aria-label="Đăng xuất quản trị"
            title="Đăng xuất"
          >
            <LogOut size={16} />
          </button>
        </div>
      </aside>

      <section className="admin-content">
        {error && (
          <p role="alert" className="auth-error">
            {error}
          </p>
        )}
        <header className="admin-top">
          <div>
            <span>MIRA JEWELRY / ADMIN</span>
            <h1>
              {tab === "overview"
                ? "Tổng quan cửa hàng"
                : tab === "categories" ? "Quản lý danh mục" : tab === "products"
                  ? "Quản lý sản phẩm"
                  : tab === "orders"
                    ? "Quản lý đơn hàng"
                    : tab === "membership"
                      ? "Hạng thành viên"
                      : tab === "customers"
                        ? "Quản lý khách hàng"
                        : tab === "messages"
                          ? "Tin nhắn khách hàng"
                          : tab === "promotions"
                            ? "Khuyến mãi & mã giảm giá"
                            : tab === "reviews"
                              ? "Đánh giá sản phẩm"
                              : tab === "appearance"
                                ? "Nội dung trang chủ"
                                : tab === "appointments"
                                  ? "Lịch hẹn khách hàng"
                                  : tab === "blog"
                                    ? "Blog"
                                    : "Thống kê kinh doanh"}
            </h1>
          </div>

          <Link to="/">XEM CỬA HÀNG ↗</Link>
        </header>

        {notificationError && (
          <div className="admin-notification-error" role="alert">
            <p>{notificationError}</p>
            <button onClick={() => void loadNotifications()}>
              Tải lại thông báo
            </button>
          </div>
        )}
        {tab !== "overview" &&
          tab !== "appearance" &&
          tab !== "blog" &&
          tab !== "reviews" &&
          !!notifications[tab]?.count && (
            <div className="admin-section-notice" role="status">
              <span className="admin-notification-badge" aria-hidden="true">
                {notifications[tab]!.count > 99
                  ? "99+"
                  : notifications[tab]!.count}
              </span>
              <p>{notifications[tab]!.message}</p>
            </div>
          )}
        {tab === "categories" && (
          <AdminCategories catalog={catalog} products={products} />
        )}
        {tab === "promotions" && <AdminPromotions products={products} />}
        {tab === "reviews" && <Reviews includeShowcase={includeShowcase} />}
        {tab === "appearance" && <Storefront />}
        {tab === "appointments" && (
          <AdminAppointments
            count={notifications.appointments?.count}
            refresh={loadNotifications}
          />
        )}
        {tab === "blog" && <Blog />}
        {tab === "messages" && <AdminMessages />}
        {tab === "membership" && <AdminMembership />}
        {tab === "customers" && (
          <AdminCustomers
            canLock={user.role === "admin"}
            includeShowcase={includeShowcase}
            onViewed={readCustomerNotifications}
            refreshKey={notifications.customers?.count || 0}
          />
        )}
        {tab === "overview" && (
          <>
            <AdminReports
              includeShowcase={includeShowcase}
              key="overview"
              overview
            >
              <StatusPie orders={orders} />
            </AdminReports>
            <div className="admin-grid">
              <Reviews includeShowcase={includeShowcase} compact />
              <section className="admin-card admin-stock">
                <CardTitle
                  title="Tồn kho cần chú ý"
                  action="Quản lý"
                  onClick={() => setParams({ tab: "products", stock: "low" })}
                />
                {products
                  .filter((p) => p.stock <= 5)
                  .sort(compareProductStock)
                  .slice(0, 6)
                  .map((p) => (
                    <div key={p._id}>
                      <Image src={p.images?.[0] || "/placeholder.svg"} />
                      <span>
                        <b>{p.name}</b>
                        <small>
                          {catalog.label(p.category)} · {p.material}
                        </small>
                      </span>
                      <strong>{p.stock} SP</strong>
                    </div>
                  ))}
                {lowStock === 0 && (
                  <p className="admin-empty">Tồn kho đang ổn định</p>
                )}
              </section>
            </div>
          </>
        )}

        {tab === "products" && (
          <section className="admin-card admin-full">
            {writeWarning && (
              <div className="catalog-notice" role="status">
                <p>
                  <b>Chưa thể thêm hoặc sửa sản phẩm</b> {writeWarning}
                </p>
                <button
                  type="button"
                  disabled={checkingWrite}
                  onClick={() => void checkWriteStatus()}
                >
                  {checkingWrite ? "Đang kiểm tra..." : "Kiểm tra lại kết nối"}
                </button>
              </div>
            )}
            <div className="admin-toolbar">
              <div className="admin-search">
                <Search size={15} />
                <input
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                  placeholder="Tìm theo tên sản phẩm..."
                />
              </div>
              <select
                className="mira-admin-filter"
                aria-label="Lọc tồn kho"
                value={stockFilter}
                onChange={(event) =>
                  setParams(
                    event.target.value
                      ? { tab: "products", stock: event.target.value }
                      : { tab: "products" },
                  )
                }
              >
                <option value="">Tất cả tồn kho</option>
                <option value="low">Tồn thấp (≤ 5)</option>
                <option value="empty">Hết hàng</option>
              </select>
              <button
                className="admin-primary"
                onClick={() => {
                  setEditingId(null);
                  setForm(EMPTY_PRODUCT);
                  setError("");
                  setShowForm(true);
                }}
              >
                <Plus size={15} /> THÊM SẢN PHẨM
              </button>
            </div>
            <p className="admin-inventory-order">
              Ưu tiên sản phẩm hết hàng, sau đó đến tồn kho thấp
              {" · "}
              <button
                type="button"
                className="admin-feature-all"
                disabled={updatingFlag !== null || products.length === 0}
                onClick={() => void featureAllProducts()}
              >
                {updatingFlag === "all"
                  ? "Đang cập nhật…"
                  : allFeatured
                    ? "Tắt nổi bật cho tất cả"
                    : "Bật nổi bật cho tất cả"}
              </button>
            </p>
            <div className="product-admin-table">
              <div className="table-head">
                <span>Sản phẩm</span>
                <span>Danh mục</span>
                <span>Giá</span>
                <span>Tồn kho</span>
                <span>Nổi bật</span>
                <span>Hiển thị</span>
                <span>Thao tác</span>
              </div>
              {visibleProducts
                .slice(productStart, productStart + productSize)
                .map((p) => (
                  <Fragment key={p._id}>
                    <div className="table-row">
                      <span className="product-cell">
                        <Image src={p.images?.[0] || "/placeholder.svg"} />
                        <span>
                          <b>{p.name}</b>
                          <small>{p.slug}</small>
                        </span>
                      </span>
                      <span>{catalog.label(p.category)}</span>
                      <span>{money(p.price)}</span>
                      <div className="inventory-cell">
                        <div className="inventory-total">
                          <b className={p.stock <= 5 ? "stock-low" : ""}>
                            {p.stock}
                          </b>
                          <span>SP</span>
                        </div>
                        {!!p.sizeStocks?.length && (
                          <button
                            type="button"
                            className="inventory-toggle"
                            aria-expanded={expandedInventory === p._id}
                            aria-controls={`inventory-${p._id}`}
                            onClick={() =>
                              setExpandedInventory((current) =>
                                current === p._id ? null : p._id,
                              )
                            }
                          >
                            {p.sizeStocks.length} kích cỡ{" "}
                            <ChevronDown size={14} aria-hidden="true" />
                          </button>
                        )}
                      </div>
                      {(
                        [
                          ["featured", "Nổi bật"],
                          ["visible", "Hiển thị"],
                        ] as const
                      ).map(([flag, label]) => {
                        const enabled =
                          flag === "visible"
                            ? p.visible !== false
                            : Boolean(p[flag]);
                        return (
                          <span className="product-flag" key={flag}>
                            <span className="product-flag-label">{label}</span>
                            <button
                              type="button"
                              role="switch"
                              aria-checked={enabled}
                              aria-label={`${label}: ${p.name}`}
                              className={`product-switch${enabled ? " is-on" : ""}`}
                              disabled={updatingFlag !== null}
                              onClick={() => void toggleProductFlag(p, flag)}
                            >
                              <span />
                            </button>
                          </span>
                        );
                      })}
                      <span className="row-actions">
                        <Link to={`/product/${p.slug}`}>Xem</Link>
                        <button
                          onClick={() => {
                            setEditingId(p._id);
                            setForm(productForm(p));
                            setError("");
                            setShowForm(true);
                          }}
                        >
                          Sửa
                        </button>
                        <button
                          aria-label={`Xóa ${p.name}`}
                          title="Xóa sản phẩm"
                          onClick={() => deleteProduct(p._id)}
                        >
                          <Trash2 size={15} />
                        </button>
                      </span>
                    </div>
                    {expandedInventory === p._id && (
                      <div
                        className="product-inventory-panel"
                        id={`inventory-${p._id}`}
                      >
                        <div className="inventory-panel-heading">
                          <b>Tồn kho theo kích cỡ</b>
                          <span>{p.name}</span>
                        </div>
                        <div className="inventory-size-grid">
                          {p.sizeStocks?.map((row) => (
                            <div
                              key={row.size}
                              className={`inventory-size-item ${row.stock === 0 ? "is-empty" : row.stock <= 2 ? "is-low" : ""}`}
                            >
                              <span>Kích cỡ {row.size}</span>
                              <b>
                                {row.stock === 0
                                  ? "Hết hàng"
                                  : `${row.stock} SP`}
                              </b>
                            </div>
                          ))}
                        </div>
                      </div>
                    )}
                  </Fragment>
                ))}
            </div>
            <AdminPager
              label="sản phẩm"
              page={currentProductPage}
              pages={productPages}
              summary={`${productStart + 1}–${Math.min(productStart + productSize, visibleProducts.length)} / ${visibleProducts.length} sản phẩm`}
              onChange={(n) => {
                setExpandedInventory(null);
                setProductPage(n);
              }}
            />
            {!visibleProducts.length && (
              <p className="admin-empty">Không có sản phẩm phù hợp.</p>
            )}
          </section>
        )}

        {tab === "orders" && (
          <section className="admin-card admin-full">
            <CardTitle title={`${shownOrders.length} đơn hàng`} />
            {!detailOrder && (
              <div className="admin-toolbar">
                <div className="admin-search">
                  <Search size={15} />
                  <input
                    aria-label="Tìm đơn hàng"
                    placeholder="Mã đơn, tên hoặc số điện thoại"
                    value={orderSearch}
                    onChange={(event) => setOrderSearch(event.target.value)}
                  />
                </div>
                <select
                  className="mira-admin-filter"
                  aria-label="Lọc trạng thái đơn"
                  value={orderFilter}
                  onChange={(event) =>
                    setParams(
                      event.target.value
                        ? { tab: "orders", status: event.target.value }
                        : { tab: "orders" },
                    )
                  }
                >
                  <option value="">Tất cả trạng thái</option>
                  {ORDER_FILTERS.map(({ id, label }) => (
                    <option key={id} value={id}>
                      {label}
                    </option>
                  ))}
                </select>
              </div>
            )}
            <p className="admin-order-help">
              Chọn trạng thái mới rồi bấm Cập nhật ở từng đơn. Với đơn chuyển
              khoản chờ thanh toán, xác nhận đã nhận đủ tiền để chuyển sang Đã
              xác nhận.
            </p>
            <OrderTable
              key={JSON.stringify([orderSearch, orderFilter, detailOrder])}
              orders={shownOrders}
              onStatus={updateOrder}
              updatingOrders={updatingOrders}
            />
            {detailOrder && (
              <Link className="tool-back" to="/admin?tab=orders">
                Xem tất cả đơn hàng →
              </Link>
            )}
          </section>
        )}
        {tab === "analytics" && (
          <>
            <AdminReports includeShowcase={includeShowcase} key="analytics" />
            {analytics && (
              <details className="admin-card mira-report-history">
                <summary>Thống kê toàn thời gian</summary>
                <div className="commerce-reports">
                  <section>
                    <h3>Đơn hàng theo trạng thái</h3>
                    {Object.entries(ORDER_LABEL).map(([status, label]) => (
                      <div className="report-row" key={status}>
                        <span>{label}</span>
                        <b>
                          {analytics.commerce.statusCounts.find(
                            (row) => row._id === status,
                          )?.count ?? 0}
                        </b>
                      </div>
                    ))}
                  </section>
                  <section>
                    <h3>Tiền thu theo tháng</h3>
                    <small>
                      12 tháng có giao dịch gần nhất · Bao gồm phí giao hàng
                    </small>
                    {analytics.commerce.monthlyRevenue.length ? (
                      analytics.commerce.monthlyRevenue.map((row) => (
                        <div className="report-row" key={row._id}>
                          <span>
                            {row._id} · {row.orders} đơn
                          </span>
                          <b>{money(row.revenue)}</b>
                        </div>
                      ))
                    ) : (
                      <p>Chưa có giao dịch đã thanh toán.</p>
                    )}
                  </section>
                </div>
              </details>
            )}
            <section className="admin-card admin-full mira-report-system">
              <h3>Hiệu quả hệ thống thông minh</h3>
              <div className="admin-stats">
                <Stat
                  icon={<BarChart3 />}
                  label="Lượt tương tác"
                  value={String(analytics?.events || 0)}
                  note="Dữ liệu hành vi đã ghi nhận"
                />
                <Stat
                  icon={<Gem />}
                  label="Lượt gợi ý sản phẩm"
                  value={String(analytics?.recommendations || 0)}
                  note={`CTR ${((analytics?.recommendationCTR || 0) * 100).toFixed(1)}%`}
                />
                <Stat
                  icon={<Users />}
                  label="Lượt tư vấn AI"
                  value={String(analytics?.aiConversations || 0)}
                  note="Lượt tư vấn Gemini"
                />
                <Stat
                  icon={<PackageCheck />}
                  label="Đơn đã thanh toán"
                  value={String(analytics?.paidOrders || 0)}
                  note={`${analytics?.paymentMismatches || 0} giao dịch cần đối soát`}
                />
              </div>
            </section>
          </>
        )}
      </section>

      {showForm && (
        <div
          className="admin-modal"
          role="dialog"
          aria-modal="true"
          aria-labelledby="product-form-title"
        >
          <form ref={productFormRef} onSubmit={createProduct}>
            <div className="modal-title">
              <div>
                <span>MIRA CATALOG</span>
                <h2 id="product-form-title">
                  {editingId ? "Cập Nhật Sản Phẩm" : "Thêm Sản Phẩm Mới"}
                </h2>
              </div>
              <button
                type="button"
                aria-label="Đóng form sản phẩm"
                onClick={() => setShowForm(false)}
              >
                <X />
              </button>
            </div>
            <div className="form-grid">
              <label>
                Tên sản phẩm
                <input
                  required
                  value={form.name}
                  onChange={(e) =>
                    setForm((current) => ({
                      ...current,
                      name: e.target.value,
                      slug:
                        !editingId &&
                        (!current.slug ||
                          current.slug === slugify(current.name))
                          ? slugify(e.target.value)
                          : current.slug,
                    }))
                  }
                />
              </label>
              <label>
                Slug
                <input
                  required
                  value={form.slug}
                  onChange={(e) => setForm({ ...form, slug: e.target.value })}
                />
              </label>
              <label>
                Danh mục
                <select
                  aria-label="Danh mục"
                  value={form.category}
                  onChange={(e) =>
                    setForm({
                      ...form,
                      category: e.target.value,
                      sizes: defaultProductSizes(e.target.value).join(", "),
                    })
                  }
                >
                  {catalog.rows.map((v) => (
                    <option key={v.key} value={v.key}>
                      {v.name}{v.visible ? "" : " (đã ẩn)"}
                    </option>
                  ))}
                </select>
              </label>
              <label>
                Chất liệu
                <input
                  required
                  value={form.material}
                  onChange={(e) =>
                    setForm({ ...form, material: e.target.value })
                  }
                />
              </label>
              <label>
                Giá bán
                <input
                  required
                  type="number"
                  min="0"
                  value={form.price}
                  onChange={(e) => setForm({ ...form, price: e.target.value })}
                />
              </label>
              <label>
                Tồn kho
                <input
                  required={!form.sizes.trim()}
                  readOnly={!!form.sizes.trim()}
                  type="number"
                  min="0"
                  step="1"
                  value={
                    form.sizes.trim()
                      ? [
                          ...new Set(
                            form.sizes
                              .split(",")
                              .map((s) => s.trim())
                              .filter(Boolean),
                          ),
                        ].reduce(
                          (sum, size) =>
                            sum + Number(form.sizeStocks?.[size] || 0),
                          0,
                        )
                      : form.stock
                  }
                  onChange={(e) => setForm({ ...form, stock: e.target.value })}
                />
              </label>
              <label>
                Loại đá / điểm nhấn
                <select
                  aria-label="Loại đá / điểm nhấn"
                  value={form.stone}
                  onChange={(e) => setForm({ ...form, stone: e.target.value })}
                >
                  {[
                    ...new Set([
                      form.stone,
                      "Không đính đá",
                      "Kim cương",
                      "Đá CZ",
                      "Ngọc trai",
                      "Ruby",
                      "Sapphire",
                      "Emerald",
                      "Thạch anh tím",
                      "Zircon",
                    ]),
                  ].map((value) => (
                    <option key={value}>{value}</option>
                  ))}
                </select>
              </label>
              <label>
                Kích cỡ đang bán (cách nhau bằng dấu phẩy)
                <input
                  required={defaultProductSizes(form.category).length > 0}
                  value={form.sizes}
                  onChange={(e) => setForm({ ...form, sizes: e.target.value })}
                  placeholder="Ví dụ: 10, 12, 14 hoặc 40 cm, 45 cm"
                />
                <small>
                  Nhập kích cỡ hoặc số đo cụ thể. Phụ kiện không phân kích cỡ có
                  thể để trống
                </small>
              </label>
              {!!form.sizes.trim() && (
                <fieldset className="form-wide size-inventory-editor">
                  <legend>Tồn kho theo kích cỡ / phân loại</legend>
                  {editingId &&
                    products.find((p) => p._id === editingId)
                      ?.inventoryEstimated && (
                      <p role="status">
                        Tồn kho cũ đang tạm chia đều cho các kích cỡ. Hãy kiểm
                        kê, nhập số lượng thực tế và lưu sản phẩm
                      </p>
                    )}
                  <p>
                    Tổng tồn kho được tính từ từng kích cỡ. Kích cỡ có tồn kho
                    bằng 0 sẽ tạm hết hàng
                  </p>
                  <div>
                    {[
                      ...new Set(
                        form.sizes
                          .split(",")
                          .map((s) => s.trim())
                          .filter(Boolean),
                      ),
                    ].map((size) => (
                      <label key={size}>
                        Kích cỡ {size}
                        <input
                          aria-label={`Tồn kho kích cỡ ${size}`}
                          type="number"
                          min="0"
                          step="1"
                          required
                          value={form.sizeStocks?.[size] ?? "0"}
                          onChange={(e) =>
                            setForm({
                              ...form,
                              sizeStocks: {
                                ...form.sizeStocks,
                                [size]: e.target.value,
                              },
                            })
                          }
                        />
                      </label>
                    ))}
                  </div>
                </fieldset>
              )}
              <label className="form-wide">
                Mô tả
                <textarea
                  value={form.description}
                  onChange={(e) =>
                    setForm({ ...form, description: e.target.value })
                  }
                />
              </label>
              <label className="form-wide">
                <span>
                  <input
                    type="checkbox"
                    checked={form.engravingAllowed}
                    onChange={(e) =>
                      setForm({ ...form, engravingAllowed: e.target.checked })
                    }
                  />{" "}
                  Hỗ trợ khắc tên
                </span>
              </label>
              <label className="form-wide">
                URL hình ảnh
                <input
                  value={form.image}
                  disabled={busy}
                  onChange={(e) => {
                    setImageFile(null);
                    setForm({ ...form, image: e.target.value });
                  }}
                  placeholder="https://..."
                />
              </label>
              <div className="form-wide admin-image-upload">
                <label htmlFor="product-image-file">
                  Ảnh sản phẩm từ thiết bị
                </label>
                <input
                  ref={imageInputRef}
                  id="product-image-file"
                  type="file"
                  accept="image/jpeg,image/png,image/webp"
                  disabled={busy}
                  onChange={(event) => {
                    const file = event.target.files?.[0];
                    event.target.value = "";
                    if (!file) return;
                    if (
                      !["image/jpeg", "image/png", "image/webp"].includes(
                        file.type,
                      ) ||
                      file.size > 5 * 1024 * 1024 ||
                      !file.size
                    ) {
                      setError(
                        "Vui lòng chọn ảnh JPG, PNG hoặc WebP, dung lượng tối đa 5 MB",
                      );
                      return;
                    }
                    setError("");
                    setImageFile(file);
                  }}
                />
                <div className="admin-image-controls">
                  <button
                    type="button"
                    className="admin-secondary"
                    disabled={busy}
                    onClick={() => imageInputRef.current?.click()}
                  >
                    Chọn tệp ảnh
                  </button>
                  <span>
                    {imageFile?.name || "JPG, PNG, WebP · Tối đa 5 MB"}
                  </span>
                  {imageFile && (
                    <button
                      type="button"
                      className="admin-secondary"
                      disabled={busy}
                      onClick={() => setImageFile(null)}
                    >
                      Bỏ tệp đã chọn
                    </button>
                  )}
                </div>
                {(imagePreview || form.image) && (
                  <Image
                    className="admin-image-preview"
                    src={imagePreview || form.image}
                    alt="Xem trước ảnh sản phẩm"
                  />
                )}
                <small>
                  Ảnh được tải lên khi bạn bấm Lưu sản phẩm và dùng làm ảnh đại
                  diện
                </small>
              </div>
            </div>
            <div className="modal-footer">
              {error && (
                <p className="modal-error" role="alert">
                  {error}
                </p>
              )}
              <div className="modal-actions">
                <button
                  type="button"
                  className="admin-secondary"
                  disabled={busy}
                  onClick={() => setShowForm(false)}
                >
                  HỦY
                </button>
                <button className="admin-primary modal-submit" disabled={busy}>
                  {busy ? "ĐANG LƯU..." : "LƯU SẢN PHẨM"}
                </button>
              </div>
            </div>
          </form>
        </div>
      )}
    </main>
  );
}

function Stat({
  icon,
  label,
  value,
  note,
}: {
  icon: ReactNode;
  label: string;
  value: string;
  note: string;
}) {
  return (
    <article className="admin-stat">
      <span>{icon}</span>
      <small>{label}</small>
      <strong>{value}</strong>
      <p>{note}</p>
    </article>
  );
}
function CardTitle({
  title,
  action,
  onClick,
}: {
  title: string;
  action?: string;
  onClick?: () => void;
}) {
  return (
    <div className="admin-card-title">
      <h2>{title}</h2>
      {action && <button onClick={onClick}>{action} →</button>}
    </div>
  );
}
function OrderTable({
  orders,
  onStatus,
  updatingOrders,
}: {
  orders: Order[];
  onStatus: (
    id: string,
    status: string,
    confirmPayment?: boolean,
    detail?: string,
    balance?: { amountReceived: number; previousAmount: number | null },
  ) => void;
  updatingOrders: string[];
}) {
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [page, setPage] = useState(1);
  const size = 10;
  const pages = Math.ceil(orders.length / size);
  const current = Math.max(1, Math.min(page, pages));
  const start = (current - 1) * size;

  const selected = orders.find((order) => order._id === selectedId);
  useEffect(() => {
    if (!selectedId) return;
    const close = (event: KeyboardEvent) => {
      if (event.key === "Escape") setSelectedId(null);
    };
    window.addEventListener("keydown", close);
    return () => window.removeEventListener("keydown", close);
  }, [selectedId]);
  return (
    <>
      <div className="order-admin-table">
        <div className="table-head">
          <span>Mã đơn</span>
          <span>Khách hàng</span>
          <span>Ngày</span>
          <span>Tổng tiền</span>
          <span>Trạng thái</span>
          <span>Chi tiết</span>
        </div>
        {orders.slice(start, start + size).map((o) => (
          <div className="table-row" key={o._id}>
            <span className="admin-order-code">
              <b title={o.orderCode || o._id}>
                {o.orderCode || `#${o._id.slice(-6).toUpperCase()}`}
              </b>
            </span>
            <span className="admin-order-customer">
              <b>{o.customer?.name || "Khách hàng"}</b>
              <small>{o.customer?.email || ""}</small>
            </span>
            <span className="admin-order-date">{date(o.createdAt)}</span>
            <span className="admin-order-total">
              <b>{money(o.total)}</b>
              {o.paymentMethod === "BANK_QR" && <BalanceLabel order={o} />}
            </span>
            <span className="admin-order-actions">
              {o.isTest ? (
                <strong className={`order-status-label ${o.status}`}>
                  {ORDER_LABEL[o.status] || o.status}
                </strong>
              ) : (
                <AdminOrderStatus
                  order={o}
                  busy={updatingOrders.includes(o._id)}
                  onSave={onStatus}
                />
              )}
            </span>
            <span className="admin-order-detail-action">
              <button
                type="button"
                onClick={() => setSelectedId(o._id)}
                aria-label={`Xem chi tiết đơn ${o.orderCode || o._id}`}
              >
                Xem chi tiết
              </button>
            </span>
          </div>
        ))}
        {orders.length === 0 && <p className="admin-empty">Chưa có đơn hàng</p>}
      </div>
      <AdminPager
        label="đơn hàng"
        page={current}
        pages={pages}
        onChange={setPage}
        summary={`${start + 1}–${Math.min(start + size, orders.length)} / ${orders.length} đơn`}
      />
      {selected && (
        <OrderDetail
          order={selected}
          busy={updatingOrders.includes(selected._id)}
          onBalance={(amountReceived) =>
            onStatus(selected._id, "reconcile", false, undefined, {
              amountReceived,
              previousAmount: selected.amountReceived ?? null,
            })
          }
          onClose={() => setSelectedId(null)}
        />
      )}
    </>
  );
}

function BalanceLabel({
  order,
  amount = order.amountReceived ?? order.bankAmount,
}: {
  order: Order;
  amount?: number;
}) {
  if (amount == null)
    return order.paymentStatus === "MISMATCH" ? (
      <small>Cần đối soát</small>
    ) : null;
  const diff = amount - order.total;
  return (
    <small
      className={
        "balance-label " + (diff < 0 ? "short" : diff > 0 ? "over" : "exact")
      }
    >
      {diff < 0
        ? "Thiếu " + money(-diff)
        : diff > 0
          ? "Dư " + money(diff)
          : "Đã nhận đủ"}
    </small>
  );
}

function OrderDetail({
  order,
  onClose,
  busy,
  onBalance,
}: {
  busy: boolean;
  onBalance: (amount: number) => void;
  order: Order;
  onClose: () => void;
}) {
  const received = order.amountReceived ?? order.bankAmount;
  const [draft, setDraft] = useState(String(received ?? ""));
  const amount = Number(draft);
  const customer = order.customer;
  const address =
    customer?.address ||
    [customer?.addressLine, customer?.wardName, customer?.provinceName]
      .filter(Boolean)
      .join(", ");
  const paymentLabels: Record<string, string> = {
    UNPAID: "Chưa thanh toán",
    PENDING: "Chờ thanh toán",
    PAID: "Đã thanh toán",
    MISMATCH: "Thanh toán chưa khớp",
    REFUNDED: "Đã hoàn tiền",
  };
  return (
    <div
      className="admin-modal order-detail-overlay"
      role="dialog"
      aria-modal="true"
      aria-labelledby="order-detail-title"
      onMouseDown={(event) => {
        if (event.target === event.currentTarget) onClose();
      }}
    >
      <div className="order-detail-dialog">
        <div className="order-detail-header">
          <div>
            <span>ĐƠN HÀNG</span>
            <h2 id="order-detail-title">
              {order.orderCode || `#${order._id.slice(-6).toUpperCase()}`}
            </h2>
          </div>
          <button
            type="button"
            aria-label="Đóng chi tiết đơn hàng"
            onClick={onClose}
            autoFocus
          >
            <X size={20} />
          </button>
        </div>
        <div className="order-detail-content">
          <section className="order-detail-box">
            <h3>Thông tin đơn hàng</h3>
            <dl>
              <div>
                <dt>Ngày đặt</dt>
                <dd>{date(order.createdAt)}</dd>
              </div>
              <div>
                <dt>Trạng thái</dt>
                <dd>
                  <strong className={`order-status-label ${order.status}`}>
                    {ORDER_LABEL[order.status] || order.status}
                  </strong>
                </dd>
              </div>
              <div>
                <dt>Khách hàng</dt>
                <dd>{customer?.name || "—"}</dd>
              </div>
              <div>
                <dt>Số điện thoại</dt>
                <dd>{customer?.phone || "—"}</dd>
              </div>
              <div>
                <dt>Email</dt>
                <dd>{customer?.email || "—"}</dd>
              </div>
              <div>
                <dt>Địa chỉ nhận hàng</dt>
                <dd>{address || "—"}</dd>
              </div>
              <div>
                <dt>Thanh toán</dt>
                <dd className="order-payment-lines">
                  {!order.isTest && order.paymentMethod && (
                    <span>{paymentMethodLabel(order.paymentMethod)}</span>
                  )}
                  <span>
                    {paymentLabels[order.paymentStatus || ""] ||
                      order.paymentStatus ||
                      "—"}
                  </span>
                </dd>
              </div>
              {order.cancelReason && <p>Lý do hủy · {order.cancelReason}</p>}
              {order.refundReference && (
                <p>Mã hoàn tiền · {order.refundReference}</p>
              )}
              {customer?.note && (
                <div>
                  <dt>Ghi chú</dt>
                  <dd>{customer.note}</dd>
                </div>
              )}
            </dl>
          </section>
          <section className="order-detail-box">
            {order.paymentMethod === "BANK_QR" && !order.isTest && (
              <div className="bank-review">
                <h3>Đối soát chuyển khoản</h3>
                <p>
                  Cần thu · <b>{money(order.total)}</b>
                </p>
                {received != null && (
                  <p>
                    Thực nhận · <b>{money(received)}</b>{" "}
                    <BalanceLabel order={order} />
                  </p>
                )}
                {order.status === "pending_payment" && (
                  <>
                    <label>
                      Tổng thực nhận theo sao kê (₫)
                      <input
                        inputMode="numeric"
                        value={draft}
                        disabled={busy}
                        onChange={(e) =>
                          setDraft(
                            e.target.value.replace(/[^0-9]/g, "").slice(0, 15),
                          )
                        }
                      />
                    </label>
                    {draft && <BalanceLabel order={order} amount={amount} />}
                    <p>
                      Nhập tổng các lần chuyển sau khi trừ khoản đã hoàn. Lưu số
                      tiền không tự chuyển tiền hoặc xác nhận đơn.
                    </p>
                    {draft && amount !== order.total && (
                      <p>
                        {amount < order.total
                          ? "Liên hệ khách để bổ sung phần thiếu."
                          : "Đối chiếu với khách và hoàn phần dư trước khi xác nhận."}
                      </p>
                    )}
                    <button
                      className="ui-secondary"
                      disabled={
                        busy || !draft || amount === order.amountReceived
                      }
                      onClick={() => onBalance(amount)}
                    >
                      Lưu đối soát
                    </button>
                  </>
                )}
              </div>
            )}
            <h3>Chi tiết đơn hàng</h3>
            <div className="order-detail-items">
              {order.items?.length ? (
                order.items.map((item, index) => (
                  <article className="order-detail-item" key={index}>
                    <Image
                      src={item.image || "/placeholder.svg"}
                      alt={item.name || "Sản phẩm"}
                    />
                    <div>
                      <b>{item.name || "Sản phẩm"}</b>
                      <small>
                        {[
                          item.size && `Kích cỡ: ${item.size}`,
                          item.material,
                          item.engraving && `Khắc: ${item.engraving}`,
                        ]
                          .filter(Boolean)
                          .join(" · ")}
                      </small>
                      <small>
                        {money(item.price || 0)} × {item.quantity || 0}
                      </small>
                    </div>
                    <strong>
                      {money((item.price || 0) * (item.quantity || 0))}
                    </strong>
                  </article>
                ))
              ) : (
                <p>Không có thông tin sản phẩm.</p>
              )}
            </div>
            <dl className="order-detail-totals">
              <div>
                <dt>Tạm tính</dt>
                <dd>{money(order.subtotal || 0)}</dd>
              </div>
              <div>
                <dt>Phí giao hàng</dt>
                <dd>{money(order.shippingFee || 0)}</dd>
              </div>
              <div>
                <dt>
                  Giảm giá
                  {order.voucher?.code ? ` (${order.voucher.code})` : ""}
                </dt>
                <dd>−{money(order.discountTotal || 0)}</dd>
              </div>
              <div>
                <dt>Tổng cộng</dt>
                <dd>{money(order.total)}</dd>
              </div>
            </dl>
          </section>
        </div>
      </div>
    </div>
  );
}

function AdminOrderStatus({
  order,
  busy,
  onSave,
}: {
  order: Order;
  busy: boolean;
  onSave: (id: string, status: string, confirmPayment?: boolean) => void;
}) {
  const [nextStatus, setNextStatus] = useState(order.status);
  const [receivedPayment, setReceivedPayment] = useState(false);
  const code = order.orderCode || order._id.slice(-6).toUpperCase();
  const choices = orderTransitions[order.status] || [];
  const received = order.amountReceived ?? order.bankAmount;
  const mismatch =
    order.paymentMethod === "BANK_QR" &&
    order.status === "pending_payment" &&
    (order.paymentStatus === "MISMATCH" ||
      (received != null && received !== order.total));
  const needsPaymentConfirmation =
    order.paymentMethod === "BANK_QR" &&
    order.paymentStatus !== "PAID" &&
    nextStatus === "confirmed";
  useEffect(() => {
    setNextStatus(order.status);
    setReceivedPayment(false);
  }, [order.status, order.paymentStatus]);
  if (
    order.status === "cancelled" &&
    order.paymentMethod === "BANK_QR" &&
    order.paymentStatus === "PAID"
  )
    return (
      <div className="admin-order-status-editor">
        <strong className="order-status-label cancelled">
          {ORDER_LABEL.cancelled}
        </strong>
        <button
          className="ui-secondary"
          disabled={busy}
          onClick={() => onSave(order._id, "refund")}
        >
          Ghi nhận hoàn tiền
        </button>
      </div>
    );
  if (order.paymentStatus === "REFUNDED")
    return (
      <strong className="order-status-label refunded">Đã hoàn tiền</strong>
    );
  if (!choices.length)
    return (
      <strong className={`order-status-label ${order.status}`}>
        {ORDER_LABEL[order.status] || order.status}
      </strong>
    );
  return (
    <div className="admin-order-status-editor">
      <select
        className={`order-status ${nextStatus}`}
        value={nextStatus}
        aria-label={`Trạng thái đơn ${code}`}
        disabled={busy}
        aria-busy={busy}
        onChange={(event) => {
          setNextStatus(event.target.value);
          setReceivedPayment(false);
        }}
      >
        {Object.keys(ORDER_LABEL).map((status) => (
          <option
            key={status}
            value={status}
            disabled={
              (mismatch && status === "confirmed") ||
              (status !== order.status && !choices.includes(status))
            }
          >
            {ORDER_LABEL[status]}
          </option>
        ))}
      </select>
      {mismatch && <small className="balance-label short">Cần đối soát</small>}
      {needsPaymentConfirmation && (
        <label className="admin-payment-confirmation">
          <input
            type="checkbox"
            checked={receivedPayment}
            disabled={busy}
            onChange={(event) => setReceivedPayment(event.target.checked)}
            aria-label={`Xác nhận đã nhận đủ tiền đơn ${code}`}
          />
          <span>Đã kiểm tra và nhận đủ {money(order.total)} chuyển khoản</span>
        </label>
      )}
      <button
        type="button"
        className="admin-save-order"
        disabled={
          busy ||
          nextStatus === order.status ||
          (needsPaymentConfirmation && (mismatch || !receivedPayment))
        }
        onClick={() =>
          onSave(
            order._id,
            nextStatus,
            needsPaymentConfirmation && receivedPayment,
          )
        }
        aria-label={`Cập nhật đơn ${code}`}
      >
        {busy ? "Đang lưu…" : "Cập nhật"}
      </button>
    </div>
  );
}
