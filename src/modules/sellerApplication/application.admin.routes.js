import { Router } from "express";
import { verifyToken } from "../../middlewares/verifyToken.js";
import { verifyAdmin } from "../../middlewares/verifyRole.js";
import { approve, getOne, list, reject } from "./application.controller.js";

const router = Router();

router.use(verifyToken, verifyAdmin);

router.get("/", list);
router.get("/:id", getOne);
router.patch("/:id/approve", approve);
router.patch("/:id/reject", reject);

export default router;