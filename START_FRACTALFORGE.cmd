@echo off
rem FractalForge: start the local server and open http://localhost:8000
setlocal
cd /d "%~dp0"
set "PY="
if exist ".venv\Scripts\python.exe" set "PY=.venv\Scripts\python.exe"
if not defined PY (py -3.12 -c "1" >nul 2>&1 && set "PY=py -3.12")
if not defined PY (py -3 -c "1" >nul 2>&1 && set "PY=py -3")
if not defined PY (python -c "1" >nul 2>&1 && set "PY=python")
if not defined PY (
  echo [FractalForge] Python 3.11+ not found. Install it from https://www.python.org/downloads/
  pause
  exit /b 1
)
%PY% scripts\ffctl.py start %*
if errorlevel 1 pause
endlocal
