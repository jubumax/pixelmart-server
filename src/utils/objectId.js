import { ObjectId } from "mongodb";
import { ApiError } from "./ApiError.js";

export const isValidObjectId = (value) =>
    typeof value === "string" && /^[a-f\d]{24}$/i.test(value);

export function toObjectId(value, message = "Invalid id") {
    if (!isValidObjectId(value)) throw new ApiError(400, message);
    return new ObjectId(value);
}