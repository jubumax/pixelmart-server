import { Router } from "express";
import { verifyToken } from "../../middlewares/verifyToken.js";
import { verifySeller } from "../../middlewares/verifyRole.js";
import { sellerList } from "./review.controller.js";

const router = Router();

router.use(verifyToken, verifySeller);
router.get("/", sellerList);

export default router;
