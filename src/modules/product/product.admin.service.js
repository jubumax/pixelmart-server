import { ObjectId } from "mongodb";
import { collections } from "../../config/db.js";
import { storageService } from "../../config/storage.js";
import { PRODUCT_STATUS } from "../../constants/status.js";
import { ApiError } from "../../utils/ApiError.js";
import { isValidObjectId } from "../../utils/objectId.js";
import { escapeRegex } from "./product.query.js";

const STATUSES = Object.values(PRODUCT_STATUS);
const validationError = (errors) =>
    new ApiError(400, "Validation failed.", { code: "VALIDATION_ERROR", errors });


function toAdminListItem(doc) {
    return {
        id: doc._id.toString(),
        name: doc.name,
        thumbnail: doc.thumbnail,
        seller: { id: doc.sellerId?.toString(), name: doc.sellerName },
        category: doc.category,
        categoryName: doc.categoryName,
        price: doc.price,
        discountPrice: doc.discountPrice ?? null,
        finalPrice: doc.finalPrice,
        status: doc.status,
        rejectionReason: doc.rejectionReason ?? null,
        createdAt: doc.createdAt,
        updatedAt: doc.updatedAt,
        reviewedAt: doc.reviewedAt ?? null,
    };
}

function toAdminProduct(doc, seller) {
    return {
        ...toAdminListItem(doc),
        seller: {
            id: doc.sellerId?.toString(),
            name: seller?.name ?? doc.sellerName,
            email: seller?.email ?? null,
        },
        shortDescription: doc.shortDescription,
        description: doc.description,
        previewImages: doc.previewImages ?? [],
        tags: doc.tags ?? [],
        fileType: doc.fileType,
        fileSize: doc.fileSize ?? null,
        file: {
            originalName: doc.file?.originalName ?? null,
            size: doc.file?.size ?? null,
        },
        totalSales: doc.totalSales ?? 0,
        averageRating: doc.averageRating ?? 0,
        reviewCount: doc.reviewCount ?? 0,
        archivedBy: doc.archivedBy ?? null,
    };
}

async function findProduct(products, id) {
    if (!isValidObjectId(id)) throw new ApiError(404, "Product not found.");
    const product = await products.findOne({ _id: new ObjectId(id) });
    if (!product) throw new ApiError(404, "Product not found.");
    return product;
}


export async function listAllProducts(query) {
    const filter = {};
    const errors = {};

    if (query.status !== undefined && query.status !== "") {
        if (!STATUSES.includes(query.status)) errors.status = "Invalid status";
        else filter.status = query.status;
    }
    if (query.category !== undefined && query.category !== "") {
        if (
            typeof query.category !== "string" ||
            !/^[a-z0-9-]{1,50}$/.test(query.category)
        ) {
            errors.category = "Invalid value";
        } else filter.category = query.category;
    }
    if (query.search !== undefined && query.search !== "") {
        if (typeof query.search !== "string" || query.search.length > 100) {
            errors.search = "Invalid value";
        } else {
            const pattern = new RegExp(escapeRegex(query.search.trim()), "i");
            filter.$or = [{ name: pattern }, { sellerName: pattern }];
        }
    }
    if (Object.keys(errors).length > 0) throw validationError(errors);

    const page = Math.min(Math.max(Number.parseInt(query.page, 10) || 1, 1), 100000);
    const limit = Math.min(Math.max(Number.parseInt(query.limit, 10) || 10, 1), 50);

    const products = await collections.products();
    const [docs, total, grouped] = await Promise.all([
        products
            .find(filter)
            .sort({ createdAt: -1, _id: -1 })
            .skip((page - 1) * limit)
            .limit(limit)
            .toArray(),
        products.countDocuments(filter),

        products
            .aggregate([{ $group: { _id: "$status", count: { $sum: 1 } } }])
            .toArray(),
    ]);

    const counts = Object.fromEntries(STATUSES.map((status) => [status, 0]));
    for (const row of grouped) if (row._id in counts) counts[row._id] = row.count;
    counts.all = Object.values(counts).reduce((sum, n) => sum + n, 0);

    const totalPages = Math.max(Math.ceil(total / limit), 1);
    return {
        products: docs.map(toAdminListItem),
        counts,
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

export async function getProductForAdmin(id) {
    const products = await collections.products();
    const product = await findProduct(products, id);
    const users = await collections.users();
    const seller = await users.findOne(
        { _id: product.sellerId },
        { projection: { name: 1, email: 1 } }
    );
    return toAdminProduct(product, seller);
}


async function transition(id, { from, set, action }) {
    const products = await collections.products();
    const existing = await findProduct(products, id);

    if (!from.includes(existing.status)) {
        throw new ApiError(
            409,
            `Cannot ${action} a product that is ${existing.status}.`,
            { code: "INVALID_STATUS_CHANGE" }
        );
    }

    const updated = await products.findOneAndUpdate(
        { _id: existing._id, status: { $in: from } },
        { $set: { ...set, updatedAt: new Date() } },
        { returnDocument: "after" }
    );
    if (!updated) {
        throw new ApiError(
            409,
            "This product was just changed by someone else. Refresh and try again.",
            { code: "CONFLICT" }
        );
    }
    return toAdminProduct(updated);
}

export function approveProduct(admin, id) {
    const now = new Date();
    return transition(id, {
        action: "approve",
        from: [
            PRODUCT_STATUS.PENDING,
            PRODUCT_STATUS.REJECTED,
            PRODUCT_STATUS.ARCHIVED,
        ],
        set: {
            status: PRODUCT_STATUS.APPROVED,
            rejectionReason: null,
            archivedAt: null,
            archivedBy: null,
            reviewedBy: new ObjectId(admin.id),
            reviewedAt: now,
            approvedAt: now,
        },
    });
}

export function rejectProduct(admin, id, body) {
    const reason = body?.reason;
    if (
        typeof reason !== "string" ||
        reason.trim().length < 5 ||
        reason.trim().length > 500
    ) {
        throw validationError({
            reason: "Write a rejection reason (5 to 500 characters)",
        });
    }

    return transition(id, {
        action: "reject",
        from: [PRODUCT_STATUS.PENDING, PRODUCT_STATUS.APPROVED],
        set: {
            status: PRODUCT_STATUS.REJECTED,
            rejectionReason: reason.trim(),
            reviewedBy: new ObjectId(admin.id),
            reviewedAt: new Date(),
        },
    });
}

export async function archiveProductByAdmin(admin, id) {
    const products = await collections.products();
    const existing = await findProduct(products, id);
    if (existing.status === PRODUCT_STATUS.ARCHIVED) return toAdminProduct(existing);

    const now = new Date();
    return transition(id, {
        action: "archive",
        from: [
            PRODUCT_STATUS.PENDING,
            PRODUCT_STATUS.APPROVED,
            PRODUCT_STATUS.REJECTED,
        ],
        set: {
            status: PRODUCT_STATUS.ARCHIVED,
            archivedAt: now,
            archivedBy: "admin",
            reviewedBy: new ObjectId(admin.id),
            reviewedAt: now,
        },
    });
}


export async function deleteProduct(id) {
    const products = await collections.products();
    const existing = await findProduct(products, id);

    const orders = await collections.orders();
    const orderCount = await orders.countDocuments({
        "items.productId": existing._id,
    });
    if (orderCount > 0) {
        throw new ApiError(
            409,
            "This product has orders, so it cannot be deleted. Archive it instead.",
            { code: "PRODUCT_HAS_ORDERS" }
        );
    }

    await products.deleteOne({ _id: existing._id });
    if (existing.file?.key) await storageService.removeObject(existing.file.key);
}