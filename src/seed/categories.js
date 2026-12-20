export const categorySeed = [
    { slug: "website-templates", name: "Website Templates", description: "Ready-to-launch landing pages, portfolios and full website designs.", order: 1 },
    { slug: "ui-kits", name: "UI Kits", description: "Design systems, component libraries and app screens for Figma and more.", order: 2 },
    { slug: "source-code", name: "Source Code", description: "Starter kits, scripts and complete app code packages.", order: 3 },
    { slug: "graphics", name: "Graphics", description: "Icons, logos, patterns, mockups and other design assets.", order: 4 },
    { slug: "illustrations", name: "Illustrations", description: "Hand-crafted vector illustrations, scenes and character packs.", order: 5 },
    { slug: "e-books", name: "E-books", description: "Guides, playbooks and learning material in digital form.", order: 6 },
    { slug: "presentation-templates", name: "Presentation Templates", description: "Pitch decks and slide templates for PowerPoint, Keynote and Slides.", order: 7 },
    { slug: "other-assets", name: "Other Assets", description: "Everything else creative that does not fit the categories above.", order: 8 },
];


export async function seedCategories(collection) {
    const now = new Date();

    const operations = categorySeed.map(({ slug, name, description, order }) => ({
        updateOne: {
            filter: { slug },
            update: {
                $set: { name, description, order, updatedAt: now },
                $setOnInsert: { active: true, createdAt: now },
            },
            upsert: true,
        },
    }));

    return collection.bulkWrite(operations);
}