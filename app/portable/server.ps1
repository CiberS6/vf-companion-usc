# Serves the "app" folder to this computer only. It cannot be reached from the network.
$ErrorActionPreference = 'Stop'
$Host.UI.RawUI.WindowTitle = 'VF Companion for USC'
$url = 'http://localhost:5174/'
$root = [IO.Path]::GetFullPath((Join-Path $PSScriptRoot 'app')) + '\'
$types = @{ '.html' = 'text/html; charset=utf-8'; '.js' = 'text/javascript; charset=utf-8'; '.css' = 'text/css; charset=utf-8'; '.json' = 'application/json; charset=utf-8'
  '.webmanifest' = 'application/manifest+json'; '.svg' = 'image/svg+xml'; '.png' = 'image/png'; '.woff2' = 'font/woff2' }
# The maps.db the player chose. It is only read here, never written.
$saved = Join-Path $PSScriptRoot 'maps-path.txt'
$maps = $null
if (Test-Path -LiteralPath $saved) { $maps = [IO.File]::ReadAllText($saved).Trim() }
# Inside a USC folder there is nothing to choose.
$nearby = [IO.Path]::GetFullPath((Join-Path $PSScriptRoot "..\maps.db"))
if (-not $maps -and (Test-Path -LiteralPath (Join-Path $PSScriptRoot "..\usc-game.exe"))) { $maps = $nearby }
# What the USC skin shows. The app sends it, and the skin asks for it.
$skin = ''
$skinVersion = $null
# Hash of the chart the player wants to go to. The skin asks for it once a second in song select.
$pick = $null
$pickAt = [DateTime]::MinValue

function Send-Bytes($response, [byte[]]$bytes, $type) {
  $response.ContentType = $type
  $response.Headers['Cache-Control'] = 'no-store'
  $response.ContentLength64 = $bytes.Length
  $response.OutputStream.Write($bytes, 0, $bytes.Length)
}
function Send-Text($response, $text, $type) { Send-Bytes $response ([Text.Encoding]::UTF8.GetBytes($text)) $type }
function Get-ChangedAt { ([DateTimeOffset][IO.File]::GetLastWriteTimeUtc($maps)).ToUnixTimeMilliseconds() }
# USC keeps this file next to maps.db while it is writing.
function Test-Busy { [IO.File]::Exists("$maps-journal") }
function Read-Maps {
  if (-not $maps -or -not [IO.File]::Exists($maps) -or (Test-Busy)) { return $null }
  $at = Get-ChangedAt
  $stream = New-Object IO.FileStream($maps, [IO.FileMode]::Open, [IO.FileAccess]::Read, [IO.FileShare]'ReadWrite, Delete')
  try {
    $memory = New-Object IO.MemoryStream
    $stream.CopyTo($memory)
  } finally { $stream.Dispose() }
  if ((Test-Busy) -or $at -ne (Get-ChangedAt)) { return $null }
  return @{ at = $at; bytes = $memory.ToArray() }
}
function Select-Maps {
  Add-Type -AssemblyName System.Windows.Forms
  $owner = New-Object Windows.Forms.Form -Property @{ TopMost = $true; ShowInTaskbar = $false; Opacity = 0; StartPosition = 'CenterScreen' }
  $dialog = New-Object Windows.Forms.OpenFileDialog -Property @{ Title = 'Choose the maps.db in your USC folder'; Filter = 'USC scores (maps.db)|*.db'; FileName = 'maps.db' }
  if ($maps -and [IO.File]::Exists($maps)) { $dialog.InitialDirectory = [IO.Path]::GetDirectoryName($maps) }
  try {
    $owner.Show(); $owner.Activate()
    if ($dialog.ShowDialog($owner) -eq 'OK') { return $dialog.FileName }
  } finally { $dialog.Dispose(); $owner.Dispose() }
  return $null
}

