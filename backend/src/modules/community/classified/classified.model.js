const { DataTypes } = require("sequelize");
const sequelize = require("../../../config/database");

const CommunityClassified = sequelize.define(
    "CommunityClassified",
    {
        id: {
            type: DataTypes.UUID,
            defaultValue: DataTypes.UUIDV4,
            primaryKey: true
        },

        societyId: {
            type: DataTypes.UUID,
            allowNull: false,
            field: "society_id",
            references: {
                model: "societies",
                key: "id"
            }
        },

        sellerId: {
            type: DataTypes.UUID,
            allowNull: false,
            field: "seller_id"
        },

        title: {
            type: DataTypes.STRING(255),
            allowNull: false
        },

        description: {
            type: DataTypes.TEXT,
            allowNull: false
        },

        category: {
            type: DataTypes.ENUM(
                "FOR_SALE",
                "FOR_RENT",
                "WANTED",
                "SERVICES",
                "FREE"
            ),
            allowNull: false
        },

        price: {
            type: DataTypes.DECIMAL(12, 2),
            allowNull: true
        },

        isNegotiable: {
            type: DataTypes.BOOLEAN,
            allowNull: false,
            defaultValue: false,
            field: "is_negotiable"
        },

        contactName: {
            type: DataTypes.STRING(150),
            allowNull: true,
            field: "contact_name"
        },

        contactPhone: {
            type: DataTypes.STRING(30),
            allowNull: true,
            field: "contact_phone"
        },

        contactEmail: {
            type: DataTypes.STRING(255),
            allowNull: true,
            field: "contact_email"
        },

        images: {
            type: DataTypes.JSONB,
            allowNull: true,
            defaultValue: []
        },

        isPropertyListing: { type: DataTypes.BOOLEAN, allowNull: false, defaultValue: false, field: "is_property_listing" },
        propertyType: { type: DataTypes.STRING(24), allowNull: true, field: "property_type" },
        towerId: { type: DataTypes.UUID, allowNull: true, field: "tower_id" },
        unitId: { type: DataTypes.UUID, allowNull: true, field: "unit_id" },
        towerName: { type: DataTypes.STRING(160), allowNull: true, field: "tower_name" },
        unitNumber: { type: DataTypes.STRING(80), allowNull: true, field: "unit_number" },
        bhk: { type: DataTypes.STRING(20), allowNull: true },
        carpetArea: { type: DataTypes.DECIMAL(12, 2), allowNull: true, field: "carpet_area" },
        furnishingStatus: { type: DataTypes.STRING(24), allowNull: true, field: "furnishing_status" },
        monthlyRent: { type: DataTypes.DECIMAL(12, 2), allowNull: true, field: "monthly_rent" },
        salePrice: { type: DataTypes.DECIMAL(12, 2), allowNull: true, field: "sale_price" },
        securityDeposit: { type: DataTypes.DECIMAL(12, 2), allowNull: true, field: "security_deposit" },
        availabilityDate: { type: DataTypes.DATEONLY, allowNull: true, field: "availability_date" },
        ownerAuthorizationStatus: { type: DataTypes.STRING(24), allowNull: false, defaultValue: "PENDING", field: "owner_authorization_status" },
        contactPreference: { type: DataTypes.STRING(24), allowNull: false, defaultValue: "IN_APP", field: "contact_preference" },
        amenities: { type: DataTypes.ARRAY(DataTypes.TEXT), allowNull: false, defaultValue: [] },
        additionalTerms: { type: DataTypes.TEXT, allowNull: true, field: "additional_terms" },
        moderationUpdatedAt: { type: DataTypes.DATE, allowNull: true, field: "moderation_updated_at" },

        status: {
            type: DataTypes.ENUM(
                "DRAFT",
                "PENDING_APPROVAL",
                "APPROVED",
                "REJECTED",
                "PUBLISHED",
                "NEEDS_CORRECTION",
                "PAUSED",
                "RENTED",
                "WITHDRAWN",
                "SOLD",
                "EXPIRED",
                "REMOVED"
            ),
            allowNull: false,
            defaultValue: "DRAFT"
        },

        moderationNote: {
            type: DataTypes.TEXT,
            allowNull: true,
            field: "moderation_note"
        },

        approvedBy: {
            type: DataTypes.UUID,
            allowNull: true,
            field: "approved_by"
        },

        approvedAt: {
            type: DataTypes.DATE,
            allowNull: true,
            field: "approved_at"
        },

        rejectedBy: {
            type: DataTypes.UUID,
            allowNull: true,
            field: "rejected_by"
        },

        rejectedAt: {
            type: DataTypes.DATE,
            allowNull: true,
            field: "rejected_at"
        },

        expiresAt: {
            type: DataTypes.DATE,
            allowNull: true,
            field: "expires_at"
        },

        soldAt: {
            type: DataTypes.DATE,
            allowNull: true,
            field: "sold_at"
        },

        rentedAt: { type: DataTypes.DATE, allowNull: true, field: "rented_at" },

        removedAt: {
            type: DataTypes.DATE,
            allowNull: true,
            field: "removed_at"
        },

        createdAt: {
            type: DataTypes.DATE,
            allowNull: false,
            defaultValue: DataTypes.NOW,
            field: "created_at"
        },

        updatedAt: {
            type: DataTypes.DATE,
            allowNull: false,
            defaultValue: DataTypes.NOW,
            field: "updated_at"
        }
    },
    {
        tableName: "community_classifieds",
        timestamps: true,

        indexes: [
            {
                fields: ["society_id"]
            },
            {
                fields: ["seller_id"]
            },
            {
                fields: ["category"]
            },
            {
                fields: ["status"]
            },
            {
                fields: ["expires_at"]
            },
            {
                fields: ["created_at"]
            }
        ]
    }
);

module.exports = CommunityClassified;
