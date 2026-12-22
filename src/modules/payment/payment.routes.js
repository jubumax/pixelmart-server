import { Router } from "express";
import { verifyToken } from "../../middlewares/verifyToken.js";
import { verifyBuyer } from "../../middlewares/verifyRole.js";
import { cancel, checkout, verify, webhook } from "./payment.controller.js";

const router = Router();

// Public Stripe webhook (raw body parsed in app.js, verified via Stripe signature)
router.post("/webhook", webhook);

// Protected buyer payment endpoints
router.post("/checkout", verifyToken, verifyBuyer, checkout);
router.post("/verify", verifyToken, verifyBuyer, verify);
router.post("/cancel", verifyToken, verifyBuyer, cancel);

export default router;
