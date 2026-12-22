import Stripe from "stripe";
import { ObjectId } from "mongodb";
import { collections } from "../../config/db.js";
import { env } from "../../config/env.js";
import { ORDER_STATUS, PAYMENT_STATUS } from "../../constants/status.js";
import { ApiError } from "../../utils/ApiError.js";
import { toCents } from "../../utils/money.js";
import { isValidObjectId } from "../../utils/objectId.js";
import { toBuyerOrder } from "../order/order.service.js";
import { recordCouponRedemption } from "../coupon/coupon.service.js";

let stripeInstance;

function getStripe() {
    if (!env.stripeSecretKey) {
        throw new ApiError(
            503,
            "Stripe is not configured on the server yet. Add STRIPE_SECRET_KEY to .env.",
            { code: "PAYMENT_NOT_CONFIGURED" }
        );
    }
    if (!stripeInstance) {
        stripeInstance = new Stripe(env.stripeSecretKey);
    }
    return stripeInstance;
}

function getClientBaseUrl(originHeader) {
    if (originHeader && env.clientOrigins.includes(originHeader)) {
        return originHeader.replace(/\/+$/, "");
    }
    return (env.clientOrigins[0] || "http://localhost:3000").replace(/\/+$/, "");
}

function toAdminPayment(doc) {
    return {
        id: doc._id.toString(),
        orderId: doc._id.toString(),
        orderCode: doc.orderCode,
        buyerName: doc.buyerName,
        buyerEmail: doc.buyerEmail,
        gateway: doc.payment?.gateway ?? "stripe",
        transactionId: doc.payment?.transactionId ?? null,
        amount: doc.total,
        currency: doc.currency ?? "USD",
        paymentStatus: doc.payment?.status ?? PAYMENT_STATUS.UNPAID,
        orderStatus: doc.status,
        validatedAt: doc.payment?.validatedAt ?? null,
        createdAt: doc.createdAt,
    };
}

/**
 * Atomically transitions a pending order to paid, increments product sales,
 * and records coupon usage (if any). Safe to call multiple times (idempotent).
 */
export async function markOrderPaid({
    orderId,
    sessionId = null,
    transactionId = null,
    validatedAt = new Date(),
}) {
    const orders = await collections.orders();
    const filter = {
        _id: new ObjectId(orderId),
        status: { $ne: ORDER_STATUS.PAID },
    };

    const updated = await orders.findOneAndUpdate(
        filter,
        {
            $set: {
                status: ORDER_STATUS.PAID,
                paidAt: validatedAt,
                updatedAt: new Date(),
                "payment.status": PAYMENT_STATUS.PAID,
                "payment.sessionId": sessionId,
                "payment.transactionId": transactionId,
                "payment.validatedAt": validatedAt,
            },
        },
        { returnDocument: "after" }
    );

    if (!updated) {
        return orders.findOne({ _id: new ObjectId(orderId) });
    }

    const products = await collections.products();
    const bulkOps = (updated.items || []).map((item) => ({
        updateOne: {
            filter: { _id: item.productId },
            update: { $inc: { totalSales: item.quantity || 1 } },
        },
    }));

    if (bulkOps.length > 0) {
        await products.bulkWrite(bulkOps, { ordered: false });
    }

    if (updated.coupon?.code) {
        await recordCouponRedemption(
            updated.coupon.code,
            updated.buyerId.toString()
        ).catch((err) => {
            console.error("Failed to record coupon redemption:", err.message);
        });
    }

    return updated;
}

export async function markOrderStatus(orderId, status, paymentStatus) {
    if (!isValidObjectId(orderId)) return null;
    const orders = await collections.orders();

    return orders.findOneAndUpdate(
        {
            _id: new ObjectId(orderId),
            status: ORDER_STATUS.PENDING,
        },
        {
            $set: {
                status,
                updatedAt: new Date(),
                "payment.status": paymentStatus,
            },
        },
        { returnDocument: "after" }
    );
}

export async function createCheckoutSession(user, orderId, originHeader) {
    if (!isValidObjectId(orderId)) {
        throw new ApiError(404, "Order not found.");
    }

    const orders = await collections.orders();
    const order = await orders.findOne({
        _id: new ObjectId(orderId),
        buyerId: new ObjectId(user.id),
    });

    if (!order) throw new ApiError(404, "Order not found.");
    if (order.status === ORDER_STATUS.PAID) {
        throw new ApiError(409, "This order is already paid.", {
            code: "ORDER_ALREADY_PAID",
        });
    }

    const stripe = getStripe();
    const baseUrl = getClientBaseUrl(originHeader);

    // Apply proportional coupon discount if present so Stripe line items match order.total exactly
    const totalCents = toCents(order.total);
    const itemsTotalCents = order.items.reduce(
        (sum, item) => sum + toCents(item.price),
        0
    );

    let allocatedCents = 0;
    const lineItems = order.items.map((item, idx) => {
        const baseCents = toCents(item.price);
        let unitAmount = baseCents;

        if (order.coupon?.discountAmount > 0 && itemsTotalCents > 0) {
            if (idx === order.items.length - 1) {
                unitAmount = Math.max(totalCents - allocatedCents, 0);
            } else {
                unitAmount = Math.round((baseCents / itemsTotalCents) * totalCents);
                allocatedCents += unitAmount;
            }
        }

        return {
            quantity: item.quantity || 1,
            price_data: {
                currency: (order.currency || "USD").toLowerCase(),
                unit_amount: unitAmount,
                product_data: {
                    name: item.name,
                    description: `Digital asset by ${item.sellerName} (${item.fileType})`,
                    images:
                        item.thumbnail && /^https?:\/\//i.test(item.thumbnail)
                            ? [item.thumbnail]
                            : [],
                },
            },
        };
    });

    const session = await stripe.checkout.sessions.create({
        mode: "payment",
        customer_email: user.email,
        line_items: lineItems,
        metadata: {
            orderId: order._id.toString(),
            orderCode: order.orderCode,
            buyerId: user.id,
        },
        success_url: `${baseUrl}/payment/success?session_id={CHECKOUT_SESSION_ID}&order_id=${order._id.toString()}`,
        cancel_url: `${baseUrl}/payment/cancelled?order_id=${order._id.toString()}`,
    });

    await orders.updateOne(
        { _id: order._id },
        {
            $set: {
                "payment.sessionId": session.id,
                "payment.gateway": "stripe",
                updatedAt: new Date(),
            },
        }
    );

    return {
        sessionId: session.id,
        url: session.url,
        orderCode: order.orderCode,
    };
}

