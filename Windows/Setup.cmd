@echo off
setlocal
cd /d "%~dp0"
echo Home Assistant for iFruit - close VODKA before setup.
if not exist "Companion.exe" (
  echo Extract the entire ha_companion folder first.
  pause
  exit /b 1
)
".\Companion.exe" setup
set "result=%errorlevel%"
pause
exit /b %result%
