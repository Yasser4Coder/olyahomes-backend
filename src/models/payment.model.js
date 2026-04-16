import { DataTypes } from "sequelize";
import { PAYMENT_STATUSES } from "../config/constants.js";

/**
 * Stripe-backed payment row — extend with `stripe_*` ids as you integrate webhooks.
 * @param {import("sequelize").Sequelize} sequelize
 */
export function initPayment(sequelize) {
  return sequelize.define(
    "Payment",
    {
      id: {
        type: DataTypes.BIGINT.UNSIGNED,
        autoIncrement: true,
        primaryKey: true,
      },
      bookingId: {
        type: DataTypes.BIGINT.UNSIGNED,
        allowNull: false,
        references: { model: "bookings", key: "id" },
        onUpdate: "CASCADE",
        onDelete: "RESTRICT",
      },
      stripePaymentIntentId: {
        type: DataTypes.STRING(255),
        allowNull: true,
        unique: true,
      },
      /** Checkout Session id — set when guest starts Stripe Checkout; webhook matches this row. */
      stripeCheckoutSessionId: {
        type: DataTypes.STRING(255),
        allowNull: true,
        unique: true,
      },
      stripeCustomerId: {
        type: DataTypes.STRING(255),
        allowNull: true,
      },
      amount: {
        type: DataTypes.DECIMAL(12, 2),
        allowNull: false,
      },
      currency: {
        type: DataTypes.CHAR(3),
        allowNull: false,
        defaultValue: "AED",
      },
      status: {
        type: DataTypes.ENUM(...Object.values(PAYMENT_STATUSES)),
        allowNull: false,
        defaultValue: PAYMENT_STATUSES.PENDING,
      },
      metadata: {
        type: DataTypes.JSON,
        allowNull: true,
      },
    },
    {
      tableName: "payments",
      underscored: true,
      indexes: [
        { fields: ["booking_id"] },
        { fields: ["status"] },
      ],
    },
  );
}
