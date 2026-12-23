import dotenv from "dotenv";

dotenv.config({ quiet: true });

function required(name) {
    const value = process.env[name];
    if (!value) {
        throw new Error(`Missing environment variable: ${name}. Add it to .env`);
    }
    return value;
}

export const env = {
    nodeEnv: process.env.NODE_ENV || "development",
    port: Number(process.env.PORT) || 5000,
    clientOrigins: (process.env.CLIENT_URL || "http://localhost:3000")
        .split(",")
        .map((url) => url.trim())
        .filter(Boolean),

    mongoUri: required("MONGODB_URI"),
    mongoDb: required("MONGODB_DB"),
    authBaseUrl: required("AUTH_BASE_URL").replace(/\/+$/, ""),

    supabaseUrl: required("SUPABASE_URL"),
    supabaseServiceKey: required("SUPABASE_SERVICE_ROLE_KEY"),
    supabaseBucket: process.env.SUPABASE_BUCKET || "product-files",

    stripeSecretKey: process.env.STRIPE_SECRET_KEY || "",
    stripeWebhookSecret: process.env.STRIPE_WEBHOOK_SECRET || "",

    geminiApiKey: process.env.GEMINI_API_KEY || "",
    geminiModel: process.env.GEMINI_MODEL || "gemini-3.5-flash-lite",
};
