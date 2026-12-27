import dotenv from "dotenv";
import { converse } from "../server/dist/services/conversation.service.js";
dotenv.config({
  path: new URL("../server/.env", import.meta.url),
  quiet: true,
});
if (!process.env.GEMINI_API_KEY) {
  console.log("LIVE_LLM_NOT_TESTED");
  process.exit(0);
}
for (const message of [
  "nhan bac duoi 500k",
  "t co 500k mua tang ny",
  "Bạc 925 có dễ bị xỉn không? Gợi ý nhẫn bạc dưới 500k, ưu tiên tối giản.",
  "Tìm nhẫn không lấy bạc",
  "Tìm nhẫn không lấy bạc",
]) {
  const start = Date.now();
  const r = await converse(message, [], {});
  console.log(
    JSON.stringify({
      message,
      ms: Date.now() - start,
      kind: r?.kind ?? "unavailable",
      tasks: r?.tasks,
      updates: r?.criteriaUpdates,
    }),
  );
}
