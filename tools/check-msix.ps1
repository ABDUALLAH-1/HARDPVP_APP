# Installs the Store package with a certificate made here, starts it and checks that it stays open.
# Only for the automated check: it adds a certificate to this computer.
param(
  [Parameter(Mandatory)] [string] $Package,
  [Parameter(Mandatory)] [string] $Out
)
$ErrorActionPreference = 'Stop'
New-Item -ItemType Directory -Force $Out | Out-Null
$Out = (Resolve-Path $Out).Path
$identity = Get-Content (Join-Path $PSScriptRoot '../apps/desktop/src-tauri/store/identity.json') -Raw | ConvertFrom-Json

$certificate = New-SelfSignedCertificate -Type Custom -Subject $identity.publisher -KeyUsage DigitalSignature `
  -CertStoreLocation Cert:\CurrentUser\My -TextExtension @('2.5.29.37={text}1.3.6.1.5.5.7.3.3', '2.5.29.19={text}')
Export-Certificate -Cert $certificate -FilePath "$Out/check.cer" | Out-Null
Import-Certificate -FilePath "$Out/check.cer" -CertStoreLocation Cert:\LocalMachine\TrustedPeople | Out-Null
$signed = "$Out/signed.msix"
Copy-Item $Package $signed
$signtool = Get-ChildItem "${env:ProgramFiles(x86)}\Windows Kits\10\bin\10.*\x64\signtool.exe" |
  Sort-Object { [version]$_.Directory.Parent.Name } | Select-Object -Last 1
& $signtool.FullName sign /fd SHA256 /sha1 $certificate.Thumbprint $signed
if ($LASTEXITCODE) { throw 'signtool failed' }

Add-AppxPackage $signed
$installed = Get-AppxPackage -Name $identity.name
Start-Process "shell:AppsFolder\$($installed.PackageFamilyName)!HARDPVP"
Start-Sleep 20
$running = Get-Process hardpvp -ErrorAction SilentlyContinue
Add-Type -AssemblyName System.Windows.Forms, System.Drawing
$screen = [System.Windows.Forms.Screen]::PrimaryScreen.Bounds
$shot = New-Object System.Drawing.Bitmap $screen.Width, $screen.Height
[System.Drawing.Graphics]::FromImage($shot).CopyFromScreen(0, 0, 0, 0, $shot.Size)
$shot.Save("$Out/store-app.png")
if (-not $running) { throw 'The installed package did not stay open.' }
$running | Stop-Process -Force
Remove-AppxPackage $installed.PackageFullName

# Microsoft's own kit. It needs a desktop and does not run everywhere, so it only reports.
$kit = "${env:ProgramFiles(x86)}\Windows Kits\10\App Certification Kit\appcert.exe"
if (Test-Path $kit) {
  & $kit reset | Out-Null
  & $kit test -appxpackagepath $signed -reportoutputpath "$Out\certification.xml"
  if (Test-Path "$Out\certification.xml") {
    [xml]$report = Get-Content "$Out\certification.xml"
    Write-Host "Windows App Certification Kit: $($report.REPORT.OVERALL_RESULT)"
    $report.SelectNodes('//TEST') | Where-Object { $_.RESULT.InnerText -ne 'PASS' } |
      ForEach-Object { Write-Host "  $($_.RESULT.InnerText): $($_.NAME)" }
  }
}
exit 0
