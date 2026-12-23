@echo off
cd /d "%~dp0"
node -e "process.exit(Number(process.versions.node.split('.')[0]) >= 24 ? 0 : 1)"
if errorlevel 1 (
  echo Please install Node.js 24 or newer.
  pause
  exit /b 1
)
echo Open http://127.0.0.1:38128/ in your browser. Press Ctrl+C to stop.
node server.mjs
pause
