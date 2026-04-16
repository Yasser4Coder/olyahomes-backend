import { DataTypes } from "sequelize";

/**
 * Rotating refresh tokens (store **hash** only). Used when JWT auth is implemented.
 * @param {import("sequelize").Sequelize} sequelize
 */
export function initRefreshToken(sequelize) {
  return sequelize.define(
    "RefreshToken",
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
      tokenHash: {
        type: DataTypes.CHAR(64),
        allowNull: false,
      },
      expiresAt: {
        type: DataTypes.DATE,
        allowNull: false,
      },
      revokedAt: {
        type: DataTypes.DATE,
        allowNull: true,
      },
      userAgent: {
        type: DataTypes.STRING(512),
        allowNull: true,
      },
      ip: {
        type: DataTypes.STRING(45),
        allowNull: true,
      },
    },
    {
      tableName: "refresh_tokens",
      underscored: true,
      indexes: [
        { fields: ["user_id"] },
        { fields: ["token_hash"] },
        { fields: ["expires_at"] },
      ],
    },
  );
}
