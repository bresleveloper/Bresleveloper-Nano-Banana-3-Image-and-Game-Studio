@echo off
cd /d "%~dp0"
start "NB3 Studio server" /min cmd /c "node server.js"
timeout /t 1 /nobreak >nul
start "" http://localhost:4577/nano-banana-studio/
