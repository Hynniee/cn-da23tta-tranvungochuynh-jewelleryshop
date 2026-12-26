import { createMailTransport, mailConfigured } from "./mail.service.js";
export const otpConfigured = () =>
  Boolean(process.env.MIRA_OTP_KEY || mailConfigured());
export async function sendOtp(
  email: string,
  code: string,
  purpose: "reset" | "claim",
) {
  const key = process.env.MIRA_OTP_KEY;
  if (key) {
    const res = await fetch(
      "https://mira-jewelry.netlify.app/.netlify/functions/mira-otp",
      {
        method: "POST",
        redirect: "error",
        headers: {
          "Content-Type": "application/json",
          Authorization: "Bearer " + key,
        },
        body: JSON.stringify({ email, code, purpose }),
        signal: AbortSignal.timeout(18000),
      },
    );
    if (res.status !== 204) throw new Error("OTP delivery unavailable");
    return;
  }
  const info = await createMailTransport().sendMail({
    from: process.env.MAIL_FROM,
    to: { name: "", address: email },
    subject:
      purpose === "claim" ? "Xác minh email tài khoản MIRA" : "Đặt lại mật khẩu MIRA",
    text:
      (purpose === "claim"
        ? "Mã xác minh của bạn là "
        : "Mã đặt lại mật khẩu của bạn là ") +
      code +
      ". Mã có hiệu lực 10 phút. Không chia sẻ mã này.",
  });
  if (!info.accepted.length) throw new Error("OTP delivery failed");
}
