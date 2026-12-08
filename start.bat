@echo off
cd /d "%~dp0"
if not exist node_modules (
  echo Kutubxonalar o'rnatilmoqda...
  call npm install
)
echo OmborXona serveri ishga tushmoqda...
start "" http://localhost:3050
node server/index.js
