import { Router } from "express";
import { verifyToken } from "../../middlewares/verifyToken.js";
import { verifyBuyer } from "../../middlewares/verifyRole.js";
import { getLink, listMine } from "./download.controller.js";

const router = Router();

router.use(verifyToken, verifyBuyer);

router.get("/", listMine);
router.get("/:productId", getLink);

export default router;
