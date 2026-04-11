import cors from "cors";
import express, { Request, Response, NextFunction } from "express";
import { matchResult } from "@locci/rusty-utils";

import routes from "./routes.js";
import { NODE_ENV } from "./config/env.js";
import { createError, logger, HttpError } from "./utils.js";
import { messageBroker } from "./config/broker.js";
import { ensureBucketExists } from "./config/s3.js";

const app = express();

app.use(express.json());

app.use(
  cors({
    origin: "*",
    credentials: true,
  }),
);

app.use(routes);

app.get("/", (req: Request, res: Response) => {
  messageBroker.publish("logs", "logs.serviceId.info", {
    level: "info",
    service: "expressPgliteAPI",
    message: "Index route log(s)",
  });
  logger.info({ success: true, message: "Application works!" });
  return res.json({ success: true, message: "Application works!" });
});

app.get("*", (req: Request, res: Response, next: NextFunction) => {
  logger.error("Resource Not Found!");
  next(createError(404, "Resource Not Found!"));
});

app.use((err: HttpError, req: Request, res: Response, _next: NextFunction) => {
  const errorStatus = err.status || 500;
  const errorMessage = err.message || "Something went wrong!";
  logger.error(`Error: ${err.message}`);
  messageBroker.publish("logs", "logs.serviceId.error", {
    level: "error",
    service: "expressPgliteAPI",
    message: `Error middleware log(s): ${errorMessage}`,
  });
  return res.status(errorStatus).json({
    success: false,
    data: { message: errorMessage },
    stack: NODE_ENV === "production" ? {} : err.stack,
  });
});

const PORT = process.env.PORT ?? 3489;

app.listen(PORT, async () => {
  const bucketResult = await ensureBucketExists();
  matchResult(bucketResult, {
    ok: () => logger.info("MinIO bucket ready"),
    err: (e) => logger.warn(`MinIO setup failed: ${(e as Error).message}`),
  });

  const initResult = await messageBroker.init();
  matchResult(initResult, {
    ok: () => logger.info("RabbitMQ connected"),
    err: (e) => logger.warn(`RabbitMQ init failed: ${(e as Error).message}`),
  });

  const exchangeResult = await messageBroker.createExchange("logs", "topic");
  matchResult(exchangeResult, {
    ok: () =>
      logger.info(`Server listening for requests: http://localhost:${PORT}`),
    err: (e) =>
      logger.warn(`RabbitMQ exchange setup failed: ${(e as Error).message}`),
  });
});
