import { recommendProducts } from "./ai.service.js";

export async function recommend(req, res) {
    const result = await recommendProducts(req.body?.query);
    res.json({ success: true, ...result });
}
