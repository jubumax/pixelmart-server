import { Router } from "express";
import { getCreator, getCreators, getFeaturedCreators } from "./creator.controller.js";

const router = Router();

router.get("/", getCreators);
router.get("/featured", getFeaturedCreators);
router.get("/:id", getCreator);

export default router;