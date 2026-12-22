import { getAdminOrder, listAdminOrders } from "./order.admin.service.js";

export async function list(req, res) {
    const result = await listAdminOrders(req.query);
    res.json({ success: true, ...result });
}

export async function getOne(req, res) {
    const order = await getAdminOrder(req.params.id);
    res.json({ success: true, order });
}
