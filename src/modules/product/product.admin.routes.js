import { Router } from "express";
import { verifyToken } from "../../middlewares/verifyToken.js";
import { verifyAdmin } from "../../middlewares/verifyRole.js";
import {
    approve,
    archive,
    getOne,
    list,
    reject,
    remove,
} from "./product.admin.controller.js";

const router = Router();

router.use(verifyToken, verifyAdmin);

router.get("/", list);
router.get("/:id", getOne);
router.patch("/:id/approve", approve);
router.patch("/:id/reject", reject);
router.patch("/:id/archive", archive);
router.delete("/:id", remove);

export default router;