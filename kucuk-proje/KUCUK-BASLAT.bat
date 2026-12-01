@echo off
chcp 65001 >nul
title PlanFlow TEST - Kucuk proje (yalnizca test is emri)
cd /d "%~dp0test-sunucu"
where node >nul 2>nul || (echo Node.js bulunamadi. https://nodejs.org adresinden kurun. & pause & exit /b)
if not exist node_modules (
  echo Ilk calistirma: paketler kuruluyor...
  call npm install
)
echo.
echo  Kucuk proje: yalnizca WO-2026-10161 Akis Tahtasi ve kalite ekrani.
echo  Tarayicida acilacak adres: http://localhost:8090  (giris ekrani yok)
echo.
start "" http://localhost:8090
node test-sunucu.js
pause
