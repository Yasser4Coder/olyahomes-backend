import { Sequelize } from "sequelize";
import { env, isProduction } from "./env.js";

function buildSequelizeOptions() {
  if (env.databaseUrl) {
    return new Sequelize(env.databaseUrl, {
      dialect: "mysql",
      logging: isProduction ? false : console.log,
      define: {
        underscored: true,
        timestamps: true,
        createdAt: "created_at",
        updatedAt: "updated_at",
      },
      dialectOptions: {
        charset: "utf8mb4",
        dateStrings: true,
        typeCast: true,
      },
      timezone: "+00:00",
    });
  }

  if (!env.dbName || !env.dbUser) {
    throw new Error("DB_NAME and DB_USER are required when DATABASE_URL is not set");
  }

  return new Sequelize(env.dbName, env.dbUser, env.dbPassword, {
    host: env.dbHost,
    port: env.dbPort,
    dialect: "mysql",
    logging: isProduction ? false : console.log,
    define: {
      underscored: true,
      timestamps: true,
      createdAt: "created_at",
      updatedAt: "updated_at",
    },
    dialectOptions: {
      charset: "utf8mb4",
      dateStrings: true,
      typeCast: true,
    },
    timezone: "+00:00",
  });
}

export const sequelize = buildSequelizeOptions();
