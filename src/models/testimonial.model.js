import { DataTypes } from "sequelize";

export const TESTIMONIAL_AVATAR_TYPES = Object.freeze({
  SINGLE: "single",
  COUPLE: "couple",
});

/**
 * Homepage testimonial managed from dashboard.
 * @param {import("sequelize").Sequelize} sequelize
 */
export function initTestimonial(sequelize) {
  return sequelize.define(
    "Testimonial",
    {
      id: {
        type: DataTypes.BIGINT.UNSIGNED,
        autoIncrement: true,
        primaryKey: true,
      },
      quote: {
        type: DataTypes.TEXT,
        allowNull: false,
      },
      name: {
        type: DataTypes.STRING(180),
        allowNull: false,
      },
      meta: {
        type: DataTypes.STRING(180),
        allowNull: true,
      },
      rating: {
        type: DataTypes.TINYINT.UNSIGNED,
        allowNull: false,
        defaultValue: 5,
      },
      avatarType: {
        type: DataTypes.ENUM(...Object.values(TESTIMONIAL_AVATAR_TYPES)),
        allowNull: false,
        defaultValue: TESTIMONIAL_AVATAR_TYPES.SINGLE,
        field: "avatar_type",
      },
      initials: {
        type: DataTypes.STRING(4),
        allowNull: true,
      },
      secondaryInitials: {
        type: DataTypes.STRING(4),
        allowNull: true,
        field: "secondary_initials",
      },
      isPublished: {
        type: DataTypes.BOOLEAN,
        allowNull: false,
        defaultValue: true,
        field: "is_published",
      },
      sortOrder: {
        type: DataTypes.SMALLINT,
        allowNull: false,
        defaultValue: 0,
        field: "sort_order",
      },
    },
    {
      tableName: "testimonials",
      underscored: true,
      indexes: [{ fields: ["is_published", "sort_order"] }],
    },
  );
}
