# Serves the "app" folder to this computer. Phones on the home network can only reach it after the player turns that on,
# and only with the code shown in the app.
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
# Only a game made by the setup can be updated by the app.
$versionFile = Join-Path $PSScriptRoot '..\vf-companion-version.txt'
$version = $null
if (Test-Path -LiteralPath $versionFile) { $version = [IO.File]::ReadAllText($versionFile).Trim() }
$updater = $null
# What the USC skin shows. The app sends it, and the skin asks for it.
$skin = ''
$skinVersion = $null
# Hash of the chart the player wants to go to. The skin asks for it once a second in song select.
$pick = $null
$pickAt = [DateTime]::MinValue

# Phones: phone.json keeps the ones already accepted (only a hash of their key), shared.json what the player did in the app.
$phoneFile = Join-Path $PSScriptRoot 'phone.json'
$phone = @{ on = $false; ready = $false; keys = @() }
if (Test-Path -LiteralPath $phoneFile) {
  try { $kept = [IO.File]::ReadAllText($phoneFile) | ConvertFrom-Json; $phone = @{ on = [bool]$kept.on; ready = [bool]$kept.ready; keys = @($kept.keys | Where-Object { $_ }) } } catch {}
}
$phoneSetup = $null
$phoneProblem = $null
$invite = $null
$everywhere = 'http://+:5174/'
$private = '^(10\.|192\.168\.|172\.(1[6-9]|2[0-9]|3[01])\.)'
$deskAt = [DateTime]::MinValue
$sharedFile = Join-Path $PSScriptRoot 'shared.json'
$shared = ''
[long]$sharedRev = 0
if (Test-Path -LiteralPath $sharedFile) {
  $kept = [IO.File]::ReadAllText($sharedFile)
  $cut = $kept.IndexOf("`n")
  if ($cut -gt 0 -and [long]::TryParse($kept.Substring(0, $cut), [ref]$sharedRev)) { $shared = $kept.Substring($cut + 1) }
}

