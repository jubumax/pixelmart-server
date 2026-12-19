import { ObjectId } from "mongodb";
import { collections } from "../../config/db.js";
import { isValidObjectId } from "../../utils/objectId.js";

export async function findUserById(id) {
    const users = await collections.users();

    return users.findOne(
        { _id: isValidObjectId(id) ? new ObjectId(id) : id },
        { projection: { name: 1, email: 1, image: 1, role: 1, status: 1 } }
    );
}