import type { RequestHandler } from "express";
export function limit(max: number, windowMs = 60000): RequestHandler {
  const buckets = new Map<string, { until: number; count: number }>();
  setInterval(() => {
    for (const [key, bucket] of buckets)
      if (bucket.until <= Date.now()) buckets.delete(key);
  }, windowMs).unref();
  return (req, res, next) => {
    const key = req.ip || req.socket.remoteAddress || "unknown";
    let entry = buckets.get(key);
    if (!entry || entry.until <= Date.now()) {
      entry = { until: Date.now() + windowMs, count: 0 };
      buckets.set(key, entry);
    }
    if (++entry.count > max) {
      res.set(
        "Retry-After",
        String(Math.ceil((entry.until - Date.now()) / 1000)),
      );
      return res
        .status(429)
        .json({ message: "Quá nhiều yêu cầu. Vui lòng thử lại sau." });
    }
    next();
  };
}
