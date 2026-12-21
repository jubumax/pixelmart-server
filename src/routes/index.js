import { Router } from "express";
import { getDb } from "../config/db.js";
import authRoutes from "../modules/auth/auth.routes.js";
import userRoutes from "../modules/user/user.routes.js";
import categoryRoutes from "../modules/category/category.routes.js";
import productPublicRoutes from "../modules/product/product.public.routes.js";
import creatorRoutes from "../modules/creator/creator.routes.js";
import productSellerRoutes from "../modules/product/product.seller.routes.js";
import uploadRoutes from "../modules/upload/upload.routes.js";
import productAdminRoutes from "../modules/product/product.admin.routes.js";
import applicationAdminRoutes from "../modules/sellerApplication/application.admin.routes.js";
import applicationRoutes from "../modules/sellerApplication/application.routes.js";
import userAdminRoutes from "../modules/user/user.admin.routes.js";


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
router.use("/creators", creatorRoutes);

router.use("/seller/products", productSellerRoutes);
router.use("/seller/uploads", uploadRoutes);

router.use("/admin/products", productAdminRoutes);
router.use("/seller/products", productSellerRoutes);

router.use("/admin/products", productAdminRoutes);
router.use("/admin/seller-applications", applicationAdminRoutes);

router.use("/seller-applications", applicationRoutes);

router.use("/admin/users", userAdminRoutes);
router.use("/admin/products", productAdminRoutes);

export default router;