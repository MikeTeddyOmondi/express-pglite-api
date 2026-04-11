import { Config } from "drizzle-kit";

export default {
  schema: "./src/schema.ts",
  out: "./db",
  dialect: "postgresql",
  driver: "pglite",
} satisfies Config;
