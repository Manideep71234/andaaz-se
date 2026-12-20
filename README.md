# Andaaz Se · अंदाज़ से

**Turn informal Hindi/Hinglish cooking videos & voice notes into structured, reproducible recipes — with confidence flags on vague measurements.**

## Problem Statement
Family recipes in Indian kitchens are rarely written down. They live in spoken intuition: *"thoda ghee, itna sa chini, jab tak khushboo na aaye."* **Andaaz Se** bridges generational cooking knowledge and everyday usability by transcribing Hindi/Hinglish narration, sampling key video frames, and using multimodal AI to convert vague *andaaz* phrases into concrete measurements with transparent confidence badges (`High`, `Medium`, `Low`).

## Features
- **Hindi/Hinglish Voice & Video to Structured Recipe:** Drag-and-drop `MP4`, `MOV`, `MP3`, or `WAV` (direct presigned S3 upload) with live 5-step status polling and extracted video frames paired beside steps.
- **"What She Said vs. What It Means" Decoder:** Side-by-side mapping of spoken Hindi/Hinglish phrases (`"ek chutki elaichi"`, `"mutthi bhar khoya"`) to exact quantities and confidence badges.
- **Nutrition Estimates with Andaaz Ranges:** Per-ingredient and per-serving calories, protein, carbs, and fat with ±30% uncertainty ranges for low-confidence items, live recomputation on scaling/edits, and a clear disclaimer.
- **Family Cookbook & Share Card:** Tag recipes with **Cook's name** (e.g. *Nani*, *Dadi*) and **Occasion** (*Diwali*, *Lohri*, *Winter*, *Everyday*), browse grouped collections, and export a print-friendly PDF or WhatsApp-ready **Share Card** featuring her original quotes.
- **Smart Shopping List:** Client-side categorized grocery list (*Produce*, *Dairy & Ghee*, *Spices*, *Dry Goods*, *Other*) with strike-through checkboxes, *"approximate, buy a little extra"* flags on low-confidence items, and live scaling.
- **Bilingual Hindi Toggle (`en → hi`):** Amazon Translate converts structured recipe fields into Devanagari Hindi while preserving `original_phrase` untouched.
- **Inline Editing, Servings Scaler & Clarify Prompt:** Edit any quantity inline, rescale servings (skipping low-confidence *andaaz* items with a note), or clarify up to 2 low-confidence ingredients.

---

## Architecture

```mermaid
flowchart LR
    U["Browser (React + Vite + Tailwind)"] -->|"POST /upload-url"| API["Amazon API Gateway (HTTP API)"]
    API --> L1["Lambda: get_upload_url"]
    L1 -->|"Presigned PUT URL"| U
    U -->|"Direct Upload (MP4/MOV/MP3/WAV)"| S3["Amazon S3 (MediaBucket)"]
    U -->|"POST /jobs/{id}/start"| API
    API --> L2["Lambda: start_pipeline"]
    L2 -->|"ffmpeg 4-6 frames"| S3
    L2 -->|"hi-IN + Custom Vocab"| TR["Amazon Transcribe"]
    TR -->|"State Change"| EB["Amazon EventBridge"]
    EB --> L3["Lambda: on_transcribe_complete"]
    L3 -->|"Async Invoke"| L4["Lambda: structure_recipe"]
    L4 -->|"LLM_PROVIDER=bedrock (primary)"| BR["Amazon Bedrock (Multimodal)"]
    L4 -.->|"Fallback on ValidationException / AccessDenied"| GM["Gemini 3.5 Flash-Lite (REST JSON)"]
    L4 -->|"Save Recipe"| DDB["Amazon DynamoDB"]
    U -->|"Poll /jobs/{id}/status (2s)"| API
    API --> L5["Lambda: get_status / get_recipe / update_recipe / list_recipes / clarify"]
```

---

## Quick Start (Local Windows Dev with `MOCK_AWS=true`)

No AWS credentials required to test the full end-to-end UI & pipeline locally.

### 1. Start the Backend (PowerShell)
```powershell
cd backend
python -m venv .venv
.\.venv\Scripts\python.exe -m pip install -r requirements-dev.txt
$env:MOCK_AWS = "true"
.\.venv\Scripts\python.exe local_server.py
```
Backend runs at `http://localhost:8000` (health check: `http://localhost:8000/health`).

