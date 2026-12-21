import { ApiError } from "../../utils/ApiError.js";
import { isValidObjectId } from "../../utils/objectId.js";

const MAX_ITEMS = 20;


export function parseOrderItems(body) {
    if (!body || typeof body !== "object" || Array.isArray(body)) {
        throw new ApiError(400, "Request body must be a JSON object.");
    }

    const forbidden = Object.keys(body).filter((key) => key !== "items");
    if (forbidden.length > 0) {
        throw new ApiError(400, `You cannot set: ${forbidden.join(", ")}`, {
            code: "FIELD_NOT_ALLOWED",
            fields: forbidden,
        });
    }

    const { items } = body;
    if (!Array.isArray(items) || items.length < 1 || items.length > MAX_ITEMS) {
        throw new ApiError(400, "Validation failed.", {
            code: "VALIDATION_ERROR",
            errors: { items: `Add 1 to ${MAX_ITEMS} products` },
        });
    }

    const ids = [];
    for (const item of items) {
        const extra =
            item && typeof item === "object" && !Array.isArray(item)
                ? Object.keys(item).filter((key) => key !== "productId")
                : [];

        if (
            !item ||
            typeof item !== "object" ||
            extra.length > 0 ||
            !isValidObjectId(item.productId)
        ) {
            throw new ApiError(400, "Validation failed.", {
                code: "VALIDATION_ERROR",
                errors: { items: "Each item must be { productId } with a valid id" },
            });
        }
        if (!ids.includes(item.productId)) ids.push(item.productId);
    }

    return ids;
}