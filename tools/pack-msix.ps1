# Makes the package for the Microsoft Store from a build with the "store" feature:
#   npm run tauri -w @hardpvp/desktop -- build --no-bundle --features store
#   ./tools/pack-msix.ps1 -Out store-package
# The package is not signed: the Store signs it. See docs/STORE.md.
param(
  [Parameter(Mandatory)] [string] $Out
)
$ErrorActionPreference = 'Stop'
Add-Type -AssemblyName System.Drawing

$desktop = Join-Path $PSScriptRoot '../apps/desktop/src-tauri'
$identity = Get-Content (Join-Path $desktop 'store/identity.json') -Raw | ConvertFrom-Json
$app = (Get-Content (Join-Path $desktop 'tauri.conf.json') -Raw | ConvertFrom-Json).version
# The Store takes no package version that starts with 0, so it is one ahead, like the release tags (ADR 0026).
$major, $minor, $patch = $app.Split('.')
$version = "$([int]$major + 1).$minor.$patch.0"

$sdk = Get-ChildItem "${env:ProgramFiles(x86)}\Windows Kits\10\bin\10.*\x64\makeappx.exe" |
  Sort-Object { [version]$_.Directory.Parent.Name } | Select-Object -Last 1
if (-not $sdk) { throw 'makeappx.exe was not found. Install the Windows SDK.' }
$bin = $sdk.Directory.FullName

New-Item -ItemType Directory -Force $Out | Out-Null
$Out = (Resolve-Path $Out).Path
$content = Join-Path $Out 'content'
Remove-Item $content -Recurse -Force -ErrorAction SilentlyContinue
New-Item -ItemType Directory -Force "$content/Assets" | Out-Null
Copy-Item (Join-Path $desktop 'target/release/hardpvp.exe') $content
foreach ($logo in 'StoreLogo.png', 'Square150x150Logo.png', 'Square44x44Logo.png') {
  Copy-Item (Join-Path $desktop "icons/$logo") "$content/Assets"
}
# Without these the taskbar shows the logo small, on a square of the accent color.
$icon = [System.Drawing.Image]::FromFile((Resolve-Path (Join-Path $desktop 'icons/icon.png')).Path)
foreach ($size in 16, 24, 32, 48, 256) {
  $picture = New-Object System.Drawing.Bitmap $size, $size
  $draw = [System.Drawing.Graphics]::FromImage($picture)
  $draw.InterpolationMode = 'HighQualityBicubic'
  $draw.DrawImage($icon, 0, 0, $size, $size)
  $picture.Save("$content/Assets/Square44x44Logo.targetsize-${size}_altform-unplated.png")
  $draw.Dispose(); $picture.Dispose()
}
$icon.Dispose()

$manifest = Get-Content (Join-Path $desktop 'store/AppxManifest.xml') -Raw
foreach ($name in 'name', 'publisher', 'publisherDisplayName') {
  $manifest = $manifest.Replace("{$name}", [System.Security.SecurityElement]::Escape($identity.$name))
}
[IO.File]::WriteAllText("$content/AppxManifest.xml", $manifest.Replace('{version}', $version))

# The index through which Windows finds the sizes of the logo.
& "$bin\makepri.exe" createconfig /cf "$Out/priconfig.xml" /dq en-US /o | Out-Null
if ($LASTEXITCODE) { throw 'makepri createconfig failed' }
& "$bin\makepri.exe" new /pr $content /cf "$Out/priconfig.xml" /mn "$content/AppxManifest.xml" /of "$content/resources.pri" /o | Out-Null
if ($LASTEXITCODE) { throw 'makepri new failed' }

$package = Join-Path $Out "HARDPVP_${version}_x64.msix"
& "$bin\makeappx.exe" pack /d $content /p $package /o
if ($LASTEXITCODE) { throw 'makeappx failed' }
Write-Host "Made $package"
