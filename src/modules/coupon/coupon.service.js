import { collections } from "../../config/db.js";
import { ApiError } from "../../utils/ApiError.js";
import { fromCents, toCents } from "../../utils/money.js";

// Coupons are embedded in a single system document inside the existing
// `categories` collection so the mandatory 6-collection schema stays unchanged.
const COUPON_DOC_SLUG = "__coupons__";

function normalizeCode(raw) {
    return typeof raw === "string" ? raw.trim().toUpperCase() : "";
}

async function getCouponDoc() {
    const categories = await collections.categories();
    const doc = await categories.findOne({ slug: COUPON_DOC_SLUG });
    return doc?.coupons || [];
}

async function ensureCouponDoc() {
    const categories = await collections.categories();
    await categories.updateOne(
        { slug: COUPON_DOC_SLUG },
        {
            $setOnInsert: {
                slug: COUPON_DOC_SLUG,
                name: "System Coupons Store",
                active: false,
                isSystem: true,
                coupons: [],
                createdAt: new Date(),
            },
        },
        { upsert: true }
    );
}

function toPublicCoupon(c) {
    return {
        code: c.code,
        discountType: c.discountType,
        discountValue: c.discountValue,
        minAmount: c.minAmount ?? 0,
        maxDiscount: c.maxDiscount ?? null,
        usageLimit: c.usageLimit ?? null,
        usedCount: c.usedCount ?? 0,
        expiresAt: c.expiresAt ?? null,
        active: Boolean(c.active),
        createdAt: c.createdAt,
    };
}

export function computeCouponDiscountCents(coupon, orderTotalCents) {
    if (coupon.discountType === "percent") {
        let discountCents = Math.round(
            orderTotalCents * (Number(coupon.discountValue) / 100)
        );
        if (coupon.maxDiscount && Number(coupon.maxDiscount) > 0) {
            discountCents = Math.min(discountCents, toCents(coupon.maxDiscount));
        }
        return Math.min(discountCents, orderTotalCents);
    }

    return Math.min(toCents(coupon.discountValue), orderTotalCents);
}

export async function validateCouponForBuyer(user, rawCode, orderTotalCents) {
    const code = normalizeCode(rawCode);
    if (!code) {
        throw new ApiError(400, "Please enter a coupon code.");
    }

    const coupons = await getCouponDoc();
    const coupon = coupons.find((c) => c.code === code);
    if (!coupon || !coupon.active) {
        throw new ApiError(404, "Coupon code is invalid or inactive.", {
            code: "COUPON_INVALID",
        });
    }

    if (coupon.expiresAt && new Date(coupon.expiresAt) < new Date()) {
        throw new ApiError(400, "This coupon has expired.", {
            code: "COUPON_EXPIRED",
        });
    }

    if (
        coupon.usageLimit !== null &&
        coupon.usageLimit !== undefined &&
        (coupon.usedCount ?? 0) >= coupon.usageLimit
    ) {
        throw new ApiError(400, "This coupon has reached its usage limit.", {
            code: "COUPON_LIMIT_REACHED",
        });
    }

    if (Array.isArray(coupon.usedBy) && coupon.usedBy.includes(user.id)) {
        throw new ApiError(400, "You have already used this coupon.", {
            code: "COUPON_ALREADY_USED",
        });
    }

    const minCents = toCents(coupon.minAmount || 0);
    if (orderTotalCents < minCents) {
        throw new ApiError(
            400,
            `Minimum order amount for ${code} is $${fromCents(minCents).toFixed(2)}.`,
            { code: "COUPON_MIN_AMOUNT" }
        );
    }

    const discountCents = computeCouponDiscountCents(coupon, orderTotalCents);
    return {
        code: coupon.code,
        discountType: coupon.discountType,
        discountValue: coupon.discountValue,
        discountAmount: fromCents(discountCents),
        discountCents,
        finalTotal: fromCents(Math.max(orderTotalCents - discountCents, 0)),
    };
}

