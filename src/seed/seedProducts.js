import { collections, getClient } from "../config/db.js";
import { removeDemoProducts, seedProducts } from "./products.js";

const args = process.argv.slice(2);

try {
    const products = await collections.products();

    if (args.includes("--reset")) {
        const count = await removeDemoProducts(products);
        console.log(`Removed ${count} demo products.`);

    } else {
        const email = args.find((arg) => !arg.startsWith("--"));

        if (!email) {
            throw new Error("Give seller email: node src/seed/seedProducts.js seller@example.com");
        }

        const users = await collections.users();
        const seller = await users.findOne({ email: email.toLowerCase() });
        if (!seller) throw new Error(`This email have no user: ${email}`);

        if (seller.role !== "seller") {
            await users.updateOne({ _id: seller._id }, { $set: { role: "seller" } });
            console.log(`"${seller.name}" is now a demo Seller.`);
        }

        const count = await seedProducts(products, seller);
        console.log(`Added ${count} demo products for "${seller.name}".`);
    }
} catch (error) {
    console.error("Seeding failed:", error.message);
    process.exitCode = 1;
    
} finally {
    const client = await getClient().catch(() => null);
    await client?.close();
}