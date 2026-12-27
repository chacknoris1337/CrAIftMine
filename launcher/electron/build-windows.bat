@echo off
rem CrAIftMine Launcher (Electron) - build a Windows .exe (NSIS installer + portable).
setlocal
cd /d "%~dp0"

where npm >nul 2>nul
if errorlevel 1 (
  echo Node.js / npm not found. Install Node.js LTS from https://nodejs.org
  pause
  exit /b 1
)

if not exist "node_modules" (
  echo Installing launcher dependencies...
  call npm install
  if errorlevel 1 goto fail
)

call npm run dist
if errorlevel 1 goto fail

echo.
echo Done. Look in launcher\electron\dist
pause
exit /b 0

:fail
echo.
echo Build failed. Check the messages above.
pause
exit /b 1
