import { getProfile, updateProfile } from "./user.service.js";
import { validateProfileUpdate } from "./user.validation.js";

export async function getMe(req, res) {
    const user = await getProfile(req.user.id);
    res.json({ success: true, user });
}

export async function updateMe(req, res) {
    const data = validateProfileUpdate(req.body);
    const user = await updateProfile(req.user.id, data);
    res.json({ success: true, message: "Profile updated successfully.", user });
}