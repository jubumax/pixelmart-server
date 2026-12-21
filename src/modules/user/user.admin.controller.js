import {
    blockUser,
    changeUserRole,
    getUserDetails,
    listUsers,
    unblockUser,
} from "./user.admin.service.js";

export async function list(req, res) {
    const result = await listUsers(req.query);
    res.json({ success: true, ...result });
}

export async function getOne(req, res) {
    const user = await getUserDetails(req.params.id);
    res.json({ success: true, user });
}

export async function changeRole(req, res) {
    const { user, changed } = await changeUserRole(req.user, req.params.id, req.body);
    res.json({
        success: true,
        message: changed
            ? `Role changed to ${user.role}.`
            : "The user already has this role.",
        user,
    });
}

export async function block(req, res) {
    const { user, changed } = await blockUser(req.user, req.params.id, req.body);
    res.json({
        success: true,
        message: changed
            ? "User blocked. All access has been removed."
            : "User is already blocked.",
        user,
    });
}

export async function unblock(req, res) {
    const { user, changed } = await unblockUser(req.params.id);
    res.json({
        success: true,
        message: changed ? "User unblocked." : "User is not blocked.",
        user,
    });
}