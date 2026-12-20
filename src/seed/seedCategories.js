import { collections, getClient } from "../config/db.js";
import { seedCategories } from "./categories.js";

try {
    const categories = await collections.categories();
    const result = await seedCategories(categories);
    console.log(
        `Categories ready. New: ${result.upsertedCount}, updated: ${result.modifiedCount}`
    );

} catch (error) {
    console.error("Seeding failed:", error.message);
    process.exitCode = 1;

} finally {
    const client = await getClient().catch(() => null);
    await client?.close();
}