import { DataTypes } from "sequelize";

export const CONTACT_MESSAGE_KINDS = Object.freeze({
  GUEST_SUPPORT: "guest_support",
  CORPORATE: "corporate",
});

export const CONTACT_MESSAGE_STATUSES = Object.freeze({
  NEW: "new",
  IN_PROGRESS: "in_progress",
  RESOLVED: "resolved",
});

/**
 * Inbound contact form submissions (guest support + corporate).
 * @param {import("sequelize").Sequelize} sequelize
 */
export function initContactMessage(sequelize) {
  return sequelize.define(
    "ContactMessage",
    {
      id: {
        type: DataTypes.BIGINT.UNSIGNED,
        autoIncrement: true,
        primaryKey: true,
      },
      kind: {
        type: DataTypes.ENUM(...Object.values(CONTACT_MESSAGE_KINDS)),
        allowNull: false,
      },
      status: {
        type: DataTypes.ENUM(...Object.values(CONTACT_MESSAGE_STATUSES)),
        allowNull: false,
        defaultValue: CONTACT_MESSAGE_STATUSES.NEW,
      },
      name: {
        type: DataTypes.STRING(180),
        allowNull: false,
      },
      email: {
        type: DataTypes.STRING(255),
        allowNull: false,
      },
      phone: {
        type: DataTypes.STRING(64),
        allowNull: true,
      },
      company: {
        type: DataTypes.STRING(180),
        allowNull: true,
      },
      subject: {
        type: DataTypes.STRING(220),
        allowNull: true,
      },
      bookingRef: {
        type: DataTypes.STRING(32),
        allowNull: true,
        field: "booking_ref",
      },
      message: {
        type: DataTypes.TEXT,
        allowNull: false,
      },
      metadata: {
        type: DataTypes.JSON,
        allowNull: true,
      },
    },
    {
      tableName: "contact_messages",
      underscored: true,
      indexes: [
        { fields: ["kind"] },
        { fields: ["status"] },
        { fields: ["email"] },
        { fields: ["booking_ref"] },
        { fields: ["created_at"] },
      ],
    },
  );
}

