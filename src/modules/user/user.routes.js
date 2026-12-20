import { Router } from "express";
import { verifyToken } from "../../middlewares/verifyToken.js";
import { getMe, updateMe } from "./user.controller.js";

const router = Router();

router.use(verifyToken);

router.get("/me", getMe);
router.patch("/me", updateMe);

export default router;