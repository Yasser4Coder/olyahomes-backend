import { DataTypes } from "sequelize";

/**
 * Gallery images — order matches frontend `images[]`.
 * @param {import("sequelize").Sequelize} sequelize
 */
export function initPropertyImage(sequelize) {
  return sequelize.define(
    "PropertyImage",
    {
      id: {
        type: DataTypes.BIGINT.UNSIGNED,
        autoIncrement: true,
        primaryKey: true,
      },
      propertyId: {
        type: DataTypes.BIGINT.UNSIGNED,
        allowNull: false,
        references: { model: "properties", key: "id" },
        onUpdate: "CASCADE",
        onDelete: "CASCADE",
      },
      url: {
        type: DataTypes.STRING(1024),
        allowNull: false,
      },
      sortOrder: {
        type: DataTypes.SMALLINT.UNSIGNED,
        allowNull: false,
        defaultValue: 0,
      },
    },
    {
      tableName: "property_images",
      underscored: true,
      indexes: [{ fields: ["property_id", "sort_order"] }],
    },
  );
}
