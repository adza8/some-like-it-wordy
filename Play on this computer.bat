@echo off
title Some Like It Wordy (close this window to stop)
cd /d "%~dp0"
where py >nul 2>nul && (set PY=py) || (where python >nul 2>nul && (set PY=python) || (echo Python is not installed. Get it from python.org, or use VS Code Live Server. & pause & exit /b))
start "" http://localhost:8000
%PY% serve.py 8000
