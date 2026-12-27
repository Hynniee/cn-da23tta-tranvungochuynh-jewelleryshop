import assert from "node:assert/strict";
import { test } from "node:test";
import { converse } from "../server/dist/services/conversation.service.js";

test("MIRA chat handles temporary failures and unrecognized shopping requests", async (t) => {
  const key = process.env.GEMINI_API_KEY;
  process.env.GEMINI_API_KEY = "test";
  t.after(() => {
    if (key === undefined) delete process.env.GEMINI_API_KEY;
    else process.env.GEMINI_API_KEY = key;
  });
  const responses = [
    new Response(null, { status: 503 }),
    Response.json({
      candidates: [
        {
          content: {
            parts: [
              { thought: true, text: "internal" },
              { text: '{"kind":"chat",' },
              { text: '"answer":"Chào bạn"}' },
            ],
          },
        },
      ],
    }),
    Response.json({
      candidates: [
        {
          content: {
            parts: [
              { text: '{"kind":"search","intent":{"category":"Charm"}}' },
            ],
          },
        },
      ],
    }),
    new Response(null, { status: 403 }),
  ];
  const request = t.mock.method(globalThis, "fetch", async () =>
    responses.shift(),
  );
  assert.deepEqual(await converse("Alo", [], undefined), {
    kind: "chat",
    answer: "Chào bạn",
  });
  assert.deepEqual(await converse("Có charm ko", [], undefined), {
    kind: "search",
    intent: { category: "Charm" },
  });
  assert.equal(await converse("Alo", [], undefined), undefined);
  assert.equal(request.mock.callCount(), 4);
});
