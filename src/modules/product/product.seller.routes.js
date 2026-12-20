import { Router } from "express";
import { verifyToken } from "../../middlewares/verifyToken.js";
import { verifySeller } from "../../middlewares/verifyRole.js";
import {
    archive,
    create,
    getOne,
    list,
    update,
} from "./product.seller.controller.js";

const router = Router();

router.use(verifyToken, verifySeller);

router.get("/", list);
router.post("/", create);
router.get("/:id", getOne);
router.patch("/:id", update);
router.delete("/:id", archive);

export default router;