import { collections, getClient } from "../config/db.js";

const email = process.argv[2]?.trim().toLowerCase();

try {
    if (!email) {
        throw new Error("Give email: node src/seed/makeAdmin.js admin@example.com");
    }

    const users = await collections.users();
    const result = await users.updateOne(
        { email },
        { $set: { role: "admin", status: "active" } }
    );
    if (result.matchedCount === 0) {
        throw new Error(`This email has no user: ${email}`);
    }

    console.log(`${email} is now Admin.`);

} catch (error) {
    console.error("Failed:", error.message);
    process.exitCode = 1;

} finally {
    const client = await getClient().catch(() => null);
    await client?.close();
}