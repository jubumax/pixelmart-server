import { getClient, getDb } from "../config/db.js";
import { createIndexes } from "../config/indexes.js";

try {
    const db = await getDb();
    console.log(`Creating indexes on "${db.databaseName}"...`);
    await createIndexes(db);
    console.log("All indexes are ready.");

} catch (error) {
    console.error("Index creation failed:", error.message);
    process.exitCode = 1;

} finally {
    const client = await getClient().catch(() => null);
    await client?.close();
}