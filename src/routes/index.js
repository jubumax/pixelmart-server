import { Router } from "express";

const router = Router();

router.get("/", (req, res) => {
    res.json({ success: true, message: "PixelMart API", version: "1.0.0" });
});

router.get("/health", (req, res) => {
    res.json({
        success: true,
        message: "PixelMart API is healthy",
        timestamp: new Date().toISOString(),
    });
});

export default router;