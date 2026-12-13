@echo off
rem Podglad lokalny strony Fudali Auto Gaz z licznikiem: http://localhost:3200 (wymaga Node.js)
title Podglad Fudali Auto Gaz - port 3200
cd /d "%~dp0"
start "" http://localhost:3200
node scripts\podglad.js
