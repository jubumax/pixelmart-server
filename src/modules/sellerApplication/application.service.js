import { ObjectId } from "mongodb";
import { collections, transactions } from "../../config/db.js";
import { ROLES, USER_STATUS } from "../../constants/roles.js";
import { APPLICATION_STATUS } from "../../constants/status.js";
import { ApiError } from "../../utils/ApiError.js";
import { isValidObjectId } from "../../utils/objectId.js";
import { findActiveCategoryBySlug } from "../category/category.service.js";
import { escapeRegex } from "../product/product.query.js";
import { parseApplicationInput } from "./application.validation.js";

const STATUSES = Object.values(APPLICATION_STATUS);
const validationError = (errors) =>
    new ApiError(400, "Validation failed.", { code: "VALIDATION_ERROR", errors });


function toApplication(doc) {
    if (!doc) return null;
    return {
        id: doc._id.toString(),
        storeName: doc.storeName,
        storeDescription: doc.storeDescription,
        primaryCategory: doc.primaryCategory,
        primaryCategoryName: doc.primaryCategoryName,
        portfolioUrl: doc.portfolioUrl ?? null,
        phone: doc.phone,
        status: doc.status,
        rejectionReason: doc.rejectionReason ?? null,
        submissionCount: doc.submissionCount ?? 1,
        submittedAt: doc.submittedAt,
        reviewedAt: doc.reviewedAt ?? null,
    };
}

export async function getMyApplication(user) {
    const applications = await collections.sellerApplications();
    const doc = await applications.findOne({ userId: new ObjectId(user.id) });

    // Approved earlier but no longer a seller (demoted): show a fresh form again
    if (doc?.status === APPLICATION_STATUS.APPROVED && user.role !== ROLES.SELLER) {
        return null;
    }

    return toApplication(doc);
}


export async function submitApplication(user, body) {
    const input = parseApplicationInput(body);

    const category = await findActiveCategoryBySlug(input.primaryCategory);
    if (!category) {
        throw validationError({ primaryCategory: "Choose a valid category" });
    }

    const applications = await collections.sellerApplications();
    const userId = new ObjectId(user.id);
    const existing = await applications.findOne({ userId });
    const now = new Date();

    const fields = {
        applicantName: user.name,
        applicantEmail: user.email,
        storeName: input.storeName,
        storeDescription: input.storeDescription,
        primaryCategory: category.slug,
        primaryCategoryName: category.name,
        portfolioUrl: input.portfolioUrl,
        phone: input.phone,
        status: APPLICATION_STATUS.PENDING,
        rejectionReason: null,
        submittedAt: now,
        updatedAt: now,
    };

    if (!existing) {
        const doc = { userId, ...fields, submissionCount: 1, createdAt: now };
        try {
            const { insertedId } = await applications.insertOne(doc);
            return {
                application: toApplication({ ...doc, _id: insertedId }),
                resubmitted: false,
            };

        } catch (error) {
            if (error?.code === 11000) {
                throw new ApiError(409, "You already have an application.", {
                    code: "ALREADY_APPLIED",
                });
            }
            throw error;
        }
    }

    if (existing.status === APPLICATION_STATUS.PENDING) {
        throw new ApiError(409, "Your application is already under review.", {
            code: "APPLICATION_PENDING",
        });
    }


    const updated = await applications.findOneAndUpdate(
        {
            _id: existing._id,
            status: {
                $in: [APPLICATION_STATUS.REJECTED, APPLICATION_STATUS.APPROVED],
            },
        },
        {
            $set: { ...fields, reviewedBy: null, reviewedAt: null },
            $inc: { submissionCount: 1 },
        },
        { returnDocument: "after" }
    );
    if (!updated) {
        throw new ApiError(409, "Your application was just updated. Please refresh.", {
            code: "CONFLICT",
        });
    }
    return { application: toApplication(updated), resubmitted: true };
}


function toAdminListItem(doc) {
    return {
        id: doc._id.toString(),
        applicant: {
            id: doc.userId.toString(),
            name: doc.applicantName,
            email: doc.applicantEmail,
        },
        storeName: doc.storeName,
        primaryCategory: doc.primaryCategory,
        storeDescription: doc.storeDescription,
        portfolioUrl: doc.portfolioUrl ?? null,
        phone: doc.phone,
        primaryCategoryName: doc.primaryCategoryName,
        status: doc.status,
        rejectionReason: doc.rejectionReason ?? null,
        submissionCount: doc.submissionCount ?? 1,
        submittedAt: doc.submittedAt,
        reviewedAt: doc.reviewedAt ?? null,
    };
}

