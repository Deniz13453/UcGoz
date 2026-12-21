@echo off
REM UcGoz baslatma (Windows)
cd /d "%~dp0"
python sunucu.py %*
if errorlevel 1 py sunucu.py %*
pause
