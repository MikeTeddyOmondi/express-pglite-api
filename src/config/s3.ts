import { Client, type BucketItem } from "minio";
import { tryCatchAsync, matchResult, type Result } from "@locci/rusty-utils";

import { logger } from "../utils.js";
import {
  MINIO_PORT,
  MINIO_ENDPOINT,
  MINIO_ACCESS_KEY,
  MINIO_SECRET_KEY,
  MINIO_BUCKET_NAME,
  MINIO_SSL,
} from "./env.js";

export const minioClient = new Client({
  endPoint: MINIO_ENDPOINT,
  port: MINIO_PORT,
  useSSL: MINIO_SSL,
  accessKey: MINIO_ACCESS_KEY,
  secretKey: MINIO_SECRET_KEY,
});

const bucketName = MINIO_BUCKET_NAME;

export function ensureBucketExists(): Promise<Result<void, Error>> {
  return tryCatchAsync(async () => {
    const exists = await minioClient.bucketExists(bucketName);
    if (!exists) {
      await minioClient.makeBucket(bucketName);
      logger.info(`Bucket '${bucketName}' created!`);
    } else {
      logger.info(`Bucket '${bucketName}' exists!`);
    }
  });
}

export function listAllObjectsV2(): Promise<Result<BucketItem[], Error>> {
  return tryCatchAsync(
    () =>
      new Promise<BucketItem[]>((resolve, reject) => {
        const objects: BucketItem[] = [];
        const stream = minioClient.listObjectsV2(bucketName, "", true, "");
        stream.on("data", (obj) => objects.push(obj));
        stream.on("error", (err) => reject(err));
        stream.on("end", () => resolve(objects));
      }),
  );
}

export function getAllObjectsFromBuckets(): Promise<
  Result<Record<string, BucketItem[]>, Error>
> {
  return tryCatchAsync(async () => {
    const results: Record<string, BucketItem[]> = {};
    const buckets = await minioClient.listBuckets();

    await Promise.all(
      buckets.map(async (b) => {
        const r = await listAllObjectsV2();
        matchResult(r, {
          ok: (objects) => {
            results[b.name] = objects;
          },
          err: (e) => {
            throw e;
          },
        });
      }),
    );

    return results;
  });
}
