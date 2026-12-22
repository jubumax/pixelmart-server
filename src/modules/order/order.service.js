import { randomInt } from "node:crypto";
import { ObjectId } from "mongodb";
import { collections } from "../../config/db.js";
import { COMMISSION_RATE, CURRENCY } from "../../constants/commission.js";
import {
    ORDER_STATUS,
    PAYMENT_STATUS,
    PRODUCT_STATUS,
} from "../../constants/status.js";
import { ApiError } from "../../utils/ApiError.js";
import { fromCents, toCents } from "../../utils/money.js";
import { isValidObjectId } from "../../utils/objectId.js";
import { parseOrderItems } from "./order.validation.js";
import { validateCouponForBuyer } from "../coupon/coupon.service.js";

const CODE_ALPHABET = "ABCDEFGHJKMNPQRSTUVWXYZ23456789";
const makeOrderCode = () =>
    "PM-" +
    Array.from(
        { length: 8 },
        () => CODE_ALPHABET[randomInt(CODE_ALPHABET.length)]
    ).join("");

export function toBuyerOrder(doc) {
    return {
        id: doc._id.toString(),
        orderCode: doc.orderCode,
        status: doc.status,
        items: doc.items.map((item) => ({
            productId: item.productId.toString(),
            name: item.name,
            thumbnail: item.thumbnail,
            fileType: item.fileType,
            sellerName: item.sellerName,
            originalPrice: item.originalPrice,
            price: item.price,
        })),
        subtotal: doc.subtotal,
        discount: doc.discount,
        coupon: doc.coupon ?? null,
        total: doc.total,
        currency: doc.currency,
        payment: {
            gateway: doc.payment?.gateway ?? null,
            status: doc.payment?.status ?? PAYMENT_STATUS.UNPAID,
            transactionId: doc.payment?.transactionId ?? null,
            validatedAt: doc.payment?.validatedAt ?? null,
        },
        createdAt: doc.createdAt,
        paidAt: doc.paidAt ?? null,
    };
}

async function buildDraft(user, productIds) {
    const products = await collections.products();
    const orders = await collections.orders();
    const objectIds = productIds.map((id) => new ObjectId(id));
    const buyerId = new ObjectId(user.id);

    const [found, purchased] = await Promise.all([
        products
            .find({ _id: { $in: objectIds }, status: PRODUCT_STATUS.APPROVED })
            .toArray(),
        orders
            .find({
                buyerId,
                status: ORDER_STATUS.PAID,
                "items.productId": { $in: objectIds },
            })
            .toArray(),
    ]);

    const byId = new Map(found.map((doc) => [doc._id.toString(), doc]));
    const purchasedIds = new Set(
        purchased.flatMap((order) =>
            order.items.map((item) => item.productId.toString())
        )
    );

    const issues = [];
    const items = [];

    for (const id of productIds) {
        const product = byId.get(id);
        if (!product) {
            issues.push({ productId: id, reason: "unavailable" });
        } else if (purchasedIds.has(id)) {
            issues.push({ productId: id, reason: "already_purchased", name: product.name });
        } else if (product.sellerId.toString() === user.id) {
            issues.push({ productId: id, reason: "own_product", name: product.name });
        } else {
            items.push(product);
        }
    }

    let subtotalCents = 0;
    let totalCents = 0;

    const lines = items.map((product) => {
        const originalCents = toCents(product.price);
        const paidCents = toCents(product.finalPrice);
        const commissionCents = Math.round(paidCents * COMMISSION_RATE);

        subtotalCents += originalCents;
        totalCents += paidCents;

        return {
            productId: product._id,
            sellerId: product.sellerId,
            sellerName: product.sellerName,
            name: product.name,
            thumbnail: product.thumbnail,
            category: product.category,
            fileType: product.fileType,
            quantity: 1,
            originalPrice: fromCents(originalCents),
            price: fromCents(paidCents),
            commission: fromCents(commissionCents),
            sellerEarning: fromCents(paidCents - commissionCents),
        };
    });

    return {
        lines,
        issues,
        subtotal: fromCents(subtotalCents),
        discount: fromCents(subtotalCents - totalCents),
        total: fromCents(totalCents),
    };
}

