import { getActiveCategories } from "./category.service.js";

export async function listCategories(req, res) {
    const categories = await getActiveCategories();

    res.set("Cache-Control", "public, max-age=60, stale-while-revalidate=300");             // Cache-Control > max: 1 minute
    res.json({ success: true, categories });
}