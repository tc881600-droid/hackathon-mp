@echo off
title MindBloom - AI Mental Wellness Companion
color 0D
echo.
echo    ========================================
echo       MindBloom - Starting Server...
echo       Your AI Mental Wellness Companion
echo    ========================================
echo.

if not exist node_modules (
    echo    Installing dependencies...
    call npm install
    echo.
)

:: Open browser after a short delay
start "" cmd /c "timeout /t 3 >nul && start http://localhost:4000"

:: Start the server
echo    Server starting at http://localhost:4000
echo    Press Ctrl+C to stop the server
echo.
call npm run start

pause
