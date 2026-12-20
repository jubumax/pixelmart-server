import { Router } from "express";
import { getCreator, getFeaturedCreators } from "./creator.controller.js";

const router = Router();

router.get("/featured", getFeaturedCreators);
router.get("/:id", getCreator);

export default router;