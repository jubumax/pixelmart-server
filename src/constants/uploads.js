// Seller allowed files type list :
export const ALLOWED_FILE_TYPES = [
    "ZIP",
    "PDF",
    "FIG",
    "PSD",
    "AI",
    "SVG",
    "PNG",
    "PPTX",
    "EPUB",
];

// 50 because of Supabase free plan! (file size max 50 MB)
export const MAX_FILE_MB = 50;
export const MAX_FILE_BYTES = MAX_FILE_MB * 1024 * 1024;