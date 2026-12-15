<p align="center">
  <img src="docs/architecture.svg" alt="WavePipe system architecture" width="100%" />
</p>

<h1 align="center">WavePipe</h1>

<p align="center">
  <b>Upload audio and get back transcripts, summaries and keywords. Each file runs as an async, multi-stage ML pipeline.</b>
</p>

<p align="center">
  <a href="https://wavepipe.run"><img alt="Live" src="https://img.shields.io/badge/live-wavepipe.run-22c55e?style=flat-square" /></a>
  <img alt="Version" src="https://img.shields.io/badge/version-v1-a78bfa?style=flat-square" />
  <img alt="v2" src="https://img.shields.io/badge/v2-coming%20soon-f59e0b?style=flat-square" />
  <img alt="Next.js" src="https://img.shields.io/badge/Next.js-16-000?style=flat-square&logo=nextdotjs" />
  <img alt="Python" src="https://img.shields.io/badge/Python-3.11-3776AB?style=flat-square&logo=python&logoColor=white" />
  <img alt="whisper.cpp" src="https://img.shields.io/badge/whisper.cpp-ggml-555?style=flat-square" />
</p>

---

## What is WavePipe?

WavePipe is an **audio transcription and processing platform** built like production ML infrastructure. Users upload a file or record from their mic. The audio goes straight to object storage, and a job is queued. A separate pool of workers then runs it through a pipeline of stages:

```
audio  ──▶  ffmpeg normalize  ──▶  whisper.cpp ASR  ──▶  summarization  ──▶  keyword extraction  ──▶  results
```

Every job moves through an explicit state machine (`QUEUED → PROCESSING → COMPLETED | FAILED`), and the dashboard shows which stage a job is on in near-real time.

The goal was more than "call an API and show text": I wanted to build the **systems around the model**, which means a producer/consumer queue, stateless workers, direct-to-S3 uploads, health checks, Prometheus metrics, load testing, and a containerized deploy to AWS.

