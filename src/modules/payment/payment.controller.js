import {
    cancelPendingOrder,
    createCheckoutSession,
    handleStripeWebhook,
    listAdminPayments,
    verifyCheckoutSession,
} from "./payment.service.js";

export async function checkout(req, res) {
    const result = await createCheckoutSession(
        req.user,
        req.body?.orderId,
        req.headers.origin
    );
    res.json({ success: true, ...result });
}

export async function verify(req, res) {
    const result = await verifyCheckoutSession(req.user, req.body?.sessionId);
    res.json({ success: true, ...result });
}

export async function cancel(req, res) {
    const order = await cancelPendingOrder(req.user, req.body?.orderId);
    res.json({ success: true, order });
}

export async function webhook(req, res) {
    const result = await handleStripeWebhook(
        req.body,
        req.headers["stripe-signature"]
    );
    res.json(result);
}

export async function listForAdmin(req, res) {
    const result = await listAdminPayments(req.query);
    res.json({ success: true, ...result });
}
