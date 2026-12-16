@echo off
setlocal
cd /d "%~dp0"
title Timeline Startup
where docker >nul 2>&1
if errorlevel 1 (
    echo Docker was not found. Install Docker Desktop first.
    goto failed
)
docker info >nul 2>&1
if errorlevel 1 (
    echo Starting Docker Desktop...
    powershell.exe -NoProfile -Command "$cli = (Get-Command docker.exe).Source; $root = Split-Path (Split-Path (Split-Path $cli)); $paths = @( (Join-Path $root 'Docker Desktop.exe'), (Join-Path $env:ProgramFiles 'Docker\Docker\Docker Desktop.exe') ); $desktop = $paths | Where-Object { Test-Path -LiteralPath $_ } | Select-Object -First 1; if (-not $desktop) { Write-Host 'Open Docker Desktop manually and try again.'; exit 1 }; Start-Process -FilePath $desktop -WindowStyle Hidden"
    if errorlevel 1 goto failed
)
set /a attempts=0
:docker_ready
docker info >nul 2>&1
if not errorlevel 1 goto compose
set /a attempts+=1
if %attempts% geq 60 (
    echo Docker is not ready. Check Docker Desktop and its Linux containers engine.
    goto failed
)
powershell.exe -NoProfile -Command "Start-Sleep -Seconds 2"
goto docker_ready

:compose
echo Starting Timeline...
docker compose up -d --build
if errorlevel 1 goto failed
echo Waiting for the workspace...
powershell.exe -NoProfile -Command "for ($i=0; $i -lt 45; $i++) { try { $r=Invoke-RestMethod -TimeoutSec 2 -Uri 'http://127.0.0.1:5173/api/workspace/'; if ($null -ne $r.revision) { exit 0 } } catch {}; Start-Sleep -Seconds 2 }; exit 1"
if errorlevel 1 (
    docker compose logs --tail 20 backend frontend
    goto failed
)
if /i not "%~1"=="-NoBrowser" start "" "http://127.0.0.1:5173/"
exit /b 0

:failed
echo Timeline startup failed.
if /i not "%~1"=="-NoBrowser" pause
exit /b 1
