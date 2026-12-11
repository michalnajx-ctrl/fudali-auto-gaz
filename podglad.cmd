@echo off
rem Podglad lokalny strony Fudali Auto Gaz: http://localhost:3200
title Podglad Fudali Auto Gaz - port 3200
cd /d "%~dp0"
start "" http://localhost:3200
python -m http.server 3200 --bind 127.0.0.1
