const Floor = require("./floor.model");
const Tower = require("../tower/tower.model");

const createWithinTowerLimit = async (floorData, societyId) => {
    return Tower.sequelize.transaction(async (transaction) => {
        const tower = await Tower.findOne({
            where: { id: floorData.towerId, societyId },
            transaction,
            lock: transaction.LOCK.UPDATE
        });

        if (!tower) {
            const error = new Error("Tower not found in the selected society");
            error.statusCode = 404;
            throw error;
        }
        if (tower.status === "INACTIVE") {
            const error = new Error("This tower is inactive. Activate it before adding floors.");
            error.statusCode = 409;
            throw error;
        }

        const floorTotal = await Floor.count({ where: { towerId: tower.id }, transaction });
        if (floorTotal >= tower.floorCount) {
            const error = new Error(`This tower has reached its limit of ${tower.floorCount} floors.`);
            error.statusCode = 409;
            throw error;
        }

        return Floor.create(floorData, { transaction });
    });
};


// Create Floor
const create = async (floorData) => {
    return await Floor.create(floorData);
};


// Get all Floors
const findAll = async (societyId) => {
    return await Floor.findAll({
        include: [{ model: Tower, as: "tower", attributes: [], where: { societyId }, required: true }],
        order: [
            ["floorNumber", "ASC"]
        ]
    });
};


// Get Floor by ID
const findById = async (id, societyId) => {
    return await Floor.findOne({
        where: { id },
        include: [{ model: Tower, as: "tower", attributes: ["status"], where: { societyId }, required: true }],
    });
};


// Get Floors by Tower
const findByTowerId = async (towerId, societyId) => {
    return await Floor.findAll({
        where: {
            towerId
        },
        include: [{ model: Tower, as: "tower", attributes: [], where: { societyId }, required: true }],

        order: [
            ["floorNumber", "ASC"]
        ]
    });
};


// Find duplicate Floor
const findByTowerAndNumber = async (
    towerId,
    floorNumber
) => {
    return await Floor.findOne({
        where: {
            towerId,
            floorNumber
        }
    });
};

const countByTowerId = async (towerId) => Floor.count({ where: { towerId } });


// Update Floor
const update = async (
    id,
    floorData,
    societyId
) => {
    const floor = await Floor.findOne({
        where: { id },
        include: [{ model: Tower, as: "tower", attributes: [], where: { societyId }, required: true }],
    });

    if (!floor) {
        return null;
    }

    await floor.update(floorData);

    return floor;
};


// Deactivate Floor
const deactivate = async (id, societyId) => {
    const floor = await Floor.findOne({
        where: { id },
        include: [{ model: Tower, as: "tower", attributes: [], where: { societyId }, required: true }],
    });

    if (!floor) {
        return null;
    }

    await floor.update({
        status: "INACTIVE"
    });

    return floor;
};


module.exports = {
    createWithinTowerLimit,
    create,
    findAll,
    findById,
    findByTowerId,
    findByTowerAndNumber,
    countByTowerId,
    update,
    deactivate
};
