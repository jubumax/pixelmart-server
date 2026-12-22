import { ObjectId } from "mongodb";
import { collections } from "../../config/db.js";
import { CURRENCY } from "../../constants/commission.js";
import { ROLES } from "../../constants/roles.js";
import {
    APPLICATION_STATUS,
    ORDER_STATUS,
    PRODUCT_STATUS,
} from "../../constants/status.js";

const roundMoney = (val) => Math.round((Number(val) || 0) * 100) / 100;

function getLastNMonths(n = 6) {
    const months = [];
    const now = new Date();
    for (let i = n - 1; i >= 0; i--) {
        const d = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth() - i, 1));
        const year = d.getUTCFullYear();
        const month = d.getUTCMonth() + 1;
        const key = `${year}-${String(month).padStart(2, "0")}`;
        const label = d.toLocaleString("en-US", { month: "short", timeZone: "UTC" });
        months.push({ key, label, year, month });
    }
    return {
        months,
        since: new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth() - (n - 1), 1)),
    };
}

export async function getBuyerDashboard(user) {
    const buyerId = new ObjectId(user.id);
    const [orders, reviews] = await Promise.all([
        collections.orders(),
        collections.reviews(),
    ]);

    const [statsRows, totalReviews, recentPurchases, recentDownloadRows] =
        await Promise.all([
            orders
                .aggregate([
                    { $match: { buyerId, status: ORDER_STATUS.PAID } },
                    {
                        $group: {
                            _id: null,
                            totalPurchases: { $sum: 1 },
                            totalSpent: { $sum: "$total" },
                            downloadableProducts: { $sum: { $size: "$items" } },
                        },
                    },
                ])
                .toArray(),
            reviews.countDocuments({ buyerId }),
            orders
                .find({ buyerId })
                .sort({ createdAt: -1, _id: -1 })
                .limit(5)
                .toArray(),
            orders
                .aggregate([
                    { $match: { buyerId, status: ORDER_STATUS.PAID } },
                    { $unwind: "$items" },
                    {
                        $addFields: {
                            sortDate: {
                                $ifNull: ["$items.lastAccessedAt", "$paidAt", "$createdAt"],
                            },
                        },
                    },
                    { $sort: { sortDate: -1 } },
                    { $limit: 5 },
                    {
                        $project: {
                            _id: 0,
                            productId: { $toString: "$items.productId" },
                            orderCode: "$orderCode",
                            name: "$items.name",
                            thumbnail: "$items.thumbnail",
                            fileType: "$items.fileType",
                            sellerName: "$items.sellerName",
                            purchasedAt: { $ifNull: ["$paidAt", "$createdAt"] },
                            lastAccessedAt: "$items.lastAccessedAt",
                            downloadCount: { $ifNull: ["$items.downloadCount", 0] },
                        },
                    },
                ])
                .toArray(),
        ]);

    const stats = statsRows[0] || {
        totalPurchases: 0,
        totalSpent: 0,
        downloadableProducts: 0,
    };

    return {
        stats: {
            totalPurchases: stats.totalPurchases,
            totalSpent: roundMoney(stats.totalSpent),
            downloadableProducts: stats.downloadableProducts,
            totalReviews,
            currency: CURRENCY,
        },
        recentPurchases: recentPurchases.map((doc) => ({
            id: doc._id.toString(),
            orderCode: doc.orderCode,
            itemCount: doc.items?.length ?? 0,
            firstItemName: doc.items?.[0]?.name ?? "Digital asset",
            total: roundMoney(doc.total),
            status: doc.status,
            paymentStatus: doc.payment?.status ?? "unpaid",
            createdAt: doc.createdAt,
        })),
        recentDownloads: recentDownloadRows,
    };
}

