"""
Step 5: Generate Jarvis-style British RP voice-over audio per scene.

Voice persona:
  Calm, refined middle-aged British man; smooth, deep, articulate RP voice;
  polite confidence, dry wit, unhurried pace, slightly warm yet composed.

Providers supported:
  1. elevenlabs (recommended — Daniel/George RP voice, set ELEVENLABS_API_KEY)
  2. openai     (tts-1-hd, voice="onyx", set OPENAI_API_KEY)
  3. edge       (free Microsoft Neural British RP voice: en-GB-RyanNeural / en-GB-ThomasNeural)
  4. local      (offline Windows SAPI5 preview for zero-cost timing checks)

Usage:
  export ELEVENLABS_API_KEY="sk_..."        # or $env:ELEVENLABS_API_KEY="sk_..." on PowerShell
  python demo-video/generate_voiceover.py --provider elevenlabs

  # Or OpenAI TTS:
  export OPENAI_API_KEY="sk-..."
  python demo-video/generate_voiceover.py --provider openai
"""

from __future__ import annotations

import argparse
import os
import subprocess
import sys
import urllib.request
import json
from pathlib import Path

DEMO_DIR = Path(__file__).resolve().parent
NARRATION_DIR = DEMO_DIR / "narration"
AUDIO_DIR = DEMO_DIR / "audio"

SCENES = [
    "scene1_hook",
    "scene2_landing",
    "scene3_onboarding",
    "scene4_demo",
    "scene5_simulation",
    "scene6_closing",
]

# ElevenLabs voice IDs suited for calm, deep, refined British RP ("Jarvis" persona):
# - George (Warm, Captivating British Storyteller): JBFqnCBsd6RMkjVDRZzb
# - Daniel (Steady, Articulate British Broadcaster): onwK4e9ZLuTAKqWW03F9
DEFAULT_ELEVENLABS_VOICE_ID = os.getenv("ELEVENLABS_VOICE_ID", "JBFqnCBsd6RMkjVDRZzb")


def synth_elevenlabs(text: str, out_path: Path, api_key: str) -> None:
    url = f"https://api.elevenlabs.io/v1/text-to-speech/{DEFAULT_ELEVENLABS_VOICE_ID}"
    payload = json.dumps({
        "text": text,
        "model_id": "eleven_multilingual_v2",
        "voice_settings": {
            "stability": 0.62,          # composed, steady delivery
            "similarity_boost": 0.80,
            "style": 0.18,              # subtle dry wit without theatricality
            "use_speaker_boost": True,
            "speed": 0.94,              # unhurried, articulate pace
        },
    }).encode("utf-8")

    req = urllib.request.Request(
        url,
        data=payload,
        headers={
            "xi-api-key": api_key,
            "Content-Type": "application/json",
            "Accept": "audio/mpeg",
        },
        method="POST",
    )
    with urllib.request.urlopen(req, timeout=60) as resp:
        out_path.write_bytes(resp.read())


def synth_openai(text: str, out_path: Path, api_key: str) -> None:
    from openai import OpenAI

    client = OpenAI(api_key=api_key)
    response = client.audio.speech.create(
        model="tts-1-hd",
        voice=os.getenv("OPENAI_TTS_VOICE", "onyx"),  # deep, smooth, authoritative
        input=text,
        speed=0.94,
    )
    response.stream_to_file(str(out_path))


def synth_edge_tts(text: str, out_path: Path) -> None:
    """Microsoft Edge Neural British RP voice (calm, deep middle-aged butler cadence)."""
    import asyncio
    import edge_tts

    voice = os.getenv("EDGE_TTS_VOICE", "en-GB-RyanNeural")

    async def _run() -> None:
        communicate = edge_tts.Communicate(
            text=text,
            voice=voice,
            rate="+12%",
            pitch="-4Hz",
        )
        await communicate.save(str(out_path))

    asyncio.run(_run())


def synth_local_windows(text: str, out_path: Path) -> None:
    """Offline Windows System.Speech fallback for scratch timing tests."""
    wav_path = out_path.with_suffix(".wav")
    escaped = text.replace("'", "''").replace("\n", " ")
    ps_script = (
        "Add-Type -AssemblyName System.Speech; "
        "$s = New-Object System.Speech.Synthesis.SpeechSynthesizer; "
        "$v = $s.GetInstalledVoices() | Where-Object { $_.VoiceInfo.Culture.Name -eq 'en-GB' -or $_.VoiceInfo.Name -match 'George|Hazel|Daniel' } | Select-Object -First 1; "
        "if ($v) { $s.SelectVoice($v.VoiceInfo.Name) }; "
        "$s.Rate = -1; "
        f"$s.SetOutputToWaveFile('{wav_path}'); "
        f"$s.Speak('{escaped}'); "
        "$s.Dispose()"
    )
    subprocess.run(["powershell", "-NoProfile", "-Command", ps_script], check=True)
    subprocess.run(
        ["ffmpeg", "-y", "-i", str(wav_path), "-c:a", "libmp3lame", "-q:a", "2", str(out_path)],
        check=True,
        stdout=subprocess.DEVNULL,
        stderr=subprocess.DEVNULL,
    )
    wav_path.unlink(missing_ok=True)


def main() -> None:
    parser = argparse.ArgumentParser(description="Generate Jarvis-persona British RP voice-over audio files.")
    parser.add_argument("--provider", choices=["elevenlabs", "openai", "edge", "local"], default="elevenlabs")
    args = parser.parse_args()

    AUDIO_DIR.mkdir(parents=True, exist_ok=True)

    if args.provider == "elevenlabs":
        api_key = os.getenv("ELEVENLABS_API_KEY", "").strip()
        if not api_key or api_key.startswith("YOUR_"):
            sys.exit("Error: Set ELEVENLABS_API_KEY environment variable first (e.g., export ELEVENLABS_API_KEY=...).")
    elif args.provider == "openai":
        api_key = os.getenv("OPENAI_API_KEY", "").strip()
        if not api_key or api_key.startswith("YOUR_"):
            sys.exit("Error: Set OPENAI_API_KEY environment variable first (e.g., export OPENAI_API_KEY=...).")
    else:
        api_key = ""

    for scene in SCENES:
        txt_path = NARRATION_DIR / f"{scene}.txt"
        out_path = AUDIO_DIR / f"{scene}.mp3"
        text = txt_path.read_text(encoding="utf-8").strip()
        print(f"Synthesizing [{args.provider}] -> {out_path.name} ({len(text.split())} words)...")
        if args.provider == "elevenlabs":
            synth_elevenlabs(text, out_path, api_key)
        elif args.provider == "openai":
            synth_openai(text, out_path, api_key)
        elif args.provider == "edge":
            synth_edge_tts(text, out_path)
        else:
            synth_local_windows(text, out_path)

    print("\nAll voice-over tracks generated in demo-video/audio/.")


if __name__ == "__main__":
    main()
