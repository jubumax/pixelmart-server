import { collections } from "../../config/db.js";
import { parseProductQuery } from "./product.query.js";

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