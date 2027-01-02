const { Op } = require("sequelize");
const ResidentKyc = require("./residentKyc.model");

const create = async (data) => {
    return await ResidentKyc.create(data);
};


const findById = async (id, includeFile = false) => {
    return await ResidentKyc.findByPk(id, {
        attributes: includeFile ? undefined : { exclude: ["fileData"] }
    });
};


const findAll = async (where = {}) => {
    return await ResidentKyc.findAll({
        where,
        attributes: { exclude: ["fileData"] },
        order: [["created_at", "DESC"]]
    });
};


const findByStakeholder = async (stakeholderId, societyId) => {
    return await ResidentKyc.findAll({
        where: {
            stakeholderId,
            ...(societyId ? { societyId } : {}),
            isActive: true
        },
        attributes: { exclude: ["fileData"] },
        order: [["created_at", "DESC"]]
    });
};


const findBySociety = async (societyId) => {
    return await ResidentKyc.findAll({
        where: {
            societyId,
            isActive: true
        },
        attributes: { exclude: ["fileData"] },
        order: [["created_at", "DESC"]]
    });
};


const findPending = async (societyId) => {
    return await ResidentKyc.findAll({
        where: {
            societyId,
            verificationStatus: "PENDING",
            isActive: true
        },
        attributes: { exclude: ["fileData"] },
        order: [["created_at", "ASC"]]
    });
};


const findExpiring = async (societyId, startDate, endDate) => {
    return await ResidentKyc.findAll({
        where: {
            societyId,
            isActive: true,
            expiryDate: {
                [Op.between]: [startDate, endDate]
            }
        },
        attributes: { exclude: ["fileData"] },
        order: [["expiryDate", "ASC"]]
    });
};


const update = async (document, data) => {
    return await document.update(data);
};


module.exports = {
    create,
    findById,
    findAll,
    findByStakeholder,
    findBySociety,
    findPending,
    findExpiring,
    update
};
