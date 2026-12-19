@echo off
cd /d "%~dp0"
set "PY=..\..\.venv\Scripts\python.exe"
if not exist "%PY%" set "PY=python"
echo Ticketon: http://127.0.0.1:18003/
"%PY%" demo.py
pause
