import { ObjectId } from "mongodb";
import { collections } from "../../config/db.js";
import { isValidObjectId } from "../../utils/objectId.js";

const idFilter = (id) => ({ _id: isValidObjectId(id) ? new ObjectId(id) : id });

export async function findUserById(id) {
    const users = await collections.users();

    return users.findOne(idFilter(id), {
        projection: { name: 1, email: 1, image: 1, role: 1, status: 1 },
    });
}


function toProfile(user) {
    if (!user) return null;

    return {
        id: user._id.toString(),
        name: user.name,
        email: user.email,
        image: user.image ?? null,
        phone: user.phone ?? null,
        bio: user.bio ?? null,
        role: user.role ?? "buyer",
        status: user.status ?? "active",
        createdAt: user.createdAt ?? null,
    };
}

export async function getProfile(id) {
    const users = await collections.users();
    return toProfile(await users.findOne(idFilter(id)));
}

export async function updateProfile(id, data) {
    const users = await collections.users();

    const updated = await users.findOneAndUpdate(
        idFilter(id),
        { $set: { ...data, updatedAt: new Date() } },
        { returnDocument: "after" }
    );

    if (updated && data.name) {
        const products = await collections.products();

        await products.updateMany(
            { sellerId: updated._id },
            { $set: { sellerName: data.name } }
        );
    }

    return toProfile(updated);
}