export async function recordCouponRedemption(rawCode, buyerId) {
    const code = normalizeCode(rawCode);
    if (!code) return;

    const categories = await collections.categories();
    await categories.updateOne(
        { slug: COUPON_DOC_SLUG, "coupons.code": code },
        {
            $inc: { "coupons.$.usedCount": 1 },
            $addToSet: { "coupons.$.usedBy": buyerId },
        }
    );
}

export async function listAdminCoupons() {
    const coupons = await getCouponDoc();
    return [...coupons]
        .sort((a, b) => new Date(b.createdAt) - new Date(a.createdAt))
        .map(toPublicCoupon);
}

export async function createAdminCoupon(body) {
    const code = normalizeCode(body?.code);
    const discountType = body?.discountType === "fixed" ? "fixed" : "percent";
    const discountValue = Number(body?.discountValue);
    const minAmount =
        body?.minAmount !== undefined && body?.minAmount !== ""
            ? Math.max(Number(body.minAmount) || 0, 0)
            : 0;
    const maxDiscount =
        body?.maxDiscount !== undefined && body?.maxDiscount !== "" && body?.maxDiscount !== null
            ? Math.max(Number(body.maxDiscount) || 0, 0)
            : null;
    const usageLimit =
        body?.usageLimit !== undefined && body?.usageLimit !== "" && body?.usageLimit !== null
            ? Math.max(Number.parseInt(body.usageLimit, 10) || 1, 1)
            : null;
    const expiresAt = body?.expiresAt ? new Date(body.expiresAt) : null;

    const errors = {};
    if (!/^[A-Z0-9_-]{3,24}$/.test(code)) {
        errors.code = "Code must be 3-24 characters (letters, numbers, - or _)";
    }
    if (!Number.isFinite(discountValue) || discountValue <= 0) {
        errors.discountValue = "Discount value must be greater than 0";
    } else if (discountType === "percent" && discountValue > 90) {
        errors.discountValue = "Percentage discount cannot exceed 90%";
    }
    if (expiresAt && Number.isNaN(expiresAt.getTime())) {
        errors.expiresAt = "Invalid expiry date";
    }

    if (Object.keys(errors).length > 0) {
        throw new ApiError(400, "Validation failed.", {
            code: "VALIDATION_ERROR",
            errors,
        });
    }

    await ensureCouponDoc();
    const existing = await getCouponDoc();
    if (existing.some((c) => c.code === code)) {
        throw new ApiError(409, `Coupon "${code}" already exists.`, {
            code: "COUPON_EXISTS",
        });
    }

    const coupon = {
        code,
        discountType,
        discountValue: Math.round(discountValue * 100) / 100,
        minAmount: Math.round(minAmount * 100) / 100,
        maxDiscount: maxDiscount ? Math.round(maxDiscount * 100) / 100 : null,
        usageLimit,
        usedCount: 0,
        usedBy: [],
        expiresAt: expiresAt ? expiresAt.toISOString() : null,
        active: body?.active !== false,
        createdAt: new Date().toISOString(),
    };

    const categories = await collections.categories();
    await categories.updateOne(
        { slug: COUPON_DOC_SLUG },
        { $push: { coupons: coupon } }
    );

    return toPublicCoupon(coupon);
}

export async function toggleAdminCoupon(rawCode, body) {
    const code = normalizeCode(rawCode);
    const categories = await collections.categories();

    const doc = await categories.findOne({ slug: COUPON_DOC_SLUG });
    const current = (doc?.coupons || []).find((c) => c.code === code);
    if (!current) {
        throw new ApiError(404, "Coupon not found.");
    }

    const nextActive =
        typeof body?.active === "boolean" ? body.active : !current.active;

    await categories.updateOne(
        { slug: COUPON_DOC_SLUG, "coupons.code": code },
        { $set: { "coupons.$.active": nextActive } }
    );

    return toPublicCoupon({ ...current, active: nextActive });
}

export async function deleteAdminCoupon(rawCode) {
    const code = normalizeCode(rawCode);
    const categories = await collections.categories();
    const result = await categories.updateOne(
        { slug: COUPON_DOC_SLUG },
        { $pull: { coupons: { code } } }
    );
    if (result.modifiedCount === 0) {
        throw new ApiError(404, "Coupon not found.");
    }
    return { code };
}
