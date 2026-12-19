import { ROLES } from "../constants/roles.js";
import { ApiError } from "../utils/ApiError.js";


export function authorize(...allowedRoles) {
    return function checkRole(req, res, next) {
        if (!req.user) {
            throw new ApiError(401, "Authentication required.", {
                code: "TOKEN_MISSING",
            });
        }

        if (!allowedRoles.includes(req.user.role)) {
            throw new ApiError(
                403,
                "You do not have permission to perform this action.",
                { code: "FORBIDDEN_ROLE" }
            );
        }

        next();
    };
}

export const verifyAdmin = authorize(ROLES.ADMIN);
export const verifySeller = authorize(ROLES.SELLER);
export const verifyBuyer = authorize(ROLES.BUYER);