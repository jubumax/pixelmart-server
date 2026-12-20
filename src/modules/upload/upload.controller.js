import { createProductFileUpload } from "./upload.service.js";

export async function signProductFileUpload(req, res) {
    const upload = await createProductFileUpload(req.user, req.body ?? {});
    res.status(201).json({ success: true, upload });
}