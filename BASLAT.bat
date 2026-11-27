@echo off
chcp 65001 >nul
title PlanFlow TEST
cd /d "%~dp0test-sunucu"
where node >nul 2>nul || (echo Node.js bulunamadi. https://nodejs.org adresinden kurun. & pause & exit /b)
start "" http://localhost:8080
node test-sunucu.js
pause
