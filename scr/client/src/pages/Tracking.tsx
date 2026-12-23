import OrderProgress from "../components/OrderProgress";
import { useEffect, useState } from "react";
import { Link, useSearchParams } from "react-router-dom";
import { request } from "../lib/api";
import { orderLabels } from "../lib/commerce";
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
  const [fields, setFields] = useState(() =>
    JSON.parse(credentials(id) || '{"phone":"","orderCode":""}'),
  );
  const [order, setOrder] = useState<any>(null),
    [error, setError] = useState(""),
    [busy, setBusy] = useState(false);
  async function find() {
    setBusy(true);
    setError("");
    setOrder(null);
    try {
      const data = await request("/orders/lookup", {
        method: "POST",
        body: JSON.stringify(fields),
      });
      setOrder(data);
      rememberOrder(data._id, data.orderCode, fields.phone);
    } catch (e: any) {
      setError(e.message);
    } finally {
      setBusy(false);
    }
  }
  useEffect(() => {
    if (id && credentials(id)) void find();
  }, [id]);
  return (
    <main className="mira-panel">
      <h1>Tra cứu đơn hàng</h1>
      <form
        onSubmit={(e) => {
          e.preventDefault();
          void find();
        }}
      >
        <label>
          Mã đơn hàng
          <input
            required
            placeholder="MIRA…"
            value={fields.orderCode}
            onChange={(e) =>
              setFields({ ...fields, orderCode: e.target.value })
            }
          />
        </label>
        <label>
          Số điện thoại nhận hàng
          <input
            type="tel"
            required
            pattern="0[0-9]{9}"
            maxLength={10}
            value={fields.phone}
            onChange={(e) =>
              setFields({
                ...fields,
                phone: e.target.value.replace(/[^0-9]/g, "").slice(0, 10),
              })
            }
          />
        </label>
        <button className="ui-primary" disabled={busy}>
          {busy ? "Đang tra cứu…" : "Tra cứu"}
        </button>
      </form>
      {error && <p role="alert">{error}</p>}
      {order && (
        <section aria-live="polite">
          <h2>{order.orderCode}</h2>
          <p>Hãy lưu mã này để tra cứu lần sau.</p>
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
      )}
    </main>
  );
}
export function ClaimOrders({ refresh }: { refresh: () => void }) {
  const [code, setCode] = useState(""),
    [message, setMessage] = useState(""),
    [busy, setBusy] = useState(false);
  async function submit(verify: boolean) {
    setBusy(true);
    try {
      const result = await request("/orders/claim", {
        method: "POST",
        body: JSON.stringify(verify ? { code } : {}),
      });
      setMessage(result.message);
      if (verify) {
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
      <summary>Liên kết đơn đã mua bằng email này</summary>
      <p>Xác minh email tài khoản để thêm các đơn mua khi chưa đăng nhập.</p>
      <button
        className="ui-secondary"
        disabled={busy}
        onClick={() => submit(false)}
      >
        Gửi mã xác minh
      </button>
      <input
        placeholder="Mã 6 số"
        aria-label="Mã xác minh"
        inputMode="numeric"
        maxLength={6}
        value={code}
        onChange={(e) => setCode(e.target.value)}
      />
      <button
        className="ui-primary"
        disabled={busy || code.length !== 6}
        onClick={() => submit(true)}
      >
        Liên kết
      </button>
      <p role="status">{message}</p>
    </details>
  );
}
