import { Router } from "express";
import { auth, optionalAuth } from "../middleware/auth.js";
import {
  requireDatabase,
  requireWritableDatabase,
} from "../middleware/database.js";
import * as controller from "../controllers/appointments.controller.js";

const router = Router();
router.use((_req, res, next) => {
  res.set("Cache-Control", "private, no-store");
  next();
});
router.use(requireDatabase);
router.post("/", optionalAuth, controller.createAppointment);
router.get("/mine", auth, controller.mine);
router.patch("/mine/:code", auth, requireWritableDatabase, controller.change);
router.delete("/mine/:code", auth, requireWritableDatabase, controller.change);
router.get("/:code", controller.getAppointment);
router.post("/:code/email", controller.resendConfirmation);
export default router;
