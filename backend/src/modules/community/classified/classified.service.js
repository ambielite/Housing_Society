const { Op } = require("sequelize");

const Society = require("../../../modules/societies/society/society.model");
const CommunityClassified = require("./classified.model");
const assertUniqueEmail = require("../../../common/assertUniqueEmail");
const { query } = require("../../../config/db");
const { notifySocietyResidents } = require("../../notifications/notification/residentActivityNotification");

const repository = require("./classified.repository");

const notifyPropertyListingPublished = async (classified) => {
    if (!classified?.isPropertyListing) return;
    await notifySocietyResidents({
        societyId: classified.societyId,
        title: "New property listing available",
        message: `${classified.title} is now available in your society's ${classified.category === "FOR_RENT" ? "rental" : "resale"} listings.`,
        referenceType: "COMMUNITY_CLASSIFIED",
        referenceId: classified.id,
        data: { classifiedId: classified.id, category: classified.category },
    });
};

const {
    validateCreateClassified,
    validateUpdateClassified,
    validateApproval,
    validateRejection,
    validatePropertyListing
} = require("./classified.validation");


const createClassified = async (data) => {

    validateCreateClassified(data);
    if (data.isPropertyListing) validatePropertyListing(data);

    if (data.isPropertyListing) {
        const owner = await query("SELECT id FROM residents WHERE society_id=$1 AND status='ACTIVE' AND (id=$2 OR user_id=$2) LIMIT 1", [data.societyId, data.sellerId]);
        if (!owner.rowCount) throw new Error('Owner or authorized agent must be an active resident of the selected society');
        if (data.towerId) {
            const tower = await query('SELECT 1 FROM towers WHERE id=$1 AND society_id=$2', [data.towerId, data.societyId]);
            if (!tower.rowCount) throw new Error('Tower must belong to the selected society');
        }
        if (data.unitId) {
            const unit = await query(`SELECT 1 FROM units u JOIN floors f ON f.id=u.floor_id JOIN towers t ON t.id=f.tower_id WHERE u.id=$1 AND t.society_id=$2`, [data.unitId, data.societyId]);
            if (!unit.rowCount) throw new Error('Unit must belong to the selected society');
        }
    }

    if (data.contactEmail) data.contactEmail = data.contactEmail.trim().toLowerCase();
    await assertUniqueEmail({
        model: CommunityClassified,
        field: "contactEmail",
        email: data.contactEmail,
        where: { societyId: data.societyId },
        message: "A classified listing with this contact email already exists in this society."
    });

    const society = await Society.findByPk(data.societyId);

    if (!society) {
        throw new Error("Society not found");
    }

    const classified = await repository.create({
        ...data,
        status: "DRAFT"
    });

    return classified;
};


const getClassifieds = async (filters = {}) => {

    const where = {};

    if (filters.societyId) {
        where.societyId = filters.societyId;
    }

    if (filters.sellerId) {
        where.sellerId = filters.sellerId;
    }

    if (filters.category) {
        where.category = filters.category;
    }

    if (filters.status) {
        where.status = filters.status;
    }

    if (filters.search) {

        where[Op.or] = [
            {
                title: {
                    [Op.iLike]: `%${filters.search}%`
                }
            },
            {
                description: {
                    [Op.iLike]: `%${filters.search}%`
                }
            }
        ];
    }

    return await repository.findAll(where);
};


const getClassifiedById = async (id) => {

    const classified = await repository.findById(id);

    if (!classified) {
        throw new Error("Classified listing not found");
    }

    return classified;
};


const updateClassified = async (id, data) => {

    validateUpdateClassified(data);

    const classified = await getClassifiedById(id);
    if (data.status !== undefined) throw new Error("Use the classified workflow actions to change listing status");
    if (classified.isPropertyListing) {
        if (data.isPropertyListing === false) throw new Error("A property listing cannot be converted into a general classified");
        validatePropertyListing({ ...classified.get({ plain: true }), ...data });
    }

    if (data.contactEmail !== undefined) {
        if (data.contactEmail) data.contactEmail = data.contactEmail.trim().toLowerCase();
        await assertUniqueEmail({
            model: CommunityClassified,
            field: "contactEmail",
            email: data.contactEmail,
            where: { societyId: classified.societyId },
            excludeId: id,
            message: "A classified listing with this contact email already exists in this society."
        });
    }

    if (
        classified.status === "PUBLISHED" ||
        classified.status === "SOLD" ||
        classified.status === "REMOVED"
    ) {
        throw new Error(
            "Published, sold or removed listings cannot be updated"
        );
    }

    return await repository.update(
        classified,
        data
    );
};


const submitForApproval = async (id, actorId = null) => {

    const classified = await getClassifiedById(id);

    if (
        classified.status !== "DRAFT" &&
        classified.status !== "REJECTED" &&
        classified.status !== "NEEDS_CORRECTION"
    ) {
        throw new Error(
            "Only draft or rejected listings can be submitted"
        );
    }

    return await repository.update(
        classified,
        {
            status: "PENDING_APPROVAL",
            lastUpdatedBy: actorId
        }
    );
};


