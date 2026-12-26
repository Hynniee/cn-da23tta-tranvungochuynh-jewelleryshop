import OrderProgress from "../components/OrderProgress";
import { useEffect, useState } from "react";
import { Link, useSearchParams } from "react-router-dom";
import { request, token } from "../lib/api";
import { orderLabels, paymentMethodLabel } from "../lib/commerce";
export function rememberOrder(id: string, orderCode: string, phone: string) {
  try {
    sessionStorage.setItem(
      "tracking." + id,
      JSON.stringify({ orderCode, phone }),
    );
  } catch {}
}
export function credentials(id: string) {
  try {
    return sessionStorage.getItem("tracking." + id) || undefined;
  } catch {
    return undefined;
  }
}
export default function Tracking() {
  const [params] = useSearchParams();
  const id = params.get("order") || "";
  const [fields, setFields] = useState({ email: "", phone: "" });
  const [orders, setOrders] = useState<any[]>([]);
  const [next, setNext] = useState<string | null>(null);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  async function find(before?: string, receipt?: string) {
    setBusy(true);
    setError("");
    if (!before) {
      setOrders([]);
      setNext(null);
    }
    try {
      const data = await request("/orders/lookup", {
        method: "POST",
        body: receipt || JSON.stringify({ ...fields, before }),
      });
      if (receipt) {
        setOrders([data]);
      } else {
        for (const order of data.orders)
          rememberOrder(order._id, order.orderCode, fields.phone);
        setOrders((previous) =>
          before ? [...previous, ...data.orders] : data.orders,
        );
        setNext(data.next);
      }
    } catch (e: any) {
      setError(e.message);
    } finally {
      setBusy(false);
    }
  }
  useEffect(() => {
    const proof = id && credentials(id);
    if (proof) void find(undefined, proof);
  }, [id]);
  return (
    <main className="mira-panel">
      <h1>Tra cứu đơn hàng</h1>
      <p>
        Nhập email và số điện thoại nhận hàng để tra các đơn cùng thông tin.
      </p>
      <Link className="ui-secondary" to="/account?tab=orders">
        {token()
          ? "Xem toàn bộ đơn của tôi"
          : "Đăng nhập để xem lịch sử đơn hàng"}
      </Link>
      <form
        onSubmit={(e) => {
          e.preventDefault();
          void find();
        }}
      >
        <label>
          Email đặt hàng
          <input
            required
            type="email"
            autoComplete="email"
            disabled={busy}
            placeholder="ban@example.com"
            value={fields.email}
            onChange={(e) => {
              setNext(null);
              setFields({ ...fields, email: e.target.value });
            }}
          />
        </label>
        <label>
          Số điện thoại nhận hàng
          <input
            type="tel"
            autoComplete="tel"
            disabled={busy}
            required
            pattern="0[0-9]{9}"
            maxLength={10}
            value={fields.phone}
            onChange={(e) => {
              setNext(null);
              setFields({
                ...fields,
                phone: e.target.value.replace(/[^0-9]/g, "").slice(0, 10),
              });
            }}
          />
        </label>
        <button className="ui-primary" disabled={busy}>
          {busy ? "Đang tra cứu…" : "Tra cứu"}
        </button>
      </form>
      {error && <p role="alert">{error}</p>}
      {orders.map((order, index) => (
        <section className="lookup-order" key={order._id} aria-live="polite">
          <span className="lookup-number">Đơn {index + 1}</span>
          <h2>{order.orderCode}</h2>
          <p>
            Ngày đặt {new Date(order.createdAt).toLocaleDateString("vi-VN")}
          </p>
          <strong>
            {orderLabels[order.status] || order.status} ·{" "}
            {(
              {
                PAID: "Đã thanh toán",
                PENDING: "Chờ xác nhận chuyển khoản",
                MISMATCH: "Cần đối soát",
                REFUNDED: "Đã hoàn tiền",
              } as Record<string, string>
            )[order.paymentStatus] || "Chưa thanh toán"}
          </strong>
          <p>
            Phương thức thanh toán · {paymentMethodLabel(order.paymentMethod)}
          </p>
          <OrderProgress
            status={order.status}
            paymentStatus={order.paymentStatus}
          />
          {order.items.map((i: any, k: number) => (
            <p key={k}>
              {i.name} {i.size && " · " + i.size} × {i.quantity}
            </p>
          ))}
          <h3>Tổng cộng {order.total.toLocaleString("vi-VN")}₫</h3>
          {order.status === "pending_payment" &&
            order.paymentStatus === "PENDING" && (
              <Link
                className="ui-secondary"
                to={"/checkout?order=" + order._id}
              >
                Mở lại mã QR
              </Link>
            )}
        </section>
      ))}
      {next && (
        <button
          className="ui-secondary"
          disabled={busy}
          onClick={() => void find(next)}
        >
          Xem thêm đơn hàng
        </button>
      )}
    </main>
  );
}
export function ClaimOrders({
  email,
  refresh,
  appointments = false,
}: {
  email: string;
  refresh: () => void;
  appointments?: boolean;
}) {
  const [code, setCode] = useState(""),
    [message, setMessage] = useState(""),
    [busy, setBusy] = useState(false);
  const [retryAt, setRetryAt] = useState(0);
  const [remaining, setRemaining] = useState(0);
  useEffect(() => {
    if (!retryAt) return;
    const tick = () => {
      const seconds = Math.max(0, Math.ceil((retryAt - Date.now()) / 1000));
      setRemaining(seconds);
      if (!seconds) setRetryAt(0);
    };
    tick();
    const timer = window.setInterval(tick, 1000);
    return () => window.clearInterval(timer);
  }, [retryAt]);
  async function submit(verify: boolean) {
    if (busy || (!verify && remaining)) return;
    setBusy(true);
    setMessage(verify ? "Đang xác minh…" : "Đang gửi mã đến email tài khoản…");
    try {
      const result = await request("/orders/claim", {
        method: "POST",
        body: JSON.stringify(
          verify ? { code, appointments } : { appointments },
        ),
      });
      setMessage(
        verify
          ? result.message
          : "Máy chủ thư đã tiếp nhận yêu cầu. Mã có hiệu lực 10 phút. Nếu chưa thấy thư, hãy kiểm tra mục Thư rác.",
      );
      if (!verify) {
        setCode("");
        setRetryAt(Date.now() + 60000);
      } else {
        setRetryAt(0);
        setRemaining(0);
        setCode("");
        refresh();
      }
    } catch (e: any) {
      setMessage(e.message);
    } finally {
      setBusy(false);
    }
  }
  return (
    <details
      className="claim-orders"
      open={new URLSearchParams(location.search).has("claim")}
    >
      <summary>
        {appointments
          ? "Tìm lịch hẹn cũ bằng email tài khoản"
          : "Liên kết đơn đã mua bằng email này"}
      </summary>
      <p>
        {appointments
          ? "Xác minh email để lấy lại lịch đã đặt trước đây hoặc khi chưa đăng nhập."
          : "Xác minh email tài khoản để thêm các đơn mua khi chưa đăng nhập."}
      </p>
      <p>
        Email nhận mã · <strong>{email}</strong>
      </p>
      <div className="claim-controls">
        <button
          className="ui-secondary"
          disabled={busy || remaining > 0}
          onClick={() => submit(false)}
        >
          {remaining ? `Gửi lại sau ${remaining}s` : "Gửi mã xác minh"}
        </button>
        <input
          placeholder="Mã 6 số"
          aria-label="Mã xác minh"
          inputMode="numeric"
          maxLength={6}
          value={code}
          autoComplete="one-time-code"
          onChange={(e) =>
            setCode(e.target.value.replace(/\D/g, "").slice(0, 6))
          }
        />
        <button
          className="ui-primary"
          disabled={busy || !/^\d{6}$/.test(code)}
          onClick={() => submit(true)}
        >
          Liên kết
        </button>
      </div>
      <p role="status">{message}</p>
      {!appointments && (
        <Link to="/track">Tra cứu đơn bằng email và số điện thoại →</Link>
      )}
    </details>
  );
}
