import {
    approveApplication,
    getApplicationForAdmin,
    getMyApplication,
    listApplications,
    rejectApplication,
    submitApplication,
} from "./application.service.js";


// user
export async function submit(req, res) {
    const { application, resubmitted } = await submitApplication(
        req.user,
        req.body
    );
    res.status(resubmitted ? 200 : 201).json({
        success: true,
        message: resubmitted
            ? "Your application has been resubmitted."
            : "Application submitted. We will review it soon.",
        application,
    });
}

export async function getMine(req, res) {
    const application = await getMyApplication(req.user);
    res.json({ success: true, application });
}


// admin
export async function list(req, res) {
    const result = await listApplications(req.query);
    res.json({ success: true, ...result });
}

export async function getOne(req, res) {
    const application = await getApplicationForAdmin(req.params.id);
    res.json({ success: true, application });
}

export async function approve(req, res) {
    const application = await approveApplication(req.user, req.params.id);
    res.json({
        success: true,
        message: "Application approved. The user is now a Seller.",
        application,
    });
}

export async function reject(req, res) {
    const application = await rejectApplication(
        req.user,
        req.params.id,
        req.body
    );
    res.json({ success: true, message: "Application rejected.", application });
}