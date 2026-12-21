import { Router } from "express";
import { verifyToken } from "../../middlewares/verifyToken.js";
import { verifyAdmin } from "../../middlewares/verifyRole.js";
import {
    block,
    changeRole,
    getOne,
    list,
    unblock,
} from "./user.admin.controller.js";

const router = Router();

router.use(verifyToken, verifyAdmin);

router.get("/", list);
router.get("/:id", getOne);
router.patch("/:id/role", changeRole);
router.patch("/:id/block", block);
router.patch("/:id/unblock", unblock);

export default router;