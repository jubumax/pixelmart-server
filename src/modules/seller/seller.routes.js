import { Router } from "express";
import { verifyToken } from "../../middlewares/verifyToken.js";
import { verifySeller } from "../../middlewares/verifyRole.js";
import { earnings, sales } from "./seller.controller.js";

const router = Router();

router.use(verifyToken, verifySeller);
router.get("/sales", sales);
router.get("/earnings", earnings);

export default router;
