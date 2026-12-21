import { MongoClient } from "mongodb";
import { env } from "./env.js";
import { COLLECTIONS } from "../constants/collections.js";

// import dns from "node:dns";
// dns.setServers(["8.8.8.8", "1.1.1.1"]);

let clientPromise;

export function getClient() {
    if (!clientPromise) {
        const client = new MongoClient(env.mongoUri, {
            serverSelectionTimeoutMS: 8000,
        });

        clientPromise = client.connect().catch((error) => {
            clientPromise = undefined;
            throw error;
        });
    }
    return clientPromise;
}

export async function getDb() {
    const client = await getClient();
    return client.db(env.mongoDb);
}

async function getCollection(name) {
    const db = await getDb();
    return db.collection(name);
}

// usecase: const products = await collections.products();

export const collections = {
    users: () => getCollection(COLLECTIONS.USERS),
    categories: () => getCollection(COLLECTIONS.CATEGORIES),
    products: () => getCollection(COLLECTIONS.PRODUCTS),
    sellerApplications: () => getCollection(COLLECTIONS.SELLER_APPLICATIONS),
    orders: () => getCollection(COLLECTIONS.ORDERS),
    reviews: () => getCollection(COLLECTIONS.REVIEWS),
    sessions: () => getCollection(COLLECTIONS.SESSIONS),
};


export const transactions = {
    async run(work) {
        const client = await getClient();
        const session = client.startSession();

        try {
            return await session.withTransaction(() => work(session));
        } finally {
            await session.endSession();
        }
    },
};