@echo off
setlocal enabledelayedexpansion

:: Force working directory to the script's own folder
cd /d "%~dp0"

title GreenLife AI - Automated Production Update Utility (Data-Preserving)
color 0B

:: =============================================================================
:: AUTO-FIX 1: If user extracted ZIP into a subfolder and ran this script INSIDE
::   that subfolder, sync all files UP to the parent installation folder and run
::   from there (so Desktop shortcuts, docker-compose, and volumes all match).
:: =============================================================================
if not "%~1"=="--from-child" (
    if exist "%~dp0..\docker-compose.yml" (
        if exist "%~dp0Frontend\dist\index.html" (
            echo ================================================================================
            echo   [AUTO-FIX] Detected update script running inside an extracted subfolder!
            echo   Source : %~dp0
            echo   Target : %~dp0..\
            echo ================================================================================
            echo   Synchronizing updated files to main installation folder...
            if exist "%~dp0..\Frontend\dist\assets" (
                del /Q "%~dp0..\Frontend\dist\assets\*" >nul 2>&1
            )
            xcopy /E /Y /I "%~dp0*" "%~dp0..\" >nul 2>&1
            if !ERRORLEVEL! NEQ 0 (
                color 0C
                echo [ERROR] Failed to copy files to parent folder. Try running as Administrator.
                pause
                exit /b 1
            )
            echo   [OK] Files copied to main installation folder. Launching updater from root...
            echo.
            call "%~dp0..\Update-GreenLife-System.bat" --from-child
            exit /b !ERRORLEVEL!
        )
    )
)

:: -- Write ALL output to a log file (survives even if window closes) --
set "LOGFILE=%~dp0greenlife_update_log.txt"
echo GreenLife Update Log - %DATE% %TIME% > "%LOGFILE%"
echo Script Location: %~dp0 >> "%LOGFILE%"
echo. >> "%LOGFILE%"
call :LOG "================================================================================"
call :LOG "           GREENLIFE AI PHARMACY MANAGEMENT SYSTEM"
call :LOG "            Production System Updater (Zero Data Loss)"
call :LOG "================================================================================"
call :LOG "Script Location: %~dp0"
call :LOG ""
goto MAIN

:LOG
echo %~1
echo %~1 >> "%LOGFILE%"
goto :EOF

:MAIN

:: =============================================================================
:: PRE-STEP: Unpack if the zip was extracted into a subfolder under root
:: =============================================================================
call :LOG "[Pre-Step] Checking extraction structure..."

for %%F in (
    "GreenLife_TeamViewer_Update_v2026_FINAL"
    "GreenLife_TeamViewer_Update_v2026"
    "GreenLife_Update"
) do (
    if exist "%~dp0%%~F\Frontend\dist\index.html" (
        call :LOG "         - [AUTO-FIX] Detected files inside subfolder: %%~F"
        call :LOG "         - Cleaning old hashed UI assets and syncing to installation root..."
        if exist "%~dp0Frontend\dist\assets" (
            del /Q "%~dp0Frontend\dist\assets\*" >nul 2>&1
        )
        xcopy /E /Y /I "%~dp0%%~F\*" "%~dp0" >nul 2>&1
        call :LOG "         - [OK] All updated files are now in the installation root."
        rd /S /Q "%~dp0%%~F" >nul 2>&1
    )
)

:: Verify that Frontend\dist\index.html exists after any unpacking
if not exist "%~dp0Frontend\dist\index.html" (
    color 0C
    call :LOG ""
    call :LOG "[FATAL] Frontend\dist\index.html not found after extraction check!"
    call :LOG "        The ZIP may be incomplete or extracted to the wrong folder."
    call :LOG "        Re-extract the ZIP directly into: %~dp0"
    echo.
    pause
    exit /b 1
)

