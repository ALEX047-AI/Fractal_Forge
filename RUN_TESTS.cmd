@echo off
setlocal
cd /d "%~dp0"
set "PY="
if exist ".venv\Scripts\python.exe" set "PY=.venv\Scripts\python.exe"
if not defined PY (py -3 -c "1" >nul 2>&1 && set "PY=py -3")
if not defined PY set "PY=python"
%PY% scripts\ffctl.py test %*
set "RC=%errorlevel%"
pause
exit /b %RC%
endlocal
