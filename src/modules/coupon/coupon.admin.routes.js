import { Router } from "express";
import { verifyToken } from "../../middlewares/verifyToken.js";
import { verifyAdmin } from "../../middlewares/verifyRole.js";
import {
    adminCreate,
    adminDelete,
    adminList,
    adminToggle,
} from "./coupon.controller.js";

const router = Router();

router.use(verifyToken, verifyAdmin);
router.get("/", adminList);
router.post("/", adminCreate);
router.patch("/:code", adminToggle);
router.delete("/:code", adminDelete);

export default router;
