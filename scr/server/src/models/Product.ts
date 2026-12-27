import Category, { isStandard } from "./Category.js";
import mongoose from "mongoose";
const schema = new mongoose.Schema(
  {
    name: { type: String, required: true },
    slug: { type: String, required: true, unique: true, sparse: true },
    description: String,
    category: {
      type: String,
      validate: {
        validator: async (key: string) =>
          isStandard(key) || Boolean(await Category.exists({ key })),
        message: "Danh mục không tồn tại",
      },
      required: true,
    },
    material: { type: String, required: true },
    stone: String,
    metals: [String],
    gemstone: String,
    imageUrl: String,
    shape: {
      type: String,
      enum: [
        "ROUND",
        "OVAL",
        "EMERALD",
        "PRINCESS",
        "PEAR",
        "CUSHION",
      ] as string[],
    },
    carat: { type: Number, min: 0 },
    ringStyle: {
      type: String,
      enum: [
        "Solitaire",
        "Halo",
        "Pavé",
        "Three Stone",
        "Eternity",
      ] as string[],
    },
    engravingAllowed: { type: Boolean, default: false },
    style: String,
    color: String,
    gender: String,
    occasion: [String],
    sizes: [String],
    sizeStocks: {
      type: [
        new mongoose.Schema(
          {
            size: { type: String, required: true },
            stock: {
              type: Number,
              required: true,
              min: 0,
              validate: {
                validator: Number.isSafeInteger,
                message: "Tồn kho phải là số nguyên không âm",
              },
            },
          },
          { _id: false },
        ),
      ],
      default: undefined,
    },
    price: { type: Number, required: true, min: 0 },
    salePrice: { type: Number, min: 0 },
    rating: { type: Number, default: 0 },
    stock: {
      type: Number,
      default: 0,
      min: 0,
      validate: {
        validator: Number.isSafeInteger,
        message: "Tồn kho phải là số nguyên không âm",
      },
    },
    images: [String],
    featured: { type: Boolean, default: true },
    hotDeal: { type: Boolean, default: false },
    visible: { type: Boolean, default: true },
  },
  { timestamps: true },
);
export default mongoose.model("Product", schema);
