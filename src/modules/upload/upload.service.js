import { randomUUID } from "node:crypto";
import { storageService } from "../../config/storage.js";
import {
    ALLOWED_FILE_TYPES,
    MAX_FILE_BYTES,
    MAX_FILE_MB,
} from "../../constants/uploads.js";
import { ApiError } from "../../utils/ApiError.js";
import { extensionOf } from "../product/product.validation.js";

// all key in this pattern: products/<sellerId>/<uuid>.<ext>
export const keyPrefixFor = (sellerId) => `products/${sellerId}/`;

export function isOwnFileKey(sellerId, key) {
    const prefix = keyPrefixFor(sellerId);
    return (
        typeof key === "string" &&
        key.startsWith(prefix) &&
        !key.slice(prefix.length).includes("/") &&
        !key.includes("..")
    );
}

export async function createProductFileUpload(user, { fileName, size }) {
    const errors = {};

    if (
        typeof fileName !== "string" ||
        fileName.trim().length < 1 ||
        fileName.length > 200
    ) {
        errors.fileName = "Enter a valid file name";
    }
    const extension = extensionOf(typeof fileName === "string" ? fileName : "");
    if (!errors.fileName && !ALLOWED_FILE_TYPES.includes(extension)) {
        errors.fileName = `Allowed file types: ${ALLOWED_FILE_TYPES.join(", ")}`;
    }
    if (!Number.isInteger(size) || size < 1 || size > MAX_FILE_BYTES) {
        errors.size = `File must be between 1 byte and ${MAX_FILE_MB} MB`;
    }

    if (Object.keys(errors).length > 0) {
        throw new ApiError(400, "Validation failed.", {
            code: "VALIDATION_ERROR",
            errors,
        });
    }

    const key = `${keyPrefixFor(user.id)}${randomUUID()}.${extension.toLowerCase()}`;
    const target = await storageService.createUploadTarget(key);

    return {
        key,
        token: target.token,
        signedUrl: target.signedUrl,
        maxBytes: MAX_FILE_BYTES,
    };
}