# Lets phones on the same home network reach VF Companion. The app opens this once, and Windows asks for permission.
# To undo it: phone.ps1 -Remove
param([string]$Sid = '', [switch]$Remove)
if (-not $Sid) {
  $me = [Security.Principal.WindowsIdentity]::GetCurrent().User.Value
  $undo = $(if ($Remove) { ' -Remove' } else { '' })
  try {
    $admin = Start-Process powershell.exe -Verb RunAs -Wait -PassThru -WindowStyle Hidden -ArgumentList "-NoProfile -ExecutionPolicy Bypass -File `"$PSCommandPath`" -Sid $me$undo"
    exit $admin.ExitCode
  } catch { exit 2 } # the player said no
}
if ($Sid -notmatch '^S-[0-9-]+$') { exit 3 }
$rule = 'VFCompanionPhone'
$address = 'http://+:5174/'
Remove-NetFirewallRule -Name $rule -ErrorAction SilentlyContinue
& "$env:SystemRoot\System32\netsh.exe" http delete urlacl "url=$address" | Out-Null
if ($Remove) { exit 0 }
& "$env:SystemRoot\System32\netsh.exe" http add urlacl "url=$address" "sddl=D:(A;;GX;;;$Sid)" | Out-Null
if ($LASTEXITCODE) { exit 3 }
try {
  # Windows often marks a home Wi-Fi as public, so every profile counts, but only for devices on the same network.
  New-NetFirewallRule -Name $rule -DisplayName 'VF Companion (phone)' -Direction Inbound -Action Allow -Protocol TCP -LocalPort 5174 -RemoteAddress LocalSubnet -Profile Any -ErrorAction Stop | Out-Null
} catch { exit 3 }
exit 0
