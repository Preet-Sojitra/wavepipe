import { NextRequest, NextResponse } from "next/server";
import prisma from "@/lib/prisma";
import { getCurrentUser } from "@/lib/auth";
import { createPresignedDownloadUrl, deleteS3Object } from "@/lib/s3";

export async function GET(
  req: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const user = await getCurrentUser();
    if (!user) {
      return NextResponse.json({ success: false, error: "Unauthorized" }, { status: 401 });
    }

    const { id } = await params;

    const job = await prisma.job.findUnique({
      where: { id },
      include: {
        user: {
          select: {
            id: true,
            email: true,
            name: true,
          },
        },
      },
    });

    if (!job) {
      return NextResponse.json(
        { success: false, error: "Job not found" },
        { status: 404 }
      );
    }

    // Authorization check: only job owner or admin can view
    if (user.role !== "ADMIN" && job.userId !== user.id) {
      return NextResponse.json(
        { success: false, error: "Forbidden: You do not have permission to view this job" },
        { status: 403 }
      );
    }

    // Convert S3 key to presigned download URL for audio player
    let audioUrl = job.audioUrl;
    if (audioUrl && audioUrl.startsWith("uploads/")) {
      try {
        audioUrl = await createPresignedDownloadUrl(audioUrl, 3600);
      } catch (e) {
        console.error("Failed to generate presigned download URL:", e);
      }
    }

    return NextResponse.json({
      success: true,
      job: {
        ...job,
        audioUrl,
      },
    });
  } catch (error: any) {
    console.error("Error fetching job:", error);
    return NextResponse.json(
      { success: false, error: error?.message || "Failed to fetch job" },
      { status: 500 }
    );
  }
}

export async function DELETE(
  req: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const user = await getCurrentUser();
    if (!user) {
      return NextResponse.json({ success: false, error: "Unauthorized" }, { status: 401 });
    }

    const { id } = await params;

    const job = await prisma.job.findUnique({
      where: { id },
      select: { id: true, userId: true, audioUrl: true },
    });

    if (!job) {
      return NextResponse.json(
        { success: false, error: "Job not found" },
        { status: 404 }
      );
    }

    // Authorization check: only job owner or admin can delete
    if (user.role !== "ADMIN" && job.userId !== user.id) {
      return NextResponse.json(
        { success: false, error: "Forbidden: You do not have permission to delete this job" },
        { status: 403 }
      );
    }

    // Clean up S3 object if stored in S3
    if (job.audioUrl && job.audioUrl.startsWith("uploads/")) {
      try {
        await deleteS3Object(job.audioUrl);
      } catch (s3Err) {
        console.warn(`Failed to delete S3 object for job ${id}:`, s3Err);
      }
    }

    await prisma.job.delete({
      where: { id },
    });

    return NextResponse.json({
      success: true,
      message: "Job deleted successfully",
    });
  } catch (error: any) {
    console.error("Error deleting job:", error);
    return NextResponse.json(
      { success: false, error: error?.message || "Failed to delete job" },
      { status: 500 }
    );
  }
}
