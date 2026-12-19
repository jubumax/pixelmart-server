import { ROLES } from "../constants/roles.js";
import { ApiError } from "./ApiError.js";


export const sameId = (a, b) =>
    a != null && b != null && String(a) === String(b);

export function assertOwnership(
    resource,
    user,
    {
        field = "sellerId",
        allowAdmin = false,
        notFoundMessage = "Resource not found.",
    } = {}
) {
    if (!resource) throw new ApiError(404, notFoundMessage);
    if (allowAdmin && user.role === ROLES.ADMIN) return;

    if (!sameId(resource[field], user.id)) {
        throw new ApiError(
            403,
            "You do not have permission to access this resource.",
            { code: "NOT_OWNER" }
        );
    }
}