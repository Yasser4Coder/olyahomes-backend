import { DataTypes } from "sequelize";

/**
 * Client saved listings.
 * @param {import("sequelize").Sequelize} sequelize
 */
export function initFavorite(sequelize) {
  return sequelize.define(
    "Favorite",
    {
      id: {
        type: DataTypes.BIGINT.UNSIGNED,
        autoIncrement: true,
        primaryKey: true,
      },
      userId: {
        type: DataTypes.BIGINT.UNSIGNED,
        allowNull: false,
        references: { model: "users", key: "id" },
        onUpdate: "CASCADE",
        onDelete: "CASCADE",
      },
      propertyId: {
        type: DataTypes.BIGINT.UNSIGNED,
        allowNull: false,
        references: { model: "properties", key: "id" },
        onUpdate: "CASCADE",
        onDelete: "CASCADE",
      },
    },
    {
      tableName: "favorites",
      underscored: true,
      indexes: [{ unique: true, fields: ["user_id", "property_id"] }, { fields: ["property_id"] }],
    },
  );
}
