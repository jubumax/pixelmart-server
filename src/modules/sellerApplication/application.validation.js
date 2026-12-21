import { ApiError } from "../../utils/ApiError.js";

const ALLOWED_FIELDS = [
    "storeName",
    "storeDescription",
    "primaryCategory",
    "portfolioUrl",
    "phone",
    "agreeToTerms",
];
const PHONE_REGEX = /^\+?[0-9\s-]{7,20}$/;

function isHttpUrl(value) {
    try {
        const url = new URL(value);
        return url.protocol === "https:" || url.protocol === "http:";
    } catch {
        return false;
    }
}


export function parseApplicationInput(body) {
    if (!body || typeof body !== "object" || Array.isArray(body)) {
        throw new ApiError(400, "Request body must be a JSON object.");
    }

    const forbidden = Object.keys(body).filter(
        (key) => !ALLOWED_FIELDS.includes(key)
    );
    if (forbidden.length > 0) {
        throw new ApiError(400, `You cannot set: ${forbidden.join(", ")}`, {
            code: "FIELD_NOT_ALLOWED",
            fields: forbidden,
        });
    }

    const errors = {};
    const data = {};

    const text = (key, min, max, label) => {
        const value = body[key];
        if (
            typeof value !== "string" ||
            value.trim().length < min ||
            value.trim().length > max
        ) {
            errors[key] = `${label} must be ${min} to ${max} characters`;
        } else data[key] = value.trim();
    };

    text("storeName", 3, 60, "Store name");
    text("storeDescription", 30, 500, "Store description");

    if (
        typeof body.primaryCategory !== "string" ||
        !/^[a-z0-9-]{1,50}$/.test(body.primaryCategory)
    ) {
        errors.primaryCategory = "Choose your main category";
    } else data.primaryCategory = body.primaryCategory;

    if (typeof body.phone !== "string" || !PHONE_REGEX.test(body.phone.trim())) {
        errors.phone = "Enter a valid contact phone number";
    } else data.phone = body.phone.trim();

    // portfolio optional
    if (
        body.portfolioUrl === undefined ||
        body.portfolioUrl === null ||
        body.portfolioUrl === ""
    ) {
        data.portfolioUrl = null;
    } else if (
        typeof body.portfolioUrl !== "string" ||
        body.portfolioUrl.length > 200 ||
        !isHttpUrl(body.portfolioUrl.trim())
    ) {
        errors.portfolioUrl = "Enter a valid link (https://...)";
    } else data.portfolioUrl = body.portfolioUrl.trim();

    if (body.agreeToTerms !== true) {
        errors.agreeToTerms = "You must agree to the seller terms";
    }

    if (Object.keys(errors).length > 0) {
        throw new ApiError(400, "Validation failed.", {
            code: "VALIDATION_ERROR",
            errors,
        });
    }
    return data;
}