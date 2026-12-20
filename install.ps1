# Copies the built app to %LOCALAPPDATA%\Programs and creates shortcuts.
param([Parameter(Mandatory = $true)][string]$Source)
$ErrorActionPreference = 'Stop'
$name = 'Steam Game Picker'
$dest = Join-Path $env:LOCALAPPDATA "Programs\$name"

Get-Process -Name $name -ErrorAction SilentlyContinue | Stop-Process -Force
Start-Sleep -Milliseconds 300
if (Test-Path $dest) { Remove-Item $dest -Recurse -Force }
New-Item -ItemType Directory -Path (Split-Path $dest) -Force | Out-Null
Copy-Item -Path $Source -Destination $dest -Recurse

$exe = Join-Path $dest "$name.exe"
$shell = New-Object -ComObject WScript.Shell
foreach ($dir in @([Environment]::GetFolderPath('Programs'), [Environment]::GetFolderPath('Desktop'))) {
    $lnk = $shell.CreateShortcut((Join-Path $dir "$name.lnk"))
    $lnk.TargetPath = $exe
    $lnk.WorkingDirectory = $dest
    $lnk.IconLocation = "$exe,0"
    $lnk.Description = 'Pick a game to play from your Steam library'
    $lnk.Save()
}

# Show up in Settings > Apps so it can be uninstalled like any other app
$uninstall = Join-Path $dest 'uninstall.ps1'
Copy-Item -Path (Join-Path $PSScriptRoot 'uninstall.ps1') -Destination $uninstall
$key = "HKCU:\Software\Microsoft\Windows\CurrentVersion\Uninstall\SteamGamePicker"
New-Item -Path $key -Force | Out-Null
Set-ItemProperty $key DisplayName $name
Set-ItemProperty $key DisplayIcon "$exe,0"
Set-ItemProperty $key DisplayVersion '5.2.0'
Set-ItemProperty $key Publisher 'Steam Game Picker'
Set-ItemProperty $key InstallLocation $dest
Set-ItemProperty $key UninstallString "powershell.exe -NoProfile -ExecutionPolicy Bypass -File `"$uninstall`""
Set-ItemProperty $key NoModify 1 -Type DWord
Set-ItemProperty $key NoRepair 1 -Type DWord
Write-Host "  Installed to $dest"
