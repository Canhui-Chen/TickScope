@echo off
setlocal
cd /d "%~dp0"
where node >nul 2>&1 || (echo Node.js 24 required & pause & exit /b 1)
if not exist node_modules\ws (
 call npm ci
 if errorlevel 1 (pause & exit /b 1)
)
if not exist dist\index.html (
 call npm run build
 if errorlevel 1 (pause & exit /b 1)
)
powershell.exe -NoProfile -Command "try {if((Invoke-WebRequest -UseBasicParsing 'http://127.0.0.1:8788/' -TimeoutSec 2).Content -match 'TickScope'){exit 0}}catch{}; exit 1"
if not errorlevel 1 (
 start "" "http://127.0.0.1:8788/#ib=7496"
 exit /b
)
set TICKSCOPE_OPEN=1
node server.mjs
if errorlevel 1 pause
