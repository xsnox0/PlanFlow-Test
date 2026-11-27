@echo off
chcp 65001 >nul
title PlanFlow veri aktarma (sadece okuma)
cd /d "%~dp0test-sunucu"
where node >nul 2>nul || (echo Node.js bulunamadi. https://nodejs.org adresinden kurun. & pause & exit /b)
echo Test ortami aciksa once onu kapatin (BASLAT penceresinde Ctrl+C).
echo.
node veri-aktar.js
pause
