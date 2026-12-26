import { membership } from "../services/membership.service.js";
import { myReviews } from "../controllers/reviews.controller.js";
import * as security from "../controllers/security.controller.js";
import { limit } from "../middleware/limits.js";
import {
  requireDatabase,
  requireWritableDatabase,
} from "../middleware/database.js";
import { Router } from "express";
import { auth } from "../middleware/auth.js";
import * as controller from "../controllers/auth.controller.js";
import * as addresses from "../controllers/addresses.controller.js";
import {
  exchangeGoogle,
  linkGoogle,
  startGoogle,
} from "../controllers/google-auth.controller.js";

const r = Router();
r.post("/google/start", startGoogle);
r.use(requireDatabase);
r.post("/google/exchange", exchangeGoogle);
r.post("/google/link", linkGoogle);
r.post("/forgot-password", limit(6), requireWritableDatabase, security.forgot);
r.post("/reset-password", limit(10), requireWritableDatabase, security.reset);
r.patch(
  "/me/password",
  auth,
  limit(8),
  requireWritableDatabase,
  security.change,
);
r.get("/me/favorites", auth, security.favorites);
r.put("/me/favorites/:id", auth, requireWritableDatabase, security.favorites);
r.delete(
  "/me/favorites/:id",
  auth,
  requireWritableDatabase,
  security.favorites,
);
r.post("/register", controller.register);
r.post("/login", controller.login);
r.get("/me/membership", auth, membership);
r.get("/me", auth, controller.getProfile);
r.get("/me/reviews", auth, myReviews);
r.patch("/me", auth, controller.updateProfile);
r.get("/me/addresses", auth, addresses.listAddresses);
r.post("/me/addresses", auth, requireWritableDatabase, addresses.createAddress);
r.patch(
  "/me/addresses/:id/default",
  auth,
  requireWritableDatabase,
  addresses.setDefaultAddress,
);
r.patch(
  "/me/addresses/:id",
  auth,
  requireWritableDatabase,
  addresses.updateAddress,
);
r.delete(
  "/me/addresses/:id",
  auth,
  requireWritableDatabase,
  addresses.deleteAddress,
);
export default r;
