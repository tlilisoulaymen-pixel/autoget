"""
Step 6: Cross-platform ffmpeg assembler for demo_autoget.mp4.

Syncs each scene's Playwright video to its voice-over track (scaling/trimming video PTS,
never speeding up or cutting the narration audio), adds orange-on-black Intro/Outro cards,
mixes soft background music at -20 dB, and burns Science Gothic subtitles from subtitles.srt.
"""

from __future__ import annotations

import re
import shutil
import subprocess
import sys
from pathlib import Path

DEMO_DIR = Path(__file__).resolve().parent
ROOT_DIR = DEMO_DIR.parent
BUILD_DIR = DEMO_DIR / "build"
ASSETS_DIR = DEMO_DIR / "assets"
AUDIO_DIR = DEMO_DIR / "audio"
REC_DIR = DEMO_DIR / "recordings"
NARRATION_DIR = DEMO_DIR / "narration"

SCENES = [
    "scene1_hook",
    "scene2_landing",
    "scene3_onboarding",
    "scene4_demo",
    "scene5_simulation",
    "scene6_closing",
]


def fmt_srt_ts(sec: float) -> str:
    ms_total = max(0, int(round(sec * 1000)))
    hh = ms_total // 3_600_000
    rem = ms_total % 3_600_000
    mm = rem // 60_000
    rem %= 60_000
    ss = rem // 1000
    ms = rem % 1000
    return f"{hh:02d}:{mm:02d}:{ss:02d},{ms:03d}"


def build_synced_srt(scene_timings: list[tuple[str, float, float]]) -> None:
    """Generate subtitles.srt dynamically locked to exact measured voice-over durations per scene."""
    entries: list[str] = []
    idx = 1
    for sc, start_t, speech_dur in scene_timings:
        raw = (NARRATION_DIR / f"{sc}.txt").read_text(encoding="utf-8").strip()
        # Split into crisp caption chunks (paragraphs or sentences <= ~22 words)
        paragraphs = [p.strip() for p in re.split(r"\n\s*\n", raw) if p.strip()]
        chunks: list[str] = []
        for para in paragraphs:
            sents = [s.strip() for s in re.split(r"(?<=[.!?])\s+", para) if s.strip()]
            buf = ""
            for s in sents:
                if buf and len((buf + " " + s).split()) > 24:
                    chunks.append(buf)
                    buf = s
                else:
                    buf = f"{buf} {s}".strip() if buf else s
            if buf:
                chunks.append(buf)

        total_words = sum(max(1, len(c.split())) for c in chunks) or 1
        cur = start_t + 0.12
        usable = max(0.5, speech_dur - 0.20)
        for c in chunks:
            w = max(1, len(c.split()))
            dur = usable * (w / total_words)
            end_c = cur + max(0.8, dur - 0.08)
            entries.append(f"{idx}\n{fmt_srt_ts(cur)} --> {fmt_srt_ts(end_c)}\n{c}\n")
            idx += 1
            cur += dur

    srt_content = "\n".join(entries)
    (DEMO_DIR / "subtitles.srt").write_text(srt_content, encoding="utf-8")
    (ROOT_DIR / "subtitles.srt").write_text(srt_content, encoding="utf-8")


def ffprobe_duration(media_path: Path) -> float:
    out = subprocess.check_output(
        [
            "ffprobe",
            "-v",
            "error",
            "-show_entries",
            "format=duration",
            "-of",
            "default=noprint_wrappers=1:nokey=1",
            str(media_path),
        ],
        text=True,
    ).strip()
    return float(out)


X264_OPTS = [
    "-c:v", "libx264",
    "-preset", "faster",
    "-crf", "18",
    "-threads", "2",
    "-x264-params", "threads=2:lookahead-threads=1:rc-lookahead=12",
]


def run_ffmpeg(args: list[str]) -> None:
    subprocess.run(["ffmpeg", "-y", "-hide_banner", "-loglevel", "warning", *args], check=True, cwd=str(DEMO_DIR))


