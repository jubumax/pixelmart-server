import { Router } from "express";
import { verifyToken } from "../../middlewares/verifyToken.js";
/* import {
    verifyAdmin,
    verifyBuyer,
    verifySeller,
} from "../../middlewares/verifyRole.js";
 */

const router = Router();

router.get("/me", verifyToken, (req, res) => {
    res.json({ success: true, user: req.user });
});

export default router;


// [for temporary test]
/* router.get("/check/admin", verifyToken, verifyAdmin, (req, res) =>
    res.json({ success: true, message: "Admin access granted" })
);
router.get("/check/seller", verifyToken, verifySeller, (req, res) =>
    res.json({ success: true, message: "Seller access granted" })
);
router.get("/check/buyer", verifyToken, verifyBuyer, (req, res) =>
    res.json({ success: true, message: "Buyer access granted" })
); */