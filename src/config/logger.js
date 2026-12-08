import pino from "pino";
import { env } from "./env.js";

export const logger = pino({
  level: env.LOG_LEVEL,
  redact: {
    paths: [
      "req.headers.authorization",
      "req.headers[\"x-api-key\"]",
      "req.headers.cookie",
      "authorization",
      "apiKey",
      "api_key",
      "key",
      "keyHash",
      "key_hash",
      "password"
    ],
    censor: "[redacted]"
  }
});
