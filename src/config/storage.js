import { createClient } from "@supabase/supabase-js";
import { env } from "./env.js";
import { ApiError } from "../utils/ApiError.js";

const supabase = createClient(env.supabaseUrl, env.supabaseServiceKey, {
    auth: { persistSession: false, autoRefreshToken: false },
});

const bucket = () => supabase.storage.from(env.supabaseBucket);

function storageError(error) {
    console.error("Storage error:", error?.message ?? error);
    return new ApiError(
        502,
        "File storage is unavailable. Please try again shortly.",
        { code: "STORAGE_ERROR" }
    );
}

export const storageService = {
    async createUploadTarget(key) {
        const { data, error } = await bucket().createSignedUploadUrl(key);
        if (error) throw storageError(error);
        return { token: data.token, signedUrl: data.signedUrl, path: data.path };
    },

    async getObjectInfo(key) {
        const { data, error } = await bucket().info(key);
        if (error || !data) return null;
        return { size: data.size ?? 0, contentType: data.contentType ?? null };
    },

    async removeObject(key) {
        const { error } = await bucket().remove([key]);
        if (error) console.error("Storage remove failed:", error.message);
    },

    async createDownloadUrl(key, expiresInSeconds, downloadName) {
        const { data, error } = await bucket().createSignedUrl(
            key,
            expiresInSeconds,
            { download: downloadName || true }
        );
        if (error) throw storageError(error);
        return data.signedUrl;
    },
};