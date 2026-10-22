#!/usr/bin/env node

/**
 * WavePipe Realistic Local Stress & Load Testing Harness
 * 
 * Tests:
 * 1. Auth & Session creation
 * 2. Ingestion Burst: Concurrent job submissions (measures API latency p50, p95, p99)
 * 3. Queue Backlog Monitoring: Tracks worker drain rate and processing time
 * 4. Fault Injection: Tests worker resilience against corrupt/invalid audio
 */

const BASE_URL = process.env.TARGET_URL || "http://127.0.0.1:3000";
const SAMPLE_AUDIO = "harvard.wav";

const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

function calculatePercentiles(durations) {
  if (durations.length === 0) return { p50: 0, p95: 0, p99: 0, min: 0, max: 0, avg: 0 };
  const sorted = [...durations].sort((a, b) => a - b);
  const getP = (p) => sorted[Math.floor((p / 100) * (sorted.length - 1))];
  const avg = sorted.reduce((sum, v) => sum + v, 0) / sorted.length;
  return {
    min: sorted[0],
    p50: getP(50),
    p95: getP(95),
    p99: getP(99),
    max: sorted[sorted.length - 1],
    avg: Math.round(avg),
  };
}

async function authenticate(email, password) {
  console.log(`\n🔑 [Step 1] Authenticating test user (${email})...`);
  
  // Try login
  let res = await fetch(`${BASE_URL}/api/auth/login`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ email, password }),
  });

  if (!res.ok) {
    // If not found, sign up
    console.log("   User does not exist, creating new test account...");
    const signupRes = await fetch(`${BASE_URL}/api/auth/signup`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ email, password, name: "Load Test Runner" }),
    });
    if (!signupRes.ok) {
      const err = await signupRes.text();
      throw new Error(`Failed to sign up test user: ${err}`);
    }
    // Now login to get cookie
    res = await fetch(`${BASE_URL}/api/auth/login`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ email, password }),
    });
  }

  // Extract session cookie
  const cookieHeader = res.headers.get("set-cookie");
  if (!cookieHeader) {
    throw new Error("Did not receive session cookie from auth endpoint");
  }

  const sessionCookie = cookieHeader.split(";")[0];
  console.log(`✓ Authenticated successfully! Cookie: ${sessionCookie.substring(0, 30)}...`);
  return sessionCookie;
}

async function submitJob(cookie, customFileName = SAMPLE_AUDIO) {
  const start = Date.now();
  try {
    const res = await fetch(`${BASE_URL}/api/jobs`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Cookie: cookie,
      },
      body: JSON.stringify({
        fileName: customFileName,
        fileSize: 3249924,
        model: "whisper-base.en",
        stages: ["transcribe", "summary", "keywords"],
      }),
    });

    const elapsed = Date.now() - start;
    const data = await res.json();
    return {
      success: res.ok && data.success,
      status: res.status,
      jobId: data.job?.id,
      elapsedMs: elapsed,
      error: data.error,
    };
  } catch (err) {
    return {
      success: false,
      status: 0,
      elapsedMs: Date.now() - start,
      error: err.message,
    };
  }
}

async function runIngestionStressTest(cookie, concurrency = 15) {
  console.log(`\n⚡ [Step 2] Ingestion Stress Test: Firing ${concurrency} concurrent job submissions...`);
  const startTime = Date.now();

  const promises = Array.from({ length: concurrency }, (_, i) =>
    submitJob(cookie, SAMPLE_AUDIO)
  );

  const results = await Promise.all(promises);
  const totalDuration = Date.now() - startTime;

  const successful = results.filter((r) => r.success);
  const failed = results.filter((r) => !r.success);
  const latencies = results.map((r) => r.elapsedMs);
  const stats = calculatePercentiles(latencies);

  console.log(`\n--- 📊 INGESTION API BENCHMARK RESULTS ---`);
  console.log(`Total Requests:      ${concurrency}`);
  console.log(`Successful:          ${successful.length} (HTTP 201)`);
  console.log(`Failed / Dropped:    ${failed.length}`);
  console.log(`Total Wall Clock:    ${totalDuration}ms`);
  console.log(`Throughput:          ${Math.round((concurrency / totalDuration) * 1000)} requests/second`);
  console.log(`Latencies:`);
  console.log(`  • Min:             ${stats.min}ms`);
  console.log(`  • P50 (Median):    ${stats.p50}ms`);
  console.log(`  • P95:             ${stats.p95}ms`);
  console.log(`  • P99:             ${stats.p99}ms`);
  console.log(`  • Max:             ${stats.max}ms`);
  console.log(`-----------------------------------------`);

  return successful.map((r) => r.jobId);
}

