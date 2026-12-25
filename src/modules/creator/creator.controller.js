import {
    getCreatorProfile,
    listCreators,
    listFeaturedCreators,
} from "./creator.service.js";

export async function getCreators(req, res) {
    const result = await listCreators(req.query);
    res.set("Cache-Control", "public, max-age=30, stale-while-revalidate=120");
    res.json({ success: true, ...result });
}

export async function getFeaturedCreators(req, res) {
    const creators = await listFeaturedCreators(req.query.limit);

    res.set("Cache-Control", "public, max-age=30, stale-while-revalidate=120");

    res.json({ success: true, creators });
}

export async function getCreator(req, res) {
    const creator = await getCreatorProfile(req.params.id);

    res.json({ success: true, creator });
}