const approveClassified = async (id, data) => {

    validateApproval(data);

    const classified = await getClassifiedById(id);

    if (classified.status !== "PENDING_APPROVAL") {
        throw new Error(
            "Only pending listings can be approved"
        );
    }
    if (classified.isPropertyListing && classified.ownerAuthorizationStatus !== "VERIFIED") {
        throw new Error("Verify the property owner before approving this listing");
    }

    const approved = await repository.update(
        classified,
        {
            // A resident property becomes visible to the society as soon as
            // the administrator approves it. General classifieds retain the
            // existing separate approve/publish workflow.
            status: classified.isPropertyListing ? "PUBLISHED" : "APPROVED",
            approvedBy: data.moderatorId,
            approvedAt: new Date(),
            moderationUpdatedAt: new Date(),
            rejectedBy: null,
            rejectedAt: null,
            moderationNote: null
        }
    );
    if (classified.isPropertyListing) {
        await notifyPropertyListingPublished(approved);
    }
    return approved;
};


const rejectClassified = async (id, data) => {

    validateRejection(data);

    const classified = await getClassifiedById(id);

    if (classified.status !== "PENDING_APPROVAL") {
        throw new Error(
            "Only pending listings can be rejected"
        );
    }

    return await repository.update(
        classified,
        {
            status: "REJECTED",
            rejectedBy: data.moderatorId,
            rejectedAt: new Date(),
            moderationUpdatedAt: new Date(),
            moderationNote: data.moderationNote
        }
    );
};


const publishClassified = async (id, actorId = null) => {

    const classified = await getClassifiedById(id);

    if (classified.status !== "APPROVED" && !(classified.isPropertyListing && classified.status === "PAUSED")) {
        throw new Error(
            "Only approved listings can be published"
        );
    }

    if (classified.isPropertyListing && classified.ownerAuthorizationStatus !== "VERIFIED") {
        throw new Error("Owner identity or authorization must be verified before publishing this property");
    }

    const published = await repository.update(
        classified,
        {
            status: "PUBLISHED",
            moderationUpdatedAt: new Date(),
            lastUpdatedBy: actorId
        }
    );
    await notifyPropertyListingPublished(published);
    return published;
};

const updatePropertyStatus = async (id, nextStatus, note = null, actorId = null) => {
    const classified = await getClassifiedById(id);
    if (!classified.isPropertyListing) throw new Error("This action is only available for property listings");
    const allowed = {
        NEEDS_CORRECTION: ["PENDING_APPROVAL"],
        PAUSED: ["PUBLISHED"],
        WITHDRAWN: ["DRAFT", "PENDING_APPROVAL", "APPROVED", "PUBLISHED", "PAUSED"],
        RENTED: ["PUBLISHED", "PAUSED"]
    };
    if (!allowed[nextStatus]?.includes(classified.status)) throw new Error(`A ${classified.status} property cannot be changed to ${nextStatus}`);
    const patch = { status: nextStatus, moderationUpdatedAt: new Date(), lastUpdatedBy: actorId };
    if (note !== null) patch.moderationNote = String(note).trim() || null;
    if (nextStatus === "RENTED") patch.rentedAt = new Date();
    return repository.update(classified, patch);
};


const markAsSold = async (id, actorId = null) => {

    const classified = await getClassifiedById(id);

    if (classified.status !== "PUBLISHED") {
        throw new Error(
            "Only published listings can be marked as sold"
        );
    }
    if (classified.isPropertyListing && classified.category !== "FOR_SALE") throw new Error("Rental properties must be marked as rented");

    return await repository.update(
        classified,
        {
            status: "SOLD",
            soldAt: new Date(),
            lastUpdatedBy: actorId
        }
    );
};


const removeClassified = async (id, actorId = null) => {

    const classified = await getClassifiedById(id);

    if (
        classified.status === "REMOVED" ||
        classified.status === "SOLD"
    ) {
        throw new Error(
            "Listing cannot be removed"
        );
    }

    return await repository.update(
        classified,
        {
            status: "REMOVED",
            removedAt: new Date(),
            lastUpdatedBy: actorId
        }
    );
};


const expireClassified = async (id, actorId = null) => {

    const classified = await getClassifiedById(id);

    if (
        classified.status !== "PUBLISHED" &&
        classified.status !== "APPROVED"
    ) {
        throw new Error(
            "Only active listings can expire"
        );
    }

    return await repository.update(
        classified,
        {
            status: "EXPIRED",
            lastUpdatedBy: actorId
        }
    );
};


const deleteClassified = async (id) => {

    const classified = await getClassifiedById(id);

    if (
        classified.status === "PUBLISHED" ||
        classified.status === "SOLD"
    ) {
        throw new Error(
            "Published or sold listings cannot be deleted"
        );
    }

    return await repository.deleteClassified(
        classified
    );
};


module.exports = {
    createClassified,
    getClassifieds,
    getClassifiedById,
    updateClassified,
    submitForApproval,
    approveClassified,
    rejectClassified,
    publishClassified,
    markAsSold,
    removeClassified,
    expireClassified,
    deleteClassified,
    updatePropertyStatus
};
