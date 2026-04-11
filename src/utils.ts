import pino from "pino";
import { tmpdir } from "os";
import { join } from "path";

const file = join(tmpdir(), `${process.pid}-audit-logs`);

export const logger = pino({
  transport: {
    targets: [
      {
        level: "warn",
        target: "pino/file",
        options: { destination: file },
      },
      {
        level: "info",
        target: "pino-pretty",
      },
    ],
  },
});

export interface HttpError extends Error {
  status: number;
}

export function createError(status: number, message: string): HttpError {
  const err = new Error(message) as HttpError;
  err.status = status;
  return err;
}
