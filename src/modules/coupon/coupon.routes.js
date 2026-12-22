import { Router } from "express";
import { verifyToken } from "../../middlewares/verifyToken.js";
import { verifyBuyer } from "../../middlewares/verifyRole.js";
import { validate } from "./coupon.controller.js";

const router = Router();

router.post("/validate", verifyToken, verifyBuyer, validate);

export default router;
