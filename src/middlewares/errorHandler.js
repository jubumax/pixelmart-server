import { env } from "../config/env.js";

// eslint-disable-next-line no-unused-vars
export function errorHandler(err, req, res, next) {
    const status = err.status || err.statusCode || 500;

    if (status >= 500) console.error(err);

    const message =
        status >= 500 && env.nodeEnv === "production"
            ? "Internal server error"
            : err.message || "Internal server error";

    res.status(status).json({
        success: false,
        message,
        ...(err.details && { details: err.details }),
    });
}