const CommunityClassified = require("./classified.model");
const { query } = require("../../../config/db");

const create = async (data) => {
    const classified = await CommunityClassified.create(data);
    if (data.isPropertyListing) await query('INSERT INTO community_classified_history(classified_id,previous_status,new_status,moderation_note,changed_by) VALUES($1,NULL,$2,$3,NULL)',[classified.id,classified.status,classified.moderationNote||null]);
    return classified;
};

const findAll = async (where = {}) => {
    return await CommunityClassified.findAll({
        where,
        order: [
            ["created_at", "DESC"]
        ]
    });
};

const findById = async (id) => {
    return await CommunityClassified.findByPk(id);
};

const update = async (classified, data) => {
    const previousStatus = classified.status;
    const updated = await classified.update(data);
    if (data.status && data.status !== previousStatus) await query('INSERT INTO community_classified_history(classified_id,previous_status,new_status,moderation_note,changed_by) VALUES($1,$2,$3,$4,$5)',[classified.id,previousStatus,data.status,data.moderationNote||null,data.approvedBy||data.rejectedBy||data.lastUpdatedBy||null]);
    return updated;
};

const deleteClassified = async (classified) => {
    return await classified.destroy();
};

module.exports = {
    create,
    findAll,
    findById,
    update,
    deleteClassified
};
