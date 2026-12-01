@echo off
chcp 65001 >nul
title PlanFlow TEST - Uzak erisim (tunel)
cd /d "%~dp0"
if not exist "araclar\cloudflared.exe" (
  echo araclar\cloudflared.exe yok. Cloudflare tunel programi gerekli:
  echo https://github.com/cloudflare/cloudflared/releases  ^(cloudflared-windows-amd64.exe^)
  echo Indirip adini cloudflared.exe yapin ve araclar klasorune koyun.
  pause
  exit /b
)
echo.
echo  Once BASLAT.bat ile test sunucusu acik olmali.
echo  Asagida "https://....trycloudflare.com" ile biten bir adres cikacak.
echo  Diger bilgisayarda o adresi acin: sifre ve giris ekrani yok.
echo  Yalnizca test is emrinin Akis Tahtasi ve kalite ekrani acilir.
echo  Adres her acilista degisir. Adresi bilen herkes girebilir; isiniz bitince kapatin (Ctrl+C).
echo.
araclar\cloudflared.exe tunnel --no-autoupdate --url http://localhost:8090
pause
