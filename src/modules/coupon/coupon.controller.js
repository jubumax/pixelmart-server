import { toCents } from "../../utils/money.js";
import {
    createAdminCoupon,
    deleteAdminCoupon,
    listAdminCoupons,
    toggleAdminCoupon,
    validateCouponForBuyer,
} from "./coupon.service.js";

export async function validate(req, res) {
    const amountCents = toCents(Number(req.body?.orderTotal) || 0);
    const coupon = await validateCouponForBuyer(
        req.user,
        req.body?.code,
        amountCents
    );
    res.json({ success: true, coupon });
}

export async function adminList(req, res) {
    const coupons = await listAdminCoupons();
    res.json({ success: true, coupons });
}

export async function adminCreate(req, res) {
    const coupon = await createAdminCoupon(req.body);
    res.status(201).json({ success: true, message: "Coupon created.", coupon });
}

export async function adminToggle(req, res) {
    const coupon = await toggleAdminCoupon(req.params.code, req.body);
    res.json({ success: true, message: "Coupon updated.", coupon });
}

export async function adminDelete(req, res) {
    const result = await deleteAdminCoupon(req.params.code);
    res.json({ success: true, message: "Coupon deleted.", ...result });
}
