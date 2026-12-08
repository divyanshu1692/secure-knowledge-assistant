import "dotenv/config";
import { z } from "zod";

const schema = z.object({
  NODE_ENV: z.string().default("development"),
  PORT: z.coerce.number().int().positive().default(3000),
  EMBEDDING_SERVICE_URL: z.url().default("http://localhost:8000"),
  DATABASE_URL: z.string().min(1),
  POSTGRES_USER: z.string().min(1),
  POSTGRES_PASSWORD: z.string().min(1),
  POSTGRES_DB: z.string().min(1),
  GROQ_API_KEY: z.string().default(""),
  GROQ_MODEL: z.string().min(1).default("openai/gpt-oss-20b"),
  LOG_LEVEL: z.enum(["fatal", "error", "warn", "info", "debug", "trace", "silent"]).default("info"),
  DEV_API_KEY_GENERAL: z.string().default(""),
  DEV_API_KEY_HR: z.string().default(""),
  DEV_API_KEY_FINANCE: z.string().default(""),
  DEV_API_KEY_ENGINEERING: z.string().default("")
});

const parsed = schema.safeParse(process.env);

if (!parsed.success) {
  const fields = parsed.error.issues
    .map((issue) => issue.path.join(".") || "environment")
    .join(", ");
  throw new Error(`Invalid environment configuration: ${fields}`);
}

export const env = parsed.data;

// Must match sentence-transformers/all-MiniLM-L6-v2 in the embedding service.
export const EMBEDDING_DIMENSIONS = 384;
