@echo off
title Some Like It Wordy (close this window to stop)
cd /d "%~dp0"
where py >nul 2>nul && (set PY=py) || (where python >nul 2>nul && (set PY=python) || (echo Python is not installed. Get it from python.org, then run this again. & pause & exit /b))
%PY% serve.py 8000
if errorlevel 1 pause
