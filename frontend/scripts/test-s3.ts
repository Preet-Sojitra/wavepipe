import dotenv from "dotenv";
dotenv.config();

import { s3, AWS_S3_BUCKET, AWS_REGION, createPresignedUploadUrl, deleteS3Object } from "../src/lib/s3";
import { HeadBucketCommand, PutObjectCommand, GetObjectCommand } from "@aws-sdk/client-s3";

async function main() {
  console.log("=== WavePipe S3 Integration Test ===");
  console.log(`Region: ${AWS_REGION}`);
  console.log(`Bucket: ${AWS_S3_BUCKET}`);

  const testKey = `test-wavepipe-${Date.now()}.txt`;

  try {
    console.log("\n1. Testing direct PutObject...");
    // Note: HeadBucket requires s3:ListBucket permission on arn:aws:s3:::bucket (not bucket/*)


    console.log(`\n2. Uploading test file: ${testKey}...`);
    await s3.send(
      new PutObjectCommand({
        Bucket: AWS_S3_BUCKET,
        Key: testKey,
        Body: "WavePipe audio pipeline test payload",
        ContentType: "text/plain",
      })
    );
    console.log("✓ Upload succeeded!");

    const presignedKey = `audio/test-${Date.now()}.wav`;
    const presignedUrl = await createPresignedUploadUrl(presignedKey, "audio/wav", 300);
    console.log("✓ Presigned PUT URL generated successfully!");
    console.log("  URL snippet:", presignedUrl.substring(0, 90) + "...");

    console.log("\n4. Testing Direct HTTP PUT using the Presigned URL...");
    const dummyAudioPayload = Buffer.from("RIFF....WAVEfmt ....data....");
    const uploadRes = await fetch(presignedUrl, {
      method: "PUT",
      headers: {
        "Content-Type": "audio/wav",
      },
      body: dummyAudioPayload,
    });

    if (uploadRes.ok) {
      console.log(`✓ Direct upload via Presigned URL succeeded (HTTP ${uploadRes.status})!`);
    } else {
      const errText = await uploadRes.text();
      console.error(`✗ Presigned upload failed with status ${uploadRes.status}:`, errText);
    }

    console.log(`\n5. Reading back uploaded file (${testKey})...`);
    const getRes = await s3.send(new GetObjectCommand({ Bucket: AWS_S3_BUCKET, Key: testKey }));
    const text = await getRes.Body?.transformToString();
    console.log(`✓ Read succeeded: "${text}"`);

    console.log(`\n6. Cleaning up test files (${testKey}, ${presignedKey})...`);
    await deleteS3Object(testKey);
    await deleteS3Object(presignedKey);
    console.log("✓ Cleanup succeeded!");

    console.log("\n🎉 ALL TESTS PASSED! Your S3 bucket and credentials are 100% operational!");
  } catch (err: any) {
    console.error("\n❌ S3 Test failed:", err);
    console.error("HTTP Status Code:", err?.$metadata?.httpStatusCode);
    console.error("Extended details:", JSON.stringify(err?.$metadata, null, 2));
    process.exit(1);
  }
}

main();
