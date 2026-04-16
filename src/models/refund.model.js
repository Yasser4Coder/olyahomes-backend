import { DataTypes } from "sequelize";
import { CANCELLATION_REASONS, REFUND_RECORD_STATUS } from "../config/constants.js";

/**
 * Audit log for guest cancellations / Stripe refunds (one row per cancel flow).
 * @param {import("sequelize").Sequelize} sequelize
 */
export function initRefund(sequelize) {
  return sequelize.define(
    "Refund",
    {
      id: {
        type: DataTypes.BIGINT.UNSIGNED,
        autoIncrement: true,
        primaryKey: true,
      },
      bookingId: {
        type: DataTypes.BIGINT.UNSIGNED,
        allowNull: false,
        unique: true,
        references: { model: "bookings", key: "id" },
        onUpdate: "CASCADE",
        onDelete: "RESTRICT",
      },
      guestUserId: {
        type: DataTypes.BIGINT.UNSIGNED,
        allowNull: false,
        references: { model: "users", key: "id" },
        onUpdate: "CASCADE",
        onDelete: "RESTRICT",
      },
      reason: {
        type: DataTypes.ENUM(...Object.values(CANCELLATION_REASONS)),
        allowNull: false,
      },
      /** Server-calculated eligible amount (AED) before Stripe. */
      requestedAmount: {
        type: DataTypes.DECIMAL(12, 2),
        allowNull: false,
        field: "requested_amount",
      },
      /** Amount actually refunded (AED); 0 if policy = no money back. */
      approvedAmount: {
        type: DataTypes.DECIMAL(12, 2),
        allowNull: false,
        field: "approved_amount",
      },
      status: {
        type: DataTypes.ENUM(...Object.values(REFUND_RECORD_STATUS)),
        allowNull: false,
        defaultValue: REFUND_RECORD_STATUS.PENDING,
      },
      stripeRefundId: {
        type: DataTypes.STRING(255),
        allowNull: true,
        field: "stripe_refund_id",
      },
      metadata: {
        type: DataTypes.JSON,
        allowNull: true,
      },
    },
    {
      tableName: "refunds",
      underscored: true,
      indexes: [{ fields: ["booking_id"] }, { fields: ["guest_user_id"] }, { fields: ["status"] }],
    },
  );
}
