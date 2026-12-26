import { storage } from "../showcase-storage.js";
import { fold } from "./catalog-search.js";
import { sizeInventory } from "./inventory.service.js";
import mongoose from "mongoose";
import { productSizes } from "./product-sizes.js";

// Adapt existing catalog documents without rewriting the database.
export function catalogProduct(product: any) {
  const key = "is" + storage.flag[0].toUpperCase() + storage.flag.slice(1);
  const { [key]: illustrative, ...fields } = product;
  return {
    ...fields,
    ...(illustrative ? { isIllustrative: true } : {}),
    slug:
      (product.slug && !mongoose.isValidObjectId(product.slug)
        ? product.slug
        : "") ||
      fold(product.name || "san pham").replaceAll(" ", "-") +
        "--" +
        product._id,
    material:
      product.material ||
      (Array.isArray(product.metals) ? product.metals.join(" / ") : ""),
    stone: product.stone || product.gemstone || "Không đính đá",
    images: product.images?.length
      ? product.images
      : product.imageUrl
        ? [product.imageUrl]
        : [],
    sizes: productSizes(product),
    sizeStocks: sizeInventory(product),
    inventoryEstimated:
      productSizes(product).length > 0 && !Array.isArray(product.sizeStocks),
  };
}

export function productLookup(slug: string) {
  const id = slug.match(/--([a-f0-9]{24})$/)?.[1];
  if (id) return { _id: id };
  return mongoose.isValidObjectId(slug)
    ? { $or: [{ _id: slug }, { slug }] }
    : { slug };
}
