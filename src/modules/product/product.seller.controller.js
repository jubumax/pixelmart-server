import {
    archiveOwnProduct,
    createProduct,
    getOwnProduct,
    listOwnProducts,
    restoreOwnProduct,
    updateOwnProduct,
} from "./product.seller.service.js";

export async function create(req, res) {
    const product = await createProduct(req.user, req.body);
    res.status(201).json({
        success: true,
        message: "Product submitted for approval.",
        product,
    });
}

export async function list(req, res) {
    const result = await listOwnProducts(req.user, req.query);
    res.json({ success: true, ...result });
}

export async function getOne(req, res) {
    const product = await getOwnProduct(req.user, req.params.id);
    res.json({ success: true, product });
}

export async function update(req, res) {
    const { product, changed, resubmitted } = await updateOwnProduct(
        req.user,
        req.params.id,
        req.body
    );

    const message = !changed
        ? "No changes were made."
        : resubmitted
            ? "Product updated and sent for re-approval."
            : "Product updated successfully.";

    res.json({ success: true, message, resubmitted, product });
}

export async function archive(req, res) {
    const product = await archiveOwnProduct(req.user, req.params.id);
    res.json({ success: true, message: "Product archived.", product });
}


export async function restore(req, res) {
    const product = await restoreOwnProduct(req.user, req.params.id);
    res.json({
        success: true,
        message: "Product restored and sent for re-approval.",
        product,
    });
}