@echo off
title VF Companion for USC - setup
if not exist "%~dp0files\usc-game.exe" (
  echo Extract the whole zip to a folder first, then open setup.bat again.
  pause
  exit /b 1
)
powershell -NoProfile -ExecutionPolicy Bypass -File "%~dp0setup.ps1" %*
if not "%~1"=="" exit /b %errorlevel%
pause
