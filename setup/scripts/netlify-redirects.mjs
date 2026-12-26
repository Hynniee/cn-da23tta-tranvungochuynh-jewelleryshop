import { writeFileSync } from "node:fs";

const api = new URL(process.env.RENDER_API_URL);
if (
  api.protocol !== "https:" ||
  !api.hostname.endsWith(".onrender.com") ||
  api.username || api.password || api.port || api.pathname !== "/" ||
  api.search || api.hash
) {
  throw new Error("RENDER_API_URL must be the HTTPS origin of the Render service");
}

writeFileSync(
  new URL("../../scr/client/dist/_redirects", import.meta.url),
  `/api/*  ${api.origin}/api/:splat  200\n/*  /index.html  200\n`,
);
