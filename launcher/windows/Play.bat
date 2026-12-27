@echo off
rem CrAIftMine - Windows launcher without installation.
rem Opens launcher.ps1 with a simple menu of game versions.
setlocal
cd /d "%~dp0"

where powershell >nul 2>nul
if errorlevel 1 (
  echo PowerShell was not found on this system.
  echo Open launcher\ui\index.html in your browser instead.
  pause
  exit /b 1
)

powershell -NoProfile -ExecutionPolicy Bypass -File "%~dp0launcher.ps1"
if errorlevel 1 pause
exit /b 0