export async function verifyCheckoutSession(user, sessionId) {
    if (!sessionId || typeof sessionId !== "string") {
        throw new ApiError(400, "Payment session ID is required.");
    }

    const stripe = getStripe();
    let session;
    try {
        session = await stripe.checkout.sessions.retrieve(sessionId, {
            expand: ["payment_intent"],
        });
    } catch {
        throw new ApiError(404, "Payment session not found.");
    }

    const orderId = session.metadata?.orderId;
    if (!isValidObjectId(orderId)) {
        throw new ApiError(400, "Invalid order metadata on payment session.");
    }

    const orders = await collections.orders();
    const existing = await orders.findOne({
        _id: new ObjectId(orderId),
        buyerId: new ObjectId(user.id),
    });

    if (!existing) {
        throw new ApiError(404, "Order not found.");
    }

    if (session.payment_status !== "paid") {
        if (session.status === "expired") {
            await markOrderStatus(
                orderId,
                ORDER_STATUS.FAILED,
                PAYMENT_STATUS.FAILED
            );
        }
        return {
            paid: false,
            paymentStatus: session.payment_status,
            order: toBuyerOrder(existing),
        };
    }

    const transactionId =
        typeof session.payment_intent === "string"
            ? session.payment_intent
            : session.payment_intent?.id ?? session.id;

    const updated = await markOrderPaid({
        orderId,
        sessionId: session.id,
        transactionId,
        validatedAt: new Date(),
    });

    return {
        paid: true,
        paymentStatus: PAYMENT_STATUS.PAID,
        order: toBuyerOrder(updated),
    };
}

export async function cancelPendingOrder(user, orderId) {
    if (!isValidObjectId(orderId)) {
        throw new ApiError(404, "Order not found.");
    }

    const orders = await collections.orders();
    const order = await orders.findOne({
        _id: new ObjectId(orderId),
        buyerId: new ObjectId(user.id),
    });

    if (!order) throw new ApiError(404, "Order not found.");

    if (order.status === ORDER_STATUS.PENDING) {
        const updated = await markOrderStatus(
            orderId,
            ORDER_STATUS.CANCELLED,
            PAYMENT_STATUS.CANCELLED
        );
        return toBuyerOrder(updated || order);
    }

    return toBuyerOrder(order);
}

export async function handleStripeWebhook(rawBody, signature) {
    if (!env.stripeWebhookSecret) {
        throw new ApiError(
            503,
            "STRIPE_WEBHOOK_SECRET is not configured on the server."
        );
    }
    if (!signature) {
        throw new ApiError(400, "Missing Stripe signature header.");
    }

    const stripe = getStripe();
    let event;
    try {
        event = stripe.webhooks.constructEvent(
            rawBody,
            signature,
            env.stripeWebhookSecret
        );
    } catch (err) {
        throw new ApiError(400, `Webhook signature verification failed: ${err.message}`);
    }

    const session = event.data.object;
    const orderId = session?.metadata?.orderId;

    if (event.type === "checkout.session.completed" && isValidObjectId(orderId)) {
        if (session.payment_status === "paid") {
            const transactionId =
                typeof session.payment_intent === "string"
                    ? session.payment_intent
                    : session.id;
            await markOrderPaid({
                orderId,
                sessionId: session.id,
                transactionId,
                validatedAt: new Date(event.created * 1000),
            });
        }
    } else if (
        event.type === "checkout.session.expired" &&
        isValidObjectId(orderId)
    ) {
        await markOrderStatus(orderId, ORDER_STATUS.FAILED, PAYMENT_STATUS.FAILED);
    } else if (
        event.type === "checkout.session.async_payment_failed" &&
        isValidObjectId(orderId)
    ) {
        await markOrderStatus(orderId, ORDER_STATUS.FAILED, PAYMENT_STATUS.FAILED);
    }

    return { received: true, type: event.type };
}

export async function listAdminPayments(query) {
    const filter = {};
    const search = typeof query.search === "string" ? query.search.trim() : "";

    if (search) {
        const escaped = search.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
        filter.$or = [
            { "payment.transactionId": { $regex: escaped, $options: "i" } },
            { orderCode: { $regex: escaped, $options: "i" } },
            { buyerEmail: { $regex: escaped, $options: "i" } },
        ];
    }

    if (query.status && Object.values(PAYMENT_STATUS).includes(query.status)) {
        filter["payment.status"] = query.status;
    }

    const page = Math.min(Math.max(Number.parseInt(query.page, 10) || 1, 1), 100000);
    const limit = Math.min(Math.max(Number.parseInt(query.limit, 10) || 12, 1), 50);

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
        payments: docs.map(toAdminPayment),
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
