import { NextRequest, NextResponse } from "next/server";
import prisma from "@/lib/prisma";
import { redis, QUEUE_NAME } from "@/lib/redis";
import { getCurrentUser } from "@/lib/auth";

const METRICS_TOKEN = process.env.METRICS_TOKEN || "wavepipe_metrics_secret_token_123";

export async function GET(req: NextRequest) {
  try {
    // 1. Authorization check: Bearer token OR authenticated Admin session
    const authHeader = req.headers.get("authorization") || "";
    const bearerToken = authHeader.startsWith("Bearer ") ? authHeader.substring(7).trim() : null;

    let isAuthorized = false;
    if (bearerToken && bearerToken === METRICS_TOKEN) {
      isAuthorized = true;
    } else {
      const user = await getCurrentUser();
      if (user && user.role === "ADMIN") {
        isAuthorized = true;
      }
    }

    if (!isAuthorized) {
      return new NextResponse("Unauthorized: Invalid metrics bearer token or non-admin session", {
        status: 401,
        headers: { "Content-Type": "text/plain" },
      });
    }

    // 2. Fetch live metrics from Redis & PostgreSQL
    if (!redis.isOpen) {
      await redis.connect();
    }

    const [queueDepth, jobStatusCounts, jobAggregates, totalUsers] = await Promise.all([
      redis.lLen(QUEUE_NAME).catch(() => 0),
      prisma.job.groupBy({
        by: ["status"],
        _count: { id: true },
      }),
      prisma.job.aggregate({
        _avg: { processingMs: true, duration: true },
        _count: { id: true },
        where: { status: "COMPLETED" },
      }),
      prisma.user.count(),
    ]);

    const statusCounts: Record<string, number> = {
      QUEUED: 0,
      PROCESSING: 0,
      COMPLETED: 0,
      FAILED: 0,
    };

    for (const item of jobStatusCounts) {
      statusCounts[item.status] = item._count.id;
    }

    const avgProcessingSec = jobAggregates._avg.processingMs
      ? (jobAggregates._avg.processingMs / 1000).toFixed(2)
      : "0";
    const avgAudioDurationSec = jobAggregates._avg.duration
      ? jobAggregates._avg.duration.toFixed(2)
      : "0";

    const { searchParams } = new URL(req.url);
    const format = searchParams.get("format") || (req.headers.get("accept")?.includes("application/json") ? "json" : "prometheus");

    if (format === "json") {
      return NextResponse.json({
        queue_depth: queueDepth,
        status_counts: statusCounts,
        completed_jobs_count: jobAggregates._count.id,
        avg_processing_time_seconds: parseFloat(avgProcessingSec),
        avg_audio_duration_seconds: parseFloat(avgAudioDurationSec),
        total_users: totalUsers,
        timestamp: new Date().toISOString(),
      });
    }

    // 3. Format as standard Prometheus text
    const lines = [
      "# HELP wavepipe_queue_depth Current number of jobs waiting in Redis queue",
      "# TYPE wavepipe_queue_depth gauge",
      `wavepipe_queue_depth ${queueDepth}`,
      "",
      "# HELP wavepipe_jobs_total Total count of transcription jobs by status",
      "# TYPE wavepipe_jobs_total counter",
      `wavepipe_jobs_total{status="QUEUED"} ${statusCounts.QUEUED}`,
      `wavepipe_jobs_total{status="PROCESSING"} ${statusCounts.PROCESSING}`,
      `wavepipe_jobs_total{status="COMPLETED"} ${statusCounts.COMPLETED}`,
      `wavepipe_jobs_total{status="FAILED"} ${statusCounts.FAILED}`,
      "",
      "# HELP wavepipe_job_processing_seconds_avg Average processing time in seconds for completed jobs",
      "# TYPE wavepipe_job_processing_seconds_avg gauge",
      `wavepipe_job_processing_seconds_avg ${avgProcessingSec}`,
      "",
      "# HELP wavepipe_audio_duration_seconds_avg Average audio duration in seconds for completed jobs",
      "# TYPE wavepipe_audio_duration_seconds_avg gauge",
      `wavepipe_audio_duration_seconds_avg ${avgAudioDurationSec}`,
      "",
      "# HELP wavepipe_users_total Total number of registered users",
      "# TYPE wavepipe_users_total gauge",
      `wavepipe_users_total ${totalUsers}`,
      "",
    ];

    return new NextResponse(lines.join("\n"), {
      status: 200,
      headers: {
        "Content-Type": "text/plain; version=0.0.4; charset=utf-8",
        "Cache-Control": "no-cache, no-store, must-revalidate",
      },
    });
  } catch (err: any) {
    console.error("Error generating metrics:", err);
    return new NextResponse(`# Error generating metrics: ${err?.message || "Internal error"}\n`, {
      status: 500,
      headers: { "Content-Type": "text/plain" },
    });
  }
}
