import { Router } from "express";
import { verifyToken } from "../../middlewares/verifyToken.js";
import { verifyBuyer } from "../../middlewares/verifyRole.js";
import { add, list, remove } from "./wishlist.controller.js";

const router = Router();

router.use(verifyToken, verifyBuyer);
router.get("/", list);
router.post("/:productId", add);
router.delete("/:productId", remove);

export default router;
