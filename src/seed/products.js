import { ObjectId } from "mongodb";
import { PRODUCT_STATUS } from "../constants/status.js";

const palettes = [
    ["#FF5A36", "#1F4D3A"],
    ["#1F4D3A", "#D99A00"],
    ["#2F5D8A", "#EFE8DB"],
    ["#B8705B", "#1B1A17"],
    ["#D99A00", "#1F4D3A"],
    ["#1B1A17", "#FF5A36"],
];

// Coloured cover without image (SVG)! No stock image or copyright.
function cover(type, seed) {
    const [a, b] = palettes[seed % palettes.length];
    const cx = 180 + ((seed * 83) % 320);
    const rx = 330 - ((seed * 47) % 150);
    const svg =
        `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 800 600">` +
        `<rect width="800" height="600" fill="${a}"/>` +
        `<circle cx="${cx}" cy="200" r="150" fill="${b}" opacity="0.85"/>` +
        `<rect x="${rx}" y="270" width="340" height="230" rx="28" fill="#F6F1E9" opacity="0.93"/>` +
        `<rect x="${rx + 36}" y="310" width="170" height="16" rx="8" fill="${a}"/>` +
        `<rect x="${rx + 36}" y="346" width="250" height="12" rx="6" fill="#1B1A17" opacity="0.18"/>` +
        `<rect x="${rx + 36}" y="372" width="210" height="12" rx="6" fill="#1B1A17" opacity="0.18"/>` +
        `</svg>`;
    return `data:image/svg+xml;utf8,${encodeURIComponent(svg)}`;
}

const MB = 1024 * 1024;

// name, category, categoryName, price, discount, type, sizeMB, tags, rating, reviews, sales, daysAgo
const demo = [
    ["Halcyon Landing Page Kit", "website-templates", "Website Templates", 39, 29, "ZIP", 18, ["landing", "saas", "nextjs", "tailwind"], 4.8, 21, 64, 2],
    ["Orbit Dashboard UI Kit", "ui-kits", "UI Kits", 49, null, "FIG", 42, ["dashboard", "figma", "admin", "charts"], 4.9, 33, 112, 5],
    ["Papertrail Portfolio Template", "website-templates", "Website Templates", 24, null, "ZIP", 9, ["portfolio", "personal", "html"], 4.5, 12, 37, 9],
    ["Nimbus Admin Starter", "source-code", "Source Code", 59, 45, "ZIP", 26, ["nextjs", "admin", "auth", "starter"], 4.7, 18, 58, 12],
    ["Pocket Icons: 480 Line Icons", "graphics", "Graphics", 19, null, "SVG", 6, ["icons", "line", "svg", "ui"], 4.6, 40, 140, 15],
    ["Mosaic Illustration Pack", "illustrations", "Illustrations", 29, 22, "AI", 34, ["illustration", "vector", "scenes"], 4.4, 9, 25, 20],
    ["Cartwright Checkout Kit", "ui-kits", "UI Kits", 35, null, "FIG", 28, ["ecommerce", "checkout", "mobile", "figma"], 4.3, 7, 19, 24],
    ["Launch Deck Startup Pitch Template", "presentation-templates", "Presentation Templates", 17, null, "PPTX", 14, ["pitch", "startup", "slides"], 4.2, 11, 44, 30],
    ["The Freelancer Pricing Playbook", "e-books", "E-books", 12, null, "PDF", 5, ["freelance", "pricing", "guide"], 4.9, 52, 210, 36],
    ["Grain and Grid Texture Set", "graphics", "Graphics", 15, 9, "PSD", 85, ["texture", "grain", "overlay"], 4.1, 5, 14, 41],
    ["Expressway API Boilerplate", "source-code", "Source Code", 42, null, "ZIP", 11, ["express", "mongodb", "api", "jwt"], 4.6, 15, 33, 48],
    ["Bloom Social Post Templates", "other-assets", "Other Assets", 21, 16, "FIG", 31, ["social", "instagram", "templates"], 3.9, 4, 9, 55],
];

