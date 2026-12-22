import { Router } from "express";
import {
    compareProducts,
    getFeatured,
    getProductById,
    getRecent,
    getTrending,
    listProducts,
} from "./product.controller.js";

const router = Router();

router.get("/", listProducts);

router.get("/featured", getFeatured);
router.get("/trending", getTrending);
router.get("/recent", getRecent);
router.get("/compare", compareProducts);

router.get("/:id", getProductById);

export default router;
