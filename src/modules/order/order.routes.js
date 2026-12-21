import { Router } from "express";
import { verifyToken } from "../../middlewares/verifyToken.js";
import { verifyBuyer } from "../../middlewares/verifyRole.js";
import { create, getOne, listMine, preview } from "./order.controller.js";

const router = Router();

router.use(verifyToken, verifyBuyer);

router.post("/preview", preview);
router.post("/", create);
router.get("/mine", listMine);
router.get("/:id", getOne);

export default router;