import { COLLECTIONS as C } from "../constants/collections.js";

export const indexDefinitions = [
    // ---- user (Better Auth) ----
    { collection: C.USERS, keys: { email: 1 }, options: { name: "email_unique", unique: true } },
    { collection: C.USERS, keys: { role: 1, createdAt: -1 }, options: { name: "role_createdAt" } },
    { collection: "session", keys: { token: 1 }, options: { name: "token_unique", unique: true } },
    { collection: "session", keys: { userId: 1 }, options: { name: "userId" } },

    // ---- categories ----
    { collection: C.CATEGORIES, keys: { slug: 1 }, options: { name: "slug_unique", unique: true } },

    // ---- products ----
    { collection: C.PRODUCTS, keys: { status: 1, createdAt: -1 }, options: { name: "status_createdAt" } },
    { collection: C.PRODUCTS, keys: { status: 1, totalSales: -1 }, options: { name: "status_totalSales" } },
    { collection: C.PRODUCTS, keys: { status: 1, category: 1, finalPrice: 1 }, options: { name: "status_category_finalPrice" } },
    { collection: C.PRODUCTS, keys: { status: 1, averageRating: -1 }, options: { name: "status_averageRating" } },
    { collection: C.PRODUCTS, keys: { status: 1, fileType: 1 }, options: { name: "status_fileType" } },
    { collection: C.PRODUCTS, keys: { sellerId: 1, status: 1, createdAt: -1 }, options: { name: "seller_status_createdAt" } },
    { collection: C.PRODUCTS, keys: { "file.key": 1 }, options: { name: "fileKey_unique", unique: true } },

    // ---- sellerApplications ----
    { collection: C.SELLER_APPLICATIONS, keys: { userId: 1 }, options: { name: "userId_unique", unique: true } },
    { collection: C.SELLER_APPLICATIONS, keys: { status: 1, submittedAt: -1 }, options: { name: "status_submittedAt" } },

    // ---- orders ----
    { collection: C.ORDERS, keys: { orderCode: 1 }, options: { name: "orderCode_unique", unique: true } },
    { collection: C.ORDERS, keys: { buyerId: 1, createdAt: -1 }, options: { name: "buyer_createdAt" } },
    { collection: C.ORDERS, keys: { "items.sellerId": 1, createdAt: -1 }, options: { name: "itemsSeller_createdAt" } },
    { collection: C.ORDERS, keys: { buyerId: 1, "items.productId": 1, status: 1 }, options: { name: "buyer_itemsProduct_status" } },
    { collection: C.ORDERS, keys: { status: 1, createdAt: -1 }, options: { name: "status_createdAt" } },
    {
        collection: C.ORDERS,
        keys: { "payment.transactionId": 1 },
        options: {
            name: "transactionId_unique",
            unique: true,
            partialFilterExpression: { "payment.transactionId": { $type: "string" } },
        },
    },

    // ---- reviews ----
    { collection: C.REVIEWS, keys: { productId: 1, createdAt: -1 }, options: { name: "product_createdAt" } },
    { collection: C.REVIEWS, keys: { productId: 1, buyerId: 1 }, options: { name: "product_buyer_unique", unique: true } },
    { collection: C.REVIEWS, keys: { sellerId: 1, createdAt: -1 }, options: { name: "seller_createdAt" } },
    { collection: C.REVIEWS, keys: { buyerId: 1, createdAt: -1 }, options: { name: "buyer_createdAt" } },
];

export async function createIndexes(db) {
    for (const { collection, keys, options } of indexDefinitions) {
        await db.collection(collection).createIndex(keys, options);
        console.log(`  ✓ ${collection}.${options.name}`);
    }
}