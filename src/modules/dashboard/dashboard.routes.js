import { Router } from "express";
import { verifyToken } from "../../middlewares/verifyToken.js";
import {
    verifyAdmin,
    verifyBuyer,
    verifySeller,
} from "../../middlewares/verifyRole.js";
import { admin, buyer, seller } from "./dashboard.controller.js";

const router = Router();

router.use(verifyToken);

router.get("/buyer", verifyBuyer, buyer);
router.get("/seller", verifySeller, seller);
router.get("/admin", verifyAdmin, admin);

export default router;
