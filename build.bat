@echo off
setlocal EnableDelayedExpansion
title Steam Game Picker - Build and install
cd /d "%~dp0"

echo.
echo  ==============================================
echo    Steam Game Picker - build and install
echo  ==============================================
echo.

rem ---- find Python (newest first)
set "PY="
for %%V in (3.15 3.14 3.13 3.12 3.11) do (
  if not defined PY (
    py -%%V -c "import sys" >nul 2>nul && set "PY=py -%%V"
  )
)
if not defined PY ( py -3 -c "import sys" >nul 2>nul && set "PY=py -3" )
if not defined PY ( python -c "import sys" >nul 2>nul && set "PY=python" )
if not defined PY (
  echo  Python 3 was not found.
  echo  Install it from https://www.python.org/downloads/  ^(tick "Add python.exe to PATH"^),
  echo  then run this file again.
  echo.
  pause
  exit /b 1
)
echo  Using: %PY%

rem ---- isolated build environment
if not exist ".venv\Scripts\python.exe" (
  echo  Creating build environment...
  %PY% -m venv .venv || goto :fail
)
set "VPY=.venv\Scripts\python.exe"
echo  Installing build tools ^(first time takes a minute^)...
"%VPY%" -m pip install --disable-pip-version-check -q --upgrade pip || goto :fail
"%VPY%" -m pip install --disable-pip-version-check -q -r requirements.txt pyinstaller || goto :fail

rem ---- build the .exe
echo  Building the app...
"%VPY%" -m PyInstaller --noconfirm --clean --log-level WARN ^
  --windowed --name "Steam Game Picker" --icon "assets\icon.ico" ^
  --add-data "static;static" --add-data "assets\icon.png;assets" --hidden-import pystray._win32 ^
  desktop.py || goto :fail

rem ---- remove the previous version (settings, votes and favorites are kept)
set "OLD=%LOCALAPPDATA%\Programs\Steam Game Picker"
if exist "%OLD%" (
  echo  Removing the previous version ^(your settings and votes are kept^)...
  powershell -NoProfile -ExecutionPolicy Bypass -File "%~dp0uninstall.ps1" -KeepData -Quiet
  rem wait for the old folder to disappear
  for /l %%i in (1,1,10) do if exist "%OLD%" timeout /t 1 /nobreak >nul
  if exist "%OLD%" (
    echo  Couldn't remove the old version. Close Steam Game Picker and run this again.
    goto :fail
  )
)

rem ---- install to %LOCALAPPDATA%\Programs and add shortcuts
echo  Installing and adding Start Menu / Desktop shortcuts...
powershell -NoProfile -ExecutionPolicy Bypass -File "%~dp0install.ps1" -Source "%~dp0dist\Steam Game Picker" || goto :fail

echo.
echo  Done!  "Steam Game Picker" is now in your Start Menu and on your Desktop.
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
