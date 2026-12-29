import { DeleteObjectCommand, PutObjectCommand, S3Client } from "@aws-sdk/client-s3";
import { env } from "../config/env";

let client: S3Client | null = null;

export function isS3Enabled(): boolean {
  return Boolean(
    env.AWS_ACCESS_KEY_ID &&
      env.AWS_SECRET_ACCESS_KEY &&
      env.AWS_REGION &&
      env.AWS_S3_BUCKET
  );
}

function getS3Client(): S3Client {
  if (!client) {
    client = new S3Client({
      region: env.AWS_REGION,
      credentials: {
        accessKeyId: env.AWS_ACCESS_KEY_ID,
        secretAccessKey: env.AWS_SECRET_ACCESS_KEY,
      },
    });
  }
  return client;
}

export function buildS3Key(folder: string, fileName: string): string {
  const prefix = env.AWS_S3_FOLDER.replace(/^\/+|\/+$/g, "");
  const cleanFolder = folder.replace(/^\/+|\/+$/g, "");
  return [prefix, cleanFolder, fileName].filter(Boolean).join("/");
}

export function getS3PublicUrl(key: string): string {
  return `https://${env.AWS_S3_BUCKET}.s3.${env.AWS_REGION}.amazonaws.com/${key}`;
}

export async function uploadToS3(opts: {
  buffer: Buffer;
  key: string;
  contentType: string;
}): Promise<{ key: string; url: string }> {
  await getS3Client().send(
    new PutObjectCommand({
      Bucket: env.AWS_S3_BUCKET,
      Key: opts.key,
      Body: opts.buffer,
      ContentType: opts.contentType,
    })
  );
  return { key: opts.key, url: getS3PublicUrl(opts.key) };
}

export async function deleteFromS3(key: string): Promise<void> {
  if (!isS3Enabled() || !key) return;
  await getS3Client().send(
    new DeleteObjectCommand({
      Bucket: env.AWS_S3_BUCKET,
      Key: key,
    })
  );
}
