import { ALLOWED_FILE_TYPES } from "../../constants/uploads.js";
import { ApiError } from "../../utils/ApiError.js";

// Seller can send these fields only
export const PRODUCT_INPUT_FIELDS = [
    "name",
    "category",
    "shortDescription",
    "description",
    "thumbnail",
    "previewImages",
    "price",
    "discountPrice",
    "tags",
    "fileType",
    "fileKey",
    "fileName",
];

const REQUIRED_ON_CREATE = [
    "name",
    "category",
    "shortDescription",
    "description",
    "thumbnail",
    "previewImages",
    "price",
    "tags",
    "fileType",
    "fileKey",
    "fileName",
];

const MIN_PRICE = 1;
const MAX_PRICE = 10000;

function isHttpUrl(value) {
    try {
        const url = new URL(value);
        return url.protocol === "https:" || url.protocol === "http:";
    } catch {
        return false;
    }
}

const isMoney = (value) =>
    typeof value === "number" &&
    Number.isFinite(value) &&
    Math.round(value * 100) / 100 === value;

export function parseProductInput(body, { partial = false } = {}) {
    if (!body || typeof body !== "object" || Array.isArray(body)) {
        throw new ApiError(400, "Request body must be a JSON object.");
    }

    const keys = Object.keys(body);
    if (partial && keys.length === 0) {
        throw new ApiError(400, "Nothing to update.");
    }

    const forbidden = keys.filter((key) => !PRODUCT_INPUT_FIELDS.includes(key));
    if (forbidden.length > 0) {
        throw new ApiError(400, `You cannot set: ${forbidden.join(", ")}`, {
            code: "FIELD_NOT_ALLOWED",
            fields: forbidden,
        });
    }

    const errors = {};
    const data = {};

    if (!partial) {
        for (const field of REQUIRED_ON_CREATE) {
            if (body[field] === undefined || body[field] === null || body[field] === "") {
                errors[field] = "This field is required";
            }
        }
    }

    const text = (key, min, max) => {
        if (body[key] === undefined || errors[key]) return;
        if (typeof body[key] !== "string") return void (errors[key] = "Must be text");
        const value = body[key].trim();
        if (value.length < min || value.length > max) {
            errors[key] = `Must be ${min} to ${max} characters`;
        } else data[key] = value;
    };

    const url = (key) => {
        if (body[key] === undefined || errors[key]) return;
        if (
            typeof body[key] !== "string" ||
            body[key].length > 500 ||
            !isHttpUrl(body[key].trim())
        ) {
            errors[key] = "Enter a valid image link (https://...)";
        } else data[key] = body[key].trim();
    };

    text("name", 3, 100);
    text("shortDescription", 10, 160);
    text("description", 30, 5000);
    text("fileName", 1, 200);
    url("thumbnail");

    if (body.category !== undefined && !errors.category) {
        if (
            typeof body.category !== "string" ||
            !/^[a-z0-9-]{1,50}$/.test(body.category)
        ) {
            errors.category = "Choose a valid category";
        } else data.category = body.category;
    }

    if (body.previewImages !== undefined && !errors.previewImages) {
        const list = body.previewImages;
        if (!Array.isArray(list) || list.length < 1 || list.length > 6) {
            errors.previewImages = "Add 1 to 6 preview images";
        } else if (
            !list.every(
                (item) =>
                    typeof item === "string" && item.length <= 500 && isHttpUrl(item.trim())
            )
        ) {
            errors.previewImages = "Every preview image must be a valid link";
        } else data.previewImages = list.map((item) => item.trim());
    }

    if (body.price !== undefined && !errors.price) {
        if (!isMoney(body.price) || body.price < MIN_PRICE || body.price > MAX_PRICE) {
            errors.price = `Price must be between ${MIN_PRICE} and ${MAX_PRICE} (max 2 decimals)`;
        } else data.price = body.price;
    }

    if (body.discountPrice !== undefined) {
        if (body.discountPrice === null) data.discountPrice = null;
        else if (!isMoney(body.discountPrice) || body.discountPrice < MIN_PRICE) {
            errors.discountPrice = `Discount price must be at least ${MIN_PRICE} (max 2 decimals)`;
        } else data.discountPrice = body.discountPrice;
    }

    if (body.tags !== undefined && !errors.tags) {
        if (!Array.isArray(body.tags) || body.tags.some((tag) => typeof tag !== "string")) {
            errors.tags = "Tags must be a list of words";
        } else {
            const tags = [
                ...new Set(body.tags.map((tag) => tag.trim().toLowerCase()).filter(Boolean)),
            ];
            if (tags.length < 1 || tags.length > 8) errors.tags = "Add 1 to 8 tags";
            else if (tags.some((tag) => tag.length < 2 || tag.length > 30)) {
                errors.tags = "Each tag must be 2 to 30 characters";
            } else data.tags = tags;
        }
    }

    if (body.fileType !== undefined && !errors.fileType) {
        const type =
            typeof body.fileType === "string" ? body.fileType.trim().toUpperCase() : "";
        if (!ALLOWED_FILE_TYPES.includes(type)) {
            errors.fileType = `Allowed file types: ${ALLOWED_FILE_TYPES.join(", ")}`;
        } else data.fileType = type;
    }

    if (body.fileKey !== undefined && !errors.fileKey) {
        if (typeof body.fileKey !== "string" || body.fileKey.length > 200) {
            errors.fileKey = "Invalid file reference";
        } else data.fileKey = body.fileKey;
    }

    if ("fileKey" in body !== "fileName" in body) {
        errors.fileKey = "fileKey and fileName must be sent together";
    }

    if (Object.keys(errors).length > 0) {
        throw new ApiError(400, "Validation failed.", {
            code: "VALIDATION_ERROR",
            errors,
        });
    }
    return data;
}

// "file.zip" -> "ZIP"
export const extensionOf = (fileName = "") => {
    const dot = fileName.lastIndexOf(".");
    return dot === -1 ? "" : fileName.slice(dot + 1).toUpperCase();
};