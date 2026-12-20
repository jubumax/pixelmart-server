import { listPublicProducts } from "./product.service.js";

export async function listProducts(req, res) {

    const result = await listPublicProducts(req.query);

    res.json({ success: true, ...result });

}