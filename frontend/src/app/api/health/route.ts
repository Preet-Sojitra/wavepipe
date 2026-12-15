import { NextResponse } from "next/server";
import { access, constants } from "fs/promises";
import path from "path";
import { HeadBucketCommand } from "@aws-sdk/client-s3";
import prisma from "@/lib/prisma";
import { redis, QUEUE_NAME } from "@/lib/redis";
import { s3, AWS_S3_BUCKET } from "@/lib/s3";

export const dynamic = "force-dynamic";

type ServiceState = "operational" | "degraded" | "outage";

interface ServiceCheck {
  id: string;
  name: string;
  description: string;
  status: ServiceState;
  latencyMs: number | null;
  detail: string;
}

interface DailyHealth {
  date: string;
  label: string;
  completed: number;
  failed: number;
  total: number;
  status: "operational" | "degraded" | "outage" | "no_data";
}

function withTimeout<T>(promise: Promise<T>, ms: number, label: string): Promise<T> {
  return new Promise((resolve, reject) => {
    const timer = setTimeout(() => reject(new Error(`${label} timed out`)), ms);
    promise
      .then((val) => {
        clearTimeout(timer);
        resolve(val);
      })
      .catch((err) => {
        clearTimeout(timer);
        reject(err);
      });
  });
}

