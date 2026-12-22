import { ObjectId } from "mongodb";
import { collections } from "../../config/db.js";
import { COLLECTIONS } from "../../constants/collections.js";
import { ORDER_STATUS, PRODUCT_STATUS } from "../../constants/status.js";
import { ApiError } from "../../utils/ApiError.js";
import { isValidObjectId } from "../../utils/objectId.js";

function toReviewDto(doc) {
    return {
        id: doc._id.toString(),
        productId: doc.productId.toString(),
        productName: doc.productName ?? null,
        productThumbnail: doc.productThumbnail ?? null,
        sellerId: doc.sellerId.toString(),
        buyerId: doc.buyerId.toString(),
        buyerName: doc.buyerName,
        buyerImage: doc.buyerImage ?? null,
        rating: doc.rating,
        comment: doc.comment,
        verifiedPurchase: true,
        createdAt: doc.createdAt,
        updatedAt: doc.updatedAt ?? doc.createdAt,
    };
}

function validateReviewInput(body, { requireProductId = false } = {}) {
    const errors = {};
    const rating = Number(body?.rating);
    const comment = typeof body?.comment === "string" ? body.comment.trim() : "";

    if (requireProductId) {
        if (!isValidObjectId(body?.productId)) {
            errors.productId = "Valid product ID is required";
        }
    }

    if (!Number.isInteger(rating) || rating < 1 || rating > 5) {
        errors.rating = "Rating must be a whole number between 1 and 5";
    }

    if (comment.length < 5) {
        errors.comment = "Review comment must be at least 5 characters";
    } else if (comment.length > 1000) {
        errors.comment = "Review comment must be 1000 characters or fewer";
    }

    if (Object.keys(errors).length > 0) {
        throw new ApiError(400, "Validation failed.", {
            code: "VALIDATION_ERROR",
            errors,
        });
    }

    return {
        productId: requireProductId ? body.productId : undefined,
        rating,
        comment,
    };
}

async function recalculateProductRating(productId) {
    const reviews = await collections.reviews();
    const products = await collections.products();
    const objectId =
        productId instanceof ObjectId ? productId : new ObjectId(productId);

    const [stats] = await reviews
        .aggregate([
            { $match: { productId: objectId } },
            {
                $group: {
                    _id: "$productId",
                    averageRating: { $avg: "$rating" },
                    reviewCount: { $sum: 1 },
                },
            },
        ])
        .toArray();

    const averageRating = stats
        ? Math.round(stats.averageRating * 10) / 10
        : 0;
    const reviewCount = stats?.reviewCount ?? 0;

    await products.updateOne(
        { _id: objectId },
        { $set: { averageRating, reviewCount } }
    );
}

export async function listFeaturedReviews(rawLimit) {
    const limit = Math.min(Math.max(Number.parseInt(rawLimit, 10) || 6, 1), 12);
    const reviews = await collections.reviews();

    const docs = await reviews
        .aggregate([
            { $sort: { rating: -1, createdAt: -1 } },
            {
                $lookup: {
                    from: COLLECTIONS.PRODUCTS,
                    localField: "productId",
                    foreignField: "_id",
                    as: "product",
                },
            },
            { $unwind: "$product" },
            { $match: { "product.status": PRODUCT_STATUS.APPROVED } },
            {
                $lookup: {
                    from: COLLECTIONS.USERS,
                    localField: "buyerId",
                    foreignField: "_id",
                    as: "buyer",
                },
            },
            { $unwind: { path: "$buyer", preserveNullAndEmptyArrays: true } },
            { $limit: limit },
            {
                $project: {
                    productId: 1,
                    sellerId: 1,
                    buyerId: 1,
                    buyerName: { $ifNull: ["$buyer.name", "$buyerName"] },
                    buyerImage: "$buyer.image",
                    productName: "$product.name",
                    productThumbnail: "$product.thumbnail",
                    rating: 1,
                    comment: 1,
                    createdAt: 1,
                    updatedAt: 1,
                },
            },
        ])
        .toArray();

    return docs.map(toReviewDto);
}

