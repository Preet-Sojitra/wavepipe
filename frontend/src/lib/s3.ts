import { S3Client, PutObjectCommand, GetObjectCommand, DeleteObjectCommand, HeadBucketCommand } from "@aws-sdk/client-s3";
import { getSignedUrl } from "@aws-sdk/s3-request-presigner";

export const AWS_REGION = process.env.AWS_REGION || "us-east-2";
export const AWS_S3_BUCKET = process.env.AWS_S3_BUCKET || "wavepipe-audio-prod";

const accessKeyId = process.env.AWS_ACCESS_KEY_ID;
const secretAccessKey = process.env.AWS_SECRET_ACCESS_KEY;

// Use explicit credentials if configured in .env, otherwise fall back to AWS IAM Role / Instance Profile
export const s3 = new S3Client({
  region: AWS_REGION,
  ...(accessKeyId && secretAccessKey
    ? {
        credentials: {
          accessKeyId,
          secretAccessKey,
        },
      }
    : {}),
});

/**
 * Generate a presigned PUT URL for direct browser upload
 */
export async function createPresignedUploadUrl(
  key: string,
  contentType: string = "audio/wav",
  expiresIn: number = 300
): Promise<string> {
  const command = new PutObjectCommand({
    Bucket: AWS_S3_BUCKET,
    Key: key,
    ContentType: contentType,
  });

  return getSignedUrl(s3, command, { expiresIn });
}

/**
 * Generate a presigned GET URL for private audio playback
 */
export async function createPresignedDownloadUrl(
  key: string,
  expiresIn: number = 3600
): Promise<string> {
  const command = new GetObjectCommand({
    Bucket: AWS_S3_BUCKET,
    Key: key,
  });

  return getSignedUrl(s3, command, { expiresIn });
}

/**
 * Delete an object from S3
 */
export async function deleteS3Object(key: string): Promise<void> {
  const command = new DeleteObjectCommand({
    Bucket: AWS_S3_BUCKET,
    Key: key,
  });

  await s3.send(command);
}
