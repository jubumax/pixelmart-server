import { collections } from "../../config/db.js";
import { env } from "../../config/env.js";
import { PRODUCT_STATUS } from "../../constants/status.js";
import { ApiError } from "../../utils/ApiError.js";
import { toProductCard } from "../product/product.service.js";

const MAX_CATALOG_ITEMS = 40;
const MAX_RECOMMENDATIONS = 4;

function extractJson(text) {
    if (!text) return null;
    const fenced = text.match(/```(?:json)?\s*([\s\S]*?)```/i);
    const candidate = fenced ? fenced[1].trim() : text.trim();
    try {
        return JSON.parse(candidate);
    } catch {
        const start = candidate.indexOf("{");
        const end = candidate.lastIndexOf("}");
        if (start >= 0 && end > start) {
            try {
                return JSON.parse(candidate.slice(start, end + 1));
            } catch {
                return null;
            }
        }
        return null;
    }
}

export async function recommendProducts(rawQuery) {
    const query = typeof rawQuery === "string" ? rawQuery.trim() : "";
    if (query.length < 3) {
        throw new ApiError(
            400,
            "Please describe what you are looking for (at least 3 characters).",
            { code: "VALIDATION_ERROR" }
        );
    }
    if (query.length > 300) {
        throw new ApiError(400, "Query must be 300 characters or fewer.", {
            code: "VALIDATION_ERROR",
        });
    }

    if (!env.geminiApiKey) {
        throw new ApiError(
            503,
            "AI recommendations are not configured yet. Add GEMINI_API_KEY to the server .env file.",
            { code: "AI_NOT_CONFIGURED" }
        );
    }

    const products = await collections.products();
    const catalog = await products
        .find({ status: PRODUCT_STATUS.APPROVED })
        .sort({ totalSales: -1, averageRating: -1, createdAt: -1 })
        .limit(MAX_CATALOG_ITEMS)
        .toArray();

    if (catalog.length === 0) {
        return {
            query,
            summary: "No approved products are available in the catalog yet.",
            recommendations: [],
        };
    }

    const compactCatalog = catalog.map((doc) => ({
        id: doc._id.toString(),
        name: doc.name,
        category: doc.categoryName || doc.category,
        fileType: doc.fileType,
        price: doc.finalPrice ?? doc.price,
        rating: doc.averageRating ?? 0,
        sales: doc.totalSales ?? 0,
        tags: doc.tags ?? [],
        description: doc.shortDescription ?? "",
    }));

    const prompt = [
        "You are PixelMart's digital product discovery assistant.",
        "Given the user's request and the JSON catalog below, select up to 4 most relevant products ONLY from the catalog (use exact `id` values).",
        "If none match well, pick the closest 1-2 options and explain briefly.",
        'Respond strictly with JSON matching this schema: {"summary": "1-2 concise helpful sentences", "items": [{"id": "exact catalog id", "reason": "short 1-sentence reason why it fits"}]}',
        `User request: ${JSON.stringify(query)}`,
        `Catalog: ${JSON.stringify(compactCatalog)}`,
    ].join("\n\n");

    const endpoint = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(
        env.geminiModel
    )}:generateContent`;

    let response;
    try {
        response = await fetch(endpoint, {
            method: "POST",
            headers: {
                "Content-Type": "application/json",
                "x-goog-api-key": env.geminiApiKey,
            },
            body: JSON.stringify({
                contents: [{ role: "user", parts: [{ text: prompt }] }],
                generationConfig: {
                    temperature: 0.3,
                    responseMimeType: "application/json",
                },
            }),
            signal: AbortSignal.timeout(20000),
        });
    } catch (error) {
        console.error("Gemini API network error:", error?.message ?? error);
        throw new ApiError(
            502,
            "Could not reach the AI recommendation service. Please try again.",
            { code: "AI_NETWORK_ERROR" }
        );
    }

    if (!response.ok) {
        const errBody = await response.text().catch(() => "");
        console.error("Gemini API error:", response.status, errBody.slice(0, 300));
        throw new ApiError(
            response.status === 429 ? 429 : 502,
            response.status === 429
                ? "AI recommendation limit reached. Please wait a moment and try again."
                : "AI recommendation service returned an error. Please try again.",
            { code: "AI_UPSTREAM_ERROR" }
        );
    }

    const data = await response.json();
    const rawText =
        data?.candidates?.[0]?.content?.parts
            ?.map((part) => part.text || "")
            .join("") ?? "";

    const parsed = extractJson(rawText);
    const catalogById = new Map(catalog.map((doc) => [doc._id.toString(), doc]));

    const picked = [];
    const seen = new Set();

    if (Array.isArray(parsed?.items)) {
        for (const item of parsed.items) {
            const doc = catalogById.get(item?.id);
            if (!doc || seen.has(item.id)) continue;
            seen.add(item.id);
            picked.push({
                product: toProductCard(doc),
                reason:
                    typeof item.reason === "string" && item.reason.trim()
                        ? item.reason.trim()
                        : "Recommended based on your search.",
            });
            if (picked.length >= MAX_RECOMMENDATIONS) break;
        }
    }

    return {
        query,
        summary:
            typeof parsed?.summary === "string" && parsed.summary.trim()
                ? parsed.summary.trim()
                : picked.length > 0
                  ? `Here are ${picked.length} digital assets that match your request.`
                  : "I couldn't find an exact match. Try broadening your request or exploring by category.",
        recommendations: picked,
    };
}
