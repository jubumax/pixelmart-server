import { env } from "./env.js";

export const corsOptions = {
    origin: env.clientOrigins,
    methods: ["GET", "POST", "PUT", "PATCH", "DELETE", "OPTIONS"],
    allowedHeaders: ["Content-Type", "Authorization"],
};