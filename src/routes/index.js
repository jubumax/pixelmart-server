import { Router } from "express";
import { getDb } from "../config/db.js";
import authRoutes from "../modules/auth/auth.routes.js";
import userRoutes from "../modules/user/user.routes.js";
import categoryRoutes from "../modules/category/category.routes.js";
import productPublicRoutes from "../modules/product/product.public.routes.js";
import creatorRoutes from "../modules/creator/creator.routes.js";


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

router.get("/health/db", async (req, res) => {
    const db = await getDb();
    await db.command({ ping: 1 });
    res.json({
        success: true,
        message: "Database connected",
        database: db.databaseName,
    });
});

router.use("/auth", authRoutes);
router.use("/auth", authRoutes);

router.use("/users", userRoutes);
router.use("/users", userRoutes);

router.use("/categories", categoryRoutes);
router.use("/categories", categoryRoutes);

router.use("/products", productPublicRoutes);
router.use("/products", productPublicRoutes);

router.use("/creators", creatorRoutes);

export default router;