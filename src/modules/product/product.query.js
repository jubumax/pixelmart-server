import { PRODUCT_STATUS } from "../../constants/status.js";
import { ApiError } from "../../utils/ApiError.js";
import { ObjectId } from "mongodb";
import { isValidObjectId } from "../../utils/objectId.js";


export const SORT_OPTIONS = {
    newest: { createdAt: -1, _id: -1 },
    "price-asc": { finalPrice: 1, _id: 1 },
    "price-desc": { finalPrice: -1, _id: -1 },
    popular: { totalSales: -1, createdAt: -1, _id: -1 },
};

const SEARCH_FIELDS = [
    "name",
    "shortDescription",
    "description",
    "tags",
    "sellerName",
    "categoryName",
    "fileType",
];

const DEFAULT_LIMIT = 9;
const MAX_LIMIT = 24;
const MAX_SEARCH_WORDS = 5;

export const escapeRegex = (text) => text.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

function readText(query, key, errors, max = 100) {
    const value = query[key];
    if (value === undefined || value === "") return undefined;
    if (typeof value !== "string" || value.length > max) {
        errors[key] = "Invalid value";
        return undefined;
    }
    return value.trim();
}

function readNumber(query, key, errors, min, max) {
    const raw = readText(query, key, errors, 20);
    if (raw === undefined) return undefined;

    const number = Number(raw);
    if (!Number.isFinite(number) || number < min || number > max) {
        errors[key] = `Must be a number between ${min} and ${max}`;
        return undefined;
    }

    return number;
}

function readPositiveInt(query, key, fallback, max) {
    const number = Number.parseInt(query[key], 10);
    if (!Number.isFinite(number)) return fallback;

    return Math.min(Math.max(number, 1), max);
}

function buildSearchConditions(search) {
    return search
        .split(/\s+/)
        .filter(Boolean)
        .slice(0, MAX_SEARCH_WORDS)
        .map((word) => {
            const pattern = new RegExp(escapeRegex(word.slice(0, 40)), "i");
            return { $or: SEARCH_FIELDS.map((field) => ({ [field]: pattern })) };
        });
}

export function parseProductQuery(query) {
    const errors = {};

    const search = readText(query, "search", errors, 100);
    const category = readText(query, "category", errors, 50);
    const fileTypeRaw = readText(query, "fileType", errors, 80);
    const fileTypes = fileTypeRaw
        ? [
              ...new Set(
                  fileTypeRaw
                      .toUpperCase()
                      .split(",")
                      .map((t) => t.trim())
                      .filter(Boolean)
              ),
          ].slice(0, 10)
        : [];
    const minPrice = readNumber(query, "minPrice", errors, 0, 1_000_000);
    const maxPrice = readNumber(query, "maxPrice", errors, 0, 1_000_000);
    const rating = readNumber(query, "rating", errors, 0, 5);
    const seller = readText(query, "seller", errors, 24);
    const sortKey = readText(query, "sort", errors, 20) ?? "newest";

    if (category && !/^[a-z0-9-]+$/.test(category)) errors.category = "Invalid value";
    if (fileTypes.some((t) => !/^[A-Z0-9]{2,10}$/.test(t))) errors.fileType = "Invalid value";
    if (seller && !isValidObjectId(seller)) errors.seller = "Invalid value";
    if (!SORT_OPTIONS[sortKey]) {
        errors.sort = `Use one of: ${Object.keys(SORT_OPTIONS).join(", ")}`;
    }
    if (minPrice !== undefined && maxPrice !== undefined && minPrice > maxPrice) {
        errors.maxPrice = "maxPrice must be greater than or equal to minPrice";
    }

    if (Object.keys(errors).length > 0) {
        throw new ApiError(400, "Invalid query parameters.", {
            code: "INVALID_QUERY",
            errors,
        });
    }


    const filter = { status: PRODUCT_STATUS.APPROVED };
    if (category) filter.category = category;
    if (fileTypes.length === 1) filter.fileType = fileTypes[0];
    else if (fileTypes.length > 1) filter.fileType = { $in: fileTypes };
    if (seller) filter.sellerId = new ObjectId(seller);
    if (rating !== undefined && rating > 0) filter.averageRating = { $gte: rating };
    if (minPrice !== undefined || maxPrice !== undefined) {
        filter.finalPrice = {};
        if (minPrice !== undefined) filter.finalPrice.$gte = minPrice;
        if (maxPrice !== undefined) filter.finalPrice.$lte = maxPrice;
    }
    if (search) filter.$and = buildSearchConditions(search);

    const page = readPositiveInt(query, "page", 1, 100_000);
    const limit = readPositiveInt(query, "limit", DEFAULT_LIMIT, MAX_LIMIT);

    return {
        filter,
        sort: SORT_OPTIONS[sortKey],
        page,
        limit,
        skip: (page - 1) * limit,
    };
}