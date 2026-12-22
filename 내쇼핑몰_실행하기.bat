@echo off
chcp 65001 >nul
title 무드세리크 MOODSERIQUE - 내 자사몰 및 단골 CRM 서버
cd /d "%~dp0"
echo ========================================================
echo   [무드세리크 MOODSERIQUE] 내 브랜드 자사몰 + 고객 DB + CRM 엔진
echo ========================================================
if exist "node_modules" goto RUN_SERVER
echo.
echo [최초 1회] 필수 프로그램을 설치하고 있습니다 (약 30초~1분 소요)...
call npm install
:RUN_SERVER
echo.
echo 잠시 후 브라우저에서 내 쇼핑몰(http://localhost:3005)이 열립니다!
start "" "http://localhost:3005"
call npm run dev
pause