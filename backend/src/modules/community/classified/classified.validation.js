const CATEGORIES = [
    "FOR_SALE",
    "FOR_RENT",
    "WANTED",
    "SERVICES",
    "FREE"
];

const STATUSES = [
    "DRAFT",
    "PENDING_APPROVAL",
    "APPROVED",
    "REJECTED",
    "PUBLISHED",
    "NEEDS_CORRECTION",
    "PAUSED",
    "RENTED",
    "SOLD",
    "EXPIRED",
    "REMOVED",
    "WITHDRAWN"
];

const validateCreateClassified = (data) => {
    if (!data.societyId) {
        throw new Error("societyId is required");
    }

    if (!data.sellerId) {
        throw new Error("sellerId is required");
    }

    if (!data.title) {
        throw new Error("title is required");
    }

    if (!data.description) {
        throw new Error("description is required");
    }

    if (!data.category) {
        throw new Error("category is required");
    }

    if (!CATEGORIES.includes(data.category)) {
        throw new Error("Invalid classified category");
    }

    if (
        data.price !== undefined &&
        data.price !== null &&
        Number(data.price) < 0
    ) {
        throw new Error("price cannot be negative");
    }

    if (
        data.images !== undefined &&
        !Array.isArray(data.images)
    ) {
        throw new Error("images must be an array");
    }

    if (data.isPropertyListing) validatePropertyListing(data);

    return true;
};

const validateUpdateClassified = (data) => {
    if (
        data.category &&
        !CATEGORIES.includes(data.category)
    ) {
        throw new Error("Invalid classified category");
    }

    if (data.isPropertyListing) validatePropertyListing(data);

    if (
        data.price !== undefined &&
        data.price !== null &&
        Number(data.price) < 0
    ) {
        throw new Error("price cannot be negative");
    }

    if (
        data.images !== undefined &&
        !Array.isArray(data.images)
    ) {
        throw new Error("images must be an array");
    }

    return true;
};

const validatePropertyListing = (data) => {
    if (!['FOR_RENT', 'FOR_SALE'].includes(data.category)) throw new Error('Property listings must be for rent or for sale');
    if (!['FLAT', 'APARTMENT', 'SHOP', 'OFFICE', 'OTHER'].includes(String(data.propertyType || '').toUpperCase())) throw new Error('Choose a valid property type');
    if (data.category === 'FOR_RENT' && !(Number(data.monthlyRent ?? data.monthly_rent) > 0)) throw new Error('Monthly rent must be greater than zero');
    if (data.category === 'FOR_SALE' && !(Number(data.salePrice ?? data.sale_price) > 0)) throw new Error('Sale price must be greater than zero');
    for (const field of ['monthlyRent','salePrice','securityDeposit','carpetArea']) {
        const value = data[field];
        if (value !== undefined && value !== null && (Number.isNaN(Number(value)) || Number(value) < 0)) throw new Error(`${field} must be a non-negative number`);
    }
    if (data.ownerAuthorizationStatus && !['PENDING','VERIFIED','REJECTED'].includes(String(data.ownerAuthorizationStatus).toUpperCase())) throw new Error('Choose a valid owner authorization status');
    if (data.availabilityDate && !/^\d{4}-\d{2}-\d{2}$/.test(String(data.availabilityDate))) throw new Error('Availability date must use YYYY-MM-DD');
    if (data.images !== undefined && (!Array.isArray(data.images) || data.images.length > 10 || data.images.some((image) => typeof image !== 'string' || image.length > 2048 || !((image.startsWith('/') && !image.startsWith('//')) || /^https:\/\//i.test(image))))) throw new Error('Add up to 10 valid HTTPS or society-hosted photo URLs');
};

const validateApproval = (data) => {
    if (!data.moderatorId) {
        throw new Error("moderatorId is required");
    }

    return true;
};

const validateRejection = (data) => {
    if (!data.moderatorId) {
        throw new Error("moderatorId is required");
    }

    if (!data.moderationNote) {
        throw new Error("moderationNote is required");
    }

    return true;
};

module.exports = {
    CATEGORIES,
    STATUSES,
    validateCreateClassified,
    validateUpdateClassified,
    validateApproval,
    validateRejection,
    validatePropertyListing
};