async function monitorQueueDrain(cookie, jobIds, maxWaitSeconds = 180) {
  console.log(`\n⏱️  [Step 3] Monitoring Worker Queue Drain (${jobIds.length} active jobs)...`);
  console.log(`Watching worker status transitions (QUEUED -> PROCESSING -> COMPLETED)...`);

  const startTime = Date.now();
  let remaining = new Set(jobIds);
  let completedCount = 0;
  let failedCount = 0;
  let pollIteration = 0;

  while (remaining.size > 0 && (Date.now() - startTime) < maxWaitSeconds * 1000) {
    pollIteration++;
    await sleep(2000);

    const res = await fetch(`${BASE_URL}/api/jobs?limit=100`, {
      headers: { Cookie: cookie },
    });

    if (!res.ok) continue;

    const data = await res.json();
    const jobs = data.jobs || [];
    const jobMap = new Map(jobs.map((j) => [j.id, j]));

    let currentProcessing = null;
    for (const id of Array.from(remaining)) {
      const job = jobMap.get(id);
      if (job) {
        if (job.status === "COMPLETED") {
          remaining.delete(id);
          completedCount++;
        } else if (job.status === "FAILED") {
          remaining.delete(id);
          failedCount++;
        } else if (job.status === "PROCESSING") {
          currentProcessing = `${job.id.substring(0, 8)} (${job.currentStage || "transcribing"})`;
        }
      }
    }

    const elapsedSec = Math.round((Date.now() - startTime) / 1000);
    const activeMsg = currentProcessing ? `| Active: ${currentProcessing}` : "";
    process.stdout.write(
      `\r[+${elapsedSec}s] Remaining in Queue: ${remaining.size}/${jobIds.length} | Completed: ${completedCount} | Failed: ${failedCount} ${activeMsg}          `
    );
  }

  console.log("\n");
  const totalElapsedSec = Math.round((Date.now() - startTime) / 1000);

  if (remaining.size === 0) {
    console.log(`✓ ALL ${jobIds.length} JOBS DRAINED in ${totalElapsedSec}s!`);
    console.log(`  Average worker throughput: ${(jobIds.length / (totalElapsedSec / 60)).toFixed(1)} jobs/minute`);
    console.log(`  Average turnaround per job: ${(totalElapsedSec / jobIds.length).toFixed(1)}s`);
  } else {
    console.log(`⚠️ Timed out after ${maxWaitSeconds}s with ${remaining.size} jobs still unfinished.`);
  }
}

async function runFaultInjectionTest(cookie) {
  console.log(`\n🧪 [Step 4] Fault Injection Test: Submitting invalid/corrupt audio...`);
  
  // Submit a multipart file with corrupted binary contents
  const corruptPayload = Buffer.from("NOT_A_VALID_WAV_FILE_CORRUPT_HEADER_010203040506070809");
  const formData = new FormData();
  formData.append("file", new Blob([corruptPayload], { type: "audio/wav" }), "corrupt_test.wav");
  formData.append("model", "whisper-base.en");
  formData.append("stages", JSON.stringify(["transcribe"]));

  const res = await fetch(`${BASE_URL}/api/jobs`, {
    method: "POST",
    headers: {
      Cookie: cookie,
    },
    body: formData,
  });

  const data = await res.json();
  if (!res.ok || !data.success) {
    console.log(`✓ Ingestion API rejected invalid file directly.`);
    return;
  }

  const jobId = data.job?.id;
  console.log(`Enqueued corrupt job ID: ${jobId}. Verifying worker catches error gracefully...`);
  let attempts = 0;
  while (attempts < 20) {
    attempts++;
    await sleep(1500);
    const statusRes = await fetch(`${BASE_URL}/api/jobs/${jobId}`, {
      headers: { Cookie: cookie },
    });
    if (statusRes.ok) {
      const statusData = await statusRes.json();
      if (statusData.job?.status === "FAILED") {
        console.log(`✓ Worker gracefully marked job FAILED with error: "${statusData.job.errorMessage?.substring(0, 80)}..."`);
        console.log(`✓ Worker process DID NOT crash and is ready for next jobs!`);
        return;
      }
    }
  }
  console.log(`⚠️ Job status did not transition to FAILED within 30s.`);
}

async function main() {
  console.log("==========================================================");
  console.log("   WavePipe Realistic Local Stress & Load Test Harness    ");
  console.log(`   Target: ${BASE_URL} (Local In-Memory / Disk Driver)     `);
  console.log("==========================================================");

  try {
    const cookie = await authenticate("loadtest@wavepipe.dev", "TestPassword123!");
    
    const count = parseInt(process.env.CONCURRENCY || "6", 10);
    // Ingestion burst
    const enqueuedJobIds = await runIngestionStressTest(cookie, count);

    // Queue drain
    if (enqueuedJobIds.length > 0) {
      await monitorQueueDrain(cookie, enqueuedJobIds, 180);
    }

    // Fault injection
    await runFaultInjectionTest(cookie);

    console.log("\n==========================================================");
    console.log("🎉 All Stress & Fault Injection Tests Completed!");
    console.log("==========================================================");
  } catch (err) {
    console.error("\n❌ Load Test Failed:", err);
    process.exit(1);
  }
}

main();
