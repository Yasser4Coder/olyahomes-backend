/**
 * Dev helper: create / alter tables from Sequelize models.
 * Requires DB_SYNC=true in .env (blocked in production by env.js).
 *
 * Usage: DB_SYNC=true npm run db:sync
 *        DB_SYNC=true node src/scripts/syncModels.js --alter
 */
import { env, isProduction } from "../config/env.js";
import { sequelize } from "../config/database.js";
import { Booking } from "../models/index.js";

async function ensurePaymentStripeCheckoutSessionColumnBeforeSync() {
  const qi = sequelize.getQueryInterface();
  const tables = await qi.showAllTables();
  if (!tables.some((t) => String(t).toLowerCase() === "payments")) return;

  let desc;
  try {
    desc = await qi.describeTable("payments");
  } catch {
    return;
  }

  const run = (sql) => sequelize.query(sql);

  if (!desc.stripe_checkout_session_id) {
    await run(
      "ALTER TABLE `payments` ADD COLUMN `stripe_checkout_session_id` VARCHAR(255) NULL COMMENT 'Stripe Checkout Session id'",
    );
  }

  try {
    await run(
      "CREATE UNIQUE INDEX `payments_stripe_checkout_session_id_unique` ON `payments` (`stripe_checkout_session_id`)",
    );
  } catch {
    /* index may already exist */
  }
}
import { generateBookingRef } from "../utils/bookingReference.js";

/**
 * Sequelize `sync({ alter: true })` on MySQL can try to add indexes on new fields
 * before those columns exist. Add known columns first so ALTER INDEX succeeds.
 */
async function ensurePropertyColumnsBeforeSync() {
  const qi = sequelize.getQueryInterface();
  const tables = await qi.showAllTables();
  const hasProps = tables.some((t) => String(t).toLowerCase() === "properties");
  if (!hasProps) return;

  let desc;
  try {
    desc = await qi.describeTable("properties");
  } catch {
    return;
  }

  const run = (sql) => sequelize.query(sql);

  if (!desc.city) {
    await run(
      "ALTER TABLE `properties` ADD COLUMN `city` VARCHAR(120) NULL COMMENT 'Indexed filter city'",
    );
  }
  if (!desc.is_featured) {
    await run("ALTER TABLE `properties` ADD COLUMN `is_featured` TINYINT(1) NOT NULL DEFAULT 0");
  }
  if (!desc.featured_sort_order) {
    await run(
      "ALTER TABLE `properties` ADD COLUMN `featured_sort_order` SMALLINT UNSIGNED NOT NULL DEFAULT 0",
    );
  }
  if (!desc.amenities) {
    await run("ALTER TABLE `properties` ADD COLUMN `amenities` JSON NULL COMMENT 'String[] of amenity labels'");
  }
  if (!desc.check_in_time) {
    await run(
      "ALTER TABLE `properties` ADD COLUMN `check_in_time` VARCHAR(64) NULL DEFAULT '3:00 PM' COMMENT 'Guest check-in from (display)'",
    );
  }
}

async function ensureBookingColumnsBeforeSync() {
  const qi = sequelize.getQueryInterface();
  const tables = await qi.showAllTables();
  const hasBookings = tables.some((t) => String(t).toLowerCase() === "bookings");
  if (!hasBookings) return;

  let desc;
  try {
    desc = await qi.describeTable("bookings");
  } catch {
    return;
  }

  const run = (sql) => sequelize.query(sql);

  if (!desc.children_count) {
    await run(
      "ALTER TABLE `bookings` ADD COLUMN `children_count` SMALLINT UNSIGNED NOT NULL DEFAULT 0 COMMENT 'Children in party'",
    );
  }
  if (!desc.pets_allowed) {
    await run(
      "ALTER TABLE `bookings` ADD COLUMN `pets_allowed` TINYINT(1) NOT NULL DEFAULT 0 COMMENT 'Guest traveling with pets'",
    );
  }

  if (!desc.refund_status) {
    await run(
      "ALTER TABLE `bookings` ADD COLUMN `refund_status` ENUM('none','pending','processed','not_eligible') NOT NULL DEFAULT 'none' COMMENT 'Guest refund lifecycle'",
    );
  }
  if (!desc.refunded_amount) {
    await run(
      "ALTER TABLE `bookings` ADD COLUMN `refunded_amount` DECIMAL(12,2) NULL COMMENT 'AED refunded to guest'",
    );
  }
  if (!desc.guest_cancellation_reason) {
    await run("ALTER TABLE `bookings` ADD COLUMN `guest_cancellation_reason` TEXT NULL");
  }
}

/** Opaque public booking codes — backfill before NOT NULL + unique. */
async function ensureBookingPublicRefBeforeSync() {
  const qi = sequelize.getQueryInterface();
  const tables = await qi.showAllTables();
  if (!tables.some((t) => String(t).toLowerCase() === "bookings")) return;

  let desc;
  try {
    desc = await qi.describeTable("bookings");
  } catch {
    return;
  }

  const run = (sql) => sequelize.query(sql);

  if (!desc.booking_ref) {
    await run(
      "ALTER TABLE `bookings` ADD COLUMN `booking_ref` VARCHAR(16) NULL COMMENT 'Opaque public booking code'",
    );
  }

  const [missing] = await sequelize.query(
    "SELECT `id` FROM `bookings` WHERE `booking_ref` IS NULL OR `booking_ref` = ''",
  );
  for (const row of missing) {
    const id = row.id;
    let bookingRef = generateBookingRef();
    for (let i = 0; i < 40; i++) {
      const hit = await Booking.findOne({
        where: { bookingRef },
        attributes: ["id"],
      });
      if (!hit) break;
      bookingRef = generateBookingRef();
    }
    await Booking.update({ bookingRef }, { where: { id } });
  }

  try {
    await run("ALTER TABLE `bookings` MODIFY COLUMN `booking_ref` VARCHAR(16) NOT NULL");
  } catch {
    /* already NOT NULL */
  }
}

if (isProduction) {
  console.error("Refusing to sync in production.");
  process.exit(1);
}

if (!env.dbSync) {
  console.error("Set DB_SYNC=true in .env to run this script.");
  process.exit(1);
}

const alter = process.argv.includes("--alter");

await ensurePropertyColumnsBeforeSync();
await ensureBookingColumnsBeforeSync();
await ensureBookingPublicRefBeforeSync();
/** refund_status / refunds table — columns above; `refunds` created by Sequelize model sync */
await ensurePaymentStripeCheckoutSessionColumnBeforeSync();
await sequelize.sync({ alter });
console.log(`sequelize.sync({ alter: ${alter} }) completed.`);
await sequelize.close();
process.exit(0);
