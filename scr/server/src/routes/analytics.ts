import { requireDatabase } from "../middleware/database.js";
import { Router } from "express";
import { auth, allow } from "../middleware/auth.js";
import * as controller from "../controllers/analytics.controller.js";

const r = Router();
r.use(requireDatabase);
r.get("/", auth, allow("admin", "manager"), controller.getAnalytics);
r.get(
  "/retail",
  auth,
  allow("admin", "manager"),
  controller.getRetailAnalytics,
);
export default r;
