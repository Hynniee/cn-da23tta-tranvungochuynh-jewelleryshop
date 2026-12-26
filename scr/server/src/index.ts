import { deliverMembershipMail } from "./services/membership.service.js";
import "dotenv/config";
import mongoose from "mongoose";
import dns from "node:dns";
import app from "./app.js";
import { deliverWelcomeVouchers } from "./services/newsletter-welcome.service.js";
import { deliverPromotionNewsletters } from "./services/promotion-newsletter.service.js";

const port = Number(process.env.PORT || 5000);
const uri = process.env.MONGO_URI || "";
const dnsServers = process.env.MONGO_DNS_SERVERS?.split(",")
  .map((s) => s.trim())
  .filter(Boolean);
if (dnsServers?.length) dns.promises.setServers(dnsServers);
const hasRealMongo =
  uri.startsWith("mongodb") &&
  !uri.includes("CLUSTER.mongodb.net") &&
  !uri.includes("<");
const server = app.listen(port, "0.0.0.0");
const newsletterTimer = setInterval(() => {
  void deliverMembershipMail();
  void deliverWelcomeVouchers();
  void deliverPromotionNewsletters();
}, 60_000);
newsletterTimer.unref();
server.on("close", () => clearInterval(newsletterTimer));
server.on("listening", () => {
  console.log(`MIRA API :${port}`);
  if (!hasRealMongo)
    console.error(
      "Chưa cấu hình MONGO_URI hợp lệ. Không có dữ liệu mẫu thay thế.",
    );
  if (hasRealMongo) void connectDatabase();
});
server.on("error", (error: NodeJS.ErrnoException) => {
  console.error(
    error.code === "EADDRINUSE"
      ? `Cổng ${port} đang được sử dụng. Chạy npm run dev từ thư mục gốc để tự chọn cổng trống và cấu hình proxy.`
      : `Không thể khởi động API: ${error.message}`,
  );
  process.exitCode = 1;
});
async function connectDatabase() {
  try {
    await mongoose.connect(uri, {
      serverSelectionTimeoutMS: 15000,
      readPreference:
        process.env.MONGO_READ_PREFERENCE === "primaryPreferred"
          ? "primaryPreferred"
          : "primary",
    });
    console.log(`MongoDB connected: ${mongoose.connection.name}`);
  } catch {
    console.error("Chưa kết nối được MongoDB. Sẽ thử lại sau 5 giây.");
    const retry = setTimeout(() => {
      if (server.listening) void connectDatabase();
    }, 5000);
    retry.unref();
  }
}
