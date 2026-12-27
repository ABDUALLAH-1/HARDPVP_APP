# Runs the real installer the way a player does and the way the app updates itself, without pressing anything.
param([string]$Setup, [string]$Out)
$ErrorActionPreference = 'Stop'
Add-Type -AssemblyName System.Drawing, System.Windows.Forms
$script:failed = 0
function Check([string]$name, [bool]$ok, [string]$detail = '') {
  if ($ok) { Write-Host "PASS  $name $detail" } else { Write-Host "FAIL  $name $detail"; $script:failed++ }
}
function Wait-For([scriptblock]$test, [int]$seconds = 30) {
  $end = (Get-Date).AddSeconds($seconds)
  while ((Get-Date) -lt $end) { if (& $test) { return $true }; Start-Sleep -Milliseconds 100 }
  return [bool](& $test)
}
function Shot([string]$path) {
  $b = [System.Windows.Forms.Screen]::PrimaryScreen.Bounds
  $m = New-Object System.Drawing.Bitmap $b.Width, $b.Height
  $g = [System.Drawing.Graphics]::FromImage($m); $g.CopyFromScreen(0, 0, 0, 0, $b.Size); $m.Save($path); $g.Dispose(); $m.Dispose()
}
$app = Join-Path $env:LOCALAPPDATA 'HARDPVP\hardpvp.exe'
$desktop = Join-Path ([Environment]::GetFolderPath('Desktop')) 'HARDPVP.lnk'
function Installed { @(Get-Process hardpvp -ErrorAction SilentlyContinue | Where-Object { $_.Path -eq $app }) }

Get-Process hardpvp -ErrorAction SilentlyContinue | Stop-Process -Force
$setupRun = Start-Process $Setup -PassThru
Check 'the setup shows a window' (Wait-For { $setupRun.Refresh(); $setupRun.HasExited -or $setupRun.MainWindowHandle -ne 0 })
Start-Sleep -Milliseconds 400
Shot "$Out\setup.png"
Check 'the setup ends without a click' (Wait-For { $setupRun.HasExited } 60)
if (-not $setupRun.HasExited) { $setupRun | Stop-Process -Force }
Check 'the app is installed' (Test-Path $app)
Check 'the app has a shortcut on the desktop' (Test-Path $desktop)
Check 'the app opens by itself' (Wait-For { (Installed).Count -gt 0 })
Write-Host "INFO  installed size $([math]::Round((Get-ChildItem (Split-Path $app) -Recurse | Measure-Object Length -Sum).Sum / 1MB, 1)) MB"

# An update, while the app is still open. Somebody who removed the shortcut does not get it back.
$before = (Installed | Select-Object -First 1).Id
Remove-Item $desktop -ErrorAction SilentlyContinue
$update = Start-Process $Setup -ArgumentList '/S', '/R', '/UPDATE' -PassThru
$seen = $false
while (-not $update.HasExited) { $update.Refresh(); if (-not $update.HasExited -and $update.MainWindowHandle -ne 0) { $seen = $true }; Start-Sleep -Milliseconds 50 }
Check 'an update shows no window' (-not $seen)
Check 'the app opens again after an update' (Wait-For { @(Installed | Where-Object { $_.Id -ne $before }).Count -gt 0 })
Check 'an update leaves the desktop alone' (-not (Test-Path $desktop))

Installed | Stop-Process -Force
Write-Host "$script:failed checks failed"
exit $script:failed
