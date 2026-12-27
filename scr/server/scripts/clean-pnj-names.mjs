import mongoose from "mongoose";
import dns from "node:dns";
import dotenv from "dotenv";
import assert from "node:assert/strict";
import { mkdir, writeFile } from "node:fs/promises";
dotenv.config({ path: new URL("../.env", import.meta.url), quiet: true });
if (process.env.MONGO_DNS_SERVERS)
  dns.promises.setServers(
    process.env.MONGO_DNS_SERVERS.split(",").map((x) => x.trim()),
  );
try {
  await mongoose.connect(process.env.MONGO_URI, {
    serverSelectionTimeoutMS: 15000,
  });
  const db = mongoose.connection.db;
  assert.equal(db.databaseName, "mira_jewelry");
  const products = db.collection("products");
  const rows = await products
    .find(
      {
        $or: [
          { name: /\bPNJ(?:Silver)?\b/i },
          { description: /\bPNJ(?:Silver)?\b/i },
          { sourceBrand: /^PNJ$/i, description: /\b[A-Z0-9]{5}\d{6}\b/ },
        ],
      },
      { projection: { name: 1, description: 1 } },
    )
    .toArray();
  const operations = rows.map(({ _id, name, description }) => {
    const next = name
      .replace(/\b(?:STYLE\s+By\s+)?PNJ(?:Silver)?\b/gi, "")
      .replace(/\s+(?:[A-Z0-9]{5}\d{6}|\d{5}-\d{5})\s*$/i, "")
      .replace(/\s+/g, " ")
      .trim();
    const text = description
      ?.replace(
        /\s+mẫu\s+(?:[A-Z0-9]{5}\d{6}|\d{5}-\d{5})\s+của\s+PNJ(?:Silver)?\b/gi,
        "",
      )
      .replace(/\s+(?:theo thông tin danh mục |by )?PNJ(?:Silver)?\b/gi, "")
      .replace(/^Mẫu [A-Z0-9]{5}\d{6} thuộc nhóm bông tai,/, "Bông tai được")
      .replace(/\s+[A-Z0-9]{5}\d{6}\b/g, "");
    assert(
      next &&
        !/PNJ|[A-Z0-9]{5}\d{6}|\d{5}-\d{5}/i.test(next + " " + (text || "")),
    );
    return {
      updateOne: {
        filter: { _id, name, description },
        update: {
          $set: {
            name: next,
            ...(text !== description ? { description: text } : {}),
          },
        },
      },
    };
  });
  console.log(
    "Matched",
    rows.length,
    operations.map((o) => o.updateOne.update.$set.name),
  );
  if (process.argv.includes("--apply") && operations.length) {
    await mkdir(".local-data", { recursive: true });
    await writeFile(
      ".local-data/product-names-" + Date.now() + ".json",
      JSON.stringify(rows, null, 2),
      { flag: "wx" },
    );
    await mongoose.connection.transaction(async (session) => {
      const result = await products.bulkWrite(operations, { session });
      assert.equal(result.modifiedCount, rows.length);
    });
    console.log("Updated", rows.length);
  }
} finally {
  await mongoose.disconnect();
}