def main() -> None:
    BUILD_DIR.mkdir(parents=True, exist_ok=True)
    ASSETS_DIR.mkdir(parents=True, exist_ok=True)

    # 1. Verify inputs before starting render
    missing = []
    for sc in SCENES:
        if not (AUDIO_DIR / f"{sc}.mp3").exists():
            missing.append(f"audio/{sc}.mp3")
        if not (REC_DIR / f"{sc}.webm").exists():
            missing.append(f"recordings/{sc}.webm")
    if missing:
        sys.exit(
            "Missing required media before assembly:\n  - "
            + "\n  - ".join(missing)
            + "\nRun Playwright recording (`node run_all_scenes.mjs`) and `python generate_voiceover.py` first."
        )

    # 2. Generate Intro & Outro cards (1920x1080, orange on black)
    print("[1/5] Rendering Intro & Outro title cards...")
    subprocess.run([sys.executable, str(DEMO_DIR / "generate_cards.py")], check=True)

    intro_mp4 = BUILD_DIR / "intro_card.mp4"
    outro_mp4 = BUILD_DIR / "outro_card.mp4"
    run_ffmpeg([
        "-loop", "1", "-i", str(ASSETS_DIR / "intro_card.png"), "-t", "4.5",
        "-vf", "fps=30,scale=1920:1080,fade=t=in:st=0:d=0.6,fade=t=out:st=4.0:d=0.5,format=yuv420p",
        *X264_OPTS, str(intro_mp4),
    ])
    run_ffmpeg([
        "-loop", "1", "-i", str(ASSETS_DIR / "outro_card.png"), "-t", "9.0",
        "-vf", "fps=30,scale=1920:1080,fade=t=in:st=0:d=0.6,fade=t=out:st=8.0:d=1.0,format=yuv420p",
        *X264_OPTS, str(outro_mp4),
    ])

    # 3. Sync each scene's video PTS cleanly to match its voice-over track
    print("[2/5] Syncing each scene video to narration duration...")
    synced_parts: list[Path] = []
    scene_timings: list[tuple[str, float, float]] = []
    cum_t = 0.0
    for sc in SCENES:
        a_file = AUDIO_DIR / f"{sc}.mp3"
        v_file = REC_DIR / f"{sc}.webm"
        raw_speech = ffprobe_duration(a_file)
        a_dur = raw_speech + 0.35
        v_dur = ffprobe_duration(v_file)
        scene_timings.append((sc, cum_t, raw_speech))

        video_target = a_dur
        if sc == "scene1_hook":
            video_target = max(2.5, a_dur - 4.5)
        elif sc == "scene6_closing":
            video_target = max(2.0, a_dur - 9.0)

        pts_scale = video_target / max(v_dur, 0.1)
        sc_vid = BUILD_DIR / f"{sc}_vid.mp4"
        run_ffmpeg([
            "-i", str(v_file),
            "-vf", f"setpts={pts_scale:.6f}*PTS,fps=30,scale=1920:1080,format=yuv420p",
            "-an", *X264_OPTS, str(sc_vid),
        ])

        sc_full_vid = BUILD_DIR / f"{sc}_full_vid.mp4"
        if sc == "scene1_hook":
            run_ffmpeg([
                "-i", str(intro_mp4), "-i", str(sc_vid),
                "-filter_complex", "[0:v][1:v]concat=n=2:v=1:a=0[v]",
                "-map", "[v]", *X264_OPTS, str(sc_full_vid),
            ])
        elif sc == "scene6_closing":
            run_ffmpeg([
                "-i", str(sc_vid), "-i", str(outro_mp4),
                "-filter_complex", "[0:v][1:v]concat=n=2:v=1:a=0[v]",
                "-map", "[v]", *X264_OPTS, str(sc_full_vid),
            ])
        else:
            sc_full_vid = sc_vid

        out_mux = BUILD_DIR / f"{sc}_synced.mp4"
        run_ffmpeg([
            "-i", str(sc_full_vid), "-i", str(a_file),
            "-af", "apad", "-shortest",
            "-c:v", "copy", "-c:a", "aac", "-b:a", "192k", "-ar", "48000", str(out_mux),
        ])
        actual_seg_dur = ffprobe_duration(out_mux)
        cum_t += actual_seg_dur
        synced_parts.append(out_mux)
        print(f"  -> {sc}: seg={actual_seg_dur:.2f}s | video_scale={pts_scale:.3f}x")

    build_synced_srt(scene_timings)

    # 4. Concatenate all scenes
    print("[3/5] Joining all 6 scenes...")
    concat_file = BUILD_DIR / "concat.txt"
    concat_file.write_text("\n".join(f"file '{p.name}'" for p in synced_parts), encoding="utf-8")
    joined_mp4 = BUILD_DIR / "joined_voice.mp4"
    run_ffmpeg(["-f", "concat", "-safe", "0", "-i", str(concat_file), "-c", "copy", str(joined_mp4)])

    total_dur = ffprobe_duration(joined_mp4)

    # 5. Prepare BGM at -20 dB
    print("[4/5] Mixing soft background music (-20 dB) + burning subtitles...")
    user_bgm = AUDIO_DIR / "bgm.mp3"
    if user_bgm.exists():
        bgm_src = user_bgm
    else:
        bgm_src = BUILD_DIR / "ambient_bgm.m4a"
        fade_out_st = max(1.0, total_dur - 3.0)
        run_ffmpeg([
            "-f", "lavfi", "-i", "sine=frequency=110:sample_rate=48000",
            "-f", "lavfi", "-i", "sine=frequency=164.81:sample_rate=48000",
            "-f", "lavfi", "-i", "sine=frequency=220:sample_rate=48000",
            "-filter_complex",
            f"[0:a][1:a][2:a]amix=inputs=3:weights=1 0.6 0.4,lowpass=f=420,afade=t=in:st=0:d=2,afade=t=out:st={fade_out_st:.2f}:d=3[a]",
            "-map", "[a]", "-t", f"{total_dur:.2f}", "-c:a", "aac", str(bgm_src),
        ])

    # Burn subtitles cleanly (escape path separators for ffmpeg subtitles filter)
    final_mp4 = ROOT_DIR / "demo_autoget.mp4"
    sub_style = (
        "FontName=Science Gothic,FontSize=18,PrimaryColour=&H00FFFFFF,"
        "OutlineColour=&H00000000,BackColour=&H88000000,BorderStyle=4,Outline=1,MarginV=34"
    )
    run_ffmpeg([
        "-i", str(joined_mp4),
        "-stream_loop", "-1", "-i", str(bgm_src),
        "-filter_complex",
        f"[1:a]volume=-20dB,atrim=duration={total_dur:.2f}[bgm];"
        f"[0:a][bgm]amix=inputs=2:duration=first:dropout_transition=2[aout];"
        f"[0:v]subtitles=subtitles.srt:force_style='{sub_style}'[vout]",
        "-map", "[vout]", "-map", "[aout]",
        *X264_OPTS, "-r", "30", "-pix_fmt", "yuv420p",
        "-c:a", "aac", "-b:a", "192k", "-movflags", "+faststart",
        str(final_mp4),
    ])

    shutil.copyfile(DEMO_DIR / "subtitles.srt", ROOT_DIR / "subtitles.srt")
    final_dur = ffprobe_duration(final_mp4)
    print(f"[5/5] Complete! Duration: {final_dur:.2f}s -> {final_mp4} & {ROOT_DIR / 'subtitles.srt'}")


if __name__ == "__main__":
    main()
