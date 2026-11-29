# AUTOGET 3-Minute Demo Video Production Pipeline

Complete reproducible pipeline for recording, voicing, subtitling, and assembling `demo_autoget.mp4` (`1920x1080`, `30fps`, `H.264`, `~3:00`).

---

## Folder Layout

```
demo-video/
├── feature_inventory.md    # Full audit of routes, Onboarding, Demo & Simulation modes
├── script.md               # 432-word RP Jarvis-style timecoded narration table (3:00)
├── subtitles.srt           # Timecoded captions matching script.md
├── seed_demo_data.py       # Step 3: Clean realistic company seed ("Apex Precision Systems")
├── generate_voiceover.py   # Step 5: ElevenLabs / OpenAI TTS / local Windows SAPI voice generator
├── generate_cards.py       # Step 6a: Renders 1920x1080 orange-on-black Intro & Outro cards
├── assemble.sh             # Step 6b: Bash ffmpeg pipeline (sync video PTS to voice + BGM + subs)
├── assemble.ps1            # Step 6b: PowerShell native Windows wrapper
├── assemble.py             # Shared cross-platform ffmpeg assembly core
├── run_all_scenes.mjs      # Step 4: Orchestrates all 6 Playwright scenes with clean DB state
├── package.json            # Playwright + tsx devDependencies
├── narration/              # Plain-text narration split per scene (scene1_hook.txt .. scene6_closing.txt)
├── scenes/                 # One modular Playwright recording script per scene (1920x1080, slowMo 50ms)
├── assets/                 # Intro & Outro PNG cards (place optional ScienceGothic.ttf here)
├── audio/                  # Generated MP3 narration per scene (+ optional audio/bgm.mp3)
└── recordings/             # Raw Playwright .webm recordings + speed-ramp timestamp JSONs
```

---

## Quick Start (Full End-to-End)

### 1. Start the App in Clean Production Mode (no dev overlays)
```powershell
# Terminal 1: FastAPI Backend
python -m uvicorn backend.main:app --host 127.0.0.1 --port 8000

# Terminal 2: Frontend (production preview avoids Vite HMR error overlays)
cd frontend
npm run build
npm run preview -- --port 5173
```

### 2. Install Playwright (once, outside sandbox with internet)
```powershell
cd demo-video
npm install
npx playwright install chromium
```

### 3. Record All 6 Scenes (Headed 1920x1080, zoom 100%, slowMo 50ms)
```powershell
# Ensure browser window opens cleanly; KYC Step 2 uses Chrome's fake camera stream
# or grant real webcam access if recording your own face in Scene 3.
node run_all_scenes.mjs
```

To re-record a **single scene** cleanly:
```powershell
python seed_demo_data.py --mode onboarding   # Only needed before re-recording scene3
npx tsx scenes/scene3_onboarding.ts

python seed_demo_data.py --mode workspace    # Before re-recording scenes 4, 5, or 6
npx tsx scenes/scene4_demo.ts
```

### 4. Generate Voice-Over (Calm, Deep British RP "Jarvis" Voice)
Option A — **ElevenLabs** (recommended, default voice `JBFqnCBsd6RMkjVDRZzb` *"George — Warm British Storyteller"* or `onwK4e9ZLuTAKqWW03F9` *"Daniel"*):
```powershell
$env:ELEVENLABS_API_KEY="YOUR_ELEVENLABS_KEY"
python demo-video/generate_voiceover.py --provider elevenlabs
```

Option B — **OpenAI TTS** (`tts-1-hd`, voice `onyx`):
```powershell
$env:OPENAI_API_KEY="YOUR_OPENAI_KEY"
python demo-video/generate_voiceover.py --provider openai
```

Option C — **Offline local timing check** (Windows SAPI5):
```powershell
python demo-video/generate_voiceover.py --provider local
```

### 5. Assemble Final Video (`demo_autoget.mp4` + `subtitles.srt`)
Place an optional soft background music track at `demo-video/audio/bgm.mp3` (otherwise a subtle dark ambient drone pad is synthesized automatically at `-20 dB`).

```bash
# Git Bash / WSL / Linux / macOS:
bash demo-video/assemble.sh
```
Or on Windows PowerShell:
```powershell
.\demo-video\assemble.ps1
```

Output lands in the repository root:
- `demo_autoget.mp4` (`1920x1080`, `30fps`, `H.264`, burned-in Science Gothic subtitles, `-20 dB` BGM under RP voice)
- `subtitles.srt`
