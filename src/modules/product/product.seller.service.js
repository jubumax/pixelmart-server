import { ObjectId } from "mongodb";
import { collections } from "../../config/db.js";
import { storageService } from "../../config/storage.js";
import { MAX_FILE_BYTES, MAX_FILE_MB } from "../../constants/uploads.js";
import { PRODUCT_STATUS } from "../../constants/status.js";
import { ApiError } from "../../utils/ApiError.js";
import { isValidObjectId } from "../../utils/objectId.js";
import { findActiveCategoryBySlug } from "../category/category.service.js";
import { isOwnFileKey } from "../upload/upload.service.js";
import { escapeRegex } from "./product.query.js";
import { extensionOf, parseProductInput } from "./product.validation.js";

const REVIEW_FIELDS = [
    "name",
    "category",
    "shortDescription",
    "description",
    "thumbnail",
    "previewImages",
    "file",
];

const sameValue = (a, b) => JSON.stringify(a) === JSON.stringify(b);
const validationError = (errors) =>
    new ApiError(400, "Validation failed.", { code: "VALIDATION_ERROR", errors });


function toSellerListItem(doc) {
    return {
        id: doc._id.toString(),
        name: doc.name,
        category: doc.category,
        categoryName: doc.categoryName,
        thumbnail: doc.thumbnail,
        price: doc.price,
        discountPrice: doc.discountPrice ?? null,
        finalPrice: doc.finalPrice,
        totalSales: doc.totalSales ?? 0,
        averageRating: doc.averageRating ?? 0,
        reviewCount: doc.reviewCount ?? 0,
        status: doc.status,
        rejectionReason: doc.rejectionReason ?? null,
        archivedBy: doc.archivedBy ?? null,
        createdAt: doc.createdAt,
        updatedAt: doc.updatedAt,
    };
}

function toSellerProduct(doc) {
    return {
        ...toSellerListItem(doc),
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
    };
}

async function findOwnProduct(products, user, id) {
    if (!isValidObjectId(id)) throw new ApiError(404, "Product not found.");
    const product = await products.findOne({
        _id: new ObjectId(id),
        sellerId: new ObjectId(user.id),
    });
    if (!product) throw new ApiError(404, "Product not found.");
    return product;
}

async function verifyUploadedFile(
    products,
    user,
    { fileKey, fileName, fileType },
    currentKey = null
) {
    if (!isOwnFileKey(user.id, fileKey)) {
        throw new ApiError(403, "This file does not belong to you.", {
            code: "NOT_OWNER",
        });
    }
    if (
        extensionOf(fileName) !== fileType ||
        !fileKey.toLowerCase().endsWith(`.${fileType.toLowerCase()}`)
    ) {
        throw validationError({ fileType: "File type does not match the uploaded file" });
    }

    if (fileKey !== currentKey) {
        const used = await products.findOne(
            { "file.key": fileKey },
            { projection: { _id: 1 } }
        );
        if (used) {
            throw new ApiError(409, "This file is already attached to a product.", {
                code: "FILE_IN_USE",
            });
        }
    }

    const info = await storageService.getObjectInfo(fileKey);
    if (!info || !info.size) {
        throw new ApiError(
            400,
            "We could not find the uploaded file. Please upload it again.",
            { code: "FILE_NOT_UPLOADED" }
        );
    }
    if (info.size > MAX_FILE_BYTES) {
        await storageService.removeObject(fileKey);
        throw validationError({ fileKey: `File must be ${MAX_FILE_MB} MB or smaller` });
    }

    return {
        key: fileKey,
        originalName: fileName,
        size: info.size,
        contentType: info.contentType,
    };
}

async function resolveCategory(slug) {
    const category = await findActiveCategoryBySlug(slug);
    if (!category) throw validationError({ category: "Choose a valid category" });
    return category;
}


export async function createProduct(user, body) {
    const input = parseProductInput(body);

    if (input.discountPrice != null && input.discountPrice >= input.price) {
        throw validationError({
            discountPrice: "Discount price must be lower than the regular price",
        });
    }

    const products = await collections.products();
    const category = await resolveCategory(input.category);
    const file = await verifyUploadedFile(products, user, input);

    const now = new Date();
    const doc = {
        name: input.name,
        category: category.slug,
        categoryName: category.name,
        shortDescription: input.shortDescription,
        description: input.description,
        thumbnail: input.thumbnail,
        previewImages: input.previewImages,
        price: input.price,
        discountPrice: input.discountPrice ?? null,
        finalPrice: input.discountPrice ?? input.price,
        tags: input.tags,
        fileType: input.fileType,
        fileSize: file.size,
        file,
        sellerId: new ObjectId(user.id),
        sellerName: user.name,
        status: PRODUCT_STATUS.PENDING,             // Alltime Pending! Seller can't approve.
        rejectionReason: null,
        archivedBy: null,
        averageRating: 0,
        reviewCount: 0,
        totalSales: 0,
        createdAt: now,
        updatedAt: now,
    };

    const { insertedId } = await products.insertOne(doc);
    return toSellerProduct({ ...doc, _id: insertedId });
}


