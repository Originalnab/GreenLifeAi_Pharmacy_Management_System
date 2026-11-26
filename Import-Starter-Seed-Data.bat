@echo off
setlocal enabledelayedexpansion
title GreenLife AI - Starter Seed Data Importer (Fresh Systems Only)
color 0C

echo ================================================================================
echo             GREENLIFE AI PHARMACY MANAGEMENT SYSTEM
echo       Initial Starter Seed Data Importer (NEW INSTALLATIONS ONLY)
echo ================================================================================
echo.
echo [WARNING] This utility imports default starter medications, classifications,
echo           and demo accounts into the database.
echo.
echo [DANGER] DO NOT RUN THIS SCRIPT ON AN EXISTING PHARMACY CLIENT MACHINE WITH LIVE DATA!
echo          Importing starter data into a live system can pollute real sales,
echo          inventories, and customer ledgers!
echo.
echo ================================================================================
echo.
set /p CONFIRM="Type 'YES IMPORT STARTER DATA' to proceed: "

if /i "%CONFIRM%" NEQ "YES IMPORT STARTER DATA" (
    echo.
    echo [ABORTED] Operation cancelled by operator. No changes made to database.
    echo.
    pause
    exit /b 0
)

echo.
echo [Step 1/2] Checking container connectivity...
docker compose ps backend >nul 2>&1
if %ERRORLEVEL% NEQ 0 (
    echo [ERROR] Backend container is not running. Please start the system first using Update-GreenLife-System.bat.
    pause
    exit /b 1
)

echo [Step 2/2] Running controlled seed data pipeline...
docker compose exec -T backend python seed_all.py

echo.
echo ================================================================================
echo Starter seed data importation process finished.
echo ================================================================================
echo.
pause
exit /b 0
