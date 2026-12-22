import {
    addToWishlist,
    getWishlist,
    removeFromWishlist,
} from "./wishlist.service.js";

export async function list(req, res) {
    const result = await getWishlist(req.user);
    res.json({ success: true, ...result });
}

export async function add(req, res) {
    const result = await addToWishlist(req.user, req.params.productId);
    res.json({ success: true, message: "Added to wishlist.", ...result });
}

export async function remove(req, res) {
    const result = await removeFromWishlist(req.user, req.params.productId);
    res.json({ success: true, message: "Removed from wishlist.", ...result });
}
