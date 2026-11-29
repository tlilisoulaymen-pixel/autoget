#!/usr/bin/env bash
# Step 6: Assemble demo_autoget.mp4 with ffmpeg (1080p, 30fps, H.264)
set -euo pipefail
cd "$(dirname "$0")"
python assemble.py
