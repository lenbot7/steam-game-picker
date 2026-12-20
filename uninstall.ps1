# Removes Steam Game Picker and its shortcuts.
#   -KeepData  keep settings, votes and cached game info (used when upgrading)
#   -Quiet     don't ask anything
param([switch]$KeepData, [switch]$Quiet)
$ErrorActionPreference = 'SilentlyContinue'
$name = 'Steam Game Picker'
$dest = Join-Path $env:LOCALAPPDATA "Programs\$name"

Get-Process -Name $name | Stop-Process -Force
Start-Sleep -Milliseconds 500
foreach ($dir in @([Environment]::GetFolderPath('Programs'), [Environment]::GetFolderPath('Desktop'))) {
    Remove-Item (Join-Path $dir "$name.lnk") -Force
}
Remove-Item "HKCU:\Software\Microsoft\Windows\CurrentVersion\Uninstall\SteamGamePicker" -Recurse -Force
# Upgrades keep 'Start with Windows' (same install path); a real uninstall removes it
if (-not $KeepData) { Remove-ItemProperty 'HKCU:\Software\Microsoft\Windows\CurrentVersion\Run' -Name $name -Force }

$data = Join-Path $env:APPDATA 'SteamGamePicker'
if (-not $KeepData -and -not $Quiet -and (Test-Path $data)) {
    Add-Type -AssemblyName System.Windows.Forms
    $r = [System.Windows.Forms.MessageBox]::Show(
        "Also delete your settings, votes, favorites and cached game info?`n($data)", $name, 'YesNo', 'Question')
    if ($r -eq 'Yes') { Remove-Item $data -Recurse -Force }
}

# The script may be running from inside the install folder, so delete that folder
# from a separate process once this one has exited.
if (Test-Path $dest) {
    Remove-Item $dest -Recurse -Force
    if (Test-Path $dest) {
        Start-Process -WindowStyle Hidden cmd.exe -ArgumentList "/c timeout /t 2 /nobreak >nul & rmdir /s /q `"$dest`""
    }
}
if (-not $Quiet) { Write-Host "$name has been uninstalled." }