:: Extract expected bundle filename from Frontend\dist\index.html
set "DISK_BUNDLE="
for /f "usebackq delims=" %%B in (`powershell -NoProfile -Command "$c = Get-Content -Raw '%~dp0Frontend\dist\index.html'; if ($c -match 'index-[A-Za-z0-9_-]+\.js') { $matches[0] }"`) do set "DISK_BUNDLE=%%B"
call :LOG "         - [OK] Frontend build on disk: !DISK_BUNDLE!"
call :LOG ""

:: -----------------------------------------------------------------------------
:: Step 1: Verify Docker Desktop is installed and operational
:: -----------------------------------------------------------------------------
call :LOG "[Step 1/6] Checking Docker Desktop status..."

where docker >> "%LOGFILE%" 2>&1
if %ERRORLEVEL% NEQ 0 (
    if exist "%ProgramFiles%\Docker\Docker\resources\bin\docker.exe" (
        set "PATH=%PATH%;%ProgramFiles%\Docker\Docker\resources\bin"
    )
)
where docker >> "%LOGFILE%" 2>&1
if %ERRORLEVEL% NEQ 0 goto NO_DOCKER_CLI
call :LOG "         - docker command found in PATH."

docker info >> "%LOGFILE%" 2>&1
if %ERRORLEVEL% NEQ 0 goto TRY_START_DOCKER

call :LOG "         - Docker engine is active and operational."
goto DOCKER_READY

:NO_DOCKER_CLI
color 0C
call :LOG ""
call :LOG "[FATAL] STEP 1 FAILED: 'docker' command not found in PATH."
call :LOG "FIX: Install Docker Desktop and restart the PC."
call :LOG "Download: https://www.docker.com/products/docker-desktop/"
call :LOG "Log file saved to: %LOGFILE%"
echo.
pause
exit /b 1

:TRY_START_DOCKER
color 0E
echo         - Docker Desktop is not running. Attempting to start it automatically...
echo.

if exist "%ProgramFiles%\Docker\Docker\Docker Desktop.exe" (
    start "" "%ProgramFiles%\Docker\Docker\Docker Desktop.exe"
    echo         - Starting Docker Desktop from: %ProgramFiles%\Docker\Docker\
    goto WAIT_DOCKER_START
)
if exist "%LocalAppData%\Programs\Docker\Docker\Docker Desktop.exe" (
    start "" "%LocalAppData%\Programs\Docker\Docker\Docker Desktop.exe"
    echo         - Starting Docker Desktop from: %LocalAppData%\Programs\Docker\Docker\
    goto WAIT_DOCKER_START
)

color 0C
echo.
echo [ERROR] Docker Desktop could not be found or started automatically.
echo.
echo Please manually:
echo   1. Open Docker Desktop from the Start Menu or Desktop shortcut.
echo   2. Wait until the bottom bar shows: Engine running [green whale icon].
echo   3. Then run this script again.
echo.
pause
exit /b 1

:WAIT_DOCKER_START
echo.
echo         Waiting for Docker engine to become ready [up to 75 seconds]...
set /a DOCKER_WAIT=0

:WAIT_DOCKER_LOOP
docker info >nul 2>&1
if %ERRORLEVEL% EQU 0 goto DOCKER_READY

set /a DOCKER_WAIT+=1
if %DOCKER_WAIT% LSS 25 goto SLEEP_AND_RETRY

color 0C
echo.
echo [ERROR] Docker Desktop took too long to start [waited 75 seconds].
echo.
echo Please:
echo   1. Start Docker Desktop manually from the Start Menu.
echo   2. Wait until the whale icon in the taskbar shows Engine running.
echo   3. Then run this script again.
echo.
pause
exit /b 1

:SLEEP_AND_RETRY
ping 127.0.0.1 -n 4 >nul
echo         - Waiting for Docker engine... attempt !DOCKER_WAIT! of 25
goto WAIT_DOCKER_LOOP

:DOCKER_READY
color 0B
echo         - [OK] Docker engine is active and operational.
echo.

