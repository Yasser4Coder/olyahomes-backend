import { DataTypes } from "sequelize";
import { BOOKING_REFUND_STATUS, BOOKING_STATUSES } from "../config/constants.js";

/**
 * Night-stay booking. `check_out` is **exclusive** (guest leaves that morning).
 * @param {import("sequelize").Sequelize} sequelize
 */
export function initBooking(sequelize) {
  return sequelize.define(
    "Booking",
    {
      id: {
        type: DataTypes.BIGINT.UNSIGNED,
        autoIncrement: true,
        primaryKey: true,
      },
      /** Opaque public code (letters + digits); exposed as `id` in API JSON — not the numeric PK. */
      bookingRef: {
        type: DataTypes.STRING(16),
        allowNull: false,
        unique: true,
      },
      propertyId: {
        type: DataTypes.BIGINT.UNSIGNED,
        allowNull: false,
        references: { model: "properties", key: "id" },
        onUpdate: "CASCADE",
        onDelete: "RESTRICT",
      },
      guestId: {
        type: DataTypes.BIGINT.UNSIGNED,
        allowNull: false,
        references: { model: "users", key: "id" },
        onUpdate: "CASCADE",
        onDelete: "RESTRICT",
      },
      checkIn: {
        type: DataTypes.DATEONLY,
        allowNull: false,
      },
      checkOut: {
        type: DataTypes.DATEONLY,
        allowNull: false,
      },
      guestCount: {
        type: DataTypes.SMALLINT.UNSIGNED,
        allowNull: false,
      },
      /** Number of children (under 18) in the party; must not exceed guestCount. */
      childrenCount: {
        type: DataTypes.SMALLINT.UNSIGNED,
        allowNull: false,
        defaultValue: 0,
        field: "children_count",
      },
      /** Guest requested / is traveling with pets for this stay. */
      petsAllowed: {
        type: DataTypes.BOOLEAN,
        allowNull: false,
        defaultValue: false,
        field: "pets_allowed",
      },
      status: {
        type: DataTypes.ENUM(...Object.values(BOOKING_STATUSES)),
        allowNull: false,
        defaultValue: BOOKING_STATUSES.PENDING_PAYMENT,
      },
      currency: {
        type: DataTypes.CHAR(3),
        allowNull: false,
        defaultValue: "AED",
      },
      totalAmount: {
        type: DataTypes.DECIMAL(12, 2),
        allowNull: false,
      },
      serviceFee: {
        type: DataTypes.DECIMAL(12, 2),
        allowNull: false,
        defaultValue: 0,
      },
      guestNotes: {
        type: DataTypes.TEXT,
        allowNull: true,
      },
      /** Snapshot of policy label / rules text at booking time */
      cancellationPolicySnapshot: {
        type: DataTypes.TEXT,
        allowNull: true,
      },
      cancelledAt: {
        type: DataTypes.DATE,
        allowNull: true,
      },
      /** Guest-initiated cancellation / refund lifecycle (server-owned). */
      refundStatus: {
        type: DataTypes.ENUM(...Object.values(BOOKING_REFUND_STATUS)),
        allowNull: false,
        defaultValue: BOOKING_REFUND_STATUS.NONE,
        field: "refund_status",
      },
      /** AED actually refunded via Stripe (0 if none). */
      refundedAmount: {
        type: DataTypes.DECIMAL(12, 2),
        allowNull: true,
        field: "refunded_amount",
      },
      guestCancellationReason: {
        type: DataTypes.TEXT,
        allowNull: true,
        field: "guest_cancellation_reason",
      },
    },
    {
      tableName: "bookings",
      underscored: true,
      indexes: [
        { fields: ["guest_id"] },
        { fields: ["property_id", "check_in", "check_out"] },
        { fields: ["status"] },
      ],
    },
  );
}
