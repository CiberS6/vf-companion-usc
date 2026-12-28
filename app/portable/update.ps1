# Installs the newest version from the project's own GitHub page. Opened by the Update button of the app.
# It is also inside vf-companion-usc-updater.bat, for versions without that button: -From is the folder of that file.
param([int]$Server = 0, [string]$From = '')
$ErrorActionPreference = 'Stop'
$ProgressPreference = 'SilentlyContinue'
$Host.UI.RawUI.WindowTitle = 'VF Companion - update'
$repo = 'CiberS6/vf-companion-usc'
$mark = 'vf-companion-version.txt'
$game = $null
if (-not $From) { $game = [IO.Path]::GetFullPath((Join-Path $PSScriptRoot '..')) } else {
  $From = [IO.Path]::GetFullPath($From).TrimEnd('\')
  foreach ($place in $From, "$From MAXXIVE", (Split-Path $From)) { if (-not $game -and $place -and (Test-Path -LiteralPath "$place\$mark")) { $game = $place } }
}
$work = Join-Path ([IO.Path]::GetTempPath()) "vf-companion-update-$PID"

function Get-Game { if (-not $game) { return }; Get-Process -Name 'usc-game' -ErrorAction SilentlyContinue | Where-Object { -not $_.Path -or (Split-Path $_.Path) -eq $game } }

try {
  $current = $(if ($game) { [version]([IO.File]::ReadAllText("$game\$mark").Trim()) } else { [version]'0.0.0' })
  [Net.ServicePointManager]::SecurityProtocol = [Net.ServicePointManager]::SecurityProtocol -bor [Net.SecurityProtocolType]::Tls12
  Write-Host 'Looking for the new version...'
  $release = Invoke-RestMethod "https://api.github.com/repos/$repo/releases/latest" -Headers @{ 'User-Agent' = 'vf-companion' }
  $latest = [version]($release.tag_name -replace '^v')
  if ($latest -le $current) { Write-Host "You already have the newest version ($current)."; Start-Sleep 4; exit 0 }
  $name = "vf-companion-usc-setup-$latest"
  $file = $release.assets | Where-Object { $_.name -eq "$name.zip" } | Select-Object -First 1
  if (-not $file -or $file.digest -notmatch '^sha256:([0-9a-f]{64})$') { throw 'The new version has no setup file yet.' }
  $sum = $Matches[1]
  if (-not $file.browser_download_url.StartsWith("https://github.com/$repo/releases/download/")) { throw 'The download address is not the expected one.' }

  New-Item -ItemType Directory -Force $work | Out-Null
  Write-Host "Downloading $latest ($([Math]::Round($file.size / 1MB)) MB)..."
  Invoke-WebRequest $file.browser_download_url -OutFile "$work\setup.zip" -UseBasicParsing
  if ((Get-FileHash "$work\setup.zip" -Algorithm SHA256).Hash -ne $sum) { throw 'The download is damaged. Nothing was installed.' }
  Add-Type -AssemblyName System.IO.Compression.FileSystem
  [IO.Compression.ZipFile]::ExtractToDirectory("$work\setup.zip", $work)

  $open = [bool](Get-Game)
  if ($open) {
    Write-Host ''
    Write-Host 'Ready. Close USC and the update installs by itself.' -ForegroundColor Yellow
    while (Get-Game) { Start-Sleep 1 }
    Start-Sleep 1
  }
  # Without a known folder, the setup asks for it
  $folder = $(if ($game) { @('-Usc', $game, '-Quiet') } else { @() })
  & powershell.exe -NoProfile -ExecutionPolicy Bypass -File "$work\$name\setup.ps1" @folder
  if ($LASTEXITCODE) { throw 'The setup did not finish.' }

  # The old program still has the old version in memory
  if ($Server) { Get-Process -Id $Server -ErrorAction SilentlyContinue | Where-Object { $_.ProcessName -eq 'powershell' } | Stop-Process }
  if ($From) {
    if ($game) {
      Get-CimInstance Win32_Process -Filter "Name='powershell.exe'" | Where-Object { $_.CommandLine -and $_.CommandLine.Contains("$game\companion\server.ps1") } | ForEach-Object { Stop-Process -Id $_.ProcessId }
      if ($open) { Start-Process "$game\usc-game.exe" -WorkingDirectory $game }
    }
    Read-Host 'Finished. From now on, the app shows an Update button. Press Enter to close' | Out-Null
    exit 0
  }
  # The page that asked for this is still open: it finds the new program by itself
  $env:VF_NO_BROWSER = '1'
  if ($open) { Start-Process "$game\usc-game.exe" -WorkingDirectory $game } else { Start-Process "$game\companion\start.bat" -WorkingDirectory "$game\companion" }
  Start-Sleep 3
} catch {
  Write-Host ''
  Write-Host "The update stopped: $($_.Exception.Message)" -ForegroundColor Red
  Write-Host "You can install it by hand: https://github.com/$repo/releases"
  Read-Host 'Press Enter to close' | Out-Null
  exit 1
} finally {
  if (Test-Path -LiteralPath $work) { Remove-Item -Recurse -Force -LiteralPath $work }
}
