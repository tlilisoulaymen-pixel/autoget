# Launch AUTOGEt Backend (FastAPI :8000) and Frontend (Vite :5173)
$ErrorActionPreference = "Stop"
$Root = Split-Path -Parent $MyInvocation.MyCommand.Path

Write-Host "Starting AUTOGEt FastAPI Backend on http://127.0.0.1:8000 ..." -ForegroundColor Cyan
Start-Process powershell -ArgumentList "-NoExit", "-Command", "Set-Location '$Root'; python -m uvicorn backend.main:app --host 127.0.0.1 --port 8000"

Write-Host "Starting AUTOGEt Vite Frontend on http://localhost:5173 ..." -ForegroundColor Cyan
Start-Process powershell -ArgumentList "-NoExit", "-Command", "Set-Location '$Root\frontend'; npm run dev"

Write-Host "AUTOGEt is launching -> Open http://localhost:5173 in your browser." -ForegroundColor Green
