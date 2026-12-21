import { Router } from "express";
import { verifyToken } from "../../middlewares/verifyToken.js";
import { verifyBuyer } from "../../middlewares/verifyRole.js";
import { getMine, submit } from "./application.controller.js";

const router = Router();

router.use(verifyToken);

router.get("/me", getMine);                         // Any logged-in user can view their own status
router.post("/", verifyBuyer, submit);              // Only the buyer can submit an application

export default router;