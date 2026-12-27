import mongoose from "mongoose";
import config from "../data/storeConfig.json" with { type: "json" };

const schema = new mongoose.Schema(
  {
    key: { type: String, required: true, unique: true },
    name: { type: String, required: true, maxlength: 80 },
    normalized: { type: String, required: true, unique: true },
    visible: { type: Boolean, default: true },
  },
  { timestamps: true },
);
const Category = mongoose.model("Category", schema);
export default Category;

export const isStandard = (key: string) => config.categories.includes(key);
export async function categoryList() {
  const records = await Category.find().sort({ createdAt: 1 }).lean();
  const byKey = new Map(records.map((row) => [row.key, row]));
  return [...new Set([...config.categories, ...byKey.keys()])].map((key) => {
    const row = byKey.get(key);
    return {
      key,
      name: row?.name ?? key,
      visible: row?.visible ?? true,
      standard: isStandard(key),
    };
  });
}
