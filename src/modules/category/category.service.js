import { collections } from "../../config/db.js";

const toCategory = (doc) => ({
    id: doc._id.toString(),
    name: doc.name,
    slug: doc.slug,
    description: doc.description ?? "",
});

// Explore > filter & Seller > 'Add Product' dropdown -- from here

export async function getActiveCategories() {
    const categories = await collections.categories();

    const docs = await categories
        .find({ active: true })
        .sort({ order: 1, name: 1 })
        .toArray();

    return docs.map(toCategory);
}

// Check the correct category while creating product

export async function findActiveCategoryBySlug(slug) {
    if (typeof slug !== "string") return null;

    const categories = await collections.categories();

    return categories.findOne({ slug, active: true });
}