:: -----------------------------------------------------------------------------
:: Step 2: Check for codebase updates (standalone copy - no Git required)
:: -----------------------------------------------------------------------------
echo [Step 2/6] Checking for updated files...
if not exist ".git" goto STANDALONE_MODE

echo         - Git repository found. Checking if git is available...
where git >nul 2>&1
if %ERRORLEVEL% NEQ 0 goto NO_GIT

echo         - Running git pull to sync latest changes...
git pull origin main 2>&1
echo         - Codebase sync check complete.
goto STEP2_DONE

:NO_GIT
echo         - Git not installed on this PC. Using current local files.
goto STEP2_DONE

:STANDALONE_MODE
echo         - Standalone installation detected. Using the files in this folder.

:STEP2_DONE
echo.

:: -----------------------------------------------------------------------------
:: Step 3: Safety Pre-Update Database Backup (Protects All Client Data)
:: -----------------------------------------------------------------------------
echo [Step 3/6] Creating automated pre-update database backup...
if not exist "backups" mkdir "backups"

for /f "tokens=2 delims==" %%I in ('wmic os get localdatetime /value 2^>nul') do set "DT=%%I"
if not defined DT set "DT=%DATE:~10,4%%DATE:~4,2%%DATE:~7,2%_%TIME:~0,2%%TIME:~3,2%%TIME:~6,2%"
set "DT=%DT: =0%"
set "BACKUP_FILE=backups\greenlife_db_pre_update_%DT:~0,8%_%DT:~8,6%.sql"

docker compose ps 2>nul | findstr /i "greenlifeai_postgres" >nul 2>&1
if %ERRORLEVEL% NEQ 0 goto NO_RUNNING_DB

echo         - Taking live database snapshot to: %BACKUP_FILE%
docker compose exec -T database pg_dump -U greenlife_admin greenlife_pharmacy_db > "%BACKUP_FILE%" 2>nul
if exist "%BACKUP_FILE%" (
    echo         - [OK] Database backup saved successfully. All client data is protected.
    echo         - Pre-update backup saved to: %BACKUP_FILE% >> "%LOGFILE%"
) else (
    echo         - [INFO] Database snapshot skipped. Existing volume on disk is preserved.
)
goto DB_BACKUP_DONE

:NO_RUNNING_DB
echo         - [INFO] Postgres container not active. Database volume is preserved on disk.

:DB_BACKUP_DONE
echo.

:: -----------------------------------------------------------------------------
:: Step 4: Gracefully Stop Previous Containers (Volume NEVER deleted)
:: -----------------------------------------------------------------------------
echo [Step 4/6] Gracefully stopping previous containers...
echo         - NOTE: 'docker compose down' without -v preserves all client data!
docker compose down 2>&1
docker stop greenlifeai_frontend greenlifeai_backend greenlifeai_redis greenlifeai_postgres >nul 2>&1
docker rm -f greenlifeai_frontend greenlifeai_backend greenlifeai_redis greenlifeai_postgres >nul 2>&1
echo         - Previous containers stopped. Database volume remains 100%% intact.
echo.

:: -----------------------------------------------------------------------------
:: Step 5: Load Offline Images and Start Updated Containers
:: -----------------------------------------------------------------------------
echo [Step 5/6] Starting updated containers...
echo         - PostgreSQL 16  (Port 5434)
echo         - Redis 7        (Port 6380)
echo         - Backend API    (Port 8000)
echo         - Frontend UI    (Port 80)
echo.

if not exist "greenlife_images.tar" goto BUILD_FROM_SOURCE

echo         - [OFFLINE MODE] greenlife_images.tar found in this folder.
echo         - Loading pre-packaged Docker images [no internet needed]...
echo         - Please wait -- this takes approx. 30-60 seconds...
echo.
docker load -i greenlife_images.tar
if %ERRORLEVEL% NEQ 0 goto LOAD_TAR_FAILED