export async function getSellerDashboard(user) {
    const sellerId = new ObjectId(user.id);
    const { months, since } = getLastNMonths(6);

    const [products, orders] = await Promise.all([
        collections.products(),
        collections.orders(),
    ]);

    const [productStatusRows, ratingRows, salesSummaryRows, monthlyRows, bestSellers] =
        await Promise.all([
            products
                .aggregate([
                    { $match: { sellerId } },
                    { $group: { _id: "$status", count: { $sum: 1 } } },
                ])
                .toArray(),
            products
                .aggregate([
                    { $match: { sellerId, status: PRODUCT_STATUS.APPROVED } },
                    {
                        $group: {
                            _id: null,
                            reviewCount: { $sum: { $ifNull: ["$reviewCount", 0] } },
                            ratingTotal: {
                                $sum: {
                                    $multiply: [
                                        { $ifNull: ["$averageRating", 0] },
                                        { $ifNull: ["$reviewCount", 0] },
                                    ],
                                },
                            },
                        },
                    },
                ])
                .toArray(),
            orders
                .aggregate([
                    { $match: { status: ORDER_STATUS.PAID, "items.sellerId": sellerId } },
                    { $unwind: "$items" },
                    { $match: { "items.sellerId": sellerId } },
                    {
                        $group: {
                            _id: null,
                            totalSales: { $sum: { $ifNull: ["$items.quantity", 1] } },
                            grossSales: { $sum: "$items.price" },
                            estimatedEarnings: { $sum: "$items.sellerEarning" },
                        },
                    },
                ])
                .toArray(),
            orders
                .aggregate([
                    {
                        $match: {
                            status: ORDER_STATUS.PAID,
                            "items.sellerId": sellerId,
                            paidAt: { $gte: since },
                        },
                    },
                    { $unwind: "$items" },
                    { $match: { "items.sellerId": sellerId } },
                    {
                        $group: {
                            _id: {
                                $dateToString: { format: "%Y-%m", date: "$paidAt" },
                            },
                            sales: { $sum: { $ifNull: ["$items.quantity", 1] } },
                            gross: { $sum: "$items.price" },
                            earnings: { $sum: "$items.sellerEarning" },
                        },
                    },
                ])
                .toArray(),
            products
                .find({ sellerId, status: PRODUCT_STATUS.APPROVED })
                .sort({ totalSales: -1, averageRating: -1, createdAt: -1 })
                .limit(5)
                .toArray(),
        ]);

    const statusCounts = {
        approved: 0,
        pending: 0,
        rejected: 0,
        archived: 0,
    };
    let totalProducts = 0;
    for (const row of productStatusRows) {
        if (statusCounts[row._id] !== undefined) statusCounts[row._id] = row.count;
        totalProducts += row.count;
    }

    const ratingRow = ratingRows[0];
    const averageRating =
        ratingRow && ratingRow.reviewCount > 0
            ? Math.round((ratingRow.ratingTotal / ratingRow.reviewCount) * 10) / 10
            : 0;

    const salesSummary = salesSummaryRows[0] || {
        totalSales: 0,
        grossSales: 0,
        estimatedEarnings: 0,
    };

    const monthlyMap = new Map(monthlyRows.map((row) => [row._id, row]));
    const monthlyStats = months.map((m) => {
        const hit = monthlyMap.get(m.key);
        return {
            month: m.label,
            key: m.key,
            sales: hit?.sales ?? 0,
            gross: roundMoney(hit?.gross ?? 0),
            earnings: roundMoney(hit?.earnings ?? 0),
        };
    });

    return {
        stats: {
            totalProducts,
            approvedProducts: statusCounts.approved,
            pendingProducts: statusCounts.pending,
            rejectedProducts: statusCounts.rejected,
            archivedProducts: statusCounts.archived,
            totalSales: salesSummary.totalSales,
            grossSales: roundMoney(salesSummary.grossSales),
            estimatedEarnings: roundMoney(salesSummary.estimatedEarnings),
            averageRating,
            currency: CURRENCY,
        },
        monthlyStats,
        bestSellingProducts: bestSellers.map((p) => ({
            id: p._id.toString(),
            name: p.name,
            category: p.category,
            thumbnail: p.thumbnail,
            price: p.finalPrice ?? p.price,
            totalSales: p.totalSales ?? 0,
            averageRating: p.averageRating ?? 0,
            fileType: p.fileType,
        })),
    };
}

