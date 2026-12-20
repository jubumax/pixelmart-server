import { Router } from "express";
import { verifyToken } from "../../middlewares/verifyToken.js";
import { verifySeller } from "../../middlewares/verifyRole.js";
import { signProductFileUpload } from "./upload.controller.js";

const router = Router();

router.use(verifyToken, verifySeller);

router.post("/product-file", signProductFileUpload);

export default router;