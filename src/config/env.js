import dotenv from "dotenv";

dotenv.config({ quiet: true });

export const env = {
    nodeEnv: process.env.NODE_ENV || "development",
    port: Number(process.env.PORT) || 5000,
    clientOrigins: (process.env.CLIENT_URL || "http://localhost:3000")
        .split(",")
        .map((url) => url.trim())
        .filter(Boolean),
};