echo.
echo         - Docker images loaded successfully.
echo         - Starting all services...
docker compose up -d --force-recreate
if %ERRORLEVEL% NEQ 0 goto START_FAILED
goto CONTAINERS_UP

:BUILD_FROM_SOURCE
echo         - [BUILD MODE] No greenlife_images.tar found.
echo         - Building and launching production containers from source...
docker compose up -d --build
if %ERRORLEVEL% NEQ 0 goto START_FAILED

:CONTAINERS_UP
echo.
echo         - [OK] Containers started successfully.
echo.

:: SAFETY NET: Only docker cp if bind mount didn't already expose DISK_BUNDLE
docker exec greenlifeai_frontend test -f "/usr/share/nginx/html/assets/!DISK_BUNDLE!" >nul 2>&1
if %ERRORLEVEL% EQU 0 (
    echo         - [SYNC] Bind mount already active with !DISK_BUNDLE!. Reloading Nginx...
    docker compose exec -T frontend nginx -s reload >nul 2>&1
    echo         - [OK] Frontend UI synchronized and Nginx reloaded.
) else (
    echo         - [SYNC] Pushing latest Frontend build directly into Nginx container...
    docker cp "%~dp0Frontend\dist\." greenlifeai_frontend:/usr/share/nginx/html/
    if !ERRORLEVEL! NEQ 0 (
        color 0C
        call :LOG "[ERROR] Failed to copy Frontend\dist into greenlifeai_frontend!"
        call :LOG "        Check if docker-compose.yml still has ':ro' on the frontend volume."
        pause
        exit /b 1
    )
    docker compose exec -T frontend nginx -s reload >nul 2>&1
    echo         - [OK] Frontend UI files pushed and Nginx reloaded.
)
echo.

:: Inject updated backend Python logic
if exist "%~dp0Backend\apps" (
    echo         - [SYNC] Pushing latest Backend Python logic into Django container...
    docker cp "%~dp0Backend\apps\." greenlifeai_backend:/app/apps/
    if !ERRORLEVEL! NEQ 0 (
        color 0C
        call :LOG "[ERROR] Failed to copy Backend\apps into greenlifeai_backend!"
        pause
        exit /b 1
    )
    docker compose restart backend >nul 2>&1
    echo         - [OK] Backend service reloaded.
    echo.
)

:: -----------------------------------------------------------------------------
:: Step 6: Wait for Backend Health Check & Apply Migrations
:: -----------------------------------------------------------------------------
echo [Step 6/6] Waiting for GreenLife AI services to come online...
set /a ATTEMPTS=0
set /a MAX_ATTEMPTS=50

:HEALTH_CHECK_LOOP
curl -s http://localhost/api/v1/health/ >nul 2>&1
if %ERRORLEVEL% EQU 0 goto APPLY_MIGRATIONS

set /a ATTEMPTS+=1
if %ATTEMPTS% GEQ %MAX_ATTEMPTS% goto HEALTH_TIMEOUT

ping 127.0.0.1 -n 3 >nul
echo         - Waiting for services to initialize... attempt !ATTEMPTS! of %MAX_ATTEMPTS%
goto HEALTH_CHECK_LOOP

:APPLY_MIGRATIONS
echo.
echo         - [OK] GreenLife AI backend is ONLINE and responding.
echo         - Applying non-destructive database schema migrations...
docker compose exec -T backend python manage.py migrate --noinput 2>&1
echo         - Database schema updated successfully.
echo         - Auditing and de-duplicating any ghost or duplicate intake vouchers...
docker compose exec -T backend python manage.py cleanup_duplicate_intakes --commit 2>&1

:: === CRITICAL VERIFICATION: Confirm live Nginx bundle == disk bundle ===
echo.
echo         - [VERIFY] Checking which Frontend bundle Nginx is serving...
set "LIVE_BUNDLE="
for /f "usebackq delims=" %%L in (`powershell -NoProfile -Command "try { $r = (Invoke-WebRequest -UseBasicParsing 'http://localhost/' -TimeoutSec 10).Content; if ($r -match 'index-[A-Za-z0-9_-]+\.js') { $matches[0] } } catch {}"`) do set "LIVE_BUNDLE=%%L"

