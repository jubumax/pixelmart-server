import { createRemoteJWKSet, jwtVerify } from "jose";
import { env } from "../config/env.js";
import { ApiError } from "../utils/ApiError.js";
import { findUserById } from "../modules/user/user.service.js";

// check token's signature is right or not (jose error codes)
const INVALID_TOKEN_CODES = new Set([
    "ERR_JWS_INVALID",
    "ERR_JWS_SIGNATURE_VERIFICATION_FAILED",
    "ERR_JWT_INVALID",
    "ERR_JWT_CLAIM_VALIDATION_FAILED",
    "ERR_JWKS_NO_MATCHING_KEY",
    "ERR_JWKS_MULTIPLE_MATCHING_KEYS",
    "ERR_JOSE_ALG_NOT_ALLOWED",
]);


function getBearerToken(req) {
    const [scheme, token] = (req.headers.authorization || "").split(" ");
    return scheme?.toLowerCase() === "bearer" && token ? token : null;
}

async function readPayload(token, getKey) {
    try {
        const { payload } = await jwtVerify(token, getKey, {
            issuer: env.authBaseUrl,
            audience: env.authBaseUrl,
        });

        return payload;

    } catch (error) {
        if (error.code === "ERR_JWT_EXPIRED") {
            throw new ApiError(401, "Token expired. Please refresh your session.", {
                code: "TOKEN_EXPIRED",
            });
        }

        if (INVALID_TOKEN_CODES.has(error.code)) {
            throw new ApiError(401, "Invalid token.", { code: "TOKEN_INVALID" });
        }

        console.error("JWKS lookup failed:", error.message);

        throw new ApiError(
            503,
            "Authentication service is unavailable. Please try again.",
            { code: "AUTH_UNAVAILABLE" }
        );
    }
}


export function createVerifyToken({ getKey, findUser = findUserById }) {
    return async function verifyToken(req, res, next) {
        const token = getBearerToken(req);
        if (!token) {
            throw new ApiError(401, "Authentication required.", {
                code: "TOKEN_MISSING",
            });
        }

        const payload = await readPayload(token, getKey);
        if (!payload.sub) {
            throw new ApiError(401, "Invalid token.", { code: "TOKEN_INVALID" });
        }

        // dont't blv in role written in a token! take from database.
        const user = await findUser(payload.sub);
        if (!user) {
            throw new ApiError(401, "Account not found.", { code: "USER_NOT_FOUND" });
        }
        if (user.status === "blocked") {
            throw new ApiError(
                403,
                "Your account has been blocked. Please contact support.",
                { code: "ACCOUNT_BLOCKED" }
            );
        }

        req.user = {
            id: user._id.toString(),
            name: user.name,
            email: user.email,
            role: user.role ?? "buyer",
            status: user.status ?? "active",
        };
        next();
    };
}

export const verifyToken = createVerifyToken({
    getKey: createRemoteJWKSet(new URL(`${env.authBaseUrl}/api/auth/jwks`)),
});