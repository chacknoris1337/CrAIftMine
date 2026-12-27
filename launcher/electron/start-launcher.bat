@echo off
rem CrAIftMine Launcher (Electron) - run in development mode.
setlocal
cd /d "%~dp0"

where npm >nul 2>nul
if errorlevel 1 (
  echo Node.js / npm not found. Install Node.js LTS from https://nodejs.org
  pause
  exit /b 1
)

if not exist "node_modules" (
  echo First run: installing launcher dependencies...
  call npm install
  if errorlevel 1 goto fail
)

call npm start
exit /b 0

:fail
echo.
echo npm install failed. Check the network connection and try again.
pause
exit /b 1
