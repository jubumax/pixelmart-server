import { getSellerEarnings, listSellerSales } from "./seller.service.js";

export async function sales(req, res) {
    const result = await listSellerSales(req.user, req.query);
    res.json({ success: true, ...result });
}

export async function earnings(req, res) {
    const result = await getSellerEarnings(req.user, req.query);
    res.json({ success: true, ...result });
}