🔗 **Live at [wavepipe.run](https://wavepipe.run)**

---

## ✨ Features

### For users
- **Drag-and-drop upload** for WAV, MP3, M4A, FLAC, OGG and WEBM (50 MB max, 15 min max audio)
- **In-browser recording** using the `MediaRecorder` API, so you can record and submit without making a file first
- **Job dashboard** with color-coded status badges, live stage progress, audio playback and a delete option
- **Rich results**: timestamped transcript segments, an auto-generated summary and the top keywords
- **Public status page** (`/status`) with live service health, queue depth, pipeline telemetry and 7-day job success history
- **Email/password auth** using bcrypt-hashed passwords and HTTP-only JWT session cookies
- **Light/dark theme**, SEO metadata, sitemap, robots and OpenGraph images

### Under the hood
- **Async producer/consumer pipeline**: the API never blocks on inference. Jobs go onto a Redis list and workers take them with `BRPOP`.
- **Pluggable stage design**: each job carries a `stages` array, so stages can be added (diarization, sentiment…) without changing the queue contract
- **Direct-to-S3 uploads** with presigned `PUT` URLs (5-min TTL), so audio bytes never pass through the web server
- **Private playback**: audio is served back through short-lived presigned `GET` URLs
- **Pluggable storage driver**: `STORAGE_DRIVER=s3` for production, `local` (shared Docker volume) for development
- **Native-speed inference**: whisper.cpp is compiled from source in a multi-stage Docker build, and the `ggml-base.en` model runs on CPU
- **Graceful ML fallbacks**: summarization uses distilBART and falls back to extractive scoring; keywords use KeyBERT and fall back to frequency ranking
- **Defensive limits**: duration is checked before *and* after ffmpeg decoding (this catches WebM streams with no duration header), plus upload size caps and container CPU/memory limits
- **Graceful shutdown**: workers handle `SIGTERM`/`SIGINT` by finishing the current job, and they reconnect to Redis automatically
- **Role-based access**: users only see their own jobs, and admins can see everything
- **Observability**: a Prometheus endpoint (`/api/metrics`, bearer-token protected) plus a provisioned Grafana dashboard
- **Load-testing harness** that measures ingestion burst latency (p50/p95/p99), queue drain rate and fault injection with corrupt audio

---

## 🧱 Tech Stack

| Layer | Technology |
|---|---|
| **Frontend** | Next.js 16 (App Router), React 19, TypeScript, Tailwind CSS, lucide-react |
| **API** | Next.js Route Handlers (Node runtime) |
| **Auth** | `jose` (HS256 JWT), `bcryptjs`, HTTP-only cookies |
| **Database** | PostgreSQL 16 + Prisma 7 (`@prisma/adapter-pg`) |
| **Queue** | Redis 7 (list-based queue, AOF persistence) |
| **Worker** | Python 3.11, `redis-py`, `psycopg 3`, `boto3` |
| **Speech-to-text** | [whisper.cpp](https://github.com/ggerganov/whisper.cpp) (`ggml-base.en`), ffmpeg / ffprobe |
| **NLP** | Hugging Face Transformers (`distilbart-cnn-12-6`), KeyBERT, PyTorch (CPU) |
| **Storage** | Amazon S3 (presigned URLs) or local disk |
| **Monitoring** | Prometheus, Grafana |
| **Infra** | Docker (multi-stage builds), Docker Compose, AWS EC2, Nginx reverse proxy |
| **Analytics** | Cloudflare Web Analytics (optional) |
| **Tooling** | pnpm, ESLint, Node load-test script |

---

## ⚙️ How It Works

### 1. Upload
1. The browser calls `POST /api/uploads/presigned-url`. The API checks the session and the size limit, then returns a presigned S3 `PUT` URL scoped to `uploads/<userId>/<ts>_<hash>_<name>`.
2. The browser uploads the audio **directly to S3**.
3. The browser calls `POST /api/jobs` with the `s3Key`.

> With `STORAGE_DRIVER=local`, the file is sent as `multipart/form-data` to `/api/jobs` and written to a Docker volume that the API and worker share.

### 2. Enqueue
`/api/jobs` inserts a `Job` row (`status = QUEUED`) and `LPUSH`es a JSON payload to `wavepipe:jobs:transcribe`:

```json
{
  "job_id": "cm…",
  "s3_key": "uploads/<user>/1734….wav",
  "audio_path": null,
  "model": "whisper-base.en",
  "stages": ["transcribe", "summary", "keywords"],
  "enqueued_at": "2026-12-15T18:00:00.000Z"
}
```

### 3. Process
Each worker blocks on `BRPOP` (2s timeout so shutdown checks still run), then:

| Stage | `currentStage` | What happens |
|---|---|---|
| Fetch | | Downloads the S3 object to an ephemeral `/tmp` file |
| Normalize | `transcribing` | `ffmpeg` converts to 16 kHz mono PCM WAV and enforces the duration limit |
| Transcribe | `transcribing` | `whisper-cli` produces JSON output, parsed into timestamped segments |
| Summarize | `summarizing` | distilBART summarizer, or an extractive sentence-scoring fallback |
| Keywords | `extracting_keywords` | KeyBERT (1–2 n-grams), or a stopword-filtered frequency fallback |
| Finish | `completed` | Writes transcript, summary, keywords, duration and processing time, then deletes the temp file |

Any exception marks the job `FAILED` and stores an `errorMessage`.

### 4. Results
The dashboard polls `GET /api/jobs` every 2.5 seconds. When a job completes, the user can open its transcript, summary, keywords and audio playback (through a presigned GET URL) in a side drawer.

---

## 📁 Project Structure

```
wavepipe/
├── frontend/                    # Next.js app (UI + API)
│   ├── prisma/                  # schema.prisma + migrations
│   ├── src/
│   │   ├── app/
│   │   │   ├── api/
│   │   │   │   ├── auth/        # signup · login · logout · me
│   │   │   │   ├── jobs/        # POST/GET jobs, GET/DELETE jobs/:id
│   │   │   │   ├── uploads/     # presigned S3 upload URLs
│   │   │   │   ├── health/      # service health + pipeline telemetry
│   │   │   │   └── metrics/     # Prometheus exposition
│   │   │   ├── dashboard/  submit/  status/  login/
│   │   │   └── page.tsx         # landing page
│   │   ├── components/          # AudioRecorder, JobDetailDrawer, StatusBadge…
│   │   ├── context/             # Auth + Theme providers
│   │   └── lib/                 # prisma, redis, s3, auth helpers
│   ├── Dockerfile               # multi-stage, Next.js standalone output
│   └── startup.sh               # prisma migrate deploy → node server.js
├── worker/                      # Python pipeline worker
│   ├── queue_worker.py          # BRPOP loop + stage orchestration
│   ├── whisper.py               # ffmpeg + whisper.cpp wrapper
│   ├── summerization.py         # summarization stage
│   ├── keyword_extraction.py    # keyword stage
│   ├── db.py                    # job state transitions (psycopg)
│   └── Dockerfile               # builds whisper.cpp → slim Python runtime
├── whisper.cpp/                 # vendored whisper.cpp source
├── monitoring/                  # Prometheus config + Grafana provisioning/dashboards
├── scripts/load_test.mjs        # load & fault-injection harness
├── docker-compose.yml           # production stack (EC2)
└── docker-compose.local.yml     # local stack (uses host Postgres/Redis)
```

---

## 🔌 API Reference

All job endpoints need a valid `wavepipe_session` cookie.

| Method | Endpoint | Description |
|---|---|---|
| `POST` | `/api/auth/signup` | Create an account |
| `POST` | `/api/auth/login` | Sign in (sets the session cookie) |
| `POST` | `/api/auth/logout` | Clear the session |
| `GET` | `/api/auth/me` | Get the current user |
| `POST` | `/api/uploads/presigned-url` | Get a presigned S3 upload URL (or `{storageDriver: "local"}`) |
| `POST` | `/api/jobs` | Create and enqueue a job (JSON with `s3Key`, or multipart file) |
| `GET` | `/api/jobs?status=&limit=` | List jobs (scoped to the user, admins see all) |
| `GET` | `/api/jobs/:id` | Get job details and results |
| `DELETE` | `/api/jobs/:id` | Delete a job |
| `GET` | `/api/health` | Public health and pipeline telemetry (503 on outage) |
| `GET` | `/api/metrics` | Prometheus metrics (Bearer `METRICS_TOKEN` or an admin session; `?format=json` also works) |

---

## 🗄️ Data Model

```prisma
enum JobStatus { QUEUED  PROCESSING  COMPLETED  FAILED }

model Job {
  id           String    @id @default(cuid())
  fileName     String
  fileSize     Int?
  audioUrl     String?           // S3 key or local path
  status       JobStatus @default(QUEUED)
  model        String
  stages       String[]          // requested pipeline stages
  currentStage String?           // transcribing | summarizing | extracting_keywords | completed | failed
  duration     Float             // audio seconds
  processingMs Int?
  transcript   String?           // JSON segments [{start, end, speaker, text}]
  summary      String?
  keywords     String[]
  errorMessage String?
  userId       String?
  createdAt    DateTime @default(now())
  updatedAt    DateTime @updatedAt
}
```

---

## 🚀 Getting Started

### Prerequisites
- Node.js 22+ and **pnpm**
- Python 3.11+
- Docker
- `ffmpeg`, `cmake` and a C++ compiler (to build whisper.cpp)

### Option A: Run everything with Docker (recommended)

```bash
git clone https://github.com/Preet-Sojitra/wavepipe.git
cd wavepipe
cp .env.example .env          # fill in secrets; set STORAGE_DRIVER=local to skip S3

docker compose up --build -d
```

| Service | URL |
|---|---|
| App | http://localhost:3000 (bound to `127.0.0.1`; put Nginx in front in prod) |
| Prometheus | http://localhost:9090 |
| Grafana | http://localhost:3002 |

Database migrations run automatically when the frontend container starts.

> `docker-compose.local.yml` is a lighter variant that reuses Postgres and Redis containers you already run on the host.

### Option B: Run services natively (for development)

**1. Start Postgres and Redis**
```bash
docker run -d --name wavepipe-pg -e POSTGRES_USER=admin -e POSTGRES_PASSWORD=admin -e POSTGRES_DB=wavepipe -p 5432:5432 postgres:16-alpine
docker run -d --name wavepipe-redis -p 6379:6379 redis:7-alpine
```

**2. Build whisper.cpp and download the model**
```bash
cd whisper.cpp
cmake -B build -DCMAKE_BUILD_TYPE=Release && cmake --build build -j
./models/download-ggml-model.sh base.en
cd ..
```

**3. Frontend**
```bash
cd frontend
cp ../.env.example .env        # set DATABASE_URL, REDIS_URL, JWT_SECRET, STORAGE_DRIVER=local
pnpm install
pnpm db:generate && pnpm db:migrate
pnpm dev                       # http://localhost:3000
```

**4. Worker** (in a new terminal; it reads `frontend/.env`)
```bash
cd worker
python -m venv .venv && source .venv/bin/activate
pip install -r requirements.txt
python queue_worker.py
```

---

## 🔐 Environment Variables

| Variable | Used by | Description |
|---|---|---|
| `DATABASE_URL` | API, worker | Postgres connection string |
| `REDIS_URL` | API, worker | Redis connection string |
| `QUEUE_NAME` | API, worker | Queue key (default `wavepipe:jobs:transcribe`) |
| `JWT_SECRET` | API | Session signing secret (`openssl rand -base64 32`) |
| `STORAGE_DRIVER` | API, worker | `s3` or `local` |
| `AWS_REGION` / `AWS_S3_BUCKET` | API, worker | S3 location |
| `AWS_ACCESS_KEY_ID` / `AWS_SECRET_ACCESS_KEY` | API, worker | Optional; the IAM instance role is used if these are unset |
| `WHISPER_EXECUTABLE` / `WHISPER_MODEL_PATH` | worker | whisper.cpp binary and model |
| `MAX_AUDIO_DURATION_SECONDS` | worker | Max audio length (default `900`) |
| `METRICS_TOKEN` | API, Prometheus | Bearer token for `/api/metrics` |
| `GRAFANA_ADMIN_USER` / `GRAFANA_ADMIN_PASSWORD` | Grafana | Admin credentials |
| `NEXT_PUBLIC_SITE_URL` | API | Canonical URL for SEO / OpenGraph |
| `NEXT_PUBLIC_CF_ANALYTICS_TOKEN` | UI | Optional Cloudflare Web Analytics |

See [`.env.example`](.env.example) for a template.

---

## 📈 Observability

- **`/status` page**: shows live checks for Web/API, PostgreSQL, Redis and storage, with latency, queue depth, jobs in flight, average processing time and 7-day success-rate bars
- **Prometheus** scrapes `/api/metrics` every 5 seconds:
  - `wavepipe_queue_depth`
  - `wavepipe_jobs_total{status=…}`
  - `wavepipe_job_processing_seconds_avg`
  - `wavepipe_audio_duration_seconds_avg`
  - `wavepipe_users_total`
- **Grafana** auto-provisions the *WavePipe Pipeline Observability* dashboard (queue backlog, completed/failed jobs, turnaround, queue depth over time)

In production, Prometheus and Grafana bind only to `127.0.0.1` and you reach them through an SSH tunnel.

---

## 🧪 Load Testing

```bash
TARGET_URL=http://127.0.0.1:3000 CONCURRENCY=6 node scripts/load_test.mjs
```

The harness:
1. Authenticates (or creates) a test user
2. Fires a **concurrent burst** of job submissions and reports API latency min / p50 / p95 / p99 / max
3. Monitors the **queue backlog** to measure worker drain rate and processing time
4. Runs **fault injection** by submitting corrupt or invalid audio to check that workers fail jobs cleanly instead of crashing

---

## ☁️ Deployment

v1 runs on a **single AWS EC2 instance** with Docker Compose:

- **Nginx** terminates TLS for `wavepipe.run` and proxies to Next.js on `127.0.0.1:3000`
- **Postgres, Redis, Prometheus and Grafana** listen only on localhost and are reached through an SSH tunnel
- **S3** stores the audio, and browsers upload to it directly
- The **worker** is capped at 1.5 vCPU / 1.5 GB. You can scale out horizontally with `docker compose up --scale worker=N`, since workers are stateless and coordinate only through Redis.

---

## 🗺️ Roadmap: v2 (coming soon 🚧)

v2 is in progress. Planned work:

- **Public developer API and webhooks**: scoped `wp_live_…` API keys, `/api/v1/jobs`, Redis-backed rate limiting and HMAC-signed webhooks with exponential backoff
- **Usage metering and billing**: per-minute metering with `ffprobe`, a `CreditLedger` table and Stripe checkout/subscriptions
- **Real cluster telemetry**: worker heartbeats with Redis TTL keys, active worker count and real p50/p95 latency plus realtime factor
- **Multi-model routing**: `whisper-base.en`, `large-v3-turbo` and `large-v3`, with separate queues and GPU worker pools
- **More ML stages**: speaker diarization (pyannote), sentiment, action items and custom prompts through a stage registry
- **Real-time updates**: SSE/WebSockets fed by Redis Pub/Sub instead of polling
- **Interactive demo playground** with synced transcript highlighting
- **Auth upgrades**: Google/GitHub OAuth, email verification and password reset
- **Kubernetes**: manifests plus KEDA autoscaling of workers on queue depth

---

## 🙏 Acknowledgements

- [whisper.cpp](https://github.com/ggerganov/whisper.cpp) by Georgi Gerganov, for fast CPU inference of OpenAI Whisper
- [Hugging Face Transformers](https://huggingface.co/docs/transformers) and [KeyBERT](https://github.com/MaartenGr/KeyBERT)

---

<p align="center">
  Built by <a href="https://github.com/Preet-Sojitra">Preet Sojitra</a> · <a href="https://wavepipe.run">wavepipe.run</a>
</p>
