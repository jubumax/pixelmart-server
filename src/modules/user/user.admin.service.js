import { ObjectId } from "mongodb";
import { collections } from "../../config/db.js";
import { ROLES, USER_STATUS } from "../../constants/roles.js";
import { ApiError } from "../../utils/ApiError.js";
import { isValidObjectId } from "../../utils/objectId.js";
import { escapeRegex } from "../product/product.query.js";

const ALL_ROLES = Object.values(ROLES);
const validationError = (errors) =>
    new ApiError(400, "Validation failed.", { code: "VALIDATION_ERROR", errors });


function toAdminUser(doc) {
    return {
        id: doc._id.toString(),
        name: doc.name,
        email: doc.email,
        image: doc.image ?? null,
        phone: doc.phone ?? null,
        role: doc.role ?? ROLES.BUYER,
        status: doc.status ?? USER_STATUS.ACTIVE,
        createdAt: doc.createdAt ?? null,
        sellerSince: doc.sellerSince ?? null,
        blockedAt: doc.blockedAt ?? null,
        blockedReason: doc.blockedReason ?? null,
    };
}

async function findUser(users, id) {
    if (!isValidObjectId(id)) throw new ApiError(404, "User not found.");
    const user = await users.findOne({ _id: new ObjectId(id) });
    if (!user) throw new ApiError(404, "User not found.");
    return user;
}


export async function listUsers(query) {
    const filter = {};
    const errors = {};

    if (query.role !== undefined && query.role !== "") {
        if (!ALL_ROLES.includes(query.role)) errors.role = "Invalid role";

        else {
            filter.role =
                query.role === ROLES.BUYER ? { $in: [ROLES.BUYER, null] } : query.role;
        }
    }
    if (query.status !== undefined && query.status !== "") {
        if (!Object.values(USER_STATUS).includes(query.status)) {
            errors.status = "Invalid status";
        } else {
            filter.status =
                query.status === USER_STATUS.ACTIVE
                    ? { $ne: USER_STATUS.BLOCKED }
                    : query.status;
        }
    }
    if (query.search !== undefined && query.search !== "") {
        if (typeof query.search !== "string" || query.search.length > 100) {
            errors.search = "Invalid value";
        } else {
            const pattern = new RegExp(escapeRegex(query.search.trim()), "i");
            filter.$or = [{ name: pattern }, { email: pattern }];
        }
    }
    if (Object.keys(errors).length > 0) throw validationError(errors);

    const page = Math.min(Math.max(Number.parseInt(query.page, 10) || 1, 1), 100000);
    const limit = Math.min(Math.max(Number.parseInt(query.limit, 10) || 10, 1), 50);

    const users = await collections.users();
    const [docs, total, byRole, byStatus] = await Promise.all([
        users
            .find(filter)
            .sort({ createdAt: -1, _id: -1 })
            .skip((page - 1) * limit)
            .limit(limit)
            .toArray(),
        users.countDocuments(filter),
        users.aggregate([{ $group: { _id: "$role", count: { $sum: 1 } } }]).toArray(),
        users.aggregate([{ $group: { _id: "$status", count: { $sum: 1 } } }]).toArray(),
    ]);

    const roles = { admin: 0, seller: 0, buyer: 0 };
    for (const row of byRole) roles[row._id ?? ROLES.BUYER] += row.count;
    const statuses = { active: 0, blocked: 0 };
    for (const row of byStatus) {
        statuses[row._id === USER_STATUS.BLOCKED ? "blocked" : "active"] += row.count;
    }

    const totalPages = Math.max(Math.ceil(total / limit), 1);
    return {
        users: docs.map(toAdminUser),
        counts: {
            total: roles.admin + roles.seller + roles.buyer,
            roles,
            statuses,
        },
        pagination: {
            page,
            limit,
            total,
            totalPages,
            hasNext: page < totalPages,
            hasPrev: page > 1,
        },
    };
}

// details
export async function getUserDetails(id) {
    const users = await collections.users();
    const user = await findUser(users, id);

    const [applications, products, orders] = await Promise.all([
        collections.sellerApplications(),
        collections.products(),
        collections.orders(),
    ]);
    const [application, productCount, orderCount] = await Promise.all([
        applications.findOne({ userId: user._id }),
        products.countDocuments({ sellerId: user._id }),
        orders.countDocuments({ buyerId: user._id }),
    ]);

    return {
        ...toAdminUser(user),
        application: application
            ? {
                status: application.status,
                storeName: application.storeName,
                submittedAt: application.submittedAt,
            }
            : null,
        stats: { products: productCount, orders: orderCount },
    };
}


