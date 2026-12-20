@echo off
rem Installs Steam Game Picker from this folder (the GitHub download):
rem Start Menu + Desktop shortcuts and an entry in Settings > Apps.
title Install Steam Game Picker
cd /d "%~dp0"
if not exist "Steam Game Picker.exe" (
  echo  Unzip the whole download first, then run this from inside the unzipped folder.
  pause
  exit /b 1
)
echo  Installing Steam Game Picker ^(your settings and votes are kept^)...
powershell -NoProfile -ExecutionPolicy Bypass -File "%~dp0install.ps1" -Source "%~dp0." || goto :fail
echo.
echo  Done! Open it from the Start Menu or your Desktop. You can delete this folder now.
echo.
choice /c YN /m "  Launch it now"
if errorlevel 2 exit /b 0
start "" "%LOCALAPPDATA%\Programs\Steam Game Picker\Steam Game Picker.exe"
exit /b 0
:fail
echo.
echo  Something went wrong - see the messages above.
pause
exit /b 1
