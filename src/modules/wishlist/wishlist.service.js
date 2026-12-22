import { ObjectId } from "mongodb";
import { collections } from "../../config/db.js";
import { PRODUCT_STATUS } from "../../constants/status.js";
import { ApiError } from "../../utils/ApiError.js";
import { isValidObjectId } from "../../utils/objectId.js";
import { toProductCard } from "../product/product.service.js";

export async function getWishlist(user) {
    const users = await collections.users();
    const doc = await users.findOne(
        { _id: new ObjectId(user.id) },
        { projection: { wishlist: 1 } }
    );

    const ids = (doc?.wishlist || []).filter((id) => isValidObjectId(id.toString()));
    if (ids.length === 0) {
        return { productIds: [], products: [] };
    }

    const objectIds = ids.map((id) =>
        id instanceof ObjectId ? id : new ObjectId(id)
    );
    const products = await collections.products();
    const productDocs = await products
        .find({ _id: { $in: objectIds }, status: PRODUCT_STATUS.APPROVED })
        .toArray();

    const byId = new Map(productDocs.map((p) => [p._id.toString(), toProductCard(p)]));
    const ordered = objectIds
        .map((id) => byId.get(id.toString()))
        .filter(Boolean);

    return {
        productIds: ordered.map((p) => p.id),
        products: ordered,
    };
}

export async function addToWishlist(user, productId) {
    if (!isValidObjectId(productId)) {
        throw new ApiError(404, "Product not found.");
    }

    const products = await collections.products();
    const exists = await products.findOne(
        { _id: new ObjectId(productId), status: PRODUCT_STATUS.APPROVED },
        { projection: { _id: 1 } }
    );
    if (!exists) {
        throw new ApiError(404, "Product not found.");
    }

    const users = await collections.users();
    await users.updateOne(
        { _id: new ObjectId(user.id) },
        { $addToSet: { wishlist: exists._id } }
    );

    return getWishlist(user);
}

export async function removeFromWishlist(user, productId) {
    if (!isValidObjectId(productId)) {
        throw new ApiError(404, "Product not found.");
    }

    const users = await collections.users();
    await users.updateOne(
        { _id: new ObjectId(user.id) },
        { $pull: { wishlist: new ObjectId(productId) } }
    );

    return getWishlist(user);
}
