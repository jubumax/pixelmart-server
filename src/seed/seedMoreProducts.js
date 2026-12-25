import { collections, getClient } from "../config/db.js";
import { buildDemoProducts, extraDemo } from "./products.js";

const emails = process.argv.slice(2).map((email) => email.toLowerCase());

try {
    if (emails.length === 0) {
        throw new Error("Give at least one seller email: node src/seed/seedMoreProducts.js a@x.com b@x.com");
    }

    const users = await collections.users();
    const sellers = [];

    for (const email of emails) {
        const seller = await users.findOne({ email, role: "seller" });
        if (!seller) throw new Error(`No seller account with this email: ${email}`);
        sellers.push(seller);
    }

    const products = await collections.products();
    const existing = await products.find({ isDemo: true }).toArray();
    const taken = new Set(existing.map((p) => p.name));

    // Existing demo products stay untouched (so orders and reviews keep working!)
    const docs = [];
    extraDemo.forEach((row, k) => {
        if (taken.has(row[0])) return;
        const seller = sellers[k % sellers.length];
        docs.push(...buildDemoProducts(seller, [row], existing.length + k));
    });

    if (docs.length === 0) {
        console.log("Nothing to add, all extra demo products already exist.");
    } else {
        await products.insertMany(docs);
        console.log(`Added ${docs.length} more demo products across ${sellers.length} seller(s).`);
    }

} catch (error) {
    console.error("Failed:", error.message);
    process.exitCode = 1;

} finally {
    const client = await getClient().catch(() => null);
    await client?.close();
}