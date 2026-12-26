import { listMembers, updateProgram } from "../services/membership-program.js";
import { Router } from "express";
import User from "../models/User.js";
import { audit } from "../services/audit.service.js";
import { auth, admin, allow, type AuthRequest } from "../middleware/auth.js";
import {
  requireDatabase,
  requireWritableDatabase,
} from "../middleware/database.js";
import {
  listCustomers,
  customerDetail,
  updateCustomer,
} from "../controllers/customers.controller.js";
const router = Router();
router.use(requireDatabase, auth, admin);
router.get("/", listCustomers);
router.get("/membership", listMembers);
router.put("/membership", requireWritableDatabase, updateProgram);
router.get("/:id", customerDetail);
router.patch(
  "/:id/lock",
  allow("admin"),
  requireWritableDatabase,
  async (req, res) => {
    const { locked } = req.body;
    if (
      typeof req.params.id !== "string" ||
      !/^[a-f0-9]{24}$/i.test(req.params.id) ||
      typeof locked !== "boolean"
    )
      return res.status(400).json({ message: "Yêu cầu không hợp lệ" });
    const updated = await User.findOneAndUpdate(
      {
        _id: req.params.id,
        role: "customer",
        locked: locked ? { $ne: true } : true,
      },
      { $set: { locked }, $inc: { sessionVersion: 1 } },
      { new: true },
    ).select("locked");
    if (!updated)
      return res
        .status(409)
        .json({
          message:
            "Tài khoản không còn phù hợp với thao tác này. Vui lòng tải lại hồ sơ.",
        });
    await audit(
      (req as AuthRequest).user?.id,
      locked ? "LOCK_CUSTOMER" : "UNLOCK_CUSTOMER",
      "User",
      updated.id,
      { locked: !locked },
      { locked },
      req.ip,
    );
    res.json(updated);
  },
);
router.patch("/:id", requireWritableDatabase, updateCustomer);
export default router;
