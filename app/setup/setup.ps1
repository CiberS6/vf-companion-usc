# Makes a copy of a USC folder with the modified USC, the skin and VF Companion. The original folder is only read.
# Run it again on that copy to update it: scores and settings stay.
param([string]$Usc, [switch]$Quiet)
$ErrorActionPreference = 'Stop'
$files = Join-Path $PSScriptRoot 'files'
$mark = 'vf-companion-version.txt'
$skinName = 'Nightfall-VF'

function Copy-Folder($from, $to, [string[]]$more) {
  & robocopy $from $to /E /R:1 /W:1 /NFL /NDL /NJH /NJS /NP @more | Out-Null
  if ($LASTEXITCODE -ge 8) { throw "Could not copy $from to $to" }
}
function Set-Option([string[]]$lines, $name, $value) {
  $line = "$name = `"$value`""
  $found = $false
  $out = foreach ($l in $lines) { if ($l -match "^\s*$name\s*=") { $found = $true; $line } else { $l } }
  if (-not $found) { $out = @($out) + $line }
  return $out
}

try {
  if (-not $Usc) {
    Write-Host 'Choose your USC folder (the one with usc-game.exe).'
    Add-Type -AssemblyName System.Windows.Forms
    $owner = New-Object Windows.Forms.Form -Property @{ TopMost = $true; ShowInTaskbar = $false; Opacity = 0; StartPosition = 'CenterScreen' }
    $dialog = New-Object Windows.Forms.OpenFileDialog -Property @{ Title = 'Choose usc-game.exe in your USC folder'; Filter = 'USC (usc-game.exe)|usc-game.exe' }
    $owner.Show(); $owner.Activate()
    $answer = $dialog.ShowDialog($owner)
    $owner.Dispose()
    if ($answer -ne 'OK') { Write-Host 'Nothing was changed.'; exit 1 }
    $Usc = Split-Path $dialog.FileName
  }
  $Usc = [IO.Path]::GetFullPath($Usc).TrimEnd('\')
  if (-not (Test-Path -LiteralPath "$Usc\usc-game.exe")) { throw "There is no usc-game.exe in $Usc" }
  if (-not (Split-Path $Usc)) { throw 'USC has to be inside a folder, not directly on the drive.' }

  $update = Test-Path -LiteralPath "$Usc\$mark"
  $game = if ($update) { $Usc } else { "$Usc MAXXIVE" }
  if (-not $update -and (Test-Path -LiteralPath $game)) {
    if (-not (Test-Path -LiteralPath "$game\$mark")) { throw "$game already exists and was not finished by this setup. Rename or delete it, then try again." }
    $update = $true
  }
  # Only the folders used here matter: an open game may still be writing its scores.
  foreach ($p in Get-Process -Name 'usc-game' -ErrorAction SilentlyContinue) {
    if (-not $p.Path -or (Split-Path $p.Path) -in $Usc, $game) { throw 'USC is open. Close it and try again.' }
  }

  if ($update) { Write-Host "Updating $game" } else {
    Write-Host "Copying your USC to $game"
    Write-Host 'Your songs are not copied: both games use the same songs folder.'
    $config = @()
    if (Test-Path -LiteralPath "$Usc\Main.cfg") { $config = [IO.File]::ReadAllLines("$Usc\Main.cfg") }
    $songs = 'songs'
    foreach ($l in $config) { if ($l -match '^\s*SongFolder\s*=\s*"?(.*?)"?\s*$') { $songs = $Matches[1] } }
    if (-not $songs) { $songs = 'songs' }
    $songs = [IO.Path]::GetFullPath([IO.Path]::Combine($Usc, $songs))
    Copy-Folder $Usc $game @('/XD', $songs, "$Usc\songs", "$Usc\crash_dumps", '/XF', "$Usc\updater.exe", "$Usc\log_usc-game.exe.txt")
    $config = Set-Option $config 'SongFolder' $songs
    $config = Set-Option $config 'Skin' $skinName
    # USC reads a Windows line end as part of the value
    [IO.File]::WriteAllText("$game\Main.cfg", (($config -join "`n") + "`n"))
  }

  # The names of the app's files change with each version
  if (Test-Path -LiteralPath "$game\companion\app") { Remove-Item -Recurse -Force -LiteralPath "$game\companion\app" }
  Copy-Folder $files $game @()
  # Written last: without it, the copy is not finished
  Copy-Item -LiteralPath "$PSScriptRoot\version.txt" "$game\$mark" -Force
  Write-Host ''
  Write-Host "Done. Open usc-game.exe in $game" -ForegroundColor Green
  Write-Host 'Your original USC was not changed. VF Companion opens with the game.'
  if (-not $Quiet) { Start-Process explorer.exe "/select,`"$game\usc-game.exe`"" }
  exit 0
} catch {
  Write-Host ''
  Write-Host "Setup stopped: $($_.Exception.Message)" -ForegroundColor Red
  exit 1
}
