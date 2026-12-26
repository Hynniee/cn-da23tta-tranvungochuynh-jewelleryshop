import { config } from "dotenv";
import { fileURLToPath } from "node:url";

// Match the collection namespace used by the configured database, including
// when a seed command is started from the repository root.
const local: Record<string, string> = {};
if (!process.env.SHOWCASE_STORAGE_PREFIX)
  config({
    processEnv: local,
    path: fileURLToPath(new URL("../.env", import.meta.url)),
    quiet: true,
  });
const prefix =
  process.env.SHOWCASE_STORAGE_PREFIX ||
  local.SHOWCASE_STORAGE_PREFIX ||
  "showcase";
if (!/^[a-z][a-z0-9_]{1,31}$/.test(prefix))
  throw new Error("Invalid showcase storage prefix");
export const storage = {
  flag: prefix,
  login: prefix + "Login",
  profiles: prefix + "_users",
  orders: prefix + "_orders",
  reviews: prefix + "_reviews",
};
