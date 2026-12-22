import { Router } from "express";
import { verifyToken } from "../../middlewares/verifyToken.js";
import { verifyBuyer } from "../../middlewares/verifyRole.js";
import {
    byProduct,
    create,
    featured,
    mine,
    remove,
    update,
} from "./review.controller.js";

const router = Router();

// Public
router.get("/featured", featured);
router.get("/product/:productId", byProduct);

// Buyer (protected)
router.get("/mine", verifyToken, verifyBuyer, mine);
router.post("/", verifyToken, verifyBuyer, create);
router.patch("/:id", verifyToken, verifyBuyer, update);
router.delete("/:id", verifyToken, verifyBuyer, remove);

export default router;
