import { storage } from "../showcase-storage.js";
import { createHash } from "node:crypto";
import type { PipelineStage } from "mongoose";
import User from "../models/User.js";

export function showcaseOrderCode(id: string) {
  return (
    "MIRA" +
    createHash("sha256").update(id).digest("hex").slice(0, 16).toUpperCase()
  );
}

// Existing fixtures keep their internal IDs so linked reviews remain intact.
export function adminOrder(order: any) {
  if (!order[storage.flag]) return order;
  const { [storage.flag]: isTest, ...fields } = order;
  return { ...fields, isTest, orderCode: showcaseOrderCode(String(order._id)) };
}

// Only admin read queries opt into the separate storefront fixtures.
export function withShowcaseOrders(
  include: boolean,
  details = false,
): PipelineStage[] {
  if (!include) return [];
  return [
    {
      $unionWith: {
        coll: storage.orders,
        pipeline: [
          { $match: { [storage.flag]: true } },
          {
            $lookup: {
              from: storage.profiles,
              localField: "user",
              foreignField: "_id",
              as: "profile",
            },
          },
          { $set: { profile: { $first: "$profile" } } },
          {
            $set: {
              user: { $ifNull: ["$profile.accountId", "$user"] },
              customer: {
                $mergeObjects: [
                  "$customer",
                  { name: "$profile.name", email: "$profile.email" },
                ],
              },
              subtotal: "$total",
              shippingFee: 0,
              discountTotal: 0,
            },
          },
          { $unset: "profile" },
          ...(details
            ? [
                {
                  $lookup: {
                    from: "products",
                    localField: "items.product",
                    foreignField: "_id",
                    as: "catalog",
                  },
                },
                {
                  $set: {
                    items: {
                      $map: {
                        input: "$items",
                        as: "line",
                        in: {
                          $let: {
                            vars: {
                              p: {
                                $first: {
                                  $filter: {
                                    input: "$catalog",
                                    as: "item",
                                    cond: {
                                      $eq: ["$$item._id", "$$line.product"],
                                    },
                                  },
                                },
                              },
                            },
                            in: {
                              $mergeObjects: [
                                {
                                  image: {
                                    $ifNull: [
                                      { $first: "$$p.images" },
                                      "$$p.imageUrl",
                                    ],
                                  },
                                  material: {
                                    $ifNull: [
                                      "$$p.material",
                                      { $first: "$$p.metals" },
                                    ],
                                  },
                                },
                                "$$line",
                              ],
                            },
                          },
                        },
                      },
                    },
                  },
                },
                { $unset: "catalog" },
              ]
            : []),
        ],
      },
    },
  ];
}

export function customerSource(include: boolean): PipelineStage[] {
  return [
    {
      $match: {
        role: "customer",
        ...(include ? {} : { [storage.flag]: { $ne: true } }),
      },
    },
    {
      $project: {
        name: 1,
        email: { $ifNull: ["$" + storage.login, "$email"] },
        phone: 1,
        locked: 1,
        createdAt: 1,
        isTest: "$" + storage.flag,
      },
    },
    ...(include
      ? [
          {
            $unionWith: {
              coll: storage.profiles,
              pipeline: [
                { $match: { [storage.flag]: true, accountId: null } },
                {
                  $project: {
                    name: 1,
                    email: 1,
                    phone: 1,
                    createdAt: 1,
                    isTest: "$" + storage.flag,
                  },
                },
              ],
            },
          } as PipelineStage,
        ]
      : []),
  ];
}

export async function customerCount(include: boolean) {
  const [row] = await User.aggregate([
    ...customerSource(include),
    { $count: "count" },
  ]);
  return row?.count ?? 0;
}
