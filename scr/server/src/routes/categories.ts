import { Router } from "express";
import { auth, admin, type AuthRequest } from "../middleware/auth.js";
import { requireWritableDatabase } from "../middleware/database.js";
import Product from "../models/Product.js";
import Category, { categoryList, isStandard } from "../models/Category.js";
import { audit } from "../services/audit.service.js";

const router = Router();
const normalize = (value: string) =>
  value.normalize("NFC").toLocaleLowerCase("vi-VN");
router.get("/", async (_req, res) => {
  res.json(await categoryList());
});
router.use(auth, admin, requireWritableDatabase);
router.post("/", save);
router.patch("/:key", save);
async function save(req: AuthRequest, res: import("express").Response) {
  const rows = await categoryList();
  const create = req.method === "POST";
  const before = create
    ? undefined
    : rows.find((row) => row.key === req.params.key);
  if (!create && !before)
    return res.status(404).json({ message: "Không tìm thấy danh mục." });
  const raw = req.body.name === undefined ? before?.name : req.body.name;
  const name =
    typeof raw === "string"
      ? raw.normalize("NFC").trim().replace(/\s+/g, " ")
      : "";
  if (
    !name ||
    name.length > 80 ||
    !/[\p{L}\p{N}]/u.test(name) ||
    /[.$/\\<>]/.test(name) ||
    ["constructor", "prototype", "__proto__"].includes(normalize(name))
  )
    return res
      .status(400)
      .json({
        message:
          "Nhập tên danh mục hợp lệ, tối đa 80 ký tự. Không dùng dấu chấm, dấu gạch chéo hoặc ký tự $ < >.",
      });
  const key = before?.key ?? name;
  const normalized = normalize(name);
  if (
    rows.some(
      (row) =>
        (create || row.key !== key) &&
        [normalize(row.name), normalize(row.key)].includes(normalized),
    )
  )
    return res.status(409).json({ message: "Tên danh mục đã tồn tại." });
  if (req.body.visible !== undefined && typeof req.body.visible !== "boolean")
    return res.status(400).json({ message: "Trạng thái không hợp lệ." });
  const visible = req.body.visible ?? before?.visible ?? true;
  const data = { key, name, normalized, visible };
  const row = create
    ? await Category.create(data)
    : await Category.findOneAndUpdate(
        { key },
        { $set: data },
        { new: true, upsert: isStandard(key), runValidators: true },
      );
  if (!row)
    return res.status(404).json({ message: "Không tìm thấy danh mục." });
  await audit(
    req.user?.id,
    create ? "CREATE_CATEGORY" : "UPDATE_CATEGORY",
    "Category",
    key,
    before ?? null,
    data,
    req.ip,
  );
  res
    .status(create ? 201 : 200)
    .json({ key, name, visible, standard: isStandard(key) });
}
router.delete("/:key", async (req: AuthRequest, res) => {
  const key = String(req.params.key);
  if (isStandard(key))
    return res
      .status(409)
      .json({
        message: "Danh mục hệ thống chỉ có thể đổi tên hoặc ẩn khỏi bộ lọc.",
      });
  if (await Product.exists({ category: key }))
    return res
      .status(409)
      .json({
        message: "Hãy chuyển hết sản phẩm sang danh mục khác trước khi xóa.",
      });
  const before = await Category.findOneAndDelete({ key });
  if (!before)
    return res.status(404).json({ message: "Không tìm thấy danh mục." });
  await audit(
    req.user?.id,
    "DELETE_CATEGORY",
    "Category",
    key,
    before,
    null,
    req.ip,
  );
  res.sendStatus(204);
});
export default router;
