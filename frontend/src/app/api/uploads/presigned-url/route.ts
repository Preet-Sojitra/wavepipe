import { NextRequest, NextResponse } from "next/server";
import { getCurrentUser } from "@/lib/auth";
import { createPresignedUploadUrl } from "@/lib/s3";
import crypto from "crypto";

const MAX_UPLOAD_BYTES = 50 * 1024 * 1024; // 50 MB

export async function POST(req: NextRequest) {
  try {
    const user = await getCurrentUser();
    if (!user) {
      return NextResponse.json(
        { success: false, error: "Unauthorized. Please sign in to upload files." },
        { status: 401 }
      );
    }

    const body = await req.json();
    const fileName = body.fileName || "recording.wav";
    const fileType = body.fileType || "audio/wav";
    const fileSize = typeof body.fileSize === "number" ? body.fileSize : null;

    if (fileSize !== null && fileSize > MAX_UPLOAD_BYTES) {
      return NextResponse.json(
        { success: false, error: "File exceeds the 50 MB maximum upload size." },
        { status: 413 }
      );
    }

    // If STORAGE_DRIVER is explicitly 'local', skip S3 completely
    const storageDriver = process.env.STORAGE_DRIVER || "s3";
    if (storageDriver === "local") {
      return NextResponse.json({
        success: true,
        storageDriver: "local",
      });
    }

    // Clean filename and create organized S3 key: uploads/<userId>/<timestamp>_<hash>_<name>
    const uniquePrefix = crypto.randomBytes(6).toString("hex");
    const cleanFileName = fileName.replace(/[^a-zA-Z0-9.-]/g, "_");
    const s3Key = `uploads/${user.id}/${Date.now()}_${uniquePrefix}_${cleanFileName}`;

    const uploadUrl = await createPresignedUploadUrl(s3Key, fileType, 300);

    return NextResponse.json({
      success: true,
      uploadUrl,
      s3Key,
      fileName,
    });
  } catch (error: any) {
    console.error("Error generating presigned URL:", error);
    return NextResponse.json(
      { success: false, error: error?.message || "Failed to generate presigned upload URL" },
      { status: 500 }
    );
  }
}
