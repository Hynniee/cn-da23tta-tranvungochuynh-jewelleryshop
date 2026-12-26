import Order from "../models/Order.js";

// Count each order once, including older bank records without a recorded balance.
export async function unresolvedPaymentMismatches() {
  const [result] = await Order.aggregate([
    {
      $match: {
        paymentMethod: "BANK_QR",
        paymentStatus: { $nin: ["PAID", "REFUNDED"] },
      },
    },
    {
      $lookup: {
        from: "payments",
        localField: "_id",
        foreignField: "order",
        pipeline: [
          { $match: { status: "MISMATCH" } },
          { $project: { _id: 1 } },
        ],
        as: "mismatches",
      },
    },
    {
      $match: {
        $or: [
          { paymentStatus: "MISMATCH" },
          { amountReceived: null, "mismatches.0": { $exists: true } },
        ],
      },
    },
    { $count: "count" },
  ]);
  return Number(result?.count || 0);
}
