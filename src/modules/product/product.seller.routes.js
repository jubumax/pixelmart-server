import { Router } from "express";
import { verifyToken } from "../../middlewares/verifyToken.js";
import { verifySeller } from "../../middlewares/verifyRole.js";
import {
    archive,
    create,
    getOne,
    list,
    restore,
    update,
} from "./product.seller.controller.js";

const router = Router();

router.use(verifyToken, verifySeller);

router.get("/", list);
router.post("/", create);
router.get("/:id", getOne);
router.patch("/:id", update);
router.delete("/:id", archive);
router.patch("/:id/restore", restore);

export default router;