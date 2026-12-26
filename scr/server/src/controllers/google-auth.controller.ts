import { attachOrders } from "./guest.js";
import { createHash, createHmac, randomBytes } from "node:crypto";
import type { RequestHandler } from "express";
import bcrypt from "bcryptjs";
import jwt from "jsonwebtoken";
import { jwtSecret } from "../config.js";
import User from "../models/User.js";
import { authSession } from "./auth.controller.js";

const stateKey = createHmac("sha256", jwtSecret)
  .update("google-oauth")
  .digest();
const stateCookie = "mira_google_state";
const linkCookie = "mira_google_link";
const stateLifetime = 600;
const googleError = "Chưa thể đăng nhập bằng Google. Vui lòng thử lại.";

function googleConfig() {
  const clientId = process.env.GOOGLE_CLIENT_ID?.trim();
  const clientSecret = process.env.GOOGLE_CLIENT_SECRET?.trim();
  if (!clientId || !clientSecret) return null;
  let redirect: URL;
  try {
    redirect = new URL(process.env.GOOGLE_REDIRECT_URI?.trim() || "");
  } catch {
    return null;
  }
  if (redirect.pathname !== "/login") return null;
  if (
    redirect.search ||
    redirect.hash ||
    redirect.username ||
    redirect.password
  )
    return null;
  if (
    redirect.protocol !== "https:" &&
    !(
      redirect.protocol === "http:" &&
      ["localhost", "127.0.0.1"].includes(redirect.hostname)
    )
  )
    return null;
  return { clientId, clientSecret, redirect };
}

function cookieOptions(redirect: URL, action = "exchange") {
  return {
    httpOnly: true,
    secure: redirect.protocol === "https:",
    sameSite: "strict" as const,
    path: `/api/auth/google/${action}`,
  };
}

const useOriginalLogin =
  "Vui lòng dùng mật khẩu MIRA hoặc tài khoản Google đã liên kết.";

export const startGoogle: RequestHandler = (req, res) => {
  res.set("Cache-Control", "no-store");
  const config = googleConfig();
  if (!config || req.get("Origin") !== config.redirect.origin)
    return res
      .status(503)
      .json({ message: "Google chưa được bật trên địa chỉ MIRA này." });

  const state = randomBytes(32).toString("base64url");
  const verifier = randomBytes(32).toString("base64url");
  res.cookie(
    stateCookie,
    jwt.sign({ state, verifier }, stateKey, { expiresIn: stateLifetime }),
    {
      ...cookieOptions(config.redirect),
      maxAge: stateLifetime * 1000,
    },
  );

  const authorization = new URL("https://accounts.google.com/o/oauth2/v2/auth");
  authorization.search = new URLSearchParams({
    client_id: config.clientId,
    redirect_uri: config.redirect.href,
    response_type: "code",
    scope: "openid email profile",
    state,
    code_challenge: createHash("sha256").update(verifier).digest("base64url"),
    code_challenge_method: "S256",
    prompt: "select_account",
  }).toString();
  res.json({ url: authorization.href });
};