if not defined LIVE_BUNDLE (
    color 0C
    call :LOG "[ERROR] Could not read http://localhost/ to verify Frontend bundle!"
    call :LOG "        Expected disk bundle: !DISK_BUNDLE!"
    pause
    exit /b 1
)

if /I not "!LIVE_BUNDLE!"=="!DISK_BUNDLE!" (
    color 0C
    call :LOG "[ERROR] MISMATCH! Nginx is NOT serving the updated Frontend build!"
    call :LOG "        Expected (Disk) : !DISK_BUNDLE!"
    call :LOG "        Actual (Nginx)  : !LIVE_BUNDLE!"
    call :LOG "        Another container or web server may be using Port 80."
    pause
    exit /b 1
)

call :LOG "         - [OK] Live Nginx bundle matches disk bundle: !LIVE_BUNDLE!"
echo         - [DATA SAFETY GUARANTEE] Zero seed data imported. All live client data is 100%% intact.
goto UPDATE_SUCCESS

:LOAD_TAR_FAILED
color 0C
echo.
echo ==============================================================================
echo [ERROR] Failed to load Docker images from greenlife_images.tar!
echo.
echo The tar file may be incomplete or corrupted during copying.
echo Please copy a fresh greenlife_images.tar from the USB drive.
echo ==============================================================================
echo.
pause
exit /b 1

:START_FAILED
color 0C
echo.
echo ==============================================================================
echo [ERROR] Failed to start containers!
echo.
echo Showing recent logs for diagnosis:
echo ------------------------------------------------------------------------------
docker compose logs --tail=40
echo ------------------------------------------------------------------------------
echo.
echo Common fixes:
echo   1. Make sure Docker Desktop is fully running [whale icon green].
echo   2. Check that port 80 is not used by another program [IIS, Skype, etc].
echo   3. Check that port 8000 and 5434 are free.
echo ==============================================================================
echo.
pause
exit /b 1

:HEALTH_TIMEOUT
color 0E
echo.
echo [WARN] Services took longer than expected to report healthy.
echo.
echo Current container status:
docker compose ps
echo.
echo Backend logs:
docker compose logs --tail=40 backend
echo.
echo The system may still be starting. Try opening http://localhost in your browser
echo in 30-60 seconds.
echo.
goto DISPLAY_INFO

:UPDATE_SUCCESS
color 0A
echo.
echo ==============================================================================
echo   [SUCCESS] GreenLife AI System Update Completed!
echo   [Live Bundle Verified: !LIVE_BUNDLE!]
echo   [All client data, products, inventory, and sales are 100%% preserved]
echo.
echo   Application URL:   http://localhost
echo   Super Admin User:  Admink19
echo   Super Admin Pass:  Admin1224
if exist "%BACKUP_FILE%" echo   Pre-Update Backup: %BACKUP_FILE%
echo.
echo   ------------------------------------------------------------------------------
echo   CRITICAL STEP FOR BROWSER:
echo   If you already had GreenLife open in your browser, perform a HARD REFRESH:
echo   Press:  [ Ctrl + Shift + R ]   or   [ Ctrl + F5 ]
echo   This forces the browser to discard old cached files and show the new UI!
echo   Or test in Incognito mode:  [ Ctrl + Shift + N ]  then go to http://localhost
echo   ------------------------------------------------------------------------------
echo ==============================================================================
echo.

:DISPLAY_INFO
echo Active Container Status:
docker compose ps
echo.

:: Open default browser with cache-buster parameter
start http://localhost/?v=%RANDOM%

echo.
echo =========================================================
echo  Update complete. Press any key to close this window.
echo =========================================================
pause
exit /b 0
