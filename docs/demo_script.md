# Andaaz Se — 3-Minute Hackathon Demo Script

## 0:00 – 0:30 | The Hook & Problem
- **Say:** "Every Indian household has a recipe that lives only in someone's hands and voice — *'thoda ghee, itna sa chini, jab tak khushboo na aaye.'* When you ask Dadi for measurements, there aren't any. Andaaz Se turns informal Hindi/Hinglish cooking videos and voice notes into exact, cookable recipes."

## 0:30 – 1:15 | Live Flow (or Zero-Fail Sample)
- Show the warm winter UI (`Andaaz Se · अंदाज़ से`).
- Click **"Try Sample: Dadi's Winter Gajar ka Halwa"** (or drop a short `.mp4`/`.mp3` clip to show the S3 presigned upload progress bar and live 5-step pipeline `Uploaded → Transcribing → Extracting frames → Structuring → Done`).

## 1:15 – 2:00 | The Aha Moment: "What she said vs. what it means"
- Highlight the **Side-by-Side** card:
  - *"ek kilo laal gajar"* → `1 kg` (**High confidence**, green badge)
  - *"thoda sa ghee, lagbhag do-teen chammach"* → `2.5 tbsp (~38 g)` (**Medium confidence**, amber badge)
  - *"itna sa chini"* → `0.65 cup (~130 g)` (**Low / andaaz**, red badge)
- Point out the **extracted video frames** paired beside each cooking step with visual-cue chips (*"Carrots turn deep glossy orange-red"*).

## 2:00 – 2:40 | Interactive Refinement, Scaling & Export
- **Clarify:** Enter `"120 g"` in the **"Can you clarify?"** prompt for sugar and click **Update** — watch the confidence badge flip to **High**.
- **Servings Scaler:** Bump servings from `4` to `8` — high/medium ingredients double cleanly, while any remaining low-confidence *andaaz* items show a clear *"adjust to taste"* note instead of blindly multiplying guesswork.
- **Export:** Click **Copy Text** or **Print / PDF** and **Library** to show saved recipes in DynamoDB.

## 2:40 – 3:00 | Where AWS Fits & Close
- Briefly flash the Mermaid architecture: S3 presigned upload → Transcribe (`hi-IN` + custom culinary vocab) → EventBridge → Bedrock multimodal → DynamoDB → Amplify Hosting.