function Send-Bytes($response, [byte[]]$bytes, $type, $cache = 'no-store') {
  $response.ContentType = $type
  $response.Headers['Cache-Control'] = $cache
  # Does not wait: a phone that leaves the Wi-Fi must not stop the game and the computer
  $script:sent = $true
  $response.Close($bytes, $false)
}
function Read-Body($request, $max) {
  if ($request.ContentLength64 -lt 0 -or $request.ContentLength64 -gt $max) { return $null }
  return (New-Object IO.StreamReader($request.InputStream, [Text.Encoding]::UTF8)).ReadToEnd()
}
function New-Key($size) {
  $bytes = New-Object byte[] $size
  $random = [Security.Cryptography.RandomNumberGenerator]::Create()
  $random.GetBytes($bytes); $random.Dispose()
  return $bytes
}
function Get-Hash($text) {
  $sha = [Security.Cryptography.SHA256]::Create()
  try { return [BitConverter]::ToString($sha.ComputeHash([Text.Encoding]::UTF8.GetBytes($text))).Replace('-', '') } finally { $sha.Dispose() }
}
function ConvertTo-Hex($bytes) { [BitConverter]::ToString($bytes).Replace('-', '').ToLowerInvariant() }
function Save-Phone { [IO.File]::WriteAllText($phoneFile, (ConvertTo-Json $phone -Compress)) }
function New-Invite {
  $number = [BitConverter]::ToUInt32((New-Key 4), 0) % 1000000
  $script:invite = @{ code = $number.ToString('000000'); key = (ConvertTo-Hex (New-Key 16)); until = [DateTime]::UtcNow.AddMinutes(10); tries = 5 }
}
function Get-Invite {
  if ($script:invite -and ($script:invite.tries -le 0 -or [DateTime]::UtcNow -gt $script:invite.until)) { $script:invite = $null }
  return $script:invite
}
function Open-Network {
  try { if (-not $listener.Prefixes.Contains($everywhere)) { $listener.Prefixes.Add($everywhere) }; return $true } catch { return $false }
}
# Home addresses of this computer. The ones with a router come first; VPNs do not count.
function Get-Addresses {
  $found = foreach ($card in [Net.NetworkInformation.NetworkInterface]::GetAllNetworkInterfaces()) {
    if ($card.OperationalStatus -ne 'Up') { continue }
    $ip = $card.GetIPProperties()
    $router = [bool]($ip.GatewayAddresses | Where-Object { $_.Address.AddressFamily -eq 'InterNetwork' -and $_.Address.ToString() -ne '0.0.0.0' })
    foreach ($a in $ip.UnicastAddresses) { if ($a.Address.ToString() -match $private) { [pscustomobject]@{ address = $a.Address.ToString(); router = $router } } }
  }
  $routed = @($found | Where-Object { $_.router })
  if ($routed.Count) { $found = $routed }
  return @($found | ForEach-Object { $_.address })
}
function Get-PhoneState {
  if ($script:phoneSetup -and $script:phoneSetup.HasExited) {
    $code = $script:phoneSetup.ExitCode
    $script:phoneSetup = $null
    if ($code -eq 0) { $phone.ready = $true }
    if ($code -eq 0 -and (Open-Network)) { $phone.on = $true; New-Invite } else { $script:phoneProblem = $(if ($code -eq 2) { 'refused' } else { 'failed' }) }
    Save-Phone
  }
  $state = $(if ($script:phoneSetup) { 'waiting' } elseif ($phone.on) { 'on' } elseif ($script:phoneProblem) { $script:phoneProblem } else { 'off' })
  $now = Get-Invite
  $result = @{ state = $state; phones = @($phone.keys).Count; addresses = @(); code = $null; key = $null }
  if ($state -eq 'on') { $result.addresses = @(Get-Addresses); if ($now) { $result.code = $now.code; $result.key = $now.key } }
  return $result | ConvertTo-Json -Compress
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
try { $listener.TimeoutManager.EntityBody = [TimeSpan]::FromSeconds(10); $listener.TimeoutManager.DrainEntityBody = [TimeSpan]::FromSeconds(10) } catch {}
if ($phone.on -and -not (Open-Network)) { $phone.on = $false; $phone.ready = $false }
Write-Host "VF Companion is running: $url"
Write-Host 'Keep this window open. Close it to stop the app.'
if (-not $env:VF_NO_BROWSER) { Start-Process $url }
while ($listener.IsListening) {
  $context = $listener.GetContext()
  $request = $context.Request
  $response = $context.Response
  $sent = $false
  try {
    $path = [Uri]::UnescapeDataString($context.Request.Url.AbsolutePath).TrimStart('/')
    if (-not $path) { $path = 'index.html' }
    $method = $request.HttpMethod
    # The computer itself always uses localhost. Anything else is a phone: only by a home address, never by a name.
    $hostName = $request.UserHostName
    $desk = $request.IsLocal -and $hostName -eq 'localhost:5174'
    if (-not $desk) {
      $here = $request.LocalEndPoint.Address
      $known = $hostName -match '^[0-9.]+:5174$' -and ([Net.IPAddress]::IsLoopback($here) -or $here.ToString() -match $private)
      if (-not $phone.on -or -not $known) { $response.StatusCode = 403; continue }
    }
    if ($path.StartsWith('usc/')) {
      # Other websites cannot read the scores or change anything. The USC skin sends no Origin.
      $origin = $context.Request.Headers['Origin']
      $site = $context.Request.Headers['Sec-Fetch-Site']
      if (($origin -and $origin -ne "http://$hostName") -or ($site -and $site -notin 'same-origin', 'none')) { $response.StatusCode = 403; continue }
      if (-not $desk) {
        if ("$method $path" -eq 'POST usc/pair') {
          # In a header, so nothing has to be read from a phone that is not accepted yet
          $secret = [string]$request.Headers['X-Phone-Code']
          $now = Get-Invite
          if (-not $now) { $response.StatusCode = 410 }
          elseif ($secret -ceq $now.code -or $secret -ceq $now.key) {
            $token = ConvertTo-Hex (New-Key 32)
            $phone.keys = @(@($phone.keys) + (Get-Hash $token) | Select-Object -Last 10)
            Save-Phone
            Send-Text $response $token 'text/plain; charset=utf-8'
          } else { $now.tries--; $response.StatusCode = 403 }
          continue
        }
        $token = [string]$request.Headers['X-Phone-Token']
        if (-not $token -or @($phone.keys) -notcontains (Get-Hash $token)) { $response.StatusCode = 401; continue }
        if ("$method $path" -notin 'GET usc/status', 'GET usc/maps.db', 'POST usc/pick', 'POST usc/skin', 'GET usc/shared', 'PUT usc/shared') { $response.StatusCode = 403; continue }
      }
      switch ("$method $path") {
        'GET usc/status' {
          if ($pick -and ([DateTime]::UtcNow - $pickAt).TotalMinutes -gt 5) { $pick = $null }
          if ($desk) { $deskAt = [DateTime]::UtcNow }
          $info = $null
          if ($maps -and [IO.File]::Exists($maps)) { $info = @{ at = (Get-ChangedAt); busy = (Test-Busy) } }
          Send-Text $response (@{ app = 'vf-companion-usc'; maps = $info; skin = $skinVersion; pick = $pick; version = $(if ($desk) { $version } else { $null })
            phone = -not $desk; deskOpen = ([DateTime]::UtcNow - $deskAt).TotalSeconds -lt 15; sharing = [bool]$phone.on } | ConvertTo-Json -Compress) 'application/json; charset=utf-8'
        }
        'GET usc/maps.db' {
          $read = Read-Maps
          if ($read) { $response.Headers['X-Changed-At'] = [string]$read.at; Send-Bytes $response $read.bytes 'application/octet-stream' } else { $response.StatusCode = 503 }
        }
        'POST usc/choose' {
          $chosen = Select-Maps
          if ($chosen) { $maps = $chosen; [IO.File]::WriteAllText($saved, $chosen); $response.StatusCode = 204 } else { $response.StatusCode = 409 }
        }
        'POST usc/update' {
          if (-not $version) { $response.StatusCode = 409; continue }
          if (-not $updater -or $updater.HasExited) {
            $updater = Start-Process powershell.exe -PassThru -ArgumentList "-NoProfile -ExecutionPolicy Bypass -File `"$PSScriptRoot\update.ps1`" -Server $PID"
          }
          $response.StatusCode = 204
        }
        'GET usc/phone' { Send-Text $response (Get-PhoneState) 'application/json; charset=utf-8' }
        'POST usc/phone/on' {
          $phoneProblem = $null
          if ($phone.on) { New-Invite }
          elseif ($phone.ready -and (Open-Network)) { $phone.on = $true; New-Invite; Save-Phone }
          elseif (-not $phoneSetup) {
            $phoneSetup = Start-Process powershell.exe -PassThru -WindowStyle Hidden -ArgumentList "-NoProfile -ExecutionPolicy Bypass -File `"$PSScriptRoot\phone.ps1`""
            $null = $phoneSetup.Handle # without this the exit code is lost
          }
          Send-Text $response (Get-PhoneState) 'application/json; charset=utf-8'
        }
        'POST usc/phone/off' {
          $phone.on = $false; $phone.keys = @(); $invite = $null
          $null = $listener.Prefixes.Remove($everywhere)
          Save-Phone
          $response.StatusCode = 204
        }
        # The same goals, favourites and sessions on every device. The number says which version each one has.
        'GET usc/shared' {
          if ($request.QueryString['rev'] -eq [string]$sharedRev) { $response.StatusCode = 204 } else { Send-Text $response "$sharedRev`n$shared" 'text/plain; charset=utf-8' }
        }
        'PUT usc/shared' {
          if ($request.QueryString['rev'] -ne [string]$sharedRev) { $response.StatusCode = 409; continue }
          $body = Read-Body $request 4MB
          if (-not $body -or -not $body.StartsWith('{"app":"vf-companion-usc"')) { $response.StatusCode = 400; continue }
          $shared = $body
          # Never a number used before, even if the file is lost
          $sharedRev = [Math]::Max([long]($sharedRev + 1), [long][DateTimeOffset]::UtcNow.ToUnixTimeMilliseconds())
          [IO.File]::WriteAllText($sharedFile, "$sharedRev`n$shared")
          Send-Text $response ([string]$sharedRev) 'text/plain; charset=utf-8'
        }
        'POST usc/forget' { $maps = $null; $skin = ''; $skinVersion = $null; if (Test-Path -LiteralPath $saved) { Remove-Item -LiteralPath $saved }; $response.StatusCode = 204 }
        'POST usc/pick' {
          $body = [string](Read-Body $request 100)
          if ($body -match '^([0-9a-f]{40})?$') { $pick = $(if ($body) { $body } else { $null }); $pickAt = [DateTime]::UtcNow; $response.StatusCode = 204 } else { $response.StatusCode = 400 }
        }
        'GET usc/pick' {
          if ($pick -and ([DateTime]::UtcNow - $pickAt).TotalMinutes -le 5) { Send-Text $response $pick 'text/plain; charset=utf-8' } else { $response.StatusCode = 204 }
          $pick = $null
        }
        'POST usc/skin' {
          $body = [string](Read-Body $request 8MB)
          if ($body -match '^VF4 (\S+) ') { $skin = $body; $skinVersion = $Matches[1]; $response.StatusCode = 204 } else { $response.StatusCode = 400 }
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
      if (-not $type) { $type = 'application/octet-stream' }
      if ($method -eq 'HEAD') { $response.ContentType = $type; $response.ContentLength64 = $bytes.Length } else { Send-Bytes $response $bytes $type 'no-cache' }
    } else { $response.StatusCode = 404 }
  } catch { try { $response.StatusCode = 500 } catch {} }
  finally { if (-not $sent) { try { $response.Close() } catch {} } }
}
