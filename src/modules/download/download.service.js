import { ObjectId } from "mongodb";
import { collections } from "../../config/db.js";
import { storageService } from "../../config/storage.js";
import { ORDER_STATUS } from "../../constants/status.js";
import { ApiError } from "../../utils/ApiError.js";
import { isValidObjectId } from "../../utils/objectId.js";

const DOWNLOAD_URL_TTL_SECONDS = 60 * 10; // 10 minutes

export async function listBuyerDownloads(user) {
    const orders = await collections.orders();
    const products = await collections.products();

    const paidOrders = await orders
        .find({
            buyerId: new ObjectId(user.id),
            status: ORDER_STATUS.PAID,
        })
        .sort({ paidAt: -1, createdAt: -1 })
        .toArray();

    const byProduct = new Map();
    for (const order of paidOrders) {
        for (const item of order.items || []) {
            const productId = item.productId.toString();
            if (!byProduct.has(productId)) {
                byProduct.set(productId, {
                    productId,
                    orderId: order._id.toString(),
                    orderCode: order.orderCode,
                    name: item.name,
                    thumbnail: item.thumbnail,
                    category: item.category,
                    fileType: item.fileType,
                    sellerName: item.sellerName,
                    purchasedAt: order.paidAt || order.createdAt,
                    lastAccessedAt: item.lastAccessedAt ?? null,
                    downloadCount: item.downloadCount ?? 0,
                });
            }
        }
    }

    if (byProduct.size === 0) return [];

    const productIds = Array.from(byProduct.keys()).map((id) => new ObjectId(id));
    const productDocs = await products
        .find(
            { _id: { $in: productIds } },
            { projection: { "file.size": 1, "file.originalName": 1, status: 1, updatedAt: 1 } }
        )
        .toArray();

    const metaById = new Map(productDocs.map((doc) => [doc._id.toString(), doc]));

    return Array.from(byProduct.values()).map((entry) => {
        const meta = metaById.get(entry.productId);
        return {
            ...entry,
            fileSize: meta?.file?.size ?? null,
            fileName: meta?.file?.originalName ?? null,
            updatedAt: meta?.updatedAt ?? null,
            available: Boolean(meta),
        };
    });
}

export async function generateDownloadLink(user, productId) {
    if (!isValidObjectId(productId)) {
        throw new ApiError(404, "Product not found.");
    }

    const buyerObjectId = new ObjectId(user.id);
    const productObjectId = new ObjectId(productId);

    const orders = await collections.orders();
    const order = await orders.findOne(
        {
            buyerId: buyerObjectId,
            status: ORDER_STATUS.PAID,
            "items.productId": productObjectId,
        },
        { sort: { paidAt: -1, createdAt: -1 } }
    );

    if (!order) {
        throw new ApiError(
            403,
            "You must purchase this product before downloading it.",
            { code: "PURCHASE_REQUIRED" }
        );
    }

    const products = await collections.products();
    const product = await products.findOne(
        { _id: productObjectId },
        { projection: { name: 1, file: 1 } }
    );

    if (!product?.file?.key) {
        throw new ApiError(404, "Downloadable file is not available for this product.");
    }

    const downloadName =
        product.file.originalName ||
        `${product.name.toLowerCase().replace(/[^a-z0-9]+/g, "-")}.${(
            product.file.type || "zip"
        ).toLowerCase()}`;

    const url = await storageService.createDownloadUrl(
        product.file.key,
        DOWNLOAD_URL_TTL_SECONDS,
        downloadName
    );

    const now = new Date();
    await orders.updateOne(
        { _id: order._id, "items.productId": productObjectId },
        {
            $set: { "items.$.lastAccessedAt": now, updatedAt: now },
            $inc: { "items.$.downloadCount": 1 },
        }
    );

    return {
        url,
        fileName: downloadName,
        expiresIn: DOWNLOAD_URL_TTL_SECONDS,
        accessedAt: now.toISOString(),
    };
}
