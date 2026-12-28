# Puts the built app and its small server in release/vf-companion-usc-<version>.zip. Run it with "npm run package".
$ErrorActionPreference = 'Stop'
$root = Split-Path $PSScriptRoot
$version = (Get-Content -Raw -Encoding UTF8 "$root\package.json" | ConvertFrom-Json).version
$release = "$root\release"
$name = "vf-companion-usc-$version"
$folder = "$release\$name"
if (Test-Path $folder) { Remove-Item -Recurse -Force $folder }
New-Item -ItemType Directory -Force $folder | Out-Null
Copy-Item "$root\portable\*" $folder
Copy-Item -Recurse "$root\dist" "$folder\app"
& "$env:SystemRoot\System32\tar.exe" -a -c -f "$release\$name.zip" -C $release $name
if ($LASTEXITCODE) { throw 'Could not make the zip' }
Write-Host "$release\$name.zip"
