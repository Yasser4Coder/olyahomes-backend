import { createApp } from "./app.js";
import { env } from "./config/env.js";
import { sequelize } from "./models/index.js";
import { expireStalePendingPaymentBookings } from "./services/bookingPaymentTimeout.service.js";

const BOOKING_TIMEOUT_TICK_MS = 60 * 1000;

async function bootstrap() {
  await sequelize.authenticate();

  const app = createApp();
  app.listen(env.port, () => {
    console.log(`API listening on http://127.0.0.1:${env.port}`);
    console.log(`Health: http://127.0.0.1:${env.port}/api/v1/health`);
    console.log(
      `[booking-timeout] unpaid pending_payment bookings cancelled after ${env.bookingPaymentTimeoutMinutes}m (tick every ${BOOKING_TIMEOUT_TICK_MS / 1000}s)`,
    );
  });

  const runTimeoutSweep = () => {
    expireStalePendingPaymentBookings().catch((err) => console.error("[booking-timeout]", err));
  };
  setTimeout(runTimeoutSweep, 15_000);
  setInterval(runTimeoutSweep, BOOKING_TIMEOUT_TICK_MS);
}

bootstrap().catch((err) => {
  console.error("Failed to start server:", err);
  process.exit(1);
});
