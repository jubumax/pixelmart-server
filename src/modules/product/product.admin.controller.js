import {
    approveProduct,
    archiveProductByAdmin,
    deleteProduct,
    getProductForAdmin,
    listAllProducts,
    rejectProduct,
} from "./product.admin.service.js";

export async function list(req, res) {
    const result = await listAllProducts(req.query);
    res.json({ success: true, ...result });
}

export async function getOne(req, res) {
    const product = await getProductForAdmin(req.params.id);
    res.json({ success: true, product });
}

export async function approve(req, res) {
    const product = await approveProduct(req.user, req.params.id);
    res.json({ success: true, message: "Product approved.", product });
}

export async function reject(req, res) {
    const product = await rejectProduct(req.user, req.params.id, req.body);
    res.json({ success: true, message: "Product rejected.", product });
}

export async function archive(req, res) {
    const product = await archiveProductByAdmin(req.user, req.params.id);
    res.json({ success: true, message: "Product archived.", product });
}

export async function remove(req, res) {
    await deleteProduct(req.params.id);
    res.json({ success: true, message: "Product deleted permanently." });
}