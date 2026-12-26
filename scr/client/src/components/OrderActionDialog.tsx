import { useEffect, useRef, useState } from "react";
import { X, ReceiptText, PackageX } from "lucide-react";

export default function OrderActionDialog({
  code,
  admin = false,
  refund = false,
  onClose,
  onConfirm,
}: {
  code: string;
  admin?: boolean;
  refund?: boolean;
  onClose: () => void;
  onConfirm: (text: string) => void;
}) {
  const dialog = useRef<HTMLDialogElement>(null);
  const [text, setText] = useState("");
  useEffect(() => {
    const modal = dialog.current!;
    modal.showModal();
    return () => modal.close();
  }, []);
  const suggestions = admin
    ? ["Hết hàng", "Khách yêu cầu hủy", "Không liên hệ được với khách"]
    : ["Muốn đổi sản phẩm", "Cần sửa địa chỉ", "Đặt nhầm đơn"];
  const title = refund ? "Ghi nhận hoàn tiền" : "Xác nhận hủy đơn";
  const max = refund ? 120 : 300;
  return (
    <dialog
      className="order-action-dialog"
      ref={dialog}
      aria-labelledby="order-action-title"
      onCancel={onClose}
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <form
        onSubmit={(e) => {
          e.preventDefault();
          onConfirm(text.trim());
        }}
      >
        <div className="order-action-head">
          {refund ? <ReceiptText size={23} /> : <PackageX size={23} />}
          <span>Đơn hàng · {code}</span>
          <button type="button" aria-label="Đóng" onClick={onClose}>
            <X size={19} />
          </button>
        </div>
        <h2 id="order-action-title">{title}</h2>
        <p>
          {refund
            ? "Chỉ xác nhận khi bạn đã chuyển tiền lại cho khách. Thao tác này chỉ lưu mã giao dịch."
            : admin
              ? "Khách hàng sẽ thấy lý do này trong chi tiết đơn. Bạn không thể khôi phục đơn sau khi hủy."
              : "Sau khi hủy, bạn cần đặt lại nếu vẫn muốn mua sản phẩm."}
        </p>
        {!refund && (
          <div className="order-reasons">
            {suggestions.map((reason) => (
              <button
                key={reason}
                type="button"
                aria-pressed={text === reason}
                onClick={() => setText(text === reason ? "" : reason)}
              >
                {reason}
              </button>
            ))}
          </div>
        )}
        <label htmlFor="order-reason">
          {refund
            ? "Mã giao dịch hoàn tiền"
            : admin
              ? "Lý do hủy đơn"
              : "Lý do hủy đơn (không bắt buộc)"}
        </label>
        <textarea
          id="order-reason"
          rows={refund ? 2 : 3}
          placeholder={
            refund
              ? "Nhập mã giao dịch"
              : "Chọn một lý do ở trên hoặc nhập nội dung…"
          }
          maxLength={max}
          value={text}
          onChange={(e) => setText(e.target.value)}
        />
        <small>
          {text.length}/{max}
        </small>
        <footer>
          <button type="button" onClick={onClose}>
            {refund ? "Quay lại" : "Giữ đơn hàng"}
          </button>
          <button
            type="submit"
            disabled={refund ? text.trim().length < 3 : admin && !text.trim()}
          >
            {title}
          </button>
        </footer>
      </form>
    </dialog>
  );
}
