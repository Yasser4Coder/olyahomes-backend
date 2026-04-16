import { sequelize } from "../models/index.js";

export async function getHealth(_req, res) {
  await sequelize.authenticate();
  res.json({
    ok: true,
    database: "up",
    timestamp: new Date().toISOString(),
  });
}
