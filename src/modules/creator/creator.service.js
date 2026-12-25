import { ObjectId } from "mongodb";
import { collections } from "../../config/db.js";
import { COLLECTIONS } from "../../constants/collections.js";
import { ROLES, USER_STATUS } from "../../constants/roles.js";
import { PRODUCT_STATUS } from "../../constants/status.js";
import { ApiError } from "../../utils/ApiError.js";
import { isValidObjectId } from "../../utils/objectId.js";

export async function listFeaturedCreators(rawLimit) {
    const limit = Math.min(Math.max(Number.parseInt(rawLimit, 10) || 5, 1), 12);
    const products = await collections.products();

    const rows = await products
        .aggregate([
            { $match: { status: PRODUCT_STATUS.APPROVED } },
            {
                $group: {
                    _id: "$sellerId",
                    productCount: { $sum: 1 },
                    totalSales: { $sum: "$totalSales" },
                },
            },
            {
                $lookup: {
                    from: COLLECTIONS.USERS,
                    localField: "_id",
                    foreignField: "_id",
                    as: "seller",
                },
            },
            { $unwind: "$seller" },
            {
                $match: {
                    "seller.role": ROLES.SELLER,
                    "seller.status": { $ne: USER_STATUS.BLOCKED },
                },
            },
            { $sort: { totalSales: -1, productCount: -1, _id: 1 } },
            { $limit: limit },
        ])
        .toArray();

    return rows.map((row) => ({
        id: row._id.toString(),
        name: row.seller.name,
        image: row.seller.image ?? null,
        productCount: row.productCount,
        totalSales: row.totalSales,
    }));
}


export async function getCreatorProfile(id) {
    const notFound = () => new ApiError(404, "Seller not found.");
    if (!isValidObjectId(id)) throw notFound();

    const users = await collections.users();
    const seller = await users.findOne(
        { _id: new ObjectId(id), role: ROLES.SELLER },
        { projection: { name: 1, image: 1, bio: 1, createdAt: 1, status: 1 } }
    );
    if (!seller || seller.status === USER_STATUS.BLOCKED) throw notFound();

    const products = await collections.products();
    const [stats] = await products
        .aggregate([
            { $match: { sellerId: seller._id, status: PRODUCT_STATUS.APPROVED } },
            {
                $group: {
                    _id: null,
                    productCount: { $sum: 1 },
                    totalSales: { $sum: "$totalSales" },
                    reviewCount: { $sum: "$reviewCount" },
                    ratingTotal: {
                        $sum: { $multiply: ["$averageRating", "$reviewCount"] },
                    },
                },
            },
        ])
        .toArray();

    const reviewCount = stats?.reviewCount ?? 0;

    return {
        id: seller._id.toString(),
        name: seller.name,
        image: seller.image ?? null,
        bio: seller.bio ?? null,
        memberSince: seller.createdAt ?? null,
        productCount: stats?.productCount ?? 0,
        totalSales: stats?.totalSales ?? 0,
        reviewCount,
        averageRating: reviewCount
            ? Math.round((stats.ratingTotal / reviewCount) * 10) / 10
            : 0,
    };
}

export async function listCreators(query) {
    const page = Math.max(Number.parseInt(query.page, 10) || 1, 1);
    const limit = Math.min(Math.max(Number.parseInt(query.limit, 10) || 12, 1), 48);

    const users = await collections.users();
    const filter = { role: ROLES.SELLER, status: { $ne: USER_STATUS.BLOCKED } };
    const total = await users.countDocuments(filter);

    const rows = await users
        .aggregate([
            { $match: filter },
            {
                $lookup: {
                    from: COLLECTIONS.PRODUCTS,
                    let: { sid: "$_id" },
                    pipeline: [
                        {
                            $match: {
                                status: PRODUCT_STATUS.APPROVED,
                                $expr: { $eq: ["$sellerId", "$$sid"] },
                            },
                        },
                        {
                            $group: {
                                _id: null,
                                count: { $sum: 1 },
                                sales: { $sum: "$totalSales" },
                            },
                        },
                    ],
                    as: "stats",
                },
            },
            {
                $addFields: {
                    productCount: { $ifNull: [{ $first: "$stats.count" }, 0] },
                    totalSales: { $ifNull: [{ $first: "$stats.sales" }, 0] },
                },
            },
            { $sort: { productCount: -1, totalSales: -1, _id: 1 } },
            { $skip: (page - 1) * limit },
            { $limit: limit },
        ])
        .toArray();

    const totalPages = Math.max(Math.ceil(total / limit), 1);

    return {
        creators: rows.map((row) => ({
            id: row._id.toString(),
            name: row.name,
            image: row.image ?? null,
            productCount: row.productCount,
            totalSales: row.totalSales,
        })),
        pagination: { page, limit, total, totalPages },
    };
}