export async function getAdminDashboard() {
    const { months, since } = getLastNMonths(6);

    const [users, products, orders, applications, categories] = await Promise.all([
        collections.users(),
        collections.products(),
        collections.orders(),
        collections.sellerApplications(),
        collections.categories(),
    ]);

    const [
        roleRows,
        productStatusRows,
        orderSummaryRows,
        monthlyRevenueRows,
        monthlyUserRows,
        categoryRows,
        pendingApplications,
        activeCategories,
    ] = await Promise.all([
        users.aggregate([{ $group: { _id: "$role", count: { $sum: 1 } } }]).toArray(),
        products
            .aggregate([{ $group: { _id: "$status", count: { $sum: 1 } } }])
            .toArray(),
        orders
            .aggregate([
                {
                    $group: {
                        _id: "$status",
                        count: { $sum: 1 },
                        revenue: { $sum: "$total" },
                    },
                },
            ])
            .toArray(),
        orders
            .aggregate([
                {
                    $match: {
                        status: ORDER_STATUS.PAID,
                        paidAt: { $gte: since },
                    },
                },
                {
                    $group: {
                        _id: {
                            $dateToString: { format: "%Y-%m", date: "$paidAt" },
                        },
                        orders: { $sum: 1 },
                        revenue: { $sum: "$total" },
                    },
                },
            ])
            .toArray(),
        users
            .aggregate([
                { $match: { createdAt: { $gte: since } } },
                {
                    $group: {
                        _id: {
                            $dateToString: { format: "%Y-%m", date: "$createdAt" },
                        },
                        users: { $sum: 1 },
                    },
                },
            ])
            .toArray(),
        products
            .aggregate([
                { $match: { status: { $ne: PRODUCT_STATUS.ARCHIVED } } },
                { $group: { _id: "$category", count: { $sum: 1 } } },
                { $sort: { count: -1 } },
            ])
            .toArray(),
        applications.countDocuments({ status: APPLICATION_STATUS.PENDING }),
        categories.find({ active: true }).toArray(),
    ]);

    let totalUsers = 0;
    let totalSellers = 0;
    let totalBuyers = 0;
    let totalAdmins = 0;
    for (const row of roleRows) {
        totalUsers += row.count;
        if (row._id === ROLES.SELLER) totalSellers = row.count;
        else if (row._id === ROLES.ADMIN) totalAdmins = row.count;
        else totalBuyers += row.count;
    }

    let totalProducts = 0;
    let pendingApprovals = 0;
    let approvedProducts = 0;
    for (const row of productStatusRows) {
        totalProducts += row.count;
        if (row._id === PRODUCT_STATUS.PENDING) pendingApprovals = row.count;
        if (row._id === PRODUCT_STATUS.APPROVED) approvedProducts = row.count;
    }

    let totalOrders = 0;
    let paidOrders = 0;
    let verifiedGrossRevenue = 0;
    for (const row of orderSummaryRows) {
        totalOrders += row.count;
        if (row._id === ORDER_STATUS.PAID) {
            paidOrders = row.count;
            verifiedGrossRevenue = row.revenue;
        }
    }

    const revMap = new Map(monthlyRevenueRows.map((r) => [r._id, r]));
    const userMap = new Map(monthlyUserRows.map((r) => [r._id, r]));
    const catNameMap = new Map(activeCategories.map((c) => [c.slug, c.name]));

    const monthlyRevenue = months.map((m) => {
        const hit = revMap.get(m.key);
        return {
            month: m.label,
            key: m.key,
            orders: hit?.orders ?? 0,
            revenue: roundMoney(hit?.revenue ?? 0),
        };
    });

    const monthlyRegistrations = months.map((m) => {
        const hit = userMap.get(m.key);
        return {
            month: m.label,
            key: m.key,
            users: hit?.users ?? 0,
        };
    });

    const categoryDistribution = categoryRows.map((row) => ({
        category: row._id,
        name: catNameMap.get(row._id) || row._id,
        count: row.count,
    }));

    return {
        stats: {
            totalUsers,
            totalSellers,
            totalBuyers,
            totalAdmins,
            totalProducts,
            approvedProducts,
            pendingApprovals,
            pendingApplications,
            totalOrders,
            paidOrders,
            verifiedGrossRevenue: roundMoney(verifiedGrossRevenue),
            platformCommission: roundMoney(verifiedGrossRevenue * 0.1),
            currency: CURRENCY,
        },
        monthlyRevenue,
        monthlyRegistrations,
        categoryDistribution,
    };
}
