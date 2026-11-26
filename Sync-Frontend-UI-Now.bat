@echo off
setlocal enabledelayedexpansion
title GreenLife AI - Instant UI & Logic Sync Tool
color 0B

:: =============================================================================
:: AUTO-FIX 1: If run from inside an extracted subfolder, copy up to parent
:: =============================================================================
if not "%~1"=="--from-child" (
    if exist "%~dp0..\docker-compose.yml" (
        if exist "%~dp0Frontend\dist\index.html" (
            echo [AUTO-FIX] Detected script running inside an extracted subfolder!
            echo            Syncing files up to main installation folder...
            if exist "%~dp0..\Frontend\dist\assets" (
                del /Q "%~dp0..\Frontend\dist\assets\*" >nul 2>&1
            )
            xcopy /E /Y /I "%~dp0*" "%~dp0..\" >nul 2>&1
            call "%~dp0..\Sync-Frontend-UI-Now.bat" --from-child
            exit /b !ERRORLEVEL!
        )
    )
)

echo ================================================================================
echo             GREENLIFE AI PHARMACY MANAGEMENT SYSTEM
echo               Instant UI & Feature Synchronization Utility
echo ================================================================================
echo Script Location: %~dp0
echo.

:: =============================================================================
:: PRE-STEP: Unpack if the zip was extracted into a subfolder under root
:: =============================================================================
echo [Pre-Step] Checking extraction structure...

for %%F in (
    "GreenLife_TeamViewer_Update_v2026_FINAL"
    "GreenLife_TeamViewer_Update_v2026"
    "GreenLife_Update"
) do (
    if exist "%~dp0%%~F\Frontend\dist\index.html" (
        echo         - [AUTO-FIX] Detected files inside subfolder: %%~F
        echo         - Cleaning old UI assets and synchronizing to installation root...
        if exist "%~dp0Frontend\dist\assets" (
            del /Q "%~dp0Frontend\dist\assets\*" >nul 2>&1
        )
        xcopy /E /Y /I "%~dp0%%~F\*" "%~dp0" >nul 2>&1
        rd /S /Q "%~dp0%%~F" >nul 2>&1
        echo         - [OK] All updated files are now in the installation root.
    )
)

if not exist "%~dp0Frontend\dist\index.html" (
    color 0C
    echo.
    echo [FATAL] Frontend\dist\index.html not found!
    echo         The ZIP may not have been extracted into the correct folder.
    echo         Re-extract the ZIP directly into: %~dp0
    echo.
    pause
    exit /b 1
)

set "DISK_BUNDLE="
for /f "usebackq delims=" %%B in (`powershell -NoProfile -Command "$c = Get-Content -Raw '%~dp0Frontend\dist\index.html'; if ($c -match 'index-[A-Za-z0-9_-]+\.js') { $matches[0] }"`) do set "DISK_BUNDLE=%%B"
echo         - [OK] Frontend build on disk: !DISK_BUNDLE!
echo.

:: =============================================================================
:: Step 1: Stop and recreate containers so bind mount picks up new dist files
:: =============================================================================
echo [Step 1/3] Stopping containers and restarting with updated files...
docker compose down >nul 2>&1
docker stop greenlifeai_frontend greenlifeai_backend greenlifeai_redis greenlifeai_postgres >nul 2>&1
docker rm -f greenlifeai_frontend greenlifeai_backend greenlifeai_redis greenlifeai_postgres >nul 2>&1

docker compose up -d
if %ERRORLEVEL% NEQ 0 (
    color 0C
    echo [ERROR] Failed to start containers. Check Docker Desktop is running.
    docker compose logs --tail=20
    pause
    exit /b 1
)

ping 127.0.0.1 -n 5 >nul

:: SAFETY NET: Only docker cp if bind mount didn't already expose DISK_BUNDLE
docker exec greenlifeai_frontend test -f "/usr/share/nginx/html/assets/!DISK_BUNDLE!" >nul 2>&1
if %ERRORLEVEL% EQU 0 (
    echo         - [SYNC] Bind mount already active with !DISK_BUNDLE!. Reloading Nginx...
    docker compose exec -T frontend nginx -s reload >nul 2>&1
    echo         - [OK] Frontend container up and Nginx reloaded.
) else (
    echo         - [SYNC] Pushing latest Frontend build directly into Nginx container...
    docker cp "%~dp0Frontend\dist\." greenlifeai_frontend:/usr/share/nginx/html/
    if !ERRORLEVEL! NEQ 0 (
        color 0C
        echo [ERROR] Failed to copy Frontend\dist into greenlifeai_frontend!
        pause
        exit /b 1
    )
    docker compose exec -T frontend nginx -s reload >nul 2>&1
    echo         - [OK] Frontend container up and Nginx reloaded.
)

:: =============================================================================
:: Step 2: Inject updated backend Python logic
:: =============================================================================
echo [Step 2/3] Injecting updated Backend Python logic into Django container...
if exist "%~dp0Backend\apps" (
    docker cp "%~dp0Backend\apps\." greenlifeai_backend:/app/apps/ >nul 2>&1
    docker compose restart backend >nul 2>&1
    echo         - [OK] Backend services reloaded.
) else (
    echo         - [SKIP] No Backend\apps folder found, skipping backend sync.
)

:: =============================================================================
:: Step 3: Verify live Nginx bundle & open browser with cache-buster
:: =============================================================================
echo [Step 3/3] Verifying live Frontend bundle on http://localhost/...
set "LIVE_BUNDLE="
for /f "usebackq delims=" %%L in (`powershell -NoProfile -Command "try { $r = (Invoke-WebRequest -UseBasicParsing 'http://localhost/' -TimeoutSec 10).Content; if ($r -match 'index-[A-Za-z0-9_-]+\.js') { $matches[0] } } catch {}"`) do set "LIVE_BUNDLE=%%L"

if /I not "!LIVE_BUNDLE!"=="!DISK_BUNDLE!" (
    color 0C
    echo [ERROR] MISMATCH! Nginx is NOT serving the updated Frontend build!
    echo         Expected (Disk) : !DISK_BUNDLE!
    echo         Actual (Nginx)  : !LIVE_BUNDLE!
    pause
    exit /b 1
)

echo         - [OK] Live Nginx bundle matches disk bundle: !LIVE_BUNDLE!
start http://localhost/?v=%RANDOM%

echo.
echo ================================================================================
echo   [SUCCESS] UI AND LOGIC SYNCHRONIZATION COMPLETED!
echo   [Live Bundle Verified: !LIVE_BUNDLE!]
echo.
echo   If you still see the previous screen in your open browser tab:
echo   1. Click inside the browser window.
echo   2. Press:  [ Ctrl + Shift + R ]   or   [ Ctrl + F5 ]
echo   3. Or open an Incognito window:  [ Ctrl + Shift + N ]  then go to http://localhost
echo ================================================================================
echo.
pause
exit /b 0
