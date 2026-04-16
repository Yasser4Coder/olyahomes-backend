import { DataTypes } from "sequelize";
import { PROPERTY_STATUSES } from "../config/constants.js";

/**
 * Listing / stay — mirrors frontend `sampleListings` fields.
 * @param {import("sequelize").Sequelize} sequelize
 */
export function initProperty(sequelize) {
  return sequelize.define(
    "Property",
    {
      id: {
        type: DataTypes.BIGINT.UNSIGNED,
        autoIncrement: true,
        primaryKey: true,
      },
      ownerId: {
        type: DataTypes.BIGINT.UNSIGNED,
        allowNull: false,
        references: { model: "users", key: "id" },
        onUpdate: "CASCADE",
        onDelete: "RESTRICT",
      },
      slug: {
        type: DataTypes.STRING(160),
        allowNull: false,
        unique: true,
      },
      title: { type: DataTypes.STRING(255), allowNull: false },
      location: { type: DataTypes.STRING(255), allowNull: false },
      /** Indexed filter (e.g. Dubai) — can mirror location or be normalized. */
      city: {
        type: DataTypes.STRING(120),
        allowNull: true,
      },
      description: { type: DataTypes.TEXT, allowNull: false },
      /** e.g. Cottage, Loft — matches frontend `type` */
      propertyType: {
        type: DataTypes.STRING(80),
        allowNull: false,
      },
      /** Nightly rate in AED (major units) */
      pricePerNight: {
        type: DataTypes.DECIMAL(10, 2),
        allowNull: false,
      },
      maxGuests: {
        type: DataTypes.SMALLINT.UNSIGNED,
        allowNull: false,
      },
      bedrooms: {
        type: DataTypes.SMALLINT.UNSIGNED,
        allowNull: false,
      },
      baths: {
        type: DataTypes.SMALLINT.UNSIGNED,
        allowNull: false,
      },
      /** Same shape as frontend: string[] */
      amenities: {
        type: DataTypes.JSON,
        allowNull: true,
      },
      coverImageUrl: {
        type: DataTypes.STRING(1024),
        allowNull: false,
      },
      status: {
        type: DataTypes.ENUM(...Object.values(PROPERTY_STATUSES)),
        allowNull: false,
        defaultValue: PROPERTY_STATUSES.DRAFT,
      },
      publishedAt: {
        type: DataTypes.DATE,
        allowNull: true,
      },
      isFeatured: {
        type: DataTypes.BOOLEAN,
        allowNull: false,
        defaultValue: false,
      },
      featuredSortOrder: {
        type: DataTypes.SMALLINT.UNSIGNED,
        allowNull: false,
        defaultValue: 0,
      },
      /** Shown on listing as “Check-in from …” (owner-defined, e.g. "3:00 PM" or "15:00") */
      checkInTime: {
        type: DataTypes.STRING(64),
        allowNull: true,
        defaultValue: "3:00 PM",
      },
    },
    {
      tableName: "properties",
      underscored: true,
      indexes: [
        { fields: ["owner_id"] },
        { unique: true, fields: ["slug"] },
        { fields: ["status"] },
        { fields: ["city"] },
        { fields: ["is_featured", "featured_sort_order"] },
      ],
    },
  );
}
