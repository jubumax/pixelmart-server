import { Router } from "express";
import { verifyToken } from "../../middlewares/verifyToken.js";
import { verifyAdmin } from "../../middlewares/verifyRole.js";
import { adminList, adminRemove } from "./review.controller.js";

const router = Router();

router.use(verifyToken, verifyAdmin);
router.get("/", adminList);
router.delete("/:id", adminRemove);

export default router;