export async function listProductReviews(productId, query) {
    if (!isValidObjectId(productId)) {
        throw new ApiError(404, "Product not found.");
    }

    const objectId = new ObjectId(productId);
    const page = Math.min(Math.max(Number.parseInt(query.page, 10) || 1, 1), 10000);
    const limit = Math.min(Math.max(Number.parseInt(query.limit, 10) || 10, 1), 50);

    const reviews = await collections.reviews();
    const [docs, total, breakdownRows] = await Promise.all([
        reviews
            .aggregate([
                { $match: { productId: objectId } },
                { $sort: { createdAt: -1, _id: -1 } },
                { $skip: (page - 1) * limit },
                { $limit: limit },
                {
                    $lookup: {
                        from: COLLECTIONS.USERS,
                        localField: "buyerId",
                        foreignField: "_id",
                        as: "buyer",
                    },
                },
                { $unwind: { path: "$buyer", preserveNullAndEmptyArrays: true } },
                {
                    $project: {
                        productId: 1,
                        sellerId: 1,
                        buyerId: 1,
                        buyerName: { $ifNull: ["$buyer.name", "$buyerName"] },
                        buyerImage: "$buyer.image",
                        rating: 1,
                        comment: 1,
                        createdAt: 1,
                        updatedAt: 1,
                    },
                },
            ])
            .toArray(),
        reviews.countDocuments({ productId: objectId }),
        reviews
            .aggregate([
                { $match: { productId: objectId } },
                { $group: { _id: "$rating", count: { $sum: 1 } } },
            ])
            .toArray(),
    ]);

    const breakdown = { 1: 0, 2: 0, 3: 0, 4: 0, 5: 0 };
    for (const row of breakdownRows) {
        if (breakdown[row._id] !== undefined) breakdown[row._id] = row.count;
    }

    const totalPages = Math.max(Math.ceil(total / limit), 1);

    return {
        reviews: docs.map(toReviewDto),
        breakdown,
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

export async function listMyReviews(user) {
    const buyerId = new ObjectId(user.id);
    const reviews = await collections.reviews();
    const orders = await collections.orders();

    const [reviewDocs, paidOrders] = await Promise.all([
        reviews
            .aggregate([
                { $match: { buyerId } },
                { $sort: { createdAt: -1, _id: -1 } },
                {
                    $lookup: {
                        from: COLLECTIONS.PRODUCTS,
                        localField: "productId",
                        foreignField: "_id",
                        as: "product",
                    },
                },
                { $unwind: { path: "$product", preserveNullAndEmptyArrays: true } },
                {
                    $project: {
                        productId: 1,
                        sellerId: 1,
                        buyerId: 1,
                        buyerName: 1,
                        productName: { $ifNull: ["$product.name", "$productName"] },
                        productThumbnail: {
                            $ifNull: ["$product.thumbnail", "$productThumbnail"],
                        },
                        rating: 1,
                        comment: 1,
                        createdAt: 1,
                        updatedAt: 1,
                    },
                },
            ])
            .toArray(),
        orders
            .find({ buyerId, status: ORDER_STATUS.PAID })
            .sort({ paidAt: -1, createdAt: -1 })
            .toArray(),
    ]);

    const reviewedIds = new Set(reviewDocs.map((r) => r.productId.toString()));
    const eligibleMap = new Map();

    for (const order of paidOrders) {
        for (const item of order.items || []) {
            const pid = item.productId.toString();
            if (!reviewedIds.has(pid) && !eligibleMap.has(pid)) {
                eligibleMap.set(pid, {
                    productId: pid,
                    name: item.name,
                    thumbnail: item.thumbnail,
                    sellerName: item.sellerName,
                    purchasedAt: order.paidAt || order.createdAt,
                });
            }
        }
    }

    return {
        reviews: reviewDocs.map(toReviewDto),
        eligibleProducts: Array.from(eligibleMap.values()),
    };
}

export async function createReview(user, body) {
    const data = validateReviewInput(body, { requireProductId: true });
    const productObjectId = new ObjectId(data.productId);
    const buyerObjectId = new ObjectId(user.id);

    const products = await collections.products();
    const product = await products.findOne({ _id: productObjectId });
    if (!product) {
        throw new ApiError(404, "Product not found.");
    }

    if (product.sellerId.toString() === user.id) {
        throw new ApiError(403, "Sellers cannot review their own products.", {
            code: "SELF_REVIEW_FORBIDDEN",
        });
    }

    const orders = await collections.orders();
    const paidOrder = await orders.findOne({
        buyerId: buyerObjectId,
        status: ORDER_STATUS.PAID,
        "items.productId": productObjectId,
    });

    if (!paidOrder) {
        throw new ApiError(
            403,
            "Only verified buyers who purchased this product can leave a review.",
            { code: "PURCHASE_REQUIRED" }
        );
    }

    const reviews = await collections.reviews();
    const now = new Date();
    const doc = {
        productId: productObjectId,
        productName: product.name,
        productThumbnail: product.thumbnail,
        sellerId: product.sellerId,
        buyerId: buyerObjectId,
        buyerName: user.name,
        rating: data.rating,
        comment: data.comment,
        createdAt: now,
        updatedAt: now,
    };

    try {
        const { insertedId } = await reviews.insertOne(doc);
        await recalculateProductRating(productObjectId);
        return toReviewDto({ ...doc, _id: insertedId });
    } catch (error) {
        if (error?.code === 11000) {
            throw new ApiError(
                409,
                "You have already reviewed this product. You can edit your existing review instead.",
                { code: "DUPLICATE_REVIEW" }
            );
        }
        throw error;
    }
}

export async function updateReview(user, id, body) {
    if (!isValidObjectId(id)) throw new ApiError(404, "Review not found.");
    const data = validateReviewInput(body);

    const reviews = await collections.reviews();
    const existing = await reviews.findOne({ _id: new ObjectId(id) });
    if (!existing) throw new ApiError(404, "Review not found.");

    if (existing.buyerId.toString() !== user.id) {
        throw new ApiError(403, "You can only edit your own reviews.");
    }

    const updated = await reviews.findOneAndUpdate(
        { _id: existing._id },
        {
            $set: {
                rating: data.rating,
                comment: data.comment,
                updatedAt: new Date(),
            },
        },
        { returnDocument: "after" }
    );

    await recalculateProductRating(existing.productId);
    return toReviewDto(updated);
}

export async function deleteMyReview(user, id) {
    if (!isValidObjectId(id)) throw new ApiError(404, "Review not found.");

    const reviews = await collections.reviews();
    const existing = await reviews.findOne({ _id: new ObjectId(id) });
    if (!existing) throw new ApiError(404, "Review not found.");

    if (existing.buyerId.toString() !== user.id) {
        throw new ApiError(403, "You can only delete your own reviews.");
    }

    await reviews.deleteOne({ _id: existing._id });
    await recalculateProductRating(existing.productId);
    return { id: existing._id.toString() };
}

export async function listSellerReviews(user, query) {
    const filter = { sellerId: new ObjectId(user.id) };

    if (query.productId && isValidObjectId(query.productId)) {
        filter.productId = new ObjectId(query.productId);
    }

    const rating = Number.parseInt(query.rating, 10);
    if (rating >= 1 && rating <= 5) {
        filter.rating = rating;
    }

    const page = Math.min(Math.max(Number.parseInt(query.page, 10) || 1, 1), 10000);
    const limit = Math.min(Math.max(Number.parseInt(query.limit, 10) || 12, 1), 50);

    const reviews = await collections.reviews();
    const [docs, total] = await Promise.all([
        reviews
            .aggregate([
                { $match: filter },
                { $sort: { createdAt: -1, _id: -1 } },
                { $skip: (page - 1) * limit },
                { $limit: limit },
                {
                    $lookup: {
                        from: COLLECTIONS.PRODUCTS,
                        localField: "productId",
                        foreignField: "_id",
                        as: "product",
                    },
                },
                { $unwind: { path: "$product", preserveNullAndEmptyArrays: true } },
                {
                    $lookup: {
                        from: COLLECTIONS.USERS,
                        localField: "buyerId",
                        foreignField: "_id",
                        as: "buyer",
                    },
                },
                { $unwind: { path: "$buyer", preserveNullAndEmptyArrays: true } },
                {
                    $project: {
                        productId: 1,
                        sellerId: 1,
                        buyerId: 1,
                        buyerName: { $ifNull: ["$buyer.name", "$buyerName"] },
                        buyerImage: "$buyer.image",
                        productName: { $ifNull: ["$product.name", "$productName"] },
                        productThumbnail: {
                            $ifNull: ["$product.thumbnail", "$productThumbnail"],
                        },
                        rating: 1,
                        comment: 1,
                        createdAt: 1,
                        updatedAt: 1,
                    },
                },
            ])
            .toArray(),
        reviews.countDocuments(filter),
    ]);

    const totalPages = Math.max(Math.ceil(total / limit), 1);

    return {
        reviews: docs.map(toReviewDto),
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

export async function listAdminReviews(query) {
    const filter = {};
    const search = typeof query.search === "string" ? query.search.trim() : "";

    if (search) {
        const escaped = search.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
        filter.$or = [
            { buyerName: { $regex: escaped, $options: "i" } },
            { productName: { $regex: escaped, $options: "i" } },
            { comment: { $regex: escaped, $options: "i" } },
        ];
    }

    const rating = Number.parseInt(query.rating, 10);
    if (rating >= 1 && rating <= 5) {
        filter.rating = rating;
    }

    const page = Math.min(Math.max(Number.parseInt(query.page, 10) || 1, 1), 10000);
    const limit = Math.min(Math.max(Number.parseInt(query.limit, 10) || 12, 1), 50);

    const reviews = await collections.reviews();
    const [docs, total] = await Promise.all([
        reviews
            .aggregate([
                { $match: filter },
                { $sort: { createdAt: -1, _id: -1 } },
                { $skip: (page - 1) * limit },
                { $limit: limit },
                {
                    $lookup: {
                        from: COLLECTIONS.PRODUCTS,
                        localField: "productId",
                        foreignField: "_id",
                        as: "product",
                    },
                },
                { $unwind: { path: "$product", preserveNullAndEmptyArrays: true } },
                {
                    $project: {
                        productId: 1,
                        sellerId: 1,
                        buyerId: 1,
                        buyerName: 1,
                        productName: { $ifNull: ["$product.name", "$productName"] },
                        productThumbnail: {
                            $ifNull: ["$product.thumbnail", "$productThumbnail"],
                        },
                        rating: 1,
                        comment: 1,
                        createdAt: 1,
                        updatedAt: 1,
                    },
                },
            ])
            .toArray(),
        reviews.countDocuments(filter),
    ]);

    const totalPages = Math.max(Math.ceil(total / limit), 1);

    return {
        reviews: docs.map(toReviewDto),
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

export async function removeReviewByAdmin(admin, id, reasonRaw) {
    if (!isValidObjectId(id)) throw new ApiError(404, "Review not found.");
    const reason = typeof reasonRaw === "string" ? reasonRaw.trim() : "";
    if (reason.length < 5) {
        throw new ApiError(400, "A moderation reason (at least 5 characters) is required.", {
            code: "MODERATION_REASON_REQUIRED",
        });
    }

    const reviews = await collections.reviews();
    const existing = await reviews.findOne({ _id: new ObjectId(id) });
    if (!existing) throw new ApiError(404, "Review not found.");

    await reviews.deleteOne({ _id: existing._id });
    await recalculateProductRating(existing.productId);

    console.info(
        `[Moderation] Admin ${admin.email} removed review ${id} (product ${existing.productId}). Reason: ${reason}`
    );

    return { id, reason };
}