function assertNotSelf(admin, user, message) {
    if (user._id.toString() === admin.id) {
        throw new ApiError(400, message, { code: "SELF_ACTION" });
    }
}

// can't remove or block last active Admin
async function assertAnotherActiveAdmin(users, user) {
    const isActiveAdmin =
        user.role === ROLES.ADMIN && user.status !== USER_STATUS.BLOCKED;
    if (!isActiveAdmin) return;

    const others = await users.countDocuments({
        role: ROLES.ADMIN,
        status: { $ne: USER_STATUS.BLOCKED },
        _id: { $ne: user._id },
    });
    if (others === 0) {
        throw new ApiError(
            409,
            "This is the only active Admin. Make another Admin first.",
            { code: "LAST_ADMIN" }
        );
    }
}

// role change 
export async function changeUserRole(admin, id, body) {
    const role = body?.role;
    if (typeof role !== "string" || !ALL_ROLES.includes(role)) {
        throw validationError({
            role: `Role must be one of: ${ALL_ROLES.join(", ")}`,
        });
    }

    const users = await collections.users();
    const user = await findUser(users, id);

    assertNotSelf(admin, user, "You cannot change your own role.");

    const currentRole = user.role ?? ROLES.BUYER;
    if (currentRole === role) return { user: toAdminUser(user), changed: false };

    if (currentRole === ROLES.ADMIN) await assertAnotherActiveAdmin(users, user);

    const now = new Date();
    const set = { role, updatedAt: now };
    if (role === ROLES.SELLER && !user.sellerSince) set.sellerSince = now;

    const updated = await users.findOneAndUpdate(
        { _id: user._id },
        { $set: set },
        { returnDocument: "after" }
    );

    // Demoted seller must be able to apply again from a fresh form
    if (currentRole === ROLES.SELLER && role === ROLES.BUYER) {
        const applications = await collections.sellerApplications();
        await applications.deleteOne({ userId: user._id });
    }

    return { user: toAdminUser(updated), changed: true };
}

// block / unblock 
async function revokeSessions(userId) {
    const sessions = await collections.sessions();
    await sessions.deleteMany({ userId: { $in: [userId, userId.toString()] } });
}

export async function blockUser(admin, id, body) {
    let reason = null;
    if (body?.reason !== undefined && body.reason !== null && body.reason !== "") {
        if (
            typeof body.reason !== "string" ||
            body.reason.trim().length < 5 ||
            body.reason.trim().length > 300
        ) {
            throw validationError({ reason: "Reason must be 5 to 300 characters" });
        }
        reason = body.reason.trim();
    }

    const users = await collections.users();
    const user = await findUser(users, id);

    assertNotSelf(admin, user, "You cannot block your own account.");

    if (user.status === USER_STATUS.BLOCKED) {
        return { user: toAdminUser(user), changed: false };
    }

    await assertAnotherActiveAdmin(users, user);

    const now = new Date();
    const updated = await users.findOneAndUpdate(
        { _id: user._id },
        {
            $set: {
                status: USER_STATUS.BLOCKED,
                blockedAt: now,
                blockedBy: new ObjectId(admin.id),
                blockedReason: reason,
                updatedAt: now,
            },
        },
        { returnDocument: "after" }
    );

    await revokeSessions(user._id);
    return { user: toAdminUser(updated), changed: true };
}

export async function unblockUser(id) {
    const users = await collections.users();
    const user = await findUser(users, id);

    if ((user.status ?? USER_STATUS.ACTIVE) !== USER_STATUS.BLOCKED) {
        return { user: toAdminUser(user), changed: false };
    }

    const updated = await users.findOneAndUpdate(
        { _id: user._id },
        {
            $set: {
                status: USER_STATUS.ACTIVE,
                blockedAt: null,
                blockedBy: null,
                blockedReason: null,
                updatedAt: new Date(),
            },
        },
        { returnDocument: "after" }
    );
    return { user: toAdminUser(updated), changed: true };
}