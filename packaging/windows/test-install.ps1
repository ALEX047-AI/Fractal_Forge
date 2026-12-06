<#
.SYNOPSIS
  Install FractalForge silently, check shortcuts, smoke-test the installed app,
  check that user data survives, then uninstall.
.PARAMETER Installer
  Path to FractalForge-<version>-windows-x64-setup.exe or the .msi.
#>
param([Parameter(Mandatory = $true)][string]$Installer)
$ErrorActionPreference = 'Stop'

function Invoke-Smoke([string]$Exe) {
    $out = Join-Path $env:TEMP "ff-smoke-$([guid]::NewGuid()).txt"
    $p = Start-Process -FilePath $Exe -ArgumentList '--smoke-test' -RedirectStandardOutput $out -PassThru -Wait
    $text = Get-Content $out -Raw -ErrorAction SilentlyContinue
    Write-Host "smoke output: $text"
    if ($p.ExitCode -ne 0 -or $text -notmatch '"smoke":"pass"') { throw "smoke test failed (exit $($p.ExitCode))" }
}

$isMsi = $Installer.ToLower().EndsWith('.msi')
Write-Host "== installing $Installer"
if ($isMsi) {
    $log = Join-Path $env:TEMP 'ff-msi-install.log'
    $p = Start-Process msiexec.exe -ArgumentList @('/i', "`"$Installer`"", '/qn', '/l*v', "`"$log`"") -Wait -PassThru
    if ($p.ExitCode -ne 0) { Get-Content $log -Tail 40; throw "msiexec failed: $($p.ExitCode)" }
} else {
    $p = Start-Process -FilePath $Installer -ArgumentList '/S' -Wait -PassThru
    if ($p.ExitCode -ne 0) { throw "installer failed: $($p.ExitCode)" }
}

# Per-user installs land in %LOCALAPPDATA%\Programs; search there first.
$exe = Get-ChildItem -Path "$env:LOCALAPPDATA\Programs", "$env:ProgramFiles" -Filter FractalForge.exe -Recurse -Depth 3 -ErrorAction SilentlyContinue |
    Select-Object -First 1 -ExpandProperty FullName
if (-not $exe) { throw 'FractalForge.exe not found after installation' }
Write-Host "installed at $exe"

$startMenu = Get-ChildItem -Path "$env:APPDATA\Microsoft\Windows\Start Menu\Programs", "$env:ProgramData\Microsoft\Windows\Start Menu\Programs" -Filter 'FractalForge*.lnk' -Recurse -ErrorAction SilentlyContinue
if (-not $startMenu) { throw 'Start menu shortcut missing' }
Write-Host "start menu shortcut: $($startMenu[0].FullName)"
$desktopLnk = Get-ChildItem -Path ([Environment]::GetFolderPath('Desktop')), "$env:PUBLIC\Desktop" -Filter 'FractalForge*.lnk' -ErrorAction SilentlyContinue
Write-Host "desktop shortcut: $(if ($desktopLnk) { $desktopLnk[0].FullName } else { 'none' })"

Invoke-Smoke $exe

# User data must live outside the installation folder and survive uninstall.
$dataDir = Join-Path $env:APPDATA 'FractalForge\data'
if (-not (Test-Path $dataDir)) { throw "user data folder $dataDir was not created" }
$marker = Join-Path $dataDir 'uninstall-survival-check.txt'
Set-Content $marker 'keep me'

Write-Host '== uninstalling'
if ($isMsi) {
    $p = Start-Process msiexec.exe -ArgumentList @('/x', "`"$Installer`"", '/qn') -Wait -PassThru
    if ($p.ExitCode -ne 0) { throw "msiexec /x failed: $($p.ExitCode)" }
} else {
    $uninstaller = Join-Path (Split-Path $exe) 'Uninstall FractalForge.exe'
    $p = Start-Process -FilePath $uninstaller -ArgumentList '/S' -Wait -PassThru
    # The NSIS uninstaller copies itself to %TEMP% and returns early; wait for the files to go.
    for ($i = 0; $i -lt 60 -and (Test-Path $exe); $i++) { Start-Sleep -Seconds 1 }
}
if (Test-Path $exe) { throw 'program files still present after uninstall' }
if (-not (Test-Path $marker)) { throw 'user data was removed by the uninstaller' }
Remove-Item $marker
Write-Host '== OK: install, shortcuts, smoke test, data kept after uninstall'
