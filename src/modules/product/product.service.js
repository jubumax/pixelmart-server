import { collections } from "../../config/db.js";
import { parseProductQuery } from "./product.query.js";
import { ObjectId } from "mongodb";
import { PRODUCT_STATUS } from "../../constants/status.js";
import { ApiError } from "../../utils/ApiError.js";
import { isValidObjectId } from "../../utils/objectId.js";

const CARD_PROJECTION = {
    name: 1,
    category: 1,
    categoryName: 1,
    shortDescription: 1,
    thumbnail: 1,
    price: 1,
    discountPrice: 1,
    finalPrice: 1,
    sellerId: 1,
    sellerName: 1,
    averageRating: 1,
    reviewCount: 1,
    totalSales: 1,
    fileType: 1,
    createdAt: 1,
};

export function toProductCard(doc) {
    return {
        id: doc._id.toString(),
        name: doc.name,
        category: doc.category,
        categoryName: doc.categoryName,
        shortDescription: doc.shortDescription,
        thumbnail: doc.thumbnail,
        price: doc.price,
        discountPrice: doc.discountPrice ?? null,
        finalPrice: doc.finalPrice,
        sellerId: doc.sellerId?.toString(),
        sellerName: doc.sellerName,
        averageRating: doc.averageRating ?? 0,
        reviewCount: doc.reviewCount ?? 0,
        totalSales: doc.totalSales ?? 0,
        fileType: doc.fileType,
        createdAt: doc.createdAt,
    };
}

export async function listPublicProducts(query) {
    const { filter, sort, page, limit, skip } = parseProductQuery(query);
    const products = await collections.products();

    const [docs, total] = await Promise.all([
        products
            .find(filter, { projection: CARD_PROJECTION })
            .sort(sort)
            .skip(skip)
            .limit(limit)
            .toArray(),
        products.countDocuments(filter),
    ]);

    const totalPages = Math.max(Math.ceil(total / limit), 1);

    return {
        products: docs.map(toProductCard),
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

const COLLECTION_SORTS = {
    featured: { averageRating: -1, reviewCount: -1, _id: -1 },
    trending: { totalSales: -1, _id: -1 },
    recent: { createdAt: -1, _id: -1 },
};

export async function listProductCollection(type, rawLimit) {
    const limit = Math.min(Math.max(Number.parseInt(rawLimit, 10) || 6, 1), 12);
    const products = await collections.products();

    const docs = await products
        .find({ status: PRODUCT_STATUS.APPROVED }, { projection: CARD_PROJECTION })
        .sort(COLLECTION_SORTS[type])
        .limit(limit)
        .toArray();

    return docs.map(toProductCard);
}

const DETAIL_PROJECTION = {
    ...CARD_PROJECTION,
    description: 1,
    previewImages: 1,
    tags: 1,
    fileSize: 1,
    updatedAt: 1,
};

export async function getPublicProductDetails(id) {
    const notFound = () => new ApiError(404, "Product not found.");
    if (!isValidObjectId(id)) throw notFound();

    const products = await collections.products();
    const doc = await products.findOne(
        { _id: new ObjectId(id), status: PRODUCT_STATUS.APPROVED },
        { projection: DETAIL_PROJECTION }
    );
    if (!doc) throw notFound();

    const users = await collections.users();
    const [seller, sellerProductCount] = await Promise.all([
        users.findOne({ _id: doc.sellerId }, { projection: { name: 1, image: 1 } }),
        products.countDocuments({
            sellerId: doc.sellerId,
            status: PRODUCT_STATUS.APPROVED,
        }),
    ]);

    const discountPercent = doc.discountPrice
        ? Math.round((1 - doc.discountPrice / doc.price) * 100)
        : 0;

    return {
        product: {
            ...toProductCard(doc),
            description: doc.description,
            previewImages: doc.previewImages ?? [],
            tags: doc.tags ?? [],
            fileSize: doc.fileSize ?? null,
            discountPercent,
            updatedAt: doc.updatedAt ?? doc.createdAt,
        },
        seller: {
            id: doc.sellerId.toString(),
            name: seller?.name ?? doc.sellerName,
            image: seller?.image ?? null,
            productCount: sellerProductCount,
        },
    };
}

export async function comparePublicProducts(rawIds) {
    const ids = String(rawIds || "")
        .split(",")
        .map((id) => id.trim())
        .filter((id) => isValidObjectId(id));

    const uniqueIds = Array.from(new Set(ids)).slice(0, 3);
    if (uniqueIds.length === 0) return [];

    const objectIds = uniqueIds.map((id) => new ObjectId(id));
    const products = await collections.products();
    const docs = await products
        .find(
            { _id: { $in: objectIds }, status: PRODUCT_STATUS.APPROVED },
            { projection: DETAIL_PROJECTION }
        )
        .toArray();

    const byId = new Map(docs.map((doc) => [doc._id.toString(), doc]));
    return uniqueIds
        .map((id) => byId.get(id))
        .filter(Boolean)
        .map((doc) => ({
            ...toProductCard(doc),
            fileSize: doc.fileSize ?? null,
            tags: doc.tags ?? [],
            updatedAt: doc.updatedAt ?? doc.createdAt,
            discountPercent: doc.discountPrice
                ? Math.round((1 - doc.discountPrice / doc.price) * 100)
                : 0,
        }));
}
