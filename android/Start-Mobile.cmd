@echo off
cd /d "%~dp0.."
start "" /min powershell.exe -NoProfile -WindowStyle Hidden -File ".\android\publish-server.ps1"
