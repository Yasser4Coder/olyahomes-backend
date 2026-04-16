import { DataTypes } from "sequelize";
import { USER_ROLES } from "../config/constants.js";

/**
 * @param {import("sequelize").Sequelize} sequelize
 */
export function initUser(sequelize) {
  return sequelize.define(
    "User",
    {
      id: {
        type: DataTypes.BIGINT.UNSIGNED,
        autoIncrement: true,
        primaryKey: true,
      },
      email: {
        type: DataTypes.STRING(255),
        allowNull: false,
        unique: true,
        validate: { isEmail: true },
      },
      /** bcrypt / argon hash — null when Google-only */
      passwordHash: {
        type: DataTypes.STRING(255),
        allowNull: true,
      },
      googleId: {
        type: DataTypes.STRING(255),
        allowNull: true,
        unique: true,
      },
      fullName: {
        type: DataTypes.STRING(160),
        allowNull: false,
      },
      /** E.164 from signup, optional until profile complete */
      phone: {
        type: DataTypes.STRING(32),
        allowNull: true,
      },
      role: {
        type: DataTypes.ENUM(...Object.values(USER_ROLES)),
        allowNull: false,
        defaultValue: USER_ROLES.CLIENT,
      },
      emailVerifiedAt: {
        type: DataTypes.DATE,
        allowNull: true,
      },
      avatarUrl: {
        type: DataTypes.STRING(512),
        allowNull: true,
      },
    },
    {
      tableName: "users",
      underscored: true,
    },
  );
}
