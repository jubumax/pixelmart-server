import {
    createOrder,
    getMyOrder,
    listMyOrders,
    previewOrder,
} from "./order.service.js";

export async function preview(req, res) {
    const summary = await previewOrder(req.user, req.body);
    res.json({ success: true, summary });
}

export async function create(req, res) {
    const order = await createOrder(req.user, req.body);
    res.status(201).json({ success: true, message: "Order created.", order });
}

export async function listMine(req, res) {
    const result = await listMyOrders(req.user, req.query);
    res.json({ success: true, ...result });
}

export async function getOne(req, res) {
    const order = await getMyOrder(req.user, req.params.id);
    res.json({ success: true, order });
}