$listener = New-Object Net.HttpListener
$listener.Prefixes.Add($url)
try { $listener.Start() } catch {
  Write-Host "Could not start on $url - the app may already be open in another window." -ForegroundColor Yellow
  Write-Host $_.Exception.Message
  exit 1
}
Write-Host "VF Companion is running: $url"
Write-Host 'Keep this window open. Close it to stop the app.'
if (-not $env:VF_NO_BROWSER) { Start-Process $url }
while ($listener.IsListening) {
  $context = $listener.GetContext()
  $response = $context.Response
  try {
    $path = [Uri]::UnescapeDataString($context.Request.Url.AbsolutePath).TrimStart('/')
    if (-not $path) { $path = 'index.html' }
    $method = $context.Request.HttpMethod
    if ($path.StartsWith('usc/')) {
      # Other websites cannot read the scores or change anything. The USC skin sends no Origin.
      $origin = $context.Request.Headers['Origin']
      $site = $context.Request.Headers['Sec-Fetch-Site']
      if (($origin -and $origin -ne $url.TrimEnd('/')) -or ($site -and $site -notin 'same-origin', 'none')) { $response.StatusCode = 403; continue }
      switch ("$method $path") {
        'GET usc/status' {
          if ($pick -and ([DateTime]::UtcNow - $pickAt).TotalMinutes -gt 5) { $pick = $null }
          $info = $null
          if ($maps -and [IO.File]::Exists($maps)) { $info = @{ at = (Get-ChangedAt); busy = (Test-Busy) } }
          Send-Text $response (@{ app = 'vf-companion-usc'; maps = $info; skin = $skinVersion; pick = $pick } | ConvertTo-Json -Compress) 'application/json; charset=utf-8'
        }
        'GET usc/maps.db' {
          $read = Read-Maps
          if ($read) { $response.Headers['X-Changed-At'] = [string]$read.at; Send-Bytes $response $read.bytes 'application/octet-stream' } else { $response.StatusCode = 503 }
        }
        'POST usc/choose' {
          $chosen = Select-Maps
          if ($chosen) { $maps = $chosen; [IO.File]::WriteAllText($saved, $chosen); $response.StatusCode = 204 } else { $response.StatusCode = 409 }
        }
        'POST usc/forget' { $maps = $null; $skin = ''; $skinVersion = $null; if (Test-Path -LiteralPath $saved) { Remove-Item -LiteralPath $saved }; $response.StatusCode = 204 }
        'POST usc/pick' {
          $body = (New-Object IO.StreamReader($context.Request.InputStream, [Text.Encoding]::UTF8)).ReadToEnd()
          if ($body -match '^([0-9a-f]{40})?$') { $pick = $(if ($body) { $body } else { $null }); $pickAt = [DateTime]::UtcNow; $response.StatusCode = 204 } else { $response.StatusCode = 400 }
        }
        'GET usc/pick' {
          if ($pick -and ([DateTime]::UtcNow - $pickAt).TotalMinutes -le 5) { Send-Text $response $pick 'text/plain; charset=utf-8' } else { $response.StatusCode = 204 }
          $pick = $null
        }
        'POST usc/skin' {
          $reader = New-Object IO.StreamReader($context.Request.InputStream, [Text.Encoding]::UTF8)
          $body = $reader.ReadToEnd()
          if ($body -match '^VF3 (\S+) ') { $skin = $body; $skinVersion = $Matches[1]; $response.StatusCode = 204 } else { $response.StatusCode = 400 }
        }
        'GET usc/skin' {
          if (-not $skinVersion -or $context.Request.QueryString['since'] -eq $skinVersion) { $response.StatusCode = 204 } else { Send-Text $response $skin 'text/plain; charset=utf-8' }
        }
        default { $response.StatusCode = 404 }
      }
      continue
    }
    $file = [IO.Path]::GetFullPath((Join-Path $root $path))
    if ($file.StartsWith($root, [StringComparison]::OrdinalIgnoreCase) -and [IO.File]::Exists($file)) {
      $bytes = [IO.File]::ReadAllBytes($file)
      $type = $types[[IO.Path]::GetExtension($file).ToLowerInvariant()]
      $response.ContentType = $(if ($type) { $type } else { 'application/octet-stream' })
      $response.Headers['Cache-Control'] = 'no-cache'
      $response.ContentLength64 = $bytes.Length
      if ($context.Request.HttpMethod -ne 'HEAD') { $response.OutputStream.Write($bytes, 0, $bytes.Length) }
    } else { $response.StatusCode = 404 }
  } catch { try { $response.StatusCode = 500 } catch {} }
  finally { try { $response.Close() } catch {} }
}
