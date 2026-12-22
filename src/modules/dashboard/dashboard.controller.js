import {
    getAdminDashboard,
    getBuyerDashboard,
    getSellerDashboard,
} from "./dashboard.service.js";

export async function buyer(req, res) {
    const data = await getBuyerDashboard(req.user);
    res.json({ success: true, ...data });
}

export async function seller(req, res) {
    const data = await getSellerDashboard(req.user);
    res.json({ success: true, ...data });
}

export async function admin(req, res) {
    const data = await getAdminDashboard();
    res.json({ success: true, ...data });
}
