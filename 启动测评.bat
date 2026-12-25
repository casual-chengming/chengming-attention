@echo off
setlocal
chcp 65001 >nul
title Chengming Attention Assessment
cd /d "%~dp0"

rem Prefer the Python launcher, then python.
where py >nul 2>nul
if not errorlevel 1 (
    py -3 server.py %*
    if not errorlevel 1 goto :end
)

where python >nul 2>nul
if not errorlevel 1 (
    python server.py %*
    if not errorlevel 1 goto :end
)

rem No usable Python, or the server stopped with an error: open the app directly.
if exist "index.html" (
    echo.
    echo Starting the assessment directly in your browser...
    start "" "%~dp0index.html"
    exit /b 0
)

echo.
echo Could not find server.py or index.html.
echo Please extract the whole ZIP archive first, then run this file again.
echo.
pause
exit /b 1

:end
endlocal
