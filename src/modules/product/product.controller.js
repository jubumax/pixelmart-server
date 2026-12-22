import {
    comparePublicProducts,
    getPublicProductDetails,
    listProductCollection,
    listPublicProducts,
} from "./product.service.js";

export async function listProducts(req, res) {
    const result = await listPublicProducts(req.query);
    res.json({ success: true, ...result });
}

const homeList = (type) => async (req, res) => {
    const products = await listProductCollection(type, req.query.limit);
    res.set("Cache-Control", "public, max-age=30, stale-while-revalidate=120");
    res.json({ success: true, products });
};

export const getFeatured = homeList("featured");
export const getTrending = homeList("trending");
export const getRecent = homeList("recent");

export async function compareProducts(req, res) {
    const products = await comparePublicProducts(req.query.ids);
    res.json({ success: true, products });
}

export async function getProductById(req, res) {
    const result = await getPublicProductDetails(req.params.id);
    res.json({ success: true, ...result });
}
