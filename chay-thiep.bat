@echo off
chcp 65001 >nul
title Thiep cuoi - server
cd /d "%~dp0"

where node >nul 2>nul
if errorlevel 1 (
  echo [LOI] Chua cai Node.js. Hay tai tai https://nodejs.org ^(ban LTS^), cai xong roi chay lai file nay.
  start "" https://nodejs.org
  pause
  exit /b 1
)

if not exist node_modules (
  echo Dang cai dat thu vien lan dau, vui long doi...
  call npm install
  if errorlevel 1 (
    echo [LOI] npm install that bai.
    pause
    exit /b 1
  )
)

if "%ADMIN_PASSWORD%"=="" set ADMIN_PASSWORD=admin123

echo.
echo Thiep:        http://localhost:3000
echo Trang admin:  http://localhost:3000/admin   (mat khau: %ADMIN_PASSWORD%)
echo Dong cua so nay de tat server.
echo.
start "" http://localhost:3000/admin
node server.js
pause
