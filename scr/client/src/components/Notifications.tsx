import { useEffect, useState, useRef } from "react";
import { CheckCircle2, Info, X } from "lucide-react";
import {
  NOTIFICATION_DURATION,
  NOTIFICATION_EVENT,
  type Notification,
} from "../lib/notifications";

export default function Notifications() {
  const [notice, setNotice] = useState<(Notification & { id: number }) | null>(
    null,
  );
  const timer = useRef<number | undefined>(undefined);
  function dismiss(notification: Notification) {
    window.clearTimeout(timer.current);
    setNotice(null);
    notification.onDismiss?.();
  }
  useEffect(() => {
    let id = 0;
    const show = (event: Event) => {
      const notification = (event as CustomEvent<Notification>).detail;
      window.clearTimeout(timer.current);
      setNotice({ ...notification, id: ++id });
      timer.current = window.setTimeout(
        () => dismiss(notification),
        NOTIFICATION_DURATION,
      );
    };
    window.addEventListener(NOTIFICATION_EVENT, show);
    return () => {
      window.clearTimeout(timer.current);
      window.removeEventListener(NOTIFICATION_EVENT, show);
    };
  }, []);

  return (
    <div
      className="notification-region"
      role="status"
      aria-live="polite"
      aria-atomic="true"
    >
      {notice && (
        <div className={`action-notification ${notice.kind}`} key={notice.id}>
          {notice.kind === "success" ? (
            <CheckCircle2 size={22} aria-hidden="true" />
          ) : (
            <Info size={22} aria-hidden="true" />
          )}
          <p>{notice.message}</p>
          <button
            type="button"
            aria-label="Đóng thông báo"
            onClick={() => dismiss(notice)}
          >
            <X size={18} aria-hidden="true" />
          </button>
        </div>
      )}
    </div>
  );
}
