export default function OrderProgress({
  status,
  paymentStatus,
}: {
  status: string;
  paymentStatus?: string;
}) {
  if (status === "cancelled")
    return (
      <p className="cancel-path">
        Đã hủy đơn
        {paymentStatus === "PAID"
          ? " · Chờ hoàn tiền"
          : paymentStatus === "REFUNDED"
            ? " · Đã hoàn tiền"
            : ""}
      </p>
    );
  const steps = [
    ["pending", status === "pending_payment" ? "Chờ thanh toán" : "Đặt hàng"],
    ["confirmed", "Xác nhận"],
    ["shipping", "Đang giao"],
    ["delivered", "Đã giao"],
    ["completed", "Hoàn tất"],
  ];
  const current = Math.max(
    0,
    steps.findIndex(([key]) => key === status),
  );
  return (
    <ol className="order-path" aria-label="Tiến độ đơn hàng">
      {steps.map(([key, label], i) => (
        <li
          key={key}
          aria-current={i === current ? "step" : undefined}
          className={i <= current ? "reached" : ""}
        >
          <span>{i < current ? "✓" : i + 1}</span>
          {label}
        </li>
      ))}
    </ol>
  );
}
