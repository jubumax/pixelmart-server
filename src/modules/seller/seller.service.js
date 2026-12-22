import { ObjectId } from "mongodb";
import { collections } from "../../config/db.js";
import { COMMISSION_RATE, CURRENCY } from "../../constants/commission.js";
import { ORDER_STATUS } from "../../constants/status.js";

const roundMoney = (val) => Math.round((Number(val) || 0) * 100) / 100;

export async function listSellerSales(user, query) {
    const sellerId = new ObjectId(user.id);
    const page = Math.min(Math.max(Number.parseInt(query.page, 10) || 1, 1), 10000);
    const limit = Math.min(Math.max(Number.parseInt(query.limit, 10) || 12, 1), 50);

    const orders = await collections.orders();
    const basePipeline = [
        { $match: { status: ORDER_STATUS.PAID, "items.sellerId": sellerId } },
        { $unwind: "$items" },
        { $match: { "items.sellerId": sellerId } },
    ];

    const [rows, countRows] = await Promise.all([
        orders
            .aggregate([
                ...basePipeline,
                { $sort: { paidAt: -1, createdAt: -1, _id: -1 } },
                { $skip: (page - 1) * limit },
                { $limit: limit },
                {
                    $project: {
                        _id: 0,
                        orderId: { $toString: "$_id" },
                        orderCode: "$orderCode",
                        purchasedAt: { $ifNull: ["$paidAt", "$createdAt"] },
                        productId: { $toString: "$items.productId" },
                        productName: "$items.name",
                        productThumbnail: "$items.thumbnail",
                        fileType: "$items.fileType",
                        quantity: { $ifNull: ["$items.quantity", 1] },
                        grossSale: "$items.price",
                        commission: "$items.commission",
                        netEarning: "$items.sellerEarning",
                    },
                },
            ])
            .toArray(),
        orders.aggregate([...basePipeline, { $count: "total" }]).toArray(),
    ]);

    const total = countRows[0]?.total ?? 0;
    const totalPages = Math.max(Math.ceil(total / limit), 1);

    return {
        sales: rows.map((row) => ({
            ...row,
            grossSale: roundMoney(row.grossSale),
            commission: roundMoney(row.commission),
            netEarning: roundMoney(row.netEarning),
        })),
        currency: CURRENCY,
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

export async function getSellerEarnings(user, query) {
    const sellerId = new ObjectId(user.id);
    const page = Math.min(Math.max(Number.parseInt(query.page, 10) || 1, 1), 10000);
    const limit = Math.min(Math.max(Number.parseInt(query.limit, 10) || 12, 1), 50);

    const orders = await collections.orders();
    const basePipeline = [
        { $match: { status: ORDER_STATUS.PAID, "items.sellerId": sellerId } },
        { $unwind: "$items" },
        { $match: { "items.sellerId": sellerId } },
    ];

    const [summaryRows, historyRows, countRows] = await Promise.all([
        orders
            .aggregate([
                ...basePipeline,
                {
                    $group: {
                        _id: null,
                        grossSales: { $sum: "$items.price" },
                        commission: { $sum: "$items.commission" },
                        netEarnings: { $sum: "$items.sellerEarning" },
                        totalItemsSold: {
                            $sum: { $ifNull: ["$items.quantity", 1] },
                        },
                    },
                },
            ])
            .toArray(),
        orders
            .aggregate([
                ...basePipeline,
                {
                    $group: {
                        _id: "$_id",
                        orderCode: { $first: "$orderCode" },
                        purchasedAt: {
                            $first: { $ifNull: ["$paidAt", "$createdAt"] },
                        },
                        itemCount: {
                            $sum: { $ifNull: ["$items.quantity", 1] },
                        },
                        grossSale: { $sum: "$items.price" },
                        commission: { $sum: "$items.commission" },
                        netEarning: { $sum: "$items.sellerEarning" },
                        products: { $push: "$items.name" },
                    },
                },
                { $sort: { purchasedAt: -1, _id: -1 } },
                { $skip: (page - 1) * limit },
                { $limit: limit },
            ])
            .toArray(),
        orders
            .aggregate([
                ...basePipeline,
                { $group: { _id: "$_id" } },
                { $count: "total" },
            ])
            .toArray(),
    ]);

    const summary = summaryRows[0] || {
        grossSales: 0,
        commission: 0,
        netEarnings: 0,
        totalItemsSold: 0,
    };

    const total = countRows[0]?.total ?? 0;
    const totalPages = Math.max(Math.ceil(total / limit), 1);

    return {
        summary: {
            grossSales: roundMoney(summary.grossSales),
            commission: roundMoney(summary.commission),
            netEarnings: roundMoney(summary.netEarnings),
            totalItemsSold: summary.totalItemsSold,
            commissionRate: COMMISSION_RATE,
            sellerShareRate: 1 - COMMISSION_RATE,
            currency: CURRENCY,
        },
        history: historyRows.map((row) => ({
            orderId: row._id.toString(),
            orderCode: row.orderCode,
            purchasedAt: row.purchasedAt,
            itemCount: row.itemCount,
            products: row.products,
            grossSale: roundMoney(row.grossSale),
            commission: roundMoney(row.commission),
            netEarning: roundMoney(row.netEarning),
        })),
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
