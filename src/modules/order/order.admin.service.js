import { ObjectId } from "mongodb";
import { collections } from "../../config/db.js";
import { ORDER_STATUS, PAYMENT_STATUS } from "../../constants/status.js";
import { ApiError } from "../../utils/ApiError.js";
import { isValidObjectId } from "../../utils/objectId.js";

function toAdminOrder(doc) {
    return {
        id: doc._id.toString(),
        orderCode: doc.orderCode,
        buyerId: doc.buyerId.toString(),
        buyerName: doc.buyerName,
        buyerEmail: doc.buyerEmail,
        items: (doc.items || []).map((item) => ({
            productId: item.productId.toString(),
            sellerId: item.sellerId.toString(),
            sellerName: item.sellerName,
            name: item.name,
            thumbnail: item.thumbnail,
            fileType: item.fileType,
            quantity: item.quantity || 1,
            originalPrice: item.originalPrice,
            price: item.price,
            commission: item.commission,
            sellerEarning: item.sellerEarning,
        })),
        subtotal: doc.subtotal,
        discount: doc.discount,
        coupon: doc.coupon ?? null,
        total: doc.total,
        currency: doc.currency ?? "USD",
        status: doc.status,
        payment: {
            gateway: doc.payment?.gateway ?? "stripe",
            status: doc.payment?.status ?? PAYMENT_STATUS.UNPAID,
            transactionId: doc.payment?.transactionId ?? null,
            validatedAt: doc.payment?.validatedAt ?? null,
        },
        createdAt: doc.createdAt,
        paidAt: doc.paidAt ?? null,
    };
}

export async function listAdminOrders(query) {
    const filter = {};
    const search = typeof query.search === "string" ? query.search.trim() : "";

    if (search) {
        const escaped = search.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
        filter.$or = [
            { orderCode: { $regex: escaped, $options: "i" } },
            { buyerEmail: { $regex: escaped, $options: "i" } },
            { buyerName: { $regex: escaped, $options: "i" } },
        ];
    }

    if (query.status && Object.values(ORDER_STATUS).includes(query.status)) {
        filter.status = query.status;
    }

    const page = Math.min(Math.max(Number.parseInt(query.page, 10) || 1, 1), 10000);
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
        orders: docs.map(toAdminOrder),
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

export async function getAdminOrder(id) {
    if (!isValidObjectId(id)) throw new ApiError(404, "Order not found.");
    const orders = await collections.orders();
    const order = await orders.findOne({ _id: new ObjectId(id) });
    if (!order) throw new ApiError(404, "Order not found.");
    return toAdminOrder(order);
}