### 2. Start the Frontend (new PowerShell terminal)
```powershell
cd frontend
npm install
npm run dev
```
Open `http://localhost:5173`. Click **"Try Sample: Dadi's Winter Gajar ka Halwa"** or drag-and-drop any `.mp4`, `.mov`, `.mp3`, or `.wav` file!

### 3. Run Unit & Pipeline Tests
```powershell
.\backend\.venv\Scripts\python.exe -m pytest backend\tests -v
```

---

## Deploy to AWS (Free-Tier Friendly)

### Prerequisites
- AWS CLI configured (`aws configure`)
- AWS SAM CLI installed (`sam --version`)
- Optional: an `ffmpeg` Lambda Layer ARN for video frame extraction in Lambda (audio-only works without it)

### 1. Deploy Backend with AWS SAM
```powershell
cd backend
sam build
sam deploy --guided --region ap-southeast-2 --parameter-overrides BedrockModelId="apac.amazon.nova-pro-v1:0"
```
Note the `ApiEndpoint` output from `sam deploy`.

### 2. Deploy Frontend to AWS Amplify Hosting
1. Set `VITE_API_BASE_URL` to your `ApiEndpoint` URL (see `.env.example`).
2. Build locally (`cd frontend; npm run build`) or connect the repo to **AWS Amplify Hosting** with `frontend` as the app root and `npm run build` / `dist` as the output directory.

### Estimated AWS Cost
Designed to stay within the **AWS Free Tier** for hackathon/prototype usage (API Gateway HTTP API, Lambda, DynamoDB On-Demand, S3 with 30-day lifecycle expiry on `uploads/`, Transcribe 60 min/mo free tier, Amplify Hosting). Only Amazon Bedrock token usage incurs pay-as-you-go charges (~$0.10–$0.50 for ~50 recipes). See [docs/architecture.md](docs/architecture.md) for the full breakdown.

---

## Where AWS Fits
- **Amazon S3:** Direct browser-to-S3 uploads via presigned PUT URLs (up to ~100 MB) + extracted video frame storage + 30-day lifecycle cleanup.
- **Amazon Transcribe:** `hi-IN` speech-to-text with a custom culinary vocabulary (`ghee`, `halwa`, `kadhai`, `tadka`, `jeera`, `elaichi`, `gajar`, `khoya`, etc.) and automatic language-identification fallback (`hi-IN` / `en-IN`) for heavy Hinglish.
- **Amazon EventBridge:** Event-driven trigger on `Transcribe Job State Change` (`COMPLETED` / `FAILED`) so Lambdas never idle waiting for transcription.
- **Amazon Bedrock + Gemini Fallback (`LLM_PROVIDER`):** Amazon Bedrock (`apac.amazon.nova-pro-v1:0`) is wired as the primary multimodal structuring provider, with automatic fallback to **Gemini 3.5 Flash-Lite** (`gemini-3.5-flash-lite`, via REST JSON mode) on `ValidationException` / `AccessDenied`. Currently `LLM_PROVIDER` defaults to `gemini` while Bedrock account access is pending; both providers share the exact same system prompt, JSON schema validator, and one-retry repair loop.
- **Amazon DynamoDB:** Single-table design (`AndaazSeTable`) storing job status and structured recipes indexed by anonymous session ID (ready for Amazon Cognito drop-in).
- **AWS SAM + API Gateway (HTTP API) + AWS Lambda (Python 3.12) + AWS Amplify Hosting:** Serverless, zero-idle-cost deployment.

---

## AI Tools Used
- **Antigravity / Gemini:** Architecture design, full-stack scaffolding (SAM template, Python 3.12 Lambdas, React + Vite + Tailwind UI), prompt engineering, automated test generation, and **Gemini 3.5 Flash-Lite** runtime fallback for recipe JSON structuring.
- **Claude:** Prompt refinement and edge-case review for Hindi/Hinglish culinary phrasing and confidence calibration.

---

## Demo Script
See [docs/demo_script.md](docs/demo_script.md) for the 3-minute hackathon walkthrough.