export async function listOwnProducts(user, query) {
    const filter = { sellerId: new ObjectId(user.id) };
    const errors = {};

    if (query.status !== undefined && query.status !== "") {
        if (!Object.values(PRODUCT_STATUS).includes(query.status)) {
            errors.status = "Invalid status";
        } else filter.status = query.status;
    }
    if (query.search !== undefined && query.search !== "") {
        if (typeof query.search !== "string" || query.search.length > 100) {
            errors.search = "Invalid value";
        } else filter.name = new RegExp(escapeRegex(query.search.trim()), "i");
    }
    if (Object.keys(errors).length > 0) throw validationError(errors);

    const page = Math.min(Math.max(Number.parseInt(query.page, 10) || 1, 1), 100000);
    const limit = Math.min(Math.max(Number.parseInt(query.limit, 10) || 10, 1), 50);

    const products = await collections.products();
    const [docs, total] = await Promise.all([
        products
            .find(filter)
            .sort({ createdAt: -1, _id: -1 })
            .skip((page - 1) * limit)
            .limit(limit)
            .toArray(),
        products.countDocuments(filter),
    ]);

    const totalPages = Math.max(Math.ceil(total / limit), 1);
    return {
        products: docs.map(toSellerListItem),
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

export async function getOwnProduct(user, id) {
    const products = await collections.products();
    return toSellerProduct(await findOwnProduct(products, user, id));
}


export async function updateOwnProduct(user, id, body) {
    const products = await collections.products();
    const existing = await findOwnProduct(products, user, id);

    if (existing.status === PRODUCT_STATUS.ARCHIVED) {
        throw new ApiError(409, "Archived products cannot be edited.", {
            code: "PRODUCT_ARCHIVED",
        });
    }

    const input = parseProductInput(body, { partial: true });
    const next = {};

    for (const field of [
        "name",
        "shortDescription",
        "description",
        "thumbnail",
        "previewImages",
        "tags",
    ]) {
        if (field in input) next[field] = input[field];
    }

    if ("category" in input) {
        const category = await resolveCategory(input.category);
        next.category = category.slug;
        next.categoryName = category.name;
    }

    // old & new price comparison
    if ("price" in input || "discountPrice" in input) {
        const price = input.price ?? existing.price;
        const discountPrice =
            "discountPrice" in input ? input.discountPrice : existing.discountPrice;
        if (discountPrice != null && discountPrice >= price) {
            throw validationError({
                discountPrice: "Discount price must be lower than the regular price",
            });
        }
        next.price = price;
        next.discountPrice = discountPrice ?? null;
        next.finalPrice = discountPrice ?? price;
    }


    const fileType = input.fileType ?? existing.fileType;
    if ("fileKey" in input) {
        next.file = await verifyUploadedFile(
            products,
            user,
            { fileKey: input.fileKey, fileName: input.fileName, fileType },
            existing.file?.key
        );
        next.fileSize = next.file.size;
        next.fileType = fileType;
    } else if ("fileType" in input) {
        if (extensionOf(existing.file?.originalName) !== fileType) {
            throw validationError({ fileType: "File type does not match the uploaded file" });
        }
        next.fileType = fileType;
    }

    // Check that if anything has actually changed
    const changed = Object.keys(next).filter(
        (key) => !sameValue(next[key], existing[key])
    );
    if (changed.length === 0) {
        return { product: toSellerProduct(existing), changed: false, resubmitted: false };
    }

    const set = { ...next, updatedAt: new Date() };

    const needsReview = changed.some((key) => REVIEW_FIELDS.includes(key));
    const wasReviewed = [PRODUCT_STATUS.APPROVED, PRODUCT_STATUS.REJECTED].includes(
        existing.status
    );
    const resubmitted = needsReview && wasReviewed;
    if (resubmitted) {
        set.status = PRODUCT_STATUS.PENDING;
        set.rejectionReason = null;
    }

    const updated = await products.findOneAndUpdate(
        { _id: existing._id, sellerId: existing.sellerId },
        { $set: set },
        { returnDocument: "after" }
    );

    if (next.file && existing.file?.key && existing.file.key !== next.file.key) {
        await storageService.removeObject(existing.file.key);
    }

    return { product: toSellerProduct(updated), changed: true, resubmitted };
}


// Archive (soft delete)
export async function archiveOwnProduct(user, id) {
    const products = await collections.products();
    const existing = await findOwnProduct(products, user, id);

    if (existing.status === PRODUCT_STATUS.ARCHIVED) {
        return toSellerProduct(existing);
    }

    const now = new Date();
    const updated = await products.findOneAndUpdate(
        { _id: existing._id, sellerId: existing.sellerId },
        {
            $set: {
                status: PRODUCT_STATUS.ARCHIVED,
                archivedAt: now,
                archivedBy: "seller",
                updatedAt: now,
            },
        },
        { returnDocument: "after" }
    );
    return toSellerProduct(updated);
}

// Restore an archived product (goes back to Pending for admin re-approval)
export async function restoreOwnProduct(user, id) {
    const products = await collections.products();
    const existing = await findOwnProduct(products, user, id);

    if (existing.status !== PRODUCT_STATUS.ARCHIVED) {
        throw new ApiError(409, "Only archived products can be restored.", {
            code: "INVALID_STATUS_CHANGE",
        });
    }
    if (existing.archivedBy === "admin") {
        throw new ApiError(
            403,
            "This product was archived by an admin. Please contact support.",
            { code: "ARCHIVED_BY_ADMIN" }
        );
    }

    const updated = await products.findOneAndUpdate(
        {
            _id: existing._id,
            sellerId: existing.sellerId,
            status: PRODUCT_STATUS.ARCHIVED,
        },
        {
            $set: {
                status: PRODUCT_STATUS.PENDING,
                rejectionReason: null,
                archivedAt: null,
                archivedBy: null,
                updatedAt: new Date(),
            },
        },
        { returnDocument: "after" }
    );
    if (!updated) {
        throw new ApiError(409, "This product was just changed. Refresh and try again.", {
            code: "CONFLICT",
        });
    }
    return toSellerProduct(updated);
}