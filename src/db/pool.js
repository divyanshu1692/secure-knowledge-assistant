import pg from "pg";
import { env } from "../config/env.js";
import { logger } from "../config/logger.js";

export const pool = new pg.Pool({
  connectionString: env.DATABASE_URL,
  max: 10
});

pool.on("error", (error) => {
  logger.error({ message: error.message }, "Unexpected PostgreSQL client error");
});
