# Step 6 (Windows PowerShell): Assemble demo_autoget.mp4 with ffmpeg
$ErrorActionPreference = "Stop"
Set-Location -Path $PSScriptRoot
python assemble.py