export const exchangeGoogle: RequestHandler = async (req, res) => {
  res.set("Cache-Control", "no-store");
  const config = googleConfig();
  if (!config || req.get("Origin") !== config.redirect.origin)
    return res.status(400).json({ message: googleError });

  const { state, code } = req.body;
  const signedState = req.headers.cookie?.match(
    /(?:^|;\s*)mira_google_state=([\w.-]+)/,
  )?.[1];
  const invalidState = "Phiên đăng nhập Google đã hết hạn. Vui lòng thử lại.";
  let verifier: string;
  try {
    const stored = jwt.verify(signedState || "", stateKey, {
      algorithms: ["HS256"],
    });
    if (
      typeof stored === "string" ||
      stored.state !== state ||
      typeof stored.verifier !== "string"
    )
      return res.status(400).json({ message: invalidState });
    verifier = stored.verifier;
  } catch {
    return res.status(400).json({ message: invalidState });
  }
  res.clearCookie(stateCookie, cookieOptions(config.redirect));
  if (typeof code !== "string" || !code || code.length > 2048)
    return res.status(400).json({
      message: "Bạn đã dừng đăng nhập bằng Google. Bạn có thể thử lại.",
    });

  let profile;
  try {
    const exchange = await fetch("https://oauth2.googleapis.com/token", {
      method: "POST",
      body: new URLSearchParams({
        client_id: config.clientId,
        client_secret: config.clientSecret,
        redirect_uri: config.redirect.href,
        grant_type: "authorization_code",
        code,
        code_verifier: verifier,
      }),
      redirect: "error",
      signal: AbortSignal.timeout(8000),
    });
    if (!exchange.ok) return res.status(400).json({ message: googleError });
    const { access_token: accessToken } = await exchange.json();
    if (typeof accessToken !== "string" || !accessToken)
      return res.status(502).json({ message: googleError });

    const info = await fetch(
      "https://openidconnect.googleapis.com/v1/userinfo",
      {
        headers: { Authorization: `Bearer ${accessToken}` },
        redirect: "error",
        signal: AbortSignal.timeout(8000),
      },
    );
    if (!info.ok) return res.status(502).json({ message: googleError });
    profile = await info.json();
  } catch {
    return res.status(502).json({ message: googleError });
  }

  const email =
    typeof profile?.email === "string"
      ? profile.email.trim().toLowerCase()
      : "";
  const googleSubject = profile?.sub;
  if (
    typeof googleSubject !== "string" ||
    !googleSubject ||
    profile.email_verified !== true ||
    !/^\S+@\S+\.\S+$/.test(email)
  )
    return res
      .status(400)
      .json({ message: "Google chưa xác minh địa chỉ email này." });

  let user = await User.findOne({ googleSubject });
  if (!user) {
    const name = typeof profile.name === "string" ? profile.name.trim() : "";
    let existing = await User.findOne({ email }).select("+googleSubject");
    if (!existing) {
      try {
        user = await User.create({
          name: name || email.split("@")[0],
          email,
          googleSubject,
        });
      } catch (error) {
        if (!(
          error instanceof Error &&
          "code" in error &&
          error.code === 11000
        ))
          throw error;
        user = await User.findOne({ googleSubject });
        if (!user)
          existing = await User.findOne({ email }).select("+googleSubject");
        if (!user && !existing) throw error;
      }
    }
    if (existing) {
      if (existing.googleSubject === googleSubject) {
        user = existing;
      } else {
        if (
          existing.locked ||
          existing.role !== "customer" ||
          existing.googleSubject ||
          !existing.password
        )
          return res.status(403).json({ message: useOriginalLogin });
        // MIRA email registration does not verify ownership. Confirm control of
        // the existing MIRA account before adding another way to sign in.
        const challenge = randomBytes(32).toString("base64url");
        res.cookie(
          linkCookie,
          jwt.sign({ sub: existing.id, googleSubject, challenge }, stateKey, {
            audience: "google-link",
            expiresIn: stateLifetime,
          }),
          {
            ...cookieOptions(config.redirect, "link"),
            maxAge: stateLifetime * 1000,
          },
        );
        return res.json({ link: { email, challenge } });
      }
    }
  }

  if (user?.locked)
    return res
      .status(403)
      .json({ message: "Tài khoản đã bị khóa. Vui lòng liên hệ MIRA." });
  if (user?.role !== "customer")
    return res
      .status(403)
      .json({ message: "Vui lòng dùng mật khẩu cho tài khoản quản trị." });
  await attachOrders(user.id, user.email);
  res.json(authSession(user));
};

export const linkGoogle: RequestHandler = async (req, res) => {
  res.set("Cache-Control", "no-store");
  const config = googleConfig();
  if (!config || req.get("Origin") !== config.redirect.origin)
    return res.status(400).json({ message: googleError });

  const signedLink = req.headers.cookie?.match(
    /(?:^|;\s*)mira_google_link=([\w.-]+)/,
  )?.[1];
  const expired =
    "Phiên liên kết đã hết hạn. Vui lòng chọn Tiếp tục với Google để thử lại.";
  let id: string, googleSubject: string;
  try {
    const link = jwt.verify(signedLink || "", stateKey, {
      algorithms: ["HS256"],
      audience: "google-link",
    });
    if (
      typeof link === "string" ||
      typeof link.sub !== "string" ||
      typeof link.googleSubject !== "string" ||
      typeof link.challenge !== "string" ||
      link.challenge !== req.body.challenge
    )
      return res.status(400).json({ message: expired });
    id = link.sub;
    googleSubject = link.googleSubject;
  } catch {
    return res.status(400).json({ message: expired });
  }

  const user = await User.findById(id).select("+googleSubject");
  if (
    !user?.password ||
    user.locked ||
    user.role !== "customer" ||
    (user.googleSubject && user.googleSubject !== googleSubject)
  )
    return res.status(403).json({ message: useOriginalLogin });
  const { password } = req.body;
  if (
    typeof password !== "string" ||
    password.length > 72 ||
    !(await bcrypt.compare(password, user.password))
  )
    return res
      .status(400)
      .json({ message: "Mật khẩu MIRA không đúng. Vui lòng thử lại." });

  // Include the password hash and provider binding in the update filter so a
  // concurrent password or account change cannot authorize a stale link.
  try {
    const linked = await User.findOneAndUpdate(
      {
        _id: id,
        role: "customer",
        locked: { $ne: true },
        password: user.password,
        $or: [{ googleSubject: null }, { googleSubject }],
      },
      { $set: { googleSubject } },
      { new: true },
    );
    if (!linked) return res.status(403).json({ message: useOriginalLogin });
    res.clearCookie(linkCookie, cookieOptions(config.redirect, "link"));
    await attachOrders(linked.id, linked.email);
    res.json(authSession(linked));
  } catch (error) {
    if (!(error instanceof Error && "code" in error && error.code === 11000))
      throw error;
    res.status(403).json({ message: useOriginalLogin });
  }
};