export async function GET() {
  const checkedAt = new Date().toISOString();
  const uptimeSeconds = Math.floor(process.uptime());

  const services: ServiceCheck[] = [
    {
      id: "web",
      name: "Web Application & API",
      description: "Frontend portal, authentication, and job submission endpoints.",
      status: "operational",
      latencyMs: 1,
      detail: "Responding normally",
    },
  ];

  let dbHealthy = false;
  let queueDepth = 0;

  // 1. PostgreSQL Database Check
  const dbStart = performance.now();
  try {
    await withTimeout(prisma.$queryRaw`SELECT 1`, 3000, "PostgreSQL");
    const dbLatency = Math.round(performance.now() - dbStart);
    dbHealthy = true;
    services.push({
      id: "database",
      name: "PostgreSQL Database",
      description: "Primary store for user accounts, jobs, transcripts, and summaries.",
      status: dbLatency > 1000 ? "degraded" : "operational",
      latencyMs: dbLatency,
      detail: dbLatency > 1000 ? "Elevated query latency" : "Connected and healthy",
    });
  } catch {
    services.push({
      id: "database",
      name: "PostgreSQL Database",
      description: "Primary store for user accounts, jobs, transcripts, and summaries.",
      status: "outage",
      latencyMs: null,
      detail: "Unable to reach database",
    });
  }

  // 2. Redis Job Queue Check
  const redisStart = performance.now();
  try {
    if (!redis.isOpen) {
      await withTimeout(redis.connect(), 2000, "Redis connect");
    }
    await withTimeout(redis.ping(), 2000, "Redis ping");
    queueDepth = await withTimeout(redis.lLen(QUEUE_NAME), 2000, "Redis queue length");
    const redisLatency = Math.round(performance.now() - redisStart);
    services.push({
      id: "queue",
      name: "Redis Job Queue",
      description: "Asynchronous message broker dispatching audio jobs to Whisper workers.",
      status: redisLatency > 800 ? "degraded" : "operational",
      latencyMs: redisLatency,
      detail: queueDepth === 0 ? "Queue idle (0 pending)" : `${queueDepth} job${queueDepth === 1 ? "" : "s"} queued`,
    });
  } catch {
    services.push({
      id: "queue",
      name: "Redis Job Queue",
      description: "Asynchronous message broker dispatching audio jobs to Whisper workers.",
      status: "outage",
      latencyMs: null,
      detail: "Unable to reach Redis broker",
    });
  }

  // 3. Audio Storage Check (S3 or Local)
  const storageDriver = process.env.STORAGE_DRIVER || "s3";
  const storageStart = performance.now();
  if (storageDriver === "local") {
    try {
      const uploadDir = path.join(process.cwd(), "public", "uploads");
      await access(uploadDir, constants.R_OK | constants.W_OK);
      const storageLatency = Math.round(performance.now() - storageStart);
      services.push({
        id: "storage",
        name: "Audio Storage",
        description: "Media storage for uploaded audio files and playback.",
        status: "operational",
        latencyMs: storageLatency,
        detail: "Local disk storage accessible",
      });
    } catch {
      services.push({
        id: "storage",
        name: "Audio Storage",
        description: "Media storage for uploaded audio files and playback.",
        status: "degraded",
        latencyMs: null,
        detail: "Upload directory not yet initialized",
      });
    }
  } else {
    try {
      await withTimeout(
        s3.send(new HeadBucketCommand({ Bucket: AWS_S3_BUCKET })),
        3000,
        "S3 HeadBucket"
      );
      const storageLatency = Math.round(performance.now() - storageStart);
      services.push({
        id: "storage",
        name: "Audio Storage (S3)",
        description: "Presigned object storage for audio uploads and private playback.",
        status: storageLatency > 1500 ? "degraded" : "operational",
        latencyMs: storageLatency,
        detail: "Object storage reachable",
      });
    } catch {
      services.push({
        id: "storage",
        name: "Audio Storage (S3)",
        description: "Presigned object storage for audio uploads and private playback.",
        status: "outage",
        latencyMs: null,
        detail: "Unable to reach object storage",
      });
    }
  }

  // 4. Pipeline Telemetry & 7-Day Activity (from Postgres, no PII)
  let pipeline = {
    queuedJobs: 0,
    processingJobs: 0,
    completedLast24h: 0,
    avgProcessingMs: null as number | null,
    lastCompletedAt: null as string | null,
  };

  const dailyHistory: DailyHealth[] = [];
  const now = new Date();
  for (let i = 6; i >= 0; i--) {
    const d = new Date(now);
    d.setUTCHours(0, 0, 0, 0);
    d.setUTCDate(d.getUTCDate() - i);
    const iso = d.toISOString().slice(0, 10);
    const label = d.toLocaleDateString("en-US", {
      month: "short",
      day: "numeric",
      timeZone: "UTC",
    });
    dailyHistory.push({
      date: iso,
      label,
      completed: 0,
      failed: 0,
      total: 0,
      status: "no_data",
    });
  }

  if (dbHealthy) {
    try {
      const since24h = new Date(Date.now() - 24 * 60 * 60 * 1000);
      const since7d = new Date(now);
      since7d.setUTCHours(0, 0, 0, 0);
      since7d.setUTCDate(since7d.getUTCDate() - 6);

      const [activeCounts, last24hCompleted, avgAgg, lastCompleted, recentJobs] =
        await Promise.all([
          prisma.job.groupBy({
            by: ["status"],
            _count: { id: true },
            where: { status: { in: ["QUEUED", "PROCESSING"] } },
          }),
          prisma.job.count({
            where: { status: "COMPLETED", createdAt: { gte: since24h } },
          }),
          prisma.job.aggregate({
            _avg: { processingMs: true },
            where: { status: "COMPLETED", processingMs: { gt: 0 } },
          }),
          prisma.job.findFirst({
            where: { status: "COMPLETED" },
            orderBy: { updatedAt: "desc" },
            select: { updatedAt: true },
          }),
          prisma.job.findMany({
            where: {
              createdAt: { gte: since7d },
              status: { in: ["COMPLETED", "FAILED"] },
            },
            select: { status: true, createdAt: true },
          }),
        ]);

      for (const row of activeCounts) {
        if (row.status === "QUEUED") pipeline.queuedJobs = row._count.id;
        if (row.status === "PROCESSING") pipeline.processingJobs = row._count.id;
      }
      pipeline.completedLast24h = last24hCompleted;
      pipeline.avgProcessingMs = avgAgg._avg.processingMs
        ? Math.round(avgAgg._avg.processingMs)
        : null;
      pipeline.lastCompletedAt = lastCompleted?.updatedAt
        ? lastCompleted.updatedAt.toISOString()
        : null;

      const byDate = new Map(dailyHistory.map((d) => [d.date, d]));
      for (const job of recentJobs) {
        const key = job.createdAt.toISOString().slice(0, 10);
        const bucket = byDate.get(key);
        if (bucket) {
          bucket.total += 1;
          if (job.status === "COMPLETED") bucket.completed += 1;
          if (job.status === "FAILED") bucket.failed += 1;
        }
      }

      for (const day of dailyHistory) {
        if (day.total === 0) {
          day.status = "no_data";
        } else {
          const successRate = day.completed / day.total;
          day.status =
            successRate >= 0.95
              ? "operational"
              : successRate >= 0.7
                ? "degraded"
                : "outage";
        }
      }
    } catch (err) {
      console.error("[Health] Failed to query pipeline stats:", err);
    }
  }

  // Overall status calculation
  const hasOutage = services.some((s) => s.status === "outage");
  const hasDegraded = services.some((s) => s.status === "degraded");
  const overallStatus: ServiceState = hasOutage
    ? "outage"
    : hasDegraded
      ? "degraded"
      : "operational";

  return NextResponse.json(
    {
      status: overallStatus,
      checkedAt,
      uptimeSeconds,
      queueDepth,
      services,
      pipeline,
      dailyHistory,
    },
    {
      status: overallStatus === "outage" ? 503 : 200,
      headers: {
        "Cache-Control": "no-store, max-age=0",
      },
    }
  );
}
