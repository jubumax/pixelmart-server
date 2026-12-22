import { Router } from "express";
import { recommend } from "./ai.controller.js";

const router = Router();

router.post("/recommendations", recommend);

export default router;
