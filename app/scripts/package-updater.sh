#!/usr/bin/env bash
# Makes release/vf-companion-usc-updater.bat: one small file that updates versions without the Update button.
# It is portable/update.ps1 with a few lines in front, and it always looks for the newest release: it does not change with each version.
set -euo pipefail
cd "$(dirname "$0")/.."
out=release/vf-companion-usc-updater.bat
if LC_ALL=C grep -n '[^ -~]' <(tr -d '\r\t' < portable/update.ps1); then echo "Only plain letters work inside a .bat"; exit 1; fi
{
  cat <<'B'
@echo off
title VF Companion for USC - updater
set "VF_FILE=%~f0"
powershell -NoProfile -ExecutionPolicy Bypass -Command "$t = [IO.File]::ReadAllText($env:VF_FILE); $mark = '#POWER' + 'SHELL#'; & ([scriptblock]::Create($t.Substring($t.IndexOf($mark) + $mark.Length))) -From (Split-Path $env:VF_FILE)"
exit /b %errorlevel%
#POWERSHELL#
B
  tr -d '\r' < portable/update.ps1
} | sed 's/$/\r/' > "$out"
ls -la "$out"
