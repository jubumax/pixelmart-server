import { ApiError } from "../../utils/ApiError.js";

// A user only change in just four fields! (role, status, email never!)
const ALLOWED_FIELDS = ["name", "image", "phone", "bio"];
const PHONE_REGEX = /^\+?[0-9\s-]{7,20}$/;

function isHttpUrl(value) {
    try {
        const url = new URL(value);
        return url.protocol === "http:" || url.protocol === "https:";
    } catch {
        return false;
    }
}

export function validateProfileUpdate(body) {
    if (!body || typeof body !== "object" || Array.isArray(body)) {
        throw new ApiError(400, "Request body must be a JSON object.");
    }

    const keys = Object.keys(body);
    if (keys.length === 0) throw new ApiError(400, "Nothing to update.");

    const forbidden = keys.filter((key) => !ALLOWED_FIELDS.includes(key));
    if (forbidden.length > 0) {
        throw new ApiError(400, `You cannot update: ${forbidden.join(", ")}`, {
            code: "FIELD_NOT_ALLOWED",
            fields: forbidden,
        });
    }

    const errors = {};
    const data = {};

    for (const key of keys) {
        const value = body[key];

        if (typeof value !== "string") {
            errors[key] = "Must be a text value";
            continue;
        }
        const text = value.trim();

        if (key === "name") {
            if (text.length < 2 || text.length > 60) {
                errors.name = "Name must be 2 to 60 characters";
            } else {
                data.name = text;
            }
        }

        if (key === "image") {
            if (text === "") data.image = null;
            else if (text.length > 500 || !isHttpUrl(text)) {
                errors.image = "Enter a valid image link (https://...)";
            } else data.image = text;
        }

        if (key === "phone") {
            if (text === "") data.phone = null;
            else if (!PHONE_REGEX.test(text)) {
                errors.phone = "Enter a valid phone number";
            } else data.phone = text;
        }

        if (key === "bio") {
            if (text.length > 300) errors.bio = "Bio must be 300 characters or less";
            else data.bio = text === "" ? null : text;
        }
    }

    if (Object.keys(errors).length > 0) {
        throw new ApiError(400, "Validation failed.", {
            code: "VALIDATION_ERROR",
            errors,
        });
    }
    return data;
}