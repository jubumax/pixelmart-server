import {
    createReview,
    deleteMyReview,
    listAdminReviews,
    listFeaturedReviews,
    listMyReviews,
    listProductReviews,
    listSellerReviews,
    removeReviewByAdmin,
    updateReview,
} from "./review.service.js";

export async function featured(req, res) {
    const reviews = await listFeaturedReviews(req.query.limit);
    res.json({ success: true, reviews });
}

export async function byProduct(req, res) {
    const result = await listProductReviews(req.params.productId, req.query);
    res.json({ success: true, ...result });
}

export async function mine(req, res) {
    const result = await listMyReviews(req.user);
    res.json({ success: true, ...result });
}

export async function create(req, res) {
    const review = await createReview(req.user, req.body);
    res.status(201).json({ success: true, message: "Review submitted.", review });
}

export async function update(req, res) {
    const review = await updateReview(req.user, req.params.id, req.body);
    res.json({ success: true, message: "Review updated.", review });
}

export async function remove(req, res) {
    const result = await deleteMyReview(req.user, req.params.id);
    res.json({ success: true, message: "Review deleted.", ...result });
}

export async function sellerList(req, res) {
    const result = await listSellerReviews(req.user, req.query);
    res.json({ success: true, ...result });
}

export async function adminList(req, res) {
    const result = await listAdminReviews(req.query);
    res.json({ success: true, ...result });
}

export async function adminRemove(req, res) {
    const reason = req.body?.reason ?? req.query?.reason;
    const result = await removeReviewByAdmin(req.user, req.params.id, reason);
    res.json({
        success: true,
        message: "Review removed by moderation.",
        ...result,
    });
}
