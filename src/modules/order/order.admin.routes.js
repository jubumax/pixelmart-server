import { Router } from "express";
import { verifyToken } from "../../middlewares/verifyToken.js";
import { verifyAdmin } from "../../middlewares/verifyRole.js";
import { getOne, list } from "./order.admin.controller.js";

const router = Router();

router.use(verifyToken, verifyAdmin);
router.get("/", list);
router.get("/:id", getOne);

export default router;
