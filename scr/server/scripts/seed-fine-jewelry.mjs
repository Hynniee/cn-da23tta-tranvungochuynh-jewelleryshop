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
const demoStatus = "Giá bán demo của MIRA, độc lập với giá tham khảo từ nguồn.";
const documents = items.map(({ priceUSD, demoPrice, ...item }) => {
  const { name, category, sourceUrl, images } = item;
  assert.equal(new URL(sourceUrl).protocol, "https:");
  assert.ok(images.length && images.every(url => url.startsWith("https://cdn.shopify.com/")));
  const slug = fold(name).replaceAll(" ", "-");
  const sizes = defaultProductSizes(category);
  const sizeStocks = sizes.map((size, i) => ({ size, stock: i === Math.floor(sizes.length / 2) ? 1 : 0 }));
  const product = new Product({
    ...item, slug, price: demoPrice ?? Math.round(priceUSD * exchangeRate / 1000) * 1000,
    sizes, sizeStocks, stock: 1, featured: false, imageUrl: images[0],
    style: "Cổ điển", occasion: ["Kỷ niệm", "Dự tiệc"], gender: "Chưa xác định",
  });
  const validation = product.validateSync();
  if (validation) throw validation;
  return {
    ...product.toObject(), sourceUrl, sourcePriceUSD: priceUSD,
    sourceBrand: new URL(sourceUrl).hostname.replace(/^www\./, ""),
    priceStatus: demoPrice ? demoStatus : "Giá demo quy đổi từ USD theo mức 26.000 ₫/USD, làm tròn đến nghìn đồng.",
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
    slug: 1, sourceUrl: 1, visible: 1, price: 1, salePrice: 1, hotDeal: 1, originalPrice: 1, isDemoImport: 1,
  }}).toArray();
  // Opt in separately to migrate previously imported demo prices.
  if (process.argv.includes("--reprice")) {
    const targets = new Map(items.filter(p => p.demoPrice).map(p => [
      p.sourceUrl, { from: Math.round(p.priceUSD * exchangeRate / 1000) * 1000, to: p.demoPrice },
    ]));
    targets.set("https://www.1stdibs.com/jewelry/rings/engagement-rings/platinum-2-carat-natural-diamond-ring-gia-certified/id-j_28154462/",
      { from: 728_000_000, to: 399_840_000 });
    const updates = [];
    for (const p of existing) {
      const target = targets.get(p.sourceUrl);
      if (!p.isDemoImport || !target || p.price !== target.from || p.salePrice != null || p.hotDeal) continue;
      const changes = {
        price: target.to, priceStatus: demoStatus, sourcePriceVND: target.from, updatedAt: new Date(),
      };
      if (p.originalPrice === p.price) changes.originalPrice = target.to;
      updates.push({ updateOne: {
        filter: { _id: p._id, isDemoImport: true, price: p.price, salePrice: null, hotDeal: { $ne: true } },
        update: { $set: changes },
      }});
      Object.assign(p, changes);
    }
    console.log({ reprice: updates.length });
    if (updates.length && process.argv.includes("--apply")) {
      const result = await Product.collection.bulkWrite(updates);
      console.log({ repriced: result.modifiedCount });
    }
  }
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
  console.log({ toInsert: missing.length, total: prices.length, max: Math.max(...prices), bins });
  if (missing.length && process.argv.includes("--apply") && !process.argv.includes("--reprice")) {
    assert.ok(bins.every(count => count > 0), "Check price ranges before importing");
    const result = await Product.collection.bulkWrite(missing.map(p => ({
      updateOne: { filter: { slug: p.slug }, update: { $setOnInsert: p }, upsert: true },
    })));
    console.log({ inserted: result.upsertedCount, modified: result.modifiedCount });
  }
} finally {
  await mongoose.disconnect();
}
