import assert from "node:assert/strict";
import { once } from "node:events";
import mongoose from "mongoose";
import { MongoMemoryServer } from "mongodb-memory-server";
process.env.JWT_SECRET = "isolated-bracelet-test-secret";
process.env.GEMINI_API_KEY = "";
const mongo = await MongoMemoryServer.create({
  instance: { launchTimeout: 90000 },
});
let server;
try {
  await mongoose.connect(mongo.getUri());
  const { default: app } = await import("../server/dist/app.js");
  server = app.listen(0, "127.0.0.1");
  await once(server, "listening");
  const ask = async (message, conversationId, productSlug) => {
    const r = await fetch(
      "http://127.0.0.1:" + server.address().port + "/api/assistant",
      {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          message,
          conversationId,
          channel: "chat",
          productSlug,
        }),
      },
    );
    const data = await r.json();
    assert.equal(r.status, 200, JSON.stringify(data));
    return data;
  };

  for (const [message, choice, category] of [
    ["mua lắc", "lắc chân đi", "Lắc chân"],
    ["mua lac", "tay", "Lắc tay"],
    ["lắc bạc dưới 2tr", "chân", "Lắc chân"],
  ]) {
    const prompt = await ask(message);
    assert.match(prompt.answer, /lắc tay hay lắc chân/i);
    assert.equal(prompt.intent.category, undefined);
    assert.equal(prompt.products.length, 0);
    const selected = await ask(choice, prompt.conversationId);
    assert.equal(selected.intent.category, category);
    if (message.includes("2tr")) {
      assert.equal(selected.intent.budgetMax, 2000000);
      assert.equal(selected.intent.material, "Bạc");
    } else assert.match(selected.answer, /để đeo hay để tặng/);
  }
  for (const category of ["Lắc tay", "Lắc chân"]) {
    const specific = await ask("mua " + category);
    assert.equal(specific.intent.category, category);
    assert.doesNotMatch(specific.answer, /lắc tay hay lắc chân/i);
  }

  console.log("PASS bracelet and anklet clarification");
} finally {
  server?.close();
  await mongoose.disconnect();
  await mongo.stop();
}
