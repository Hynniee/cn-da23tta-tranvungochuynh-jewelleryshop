import { Router } from "express";
import { claim, lookup } from "../controllers/guest.js";
import { auth, admin, optionalAuth } from "../middleware/auth.js";
import {
  requireDatabase,
  requireWritableDatabase,
} from "../middleware/database.js";
import * as controller from "../controllers/orders.controller.js";

const r = Router();
r.use(requireDatabase);
r.post("/lookup", optionalAuth, lookup);
r.post(
  "/",
  (req, res, next) =>
    req.headers.authorization ? auth(req, res, next) : next(),
  requireWritableDatabase,
  controller.createOrder,
);
r.use(auth);
r.post("/claim", requireWritableDatabase, claim);
r.get("/mine", controller.listMyOrders);
r.get("/", admin, controller.listOrders);
r.get("/:id", controller.getMyOrder);
r.patch("/:id/refund", admin, requireWritableDatabase, controller.recordRefund);
r.patch("/:id/status", admin, requireWritableDatabase, controller.updateStatus);
r.patch("/:id/cancel", requireWritableDatabase, controller.updateStatus);
export default r;
