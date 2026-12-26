import { timingSafeEqual } from "node:crypto";
import nodemailer from "nodemailer";
export default async function handler(request) {
  const key = process.env.MIRA_OTP_KEY;
  const token = Buffer.from(request.headers.get("authorization") || "");
  const expected = Buffer.from("Bearer " + key);
  if (
    request.method !== "POST" ||
    !key ||
    key.length < 32 ||
    token.length !== expected.length ||
    !timingSafeEqual(token, expected)
  )
    return new Response(null, { status: 403 });
  const body = await request.json().catch(() => null);
  const { email, code, purpose } = body || {};
  if (
    typeof email !== "string" ||
    email.length > 254 ||
    !/^[^@,;<>\s]+@[^@,;<>\s]+\.[^@,;<>\s]+$/.test(email) ||
    typeof code !== "string" ||
    !/^\d{6}$/.test(code) ||
    !["reset", "claim"].includes(purpose)
  )
    return new Response(null, { status: 400 });
  const transport = nodemailer.createTransport({
    host: process.env.OTP_SMTP_HOST,
    port: Number(process.env.OTP_SMTP_PORT),
    secure: process.env.OTP_SMTP_SECURE === "true",
    auth: { user: process.env.OTP_SMTP_USER, pass: process.env.OTP_SMTP_PASS },
    connectionTimeout: 6000,
    greetingTimeout: 5000,
    socketTimeout: 8000,
    disableFileAccess: true,
    disableUrlAccess: true,
  });
  try {
    const info = await transport.sendMail({
      from: process.env.OTP_MAIL_FROM,
      to: { name: "", address: email },
      subject:
        purpose === "claim"
          ? "Xác minh email tài khoản MIRA"
          : "Đặt lại mật khẩu MIRA",
      text:
        "Mã xác minh MIRA của bạn là " +
        code +
        ". Mã có hiệu lực 10 phút. Không chia sẻ mã này.",
    });
    return new Response(null, { status: info.accepted.length ? 204 : 502 });
  } catch {
    return new Response(null, { status: 502 });
  }
}
