import { z } from "zod";
import type { Request, Response, NextFunction } from "express";
import { tryCatchAsync, matchResult } from "@locci/rusty-utils";

import { listAllObjectsV2, minioClient } from "../config/s3.js";
import { createError, logger } from "../utils.js";
import { messageBroker } from "../config/broker.js";
import { MINIO_BUCKET_NAME } from "../config/env.js";

const presignedUrlQuerySchema = z.object({
  filename: z.string().min(1, "filename is required"),
  contentType: z.string().min(1, "contentType is required"),
});

const downloadUrlQuerySchema = z.object({
  object: z.string().min(1, "object is required"),
});

export const generatePresignedUrl = async (
  req: Request,
  res: Response,
  next: NextFunction,
) => {
  const parsed = presignedUrlQuerySchema.safeParse(req.query);
  if (!parsed.success) {
    logger.error("Error generating pre-signed url: validation failed");
    return res.status(400).json({
      success: false,
      message: "Validation failed",
      errors: parsed.error.flatten().fieldErrors,
    });
  }

  const { filename, contentType } = parsed.data;
  const result = await tryCatchAsync(() =>
    minioClient.presignedPutObject(MINIO_BUCKET_NAME, filename, 60 * 5),
  );

  matchResult(result, {
    ok: (presignedUrl) => {
      logger.info("Pre-signed URL generated!");
      messageBroker.publish("logs", "logs.serviceId.info", {
        level: "info",
        service: "expressPgliteAPI",
        message: `Pre-signed URL generated - ${presignedUrl}`,
      });
      res.status(200).json({
        success: true,
        message: "Pre-signed URL generated!",
        data: { url: presignedUrl, contentType },
      });
    },
    err: (error) => {
      logger.error(`Error generating pre-signed url: ${error.message}`);
      messageBroker.publish("logs", "logs.serviceId.error", {
        level: "error",
        service: "expressPgliteAPI",
        message: `Error generating pre-signed url - ${error.message}`,
      });
      next(
        createError(500, `Error generating pre-signed url: ${error.message}`),
      );
    },
  });
};

export const checkFileUpload = async (
  req: Request,
  res: Response,
  next: NextFunction,
) => {
  const { filename } = req.params;
  const result = await tryCatchAsync(() =>
    minioClient.statObject(MINIO_BUCKET_NAME, filename),
  );

  matchResult(result, {
    ok: () => {
      logger.info(`Filename '${filename}' exists!`);
      res.status(200).json({
        success: true,
        message: `Filename '${filename}' exists!`,
        data: { filename },
      });
    },
    err: (error) => {
      const minioErr = error as Error & { code?: string };
      if (minioErr.code === "NotFound") {
        logger.error(`File not found: ${filename}`);
        res
          .status(404)
          .json({ success: false, message: `File '${filename}' not found!` });
        return;
      }
      logger.error(`Error checking file upload: ${error.message}`);
      next(createError(500, `Error checking file upload: ${error.message}`));
    },
  });
};

export const getFiles = async (
  req: Request,
  res: Response,
  next: NextFunction,
) => {
  const result = await listAllObjectsV2();

  matchResult(result, {
    ok: (files) => {
      logger.info(`${files.length} files found in bucket!`);
      res.json(files);
    },
    err: (error) => {
      logger.error(`Error getting files: ${error.message}`);
      next(createError(500, `Error getting files: ${error.message}`));
    },
  });
};

export const generateDownloadUrl = async (
  req: Request,
  res: Response,
  next: NextFunction,
) => {
  const parsed = downloadUrlQuerySchema.safeParse(req.query);
  if (!parsed.success) {
    logger.error("Error generating download url: validation failed");
    return res.status(400).json({
      success: false,
      message: "Validation failed",
      errors: parsed.error.flatten().fieldErrors,
    });
  }

  const { object } = parsed.data;
  const result = await tryCatchAsync(() =>
    minioClient.presignedGetObject(MINIO_BUCKET_NAME, object, 300),
  );

  matchResult(result, {
    ok: (url) => {
      logger.info(`Download URL generated for object: ${object}`);
      res.json({ url });
    },
    err: (error) => {
      logger.error(`Error generating download URL: ${error.message}`);
      next(createError(500, `Error generating download URL: ${error.message}`));
    },
  });
};
