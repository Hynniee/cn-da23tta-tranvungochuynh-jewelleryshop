// Run after the server build. Preview by default, pass --apply to insert missing items.
import assert from "node:assert/strict";
import dns from "node:dns";
import dotenv from "dotenv";
import mongoose from "mongoose";
import Product from "../dist/models/Product.js";
import { fold } from "../dist/services/catalog-search.js";
import { defaultProductSizes } from "../dist/services/product-sizes.js";
import { activeProductPromotions, promotedProduct } from "../dist/services/promotion.service.js";
import items from "./fine-jewelry.json" with { type: "json" };

const exchangeRate = 26000;
const documents = items.map(({ priceUSD, ...item }) => {
  const { name, category, sourceUrl, images } = item;
  assert.equal(new URL(sourceUrl).protocol, "https:");
  assert.ok(images.length && images.every(url => url.startsWith("https://cdn.shopify.com/")));
  const slug = fold(name).replaceAll(" ", "-");
  const sizes = defaultProductSizes(category);
  const sizeStocks = sizes.map((size, i) => ({ size, stock: i === Math.floor(sizes.length / 2) ? 1 : 0 }));
  const product = new Product({
    ...item, slug, price: Math.round(priceUSD * exchangeRate / 1000) * 1000,
    sizes, sizeStocks, stock: 1, featured: false, imageUrl: images[0],
    style: "Cổ điển", occasion: ["Kỷ niệm", "Dự tiệc"], gender: "Chưa xác định",
  });
  const validation = product.validateSync();
  if (validation) throw validation;
  return {
    ...product.toObject(), sourceUrl, sourcePriceUSD: priceUSD,
    sourceBrand: new URL(sourceUrl).hostname.replace(/^www\./, ""),
    priceStatus: "Giá demo quy đổi từ USD theo mức 26.000 ₫/USD, làm tròn đến nghìn đồng.",
    stockIsDemo: true, isDemoImport: true,
    createdAt: new Date(), updatedAt: new Date(),
  };
});
assert.equal(new Set(documents.map(p => p.slug)).size, documents.length);
dotenv.config({ path: new URL("../.env", import.meta.url), quiet: true });
if (process.env.MONGO_DNS_SERVERS)
  dns.promises.setServers(process.env.MONGO_DNS_SERVERS.split(",").map(s => s.trim()));

try {
  await mongoose.connect(process.env.MONGO_URI, { serverSelectionTimeoutMS: 15000 });
  assert.equal(mongoose.connection.db.databaseName, "mira_jewelry");
  const existing = await Product.collection.find({}, { projection: {
    slug: 1, sourceUrl: 1, visible: 1, price: 1, salePrice: 1, hotDeal: 1, originalPrice: 1,
  }}).toArray();
  const missing = documents.filter(p => !existing.some(old =>
    old.slug === p.slug || old.sourceUrl === p.sourceUrl));
  const promos = await activeProductPromotions();
  const prices = [...existing, ...missing].filter(p => p.visible !== false).map(p => {
    const offer = promotedProduct(p, promos);
    return offer.salePrice ?? offer.price;
  });
  const bins = Array(24).fill(0);
  const width = Math.ceil(Math.max(...prices) / (bins.length * 10000)) * 10000;
  for (const price of prices) bins[Math.max(0, Math.ceil(price / width) - 1)]++;
  console.log({ toInsert: missing.length, total: prices.length, bins });
  if (missing.length && process.argv.includes("--apply")) {
    assert.ok(bins.every(count => count > 0), "Check price ranges before importing");
    const result = await Product.collection.bulkWrite(missing.map(p => ({
      updateOne: { filter: { slug: p.slug }, update: { $setOnInsert: p }, upsert: true },
    })));
    console.log({ inserted: result.upsertedCount, modified: result.modifiedCount });
  }
} finally {
  await mongoose.disconnect();
}
