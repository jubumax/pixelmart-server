import { Router } from "express";
import { getDb } from "../config/db.js";
import authRoutes from "../modules/auth/auth.routes.js";
import userRoutes from "../modules/user/user.routes.js";
import userAdminRoutes from "../modules/user/user.admin.routes.js";
import categoryRoutes from "../modules/category/category.routes.js";
import productPublicRoutes from "../modules/product/product.public.routes.js";
import productSellerRoutes from "../modules/product/product.seller.routes.js";
import productAdminRoutes from "../modules/product/product.admin.routes.js";
import creatorRoutes from "../modules/creator/creator.routes.js";
import uploadRoutes from "../modules/upload/upload.routes.js";
import applicationRoutes from "../modules/sellerApplication/application.routes.js";
import applicationAdminRoutes from "../modules/sellerApplication/application.admin.routes.js";
import orderRoutes from "../modules/order/order.routes.js";
import paymentRoutes from "../modules/payment/payment.routes.js";
import paymentAdminRoutes from "../modules/payment/payment.admin.routes.js";
import downloadRoutes from "../modules/download/download.routes.js";
import reviewRoutes from "../modules/review/review.routes.js";
import reviewSellerRoutes from "../modules/review/review.seller.routes.js";
import reviewAdminRoutes from "../modules/review/review.admin.routes.js";
import sellerRoutes from "../modules/seller/seller.routes.js";
import orderAdminRoutes from "../modules/order/order.admin.routes.js";
import dashboardRoutes from "../modules/dashboard/dashboard.routes.js";
import aiRoutes from "../modules/ai/ai.routes.js";
import wishlistRoutes from "../modules/wishlist/wishlist.routes.js";
import couponRoutes from "../modules/coupon/coupon.routes.js";
import couponAdminRoutes from "../modules/coupon/coupon.admin.routes.js";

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
router.use("/users", userRoutes);
router.use("/categories", categoryRoutes);
router.use("/products", productPublicRoutes);
router.use("/creators", creatorRoutes);

router.use("/seller-applications", applicationRoutes);
router.use("/orders", orderRoutes);
router.use("/payments", paymentRoutes);
router.use("/downloads", downloadRoutes);
router.use("/reviews", reviewRoutes);
router.use("/dashboard", dashboardRoutes);
router.use("/ai", aiRoutes);
router.use("/wishlist", wishlistRoutes);
router.use("/coupons", couponRoutes);

router.use("/seller/products", productSellerRoutes);
router.use("/seller/uploads", uploadRoutes);
router.use("/seller/reviews", reviewSellerRoutes);
router.use("/seller", sellerRoutes);

router.use("/admin/users", userAdminRoutes);
router.use("/admin/products", productAdminRoutes);
router.use("/admin/seller-applications", applicationAdminRoutes);
router.use("/admin/orders", orderAdminRoutes);
router.use("/admin/payments", paymentAdminRoutes);
router.use("/admin/reviews", reviewAdminRoutes);
router.use("/admin/coupons", couponAdminRoutes);

export default router;
