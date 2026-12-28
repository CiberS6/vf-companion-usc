# Abre o jogo da cópia (ou usa o que já abri, por id), envia teclas e guarda uma imagem só da janela dele
param([string]$Out, [int]$Id = 0, [string]$GameArgs = '', [string]$Keys = '', [int]$Wait = 6, [switch]$Close, [string]$Exe = 'usc-game.exe')
Add-Type -AssemblyName System.Drawing, System.Windows.Forms
Add-Type @'
using System; using System.Runtime.InteropServices;
public static class W {
  [DllImport("user32.dll")] public static extern bool SetProcessDPIAware();
  [DllImport("user32.dll")] public static extern bool PrintWindow(IntPtr h, IntPtr dc, uint f);
  [DllImport("user32.dll")] public static extern bool GetClientRect(IntPtr h, out R r);
  [DllImport("user32.dll")] public static extern bool PostMessage(IntPtr h, uint m, IntPtr w, IntPtr l);
  [DllImport("user32.dll")] public static extern uint MapVirtualKey(uint c, uint t);
  public struct R { public int L, T, Ri, B; } }
'@
[void][W]::SetProcessDPIAware()
$game = (Resolve-Path "$PSScriptRoot\..\game").Path
if ($Id) { $p = Get-Process -Id $Id } else {
  $o = @{ FilePath = "$game\$Exe"; WorkingDirectory = $game; PassThru = $true }
  if ($GameArgs) { $o.ArgumentList = $GameArgs }
  $p = Start-Process @o
  for ($i = 0; $i -lt 40 -and -not $p.MainWindowHandle -and -not $p.HasExited; $i++) { Start-Sleep -Milliseconds 250; $p.Refresh() }
}
if ($p.HasExited) { "saiu com $($p.ExitCode)"; exit 1 }
$h = $p.MainWindowHandle; if (-not $Id) { Start-Sleep -Seconds 5; $p.Refresh(); $h = $p.MainWindowHandle }
foreach ($k in ($Keys -split ' ' | Where-Object { $_ })) {
  if ($k -match '^w(\d+)$') { Start-Sleep -Milliseconds ([int]$Matches[1]); continue }
  # C+M carrega nas duas ao mesmo tempo
  $all = foreach ($one in $k -split '\+') {
    $vk = [int][Enum]::Parse([Windows.Forms.Keys], $one); $sc = [W]::MapVirtualKey($vk, 0)
    $ext = if ($one -in 'Up','Down','Left','Right') { 0x1000000 } else { 0 }
    ,@($vk, ($sc * 65536 + $ext))
  }
  foreach ($x in $all) { [void][W]::PostMessage($h, 0x100, [IntPtr]$x[0], [IntPtr](1 + $x[1])) }
  Start-Sleep -Milliseconds 90
  foreach ($x in $all) { [void][W]::PostMessage($h, 0x101, [IntPtr]$x[0], [IntPtr]([int64]0xC0000001 + $x[1])) }
  Start-Sleep -Milliseconds 250
}
Start-Sleep -Seconds $Wait; $p.Refresh()
if ($p.HasExited) { "saiu com $($p.ExitCode)"; exit 1 }
if ($Out) {
  $r = New-Object W+R; [void][W]::GetClientRect($h, [ref]$r)
  $b = New-Object Drawing.Bitmap $r.Ri, $r.B; $g = [Drawing.Graphics]::FromImage($b); $dc = $g.GetHdc()
  [void][W]::PrintWindow($h, $dc, 3); $g.ReleaseHdc($dc); $b.Save($Out, [Drawing.Imaging.ImageFormat]::Png)
}
"id $($p.Id) janela '$($p.MainWindowTitle)' $($r.Ri)x$($r.B)"
if ($Close) { Stop-Process -Id $p.Id; 'fechado' }