export async function previewOrder(user, body) {
    const ids = parseOrderItems(body);
    const draft = await buildDraft(user, ids);

    let coupon = null;
    let couponError = null;
    let finalTotal = draft.total;
    let totalDiscount = draft.discount;

    if (body?.couponCode && String(body.couponCode).trim() && draft.total > 0) {
        try {
            const validated = await validateCouponForBuyer(
                user,
                body.couponCode,
                toCents(draft.total)
            );
            coupon = {
                code: validated.code,
                discountType: validated.discountType,
                discountValue: validated.discountValue,
                discountAmount: validated.discountAmount,
            };
            finalTotal = validated.finalTotal;
            totalDiscount = fromCents(
                toCents(draft.discount) + validated.discountCents
            );
        } catch (err) {
            couponError = err.message;
        }
    }

    return {
        items: draft.lines.map((line) => ({
            productId: line.productId.toString(),
            name: line.name,
            thumbnail: line.thumbnail,
            fileType: line.fileType,
            sellerName: line.sellerName,
            originalPrice: line.originalPrice,
            price: line.price,
        })),
        subtotal: draft.subtotal,
        discount: totalDiscount,
        coupon,
        couponError,
        total: finalTotal,
        currency: CURRENCY,
        issues: draft.issues,
        canCheckout: draft.issues.length === 0 && draft.lines.length > 0,
    };
}

export async function createOrder(user, body) {
    const ids = parseOrderItems(body);
    const draft = await buildDraft(user, ids);

    if (draft.issues.length > 0) {
        throw new ApiError(409, "Some products in your cart cannot be purchased.", {
            code: "ORDER_ISSUES",
            issues: draft.issues,
        });
    }

    let coupon = null;
    let finalTotal = draft.total;
    let totalDiscount = draft.discount;

    if (body?.couponCode && String(body.couponCode).trim()) {
        const validated = await validateCouponForBuyer(
            user,
            body.couponCode,
            toCents(draft.total)
        );
        coupon = {
            code: validated.code,
            discountType: validated.discountType,
            discountValue: validated.discountValue,
            discountAmount: validated.discountAmount,
        };
        finalTotal = validated.finalTotal;
        totalDiscount = fromCents(
            toCents(draft.discount) + validated.discountCents
        );
    }

    const orders = await collections.orders();
    const now = new Date();

    const base = {
        buyerId: new ObjectId(user.id),
        buyerName: user.name,
        buyerEmail: user.email,
        items: draft.lines,
        subtotal: draft.subtotal,
        discount: totalDiscount,
        coupon,
        total: finalTotal,
        currency: CURRENCY,
        status: ORDER_STATUS.PENDING,
        payment: {
            gateway: "stripe",
            status: PAYMENT_STATUS.UNPAID,
            sessionId: null,
            transactionId: null,
            validatedAt: null,
        },
        createdAt: now,
        updatedAt: now,
        paidAt: null,
    };

    for (let attempt = 0; attempt < 5; attempt++) {
        const doc = { ...base, orderCode: makeOrderCode() };
        try {
            const { insertedId } = await orders.insertOne(doc);
            return toBuyerOrder({ ...doc, _id: insertedId });
        } catch (error) {
            if (error?.code !== 11000) throw error;
        }
    }
    throw new ApiError(500, "Could not create the order. Please try again.");
}

export async function listMyOrders(user, query) {
    const filter = { buyerId: new ObjectId(user.id) };

    if (query.status !== undefined && query.status !== "") {
        if (!Object.values(ORDER_STATUS).includes(query.status)) {
            throw new ApiError(400, "Validation failed.", {
                code: "VALIDATION_ERROR",
                errors: { status: "Invalid status" },
            });
        }
        filter.status = query.status;
    }

    const page = Math.min(Math.max(Number.parseInt(query.page, 10) || 1, 1), 100000);
    const limit = Math.min(Math.max(Number.parseInt(query.limit, 10) || 10, 1), 50);

    const orders = await collections.orders();
    const [docs, total] = await Promise.all([
        orders
            .find(filter)
            .sort({ createdAt: -1, _id: -1 })
            .skip((page - 1) * limit)
            .limit(limit)
            .toArray(),
        orders.countDocuments(filter),
    ]);

    const totalPages = Math.max(Math.ceil(total / limit), 1);
    return {
        orders: docs.map(toBuyerOrder),
        pagination: {
            page,
            limit,
            total,
            totalPages,
            hasNext: page < totalPages,
            hasPrev: page > 1,
        },
    };
}

export async function getMyOrder(user, id) {
    if (!isValidObjectId(id)) throw new ApiError(404, "Order not found.");
    const orders = await collections.orders();

    const order = await orders.findOne({
        _id: new ObjectId(id),
        buyerId: new ObjectId(user.id),
    });

    if (!order) throw new ApiError(404, "Order not found.");

    return toBuyerOrder(order);
}
