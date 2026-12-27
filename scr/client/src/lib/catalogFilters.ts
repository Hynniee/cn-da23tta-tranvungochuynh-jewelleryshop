export const PRICE_BINS = 24;
export const PRICE_STEP = 10_000;
// Keep old filter links within the last full price interval below 400 million.
export const MAX_BUDGET =
  Math.floor(400_000_000 / (PRICE_BINS * PRICE_STEP)) * PRICE_BINS * PRICE_STEP;