// 12 more demo rows (used by seedMoreProducts.js)
export const extraDemo = [
    ["Meridian Agency Website Template", "website-templates", "Website Templates", 45, 35, "ZIP", 22, ["agency", "business", "react", "tailwind"], 0, 0, 0, 3],
    ["Pixel Pantry Recipe Blog Template", "website-templates", "Website Templates", 27, null, "ZIP", 12, ["blog", "recipe", "html", "css"], 0, 0, 0, 6],
    ["Cobalt Mobile App UI Kit", "ui-kits", "UI Kits", 52, 40, "FIG", 55, ["mobile", "app", "figma", "ios"], 0, 0, 0, 8],
    ["Ledger Finance Dashboard Kit", "ui-kits", "UI Kits", 44, null, "FIG", 38, ["finance", "dashboard", "charts", "figma"], 0, 0, 0, 11],
    ["Skyline MERN Starter Pack", "source-code", "Source Code", 55, 42, "ZIP", 30, ["mern", "mongodb", "react", "starter"], 0, 0, 0, 14],
    ["Quill Notes App Source", "source-code", "Source Code", 38, null, "ZIP", 16, ["notes", "nextjs", "app", "source"], 0, 0, 0, 17],
    ["Gradient Mesh Background Set", "graphics", "Graphics", 16, 11, "PSD", 72, ["gradient", "mesh", "background"], 0, 0, 0, 21],
    ["Rounded Social Icon Pack", "graphics", "Graphics", 14, null, "SVG", 4, ["icons", "social", "rounded", "svg"], 0, 0, 0, 25],
    ["Wanderer Travel Illustration Kit", "illustrations", "Illustrations", 31, 24, "AI", 40, ["travel", "illustration", "vector"], 0, 0, 0, 29],
    ["Studio Keynote Portfolio Deck", "presentation-templates", "Presentation Templates", 19, null, "PPTX", 18, ["portfolio", "deck", "creative"], 0, 0, 0, 34],
    ["Remote Work Habits Handbook", "e-books", "E-books", 11, null, "PDF", 6, ["remote", "productivity", "guide"], 0, 0, 0, 40],
    ["Brand Kit Starter Templates", "other-assets", "Other Assets", 23, 18, "FIG", 26, ["brand", "logo", "templates"], 0, 0, 0, 46],
];


export function buildDemoProducts(seller, rows = demo, startIndex = 0) {
    const day = 24 * 60 * 60 * 1000;
    const now = Date.now();

    return rows.map((row, n) => {
        const i = startIndex + n;
        const [name, category, categoryName, price, discountPrice, fileType, sizeMB, tags, averageRating, reviewCount, totalSales, daysAgo] = row;
        const createdAt = new Date(now - daysAgo * day);

        return {
            _id: new ObjectId(),
            name,
            category,
            categoryName,
            shortDescription: `${name} for creators and teams who want to ship faster.`,
            description:
                `${name} is a carefully crafted ${categoryName.toLowerCase()} product.\n\n` +
                `It includes organised files, clear documentation and a simple licence for personal and commercial projects. ` +
                `This is demo content added for testing the marketplace.`,
            thumbnail: cover(fileType, i),
            previewImages: [cover(fileType, i + 1), cover(fileType, i + 2), cover(fileType, i + 3)],
            price,
            discountPrice,
            finalPrice: discountPrice ?? price,
            tags,
            fileType,
            fileSize: sizeMB * MB,
            file: {
                key: `demo/${i + 1}-${fileType.toLowerCase()}`,
                originalName: `${name}.${fileType.toLowerCase()}`,
                size: sizeMB * MB,
            },
            sellerId: seller._id,
            sellerName: seller.name,
            status: PRODUCT_STATUS.APPROVED,
            averageRating,
            reviewCount,
            totalSales,
            isDemo: true,
            createdAt,
            updatedAt: createdAt,
            approvedAt: createdAt,
        };
    });
}

export async function seedProducts(collection, seller) {
    await collection.deleteMany({ isDemo: true });
    const docs = buildDemoProducts(seller);
    await collection.insertMany(docs);
    return docs.length;
}

export async function removeDemoProducts(collection) {
    const result = await collection.deleteMany({ isDemo: true });
    return result.deletedCount;
}