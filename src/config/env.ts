import { config } from "dotenv";
import { z } from "zod";

config();

const envSchema = z.object({
  NODE_ENV: z.string().default("development"),
  PG_DATA: z.string({ required_error: "PG_DATA is required" }),
  RABBITMQ_URL: z.string({ required_error: "RABBITMQ_URL is required" }),
  MINIO_ENDPOINT: z.string({ required_error: "MINIO_ENDPOINT is required" }),
  MINIO_PORT: z.coerce.number({ required_error: "MINIO_PORT is required" }),
  MINIO_ACCESS_KEY: z.string({
    required_error: "MINIO_ACCESS_KEY is required",
  }),
  MINIO_SECRET_KEY: z.string({
    required_error: "MINIO_SECRET_KEY is required",
  }),
  MINIO_BUCKET_NAME: z.string({
    required_error: "MINIO_BUCKET_NAME is required",
  }),
  MINIO_SSL: z
    .string()
    .optional()
    .transform((v) => v === "true"),
});

const parsed = envSchema.safeParse(process.env);

if (!parsed.success) {
  console.error("Invalid environment variables:");
  console.error(parsed.error.flatten().fieldErrors);
  process.exit(1);
}

export const {
  NODE_ENV,
  PG_DATA,
  RABBITMQ_URL,
  MINIO_ENDPOINT,
  MINIO_PORT,
  MINIO_ACCESS_KEY,
  MINIO_SECRET_KEY,
  MINIO_BUCKET_NAME,
  MINIO_SSL,
} = parsed.data;
