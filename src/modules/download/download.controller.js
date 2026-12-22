import {
    generateDownloadLink,
    listBuyerDownloads,
} from "./download.service.js";

export async function listMine(req, res) {
    const downloads = await listBuyerDownloads(req.user);
    res.json({ success: true, downloads });
}

export async function getLink(req, res) {
    const download = await generateDownloadLink(req.user, req.params.productId);
    res.json({ success: true, download });
}
