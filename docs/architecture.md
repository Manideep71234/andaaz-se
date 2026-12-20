# Andaaz Se — Architecture & AWS Free Tier Cost Breakdown

## System Architecture

```mermaid
flowchart LR
    U["User Browser (React + Vite on Amplify Hosting)"] -->|"1. POST /upload-url"| API["API Gateway HTTP API"]
    API --> L1["Lambda: get_upload_url"]
    L1 -->|"Presigned PUT URL"| U
    U -->|"2. Direct PUT (MP4/MOV/MP3/WAV)"| S3["Amazon S3 (MediaBucket)"]
    U -->|"3. POST /jobs/{id}/start"| API
    API --> L2["Lambda: start_pipeline"]
    L2 -->|"Extract 5 frames (ffmpeg)"| S3
    L2 -->|"Start hi-IN + custom vocab job"| TR["Amazon Transcribe"]
    TR -->|"Job State Change"| EB["Amazon EventBridge"]
    EB --> L3["Lambda: on_transcribe_complete"]
    L3 -->|"If empty/failed, retry auto-lang"| TR
    L3 -->|"Async invoke"| L4["Lambda: structure_recipe"]
    L4 -->|"LLM_PROVIDER=bedrock (primary)"| BR["Amazon Bedrock (Multimodal)"]
    L4 -.->|"Fallback on ValidationException / AccessDenied"| GM["Gemini 2.5 Flash (REST JSON)"]
    L4 -->|"Save Recipe JSON"| DDB["Amazon DynamoDB (AndaazSeTable)"]
    U -->|"4. Poll GET /jobs/{id}/status (every 2s)"| API
    API --> L5["Lambda: get_status / get_recipe / update_recipe / list_recipes / clarify"]
    L5 <--> DDB
    L5 <--> BR
```

## Estimated AWS Free Tier Cost (Hackathon / Prototype Scale)

| Service | Free Tier Allowance | Estimated Hackathon Usage (~50 recipes) | Est. Cost |
| --- | --- | --- | --- |
| **AWS Amplify Hosting** | 1,000 build mins/mo, 15 GB served/mo | ~10 builds, <1 GB traffic | **$0.00** |
| **Amazon API Gateway (HTTP API)** | 1M requests/mo (12 months) | ~3,000 requests | **$0.00** |
| **AWS Lambda (Python 3.12)** | 1M requests + 400,000 GB-sec/mo | ~2,000 invocations | **$0.00** |
| **Amazon S3** | 5 GB storage, 20k GET, 2k PUT (12 months) | <1 GB (30-day lifecycle expiry) | **$0.00** |
| **Amazon DynamoDB** | 25 GB storage, 25 WCU/RCU equivalent | <10 MB | **$0.00** |
| **Amazon Transcribe** | 60 mins/mo (12 months) | ~30–50 mins of short cooking clips | **$0.00** (or ~$0.024/min beyond 60m) |
| **Amazon Bedrock** | Pay-per-token | ~50 multimodal calls (Nova Pro / Claude) | **~$0.10 – $0.50** |

**Total estimated hackathon cost:** **Under $1.00** (and **$0.00** in `MOCK_AWS=true` local mode).

## Recipe & DynamoDB Schema Notes
- **Structured Recipe JSON:** `{title, servings, prep_time_min, cook_time_min, ingredients: [{name, original_phrase, quantity, unit, grams_estimate, confidence, note, nutrition: {calories_kcal, protein_g, carbs_g, fat_g}}], nutrition_total, nutrition_per_serving, nutrition_per_serving_range, steps, tips, cook_name?, occasion?}`
- **DynamoDB (`AndaazSeTable`):** Single-table design (`PK=JOB#<id>` / `PK=RECIPE#<id>`, `GSI1PK=SESSION#<session_id>`) storing `cook_name`, `occasion`, `llm_provider`, and cached `translations.hi` from Amazon Translate.
