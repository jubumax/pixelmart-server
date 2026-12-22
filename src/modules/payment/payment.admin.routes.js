import { Router } from "express";
import { verifyToken } from "../../middlewares/verifyToken.js";
import { verifyAdmin } from "../../middlewares/verifyRole.js";
import { listForAdmin } from "./payment.controller.js";

const router = Router();

router.use(verifyToken, verifyAdmin);
router.get("/", listForAdmin);

export default router;