export async function listApplications(query) {
    const filter = {};
    const errors = {};

    if (query.status !== undefined && query.status !== "") {
        if (!STATUSES.includes(query.status)) errors.status = "Invalid status";
        else filter.status = query.status;
    }
    if (query.search !== undefined && query.search !== "") {
        if (typeof query.search !== "string" || query.search.length > 100) {
            errors.search = "Invalid value";
        } else {
            const pattern = new RegExp(escapeRegex(query.search.trim()), "i");
            filter.$or = [
                { storeName: pattern },
                { applicantName: pattern },
                { applicantEmail: pattern },
            ];
        }
    }
    if (Object.keys(errors).length > 0) throw validationError(errors);

    const page = Math.min(Math.max(Number.parseInt(query.page, 10) || 1, 1), 100000);
    const limit = Math.min(Math.max(Number.parseInt(query.limit, 10) || 10, 1), 50);

    const applications = await collections.sellerApplications();
    const [docs, total, grouped] = await Promise.all([
        applications
            .find(filter)
            .sort({ submittedAt: -1, _id: -1 })
            .skip((page - 1) * limit)
            .limit(limit)
            .toArray(),
        applications.countDocuments(filter),
        applications
            .aggregate([{ $group: { _id: "$status", count: { $sum: 1 } } }])
            .toArray(),
    ]);

    const counts = Object.fromEntries(STATUSES.map((status) => [status, 0]));
    for (const row of grouped) if (row._id in counts) counts[row._id] = row.count;
    counts.all = Object.values(counts).reduce((sum, n) => sum + n, 0);

    const totalPages = Math.max(Math.ceil(total / limit), 1);
    return {
        applications: docs.map(toAdminListItem),
        counts,
        pagination: {
            page,
            limit,
            total,
            totalPages,
            hasNext: page < totalPages,
            hasPrev: page > 1,
        },
    };
}

async function findApplication(applications, id) {
    if (!isValidObjectId(id)) throw new ApiError(404, "Application not found.");

    const application = await applications.findOne({ _id: new ObjectId(id) });

    if (!application) throw new ApiError(404, "Application not found.");

    return application;
}


export async function getApplicationForAdmin(id) {
    const applications = await collections.sellerApplications();
    const application = await findApplication(applications, id);

    const users = await collections.users();
    const applicant = await users.findOne(
        { _id: application.userId },
        { projection: { name: 1, email: 1, role: 1, status: 1, createdAt: 1 } }
    );

    return {
        ...toApplication(application),
        applicant: {
            id: application.userId.toString(),
            name: applicant?.name ?? application.applicantName,
            email: applicant?.email ?? application.applicantEmail,
            currentRole: applicant?.role ?? null,
            accountStatus: applicant?.status ?? null,
            memberSince: applicant?.createdAt ?? null,
        },
    };
}


export async function approveApplication(admin, id) {
    const applications = await collections.sellerApplications();
    const existing = await findApplication(applications, id);

    if (existing.status !== APPLICATION_STATUS.PENDING) {
        throw new ApiError(
            409,
            `Cannot approve an application that is ${existing.status}.`,
            { code: "INVALID_STATUS_CHANGE" }
        );
    }

    const users = await collections.users();
    const applicant = await users.findOne(
        { _id: existing.userId },
        { projection: { role: 1, status: 1 } }
    );
    if (!applicant) {
        throw new ApiError(409, "The applicant's account no longer exists.", {
            code: "APPLICANT_MISSING",
        });
    }
    if (applicant.status === USER_STATUS.BLOCKED) {
        throw new ApiError(409, "The applicant's account is blocked. Unblock it first.", {
            code: "APPLICANT_BLOCKED",
        });
    }
    if (![ROLES.BUYER, ROLES.SELLER].includes(applicant.role ?? ROLES.BUYER)) {
        throw new ApiError(409, "This account already has a higher role.", {
            code: "APPLICANT_NOT_ELIGIBLE",
        });
    }

    const now = new Date();


    let updated = null;
    await transactions.run(async (session) => {
        const approved = await applications.findOneAndUpdate(
            { _id: existing._id, status: APPLICATION_STATUS.PENDING },
            {
                $set: {
                    status: APPLICATION_STATUS.APPROVED,
                    rejectionReason: null,
                    reviewedBy: new ObjectId(admin.id),
                    reviewedAt: now,
                    updatedAt: now,
                },
            },
            { returnDocument: "after", session }
        );
        if (!approved) {
            throw new ApiError(
                409,
                "This application was just changed by someone else. Refresh and try again.",
                { code: "CONFLICT" }
            );
        }

        const result = await users.updateOne(
            { _id: existing.userId },
            { $set: { role: ROLES.SELLER, sellerSince: now, updatedAt: now } },
            { session }
        );
        if (result.matchedCount === 0) {
            throw new ApiError(409, "The applicant's account no longer exists.", {
                code: "APPLICANT_MISSING",
            });
        }
        updated = approved;
    });

    return toApplication(updated);
}

export async function rejectApplication(admin, id, body) {
    const reason = body?.reason;
    if (
        typeof reason !== "string" ||
        reason.trim().length < 5 ||
        reason.trim().length > 500
    ) {
        throw validationError({
            reason: "Write a rejection reason (5 to 500 characters)",
        });
    }

    const applications = await collections.sellerApplications();
    const existing = await findApplication(applications, id);

    if (existing.status !== APPLICATION_STATUS.PENDING) {
        throw new ApiError(
            409,
            `Cannot reject an application that is ${existing.status}.`,
            { code: "INVALID_STATUS_CHANGE" }
        );
    }

    const now = new Date();
    const updated = await applications.findOneAndUpdate(
        { _id: existing._id, status: APPLICATION_STATUS.PENDING },
        {
            $set: {
                status: APPLICATION_STATUS.REJECTED,
                rejectionReason: reason.trim(),
                reviewedBy: new ObjectId(admin.id),
                reviewedAt: now,
                updatedAt: now,
            },
        },
        { returnDocument: "after" }
    );
    if (!updated) {
        throw new ApiError(
            409,
            "This application was just changed by someone else. Refresh and try again.",
            { code: "CONFLICT" }
        );
    }
    return toApplication(updated);
}