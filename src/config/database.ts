import { drizzle } from "drizzle-orm/pglite";
import { PGlite } from "@electric-sql/pglite";

import { tasks } from "../schema.js";
import { PG_DATA } from "./env.js";

const pgliteClient = new PGlite(PG_DATA);

export const db = drizzle(pgliteClient, { schema: { tasks } });
