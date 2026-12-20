import { Router } from "express";
import { listCategories } from "./category.controller.js";

const router = Router();

router.get("/", listCategories);                // Everyone can see, no need the token!

export default router;