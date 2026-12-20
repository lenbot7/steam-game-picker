@echo off
rem Quick start without building: opens the picker in its own window if pywebview
rem is installed (pip install pywebview), otherwise in your web browser.
cd /d "%~dp0"
where py >nul 2>nul && (py -3 desktop.py %*) || (python desktop.py %*)
